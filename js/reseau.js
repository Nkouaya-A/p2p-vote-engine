/**
 * E-vote · Réseau de témoins (PeerJS)                              Responsable : Titi
 *
 * Mission : que tous les téléphones partagent le même registre des votes,
 * même si l'un se déconnecte ou arrive en retard.
 * Besoins : BF09, BF10, BF20, BF21, BF25, BF26, BF27, BF28, BF33, BF35, BF36, BF38.
 * Formats échangés : docs/contrats.md, contrats 2 (identifiants), 3 (enveloppe), 4 (types).
 *
 * À charger en bas de page, APRÈS PeerJS et les autres modules backend :
 *   <script src="https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js"></script>
 *   <script src="../js/stockage.js"></script>      (Adriana)
 *   <script src="../js/securite.js"></script>      (Arold)
 *   <script src="../js/cartes.js"></script>        (Arold)
 *   <script src="../js/empreinte.js"></script>     (Adriana)
 *   <script src="../js/registre.js"></script>      (Adriana)
 *   <script src="../js/reseau.js"></script>
 *
 * Fonctions publiques :
 *   Reseau.rejoindre(idElection, role)       → Promise<string>  identifiant PeerJS de cet appareil
 *                                               role : "organisateur" | "electeur" | "spectateur"
 *   Reseau.quitter()                         → void             ferme toutes les connexions
 *   Reseau.diffuser(type, contenu)           → string           envoie à tous les voisins, renvoie l'id du message
 *   Reseau.envoyerA(idPair, type, contenu)   → boolean          envoie à un seul voisin (false s'il n'est pas relié)
 *   Reseau.surMessage(type, fonction)        → void             fonction(contenu, enveloppe) à chaque message reçu
 *   Reseau.surEtat(fonction)                 → void             fonction({ enLigne, temoins }) à chaque changement
 *   Reseau.definirLien({ e, o })             → void             lien de la carte (Cartes.lireLien), pour vérifier la fiche reçue
 *   Reseau.monIdentifiant()                  → string | null
 *   Reseau.nombreTemoins()                   → number           voisins reliés en ce moment (BF27)
 *   Reseau.envoyerBulletin(bulletin)         → Promise<{ atteint: boolean }>  BF21 + BF38 (envoi différé)
 *   Reseau.demanderRattrapage()              → Promise<void>    BF25
 *   Reseau.cloturer(ordre)                   → Promise<void>    BF28 (organisateur) : ordre = Securite.signerCloture(…) ;
 *                                                               marque l'élection « clos », garde l'ordre (ligne « elections », champ ordreCloture)
 *   Reseau.annulerCarte(annulation)          → Promise<void>    BF36 (organisateur) : annulation = ce que renvoie Cartes.annuler
 *   Reseau.annoncerRattachements(elections)  → void             BF35 (organisateur) : [{ id, tampon }]
 *   Reseau.rattachementsConnus()             → [{ id, tampon }] BF35 : élections rattachées annoncées par l'hôte (la page « Mes élections » les rejoint)
 *   Reseau.ouvrirAppairage(fournirCles)      → Promise<string>  BF09 : code temporaire (6 caractères) à montrer ; fournirCles() → données à transférer
 *   Reseau.rejoindreAppairage(code)          → Promise<void>    BF09 : côté nouvel appareil
 *   Reseau.surAppairage(fonction)            → void             fonction({ etape: "symbole" | "cles" | "fin" | "erreur", … })
 *   Reseau.confirmerAppairage(accepte)       → Promise<void>    après comparaison du symbole sur les deux écrans
 *   Reseau.fermerAppairage()                 → void
 *
 * Messages d'alerte (BF26) : surMessage("ALERTE", fonction) ; seul l'organisateur l'affiche.
 *
 * Toute fonction qui attend le réseau est async (règle de js/README.md).
 */
  const Reseau = (() => {
  // ====================================================================================
  // 1. Constantes (contrats 2 et 3)
  // ====================================================================================
  const VERSION = 1;
  const PREFIXE = "evote-";
  const VOISINS_MIN = 5;
  const VOISINS_MAX = 8;
  const PERIODE_PARTICIPATION = 5000; // ms, type PARTICIPATION
  const DELAI_ACCUSE = 5000; // ms d'attente d'un ACCUSE avant de ranger le bulletin en « envois »
  const DELAI_APPEL = 8000; // ms avant de renoncer à joindre un pair
  const TAILLE_PAQUET = 50; // bulletins par message RATTRAPAGE
  const TAILLE_MEMOIRE_IDS = 5000; // nombre d'id de messages déjà vus que l'on garde
  const DELAI_VERIFICATION = 5000; // ms entre deux envois de l'empreinte du registre après la clôture
  const ESSAIS_VERIFICATION = 6; // nombre d'envois de l'empreinte après la clôture
  const ECARTS_MAX = 3; // empreintes différentes de suite avant d'écarter un voisin (BF26)
  const DELAI_APPAIRAGE = 120000; // ms de validité du code d'appairage

  const TYPES = Object.freeze({
    BONJOUR: "BONJOUR",
    PAIRS: "PAIRS",
    FICHE: "FICHE",
    RATTACHEMENTS: "RATTACHEMENTS",
    BULLETIN: "BULLETIN",
    ACCUSE: "ACCUSE",
    INVENTAIRE: "INVENTAIRE",
    RATTRAPAGE: "RATTRAPAGE",
    ANNULATION: "ANNULATION",
    PARTICIPATION: "PARTICIPATION",
    CLOTURE: "CLOTURE",
    EMPREINTE_REGISTRE: "EMPREINTE_REGISTRE",
    ALERTE: "ALERTE",
    APPAIRAGE: "APPAIRAGE",
    TEST: "TEST", // sprint 0 seulement : tests/reseau-deux-navigateurs.html
  });

  // Types qui se propagent de proche en proche (retransmis aux voisins, sauf l'expéditeur).
  // Les autres (PAIRS, INVENTAIRE, RATTRAPAGE, ACCUSE, APPAIRAGE…) restent entre deux voisins.
  const TYPES_PROPAGES = new Set([
    TYPES.FICHE,
    TYPES.RATTACHEMENTS,
    TYPES.BULLETIN,
    TYPES.ANNULATION,
    TYPES.PARTICIPATION,
    TYPES.CLOTURE,
    TYPES.ALERTE,
    TYPES.TEST,
  ]);
  // EMPREINTE_REGISTRE reste entre deux voisins : on compare son registre à celui de CE voisin, pas à celui d'un inconnu.

  // Types que seul l'organisateur peut émettre, et que le spectateur ne peut jamais émettre (BF33).
  const TYPES_ORGANISATEUR = new Set([TYPES.CLOTURE, TYPES.ANNULATION, TYPES.RATTACHEMENTS]);

  // ====================================================================================
  // 2. État interne
  // ====================================================================================
  let peer = null; // objet Peer de PeerJS
  let election = null; // identifiant de l'élection (10 caractères a-z0-9)
  let role = null; // "organisateur" | "electeur" | "spectateur"
  const voisins = new Map(); // idPair → DataConnection
  const pairsConnus = new Set(); // identifiants reçus par PAIRS (pour se relier ou se rabattre)
  const idsVus = new Set(); // id des messages déjà traités (règle : un message déjà vu est ignoré)
  const ecouteurs = new Map(); // type → [fonctions]
  const ecouteursEtat = [];
  let minuteurParticipation = null;
  let minuteurReconnexion = null;
  let tentativesReconnexion = 0;
  let completionEnCours = false; // évite deux passes de completerVoisins en même temps
  let viderEnCours = false; // évite deux vidages de la table « envois » en même temps
  const appelsEnCours = new Map(); // idPair → fonction qui fait échouer l'appel en cours
  const sortantes = new WeakSet(); // connexions que cet appareil a ouvertes
  let fileTraitement = Promise.resolve(); // les messages reçus sont traités un par un, dans l'ordre
  let minuteurVerification = null; // envois répétés de l'empreinte du registre après la clôture
  const ecarts = new Map(); // idPair → nombre d'empreintes différentes de suite
  const ecartes = new Set(); // voisins coupés pour incohérence : on ne les reprend pas
  const rattachementsRecus = new Map(); // id d'une élection rattachée → tampon (BF35)

  const registreDispo = () => typeof Registre !== "undefined" && !!election;

  // ====================================================================================
  // 3. Identifiants (contrat 2)
  // ====================================================================================
  function idHote(idElection) {
    return `${PREFIXE}${idElection}`;
  }

  function idAleatoire(idElection) {
    const lettres = "abcdefghijklmnopqrstuvwxyz0123456789";
    const octets = crypto.getRandomValues(new Uint8Array(6));
    const suffixe = Array.from(octets, (o) => lettres[o % lettres.length]).join("");
    return `${PREFIXE}${idElection}-${suffixe}`;
  }

  // ====================================================================================
  // 4. Enveloppe (contrat 3)
  // ====================================================================================
  function nouvelId() {
    const hasard = crypto.getRandomValues(new Uint16Array(1))[0];
    return `m-${Date.now()}-${hasard}`;
  }

  function emballer(type, contenu) {
    return {
      v: VERSION,
      type,
      election,
      de: peer ? peer.id : null,
      id: nouvelId(),
      heure: Date.now(),
      contenu: contenu ?? {},
    };
  }

  function enveloppeValide(e) {
    return (
      e &&
      e.v === VERSION &&
      typeof e.type === "string" &&
      e.type in TYPES &&
      e.election === election &&
      typeof e.id === "string" &&
      typeof e.de === "string"
    );
  }

  function memoriserId(id) {
    idsVus.add(id);
    if (idsVus.size > TAILLE_MEMOIRE_IDS) {
      // Un Set garde l'ordre d'insertion : on oublie le plus ancien.
      idsVus.delete(idsVus.values().next().value);
    }
  }

  // ====================================================================================
  // 5. Connexion et maillage (BF20) · sprint 0 puis sprint 1 (08/12)
  // ====================================================================================

  const pause = (ms) => new Promise((resoudre) => setTimeout(resoudre, ms));
  const melanger = (liste) => liste.slice().sort(() => Math.random() - 0.5);

  /** Crée le Peer. L'organisateur prend l'identifiant fixe evote-<idElection>. */
  function creerPeer(id) {
    return new Promise((resoudre, rejeter) => {
      if (typeof Peer === "undefined") {
        rejeter(new Error("PeerJS n'est pas chargé (voir l'en-tête de js/reseau.js)."));
        return;
      }
      const p = new Peer(id);
      const surErreur = (erreur) => {
        p.destroy();
        rejeter(erreur);
      };
      p.on("error", surErreur);
      p.on("open", () => {
        p.off("error", surErreur); // après l'ouverture, les erreurs sont gérées par surErreurPeer
        resoudre(p);
      });
    });
  }

  /**
   * L'identifiant de l'hôte reste réservé quelques secondes chez PeerJS après le départ de
   * l'ancienne page (application multi-pages) : on réessaie avant d'abandonner.
   */
  async function creerPeerAvecEssais(id, essais) {
    for (let i = 1; ; i++) {
      try {
        return await creerPeer(id);
      } catch (erreur) {
        if (erreur && erreur.type === "unavailable-id" && i < essais) {
          await pause(2000);
          continue;
        }
        throw erreur;
      }
    }
  }

  // Pairs déjà vus, gardés le temps de la session de l'onglet : ils permettent d'entrer par un témoin
  // quand l'hôte est hors ligne, même après un changement de page. (Le contrat 5 n'a pas de table pour ça.)
  function retenirPairs() {
    try {
      sessionStorage.setItem(`evote:pairs:${election}`, JSON.stringify([...pairsConnus].slice(-30)));
    } catch {
      /* stockage indisponible : on s'en passe */
    }
  }

  function relirePairs() {
    try {
      const liste = JSON.parse(sessionStorage.getItem(`evote:pairs:${election}`) || "[]");
      liste.forEach((id) => typeof id === "string" && pairsConnus.add(id));
    } catch {
      /* stockage indisponible ou contenu illisible : on s'en passe */
    }
  }

  // Rattachements connus : gardés eux aussi d'une page à l'autre (l'application a plusieurs pages).
  // sessionStorage pour l'onglet ; en plus, la ligne « elections » (champ rattachements) quand elle existe.
  async function retenirRattachements() {
    const liste = rattachementsConnus();
    try {
      sessionStorage.setItem(`evote:rattachements:${election}`, JSON.stringify(liste));
    } catch {
      /* stockage indisponible : on s'en passe */
    }
    const ligne = await Stockage.lire("elections", election);
    if (ligne) await Stockage.ecrire("elections", { ...ligne, rattachements: liste });
  }

  async function relireRattachements() {
    let liste = [];
    try {
      liste = JSON.parse(sessionStorage.getItem(`evote:rattachements:${election}`) || "[]");
    } catch {
      /* stockage indisponible ou contenu illisible : on s'en passe */
    }
    const ligne = await Stockage.lire("elections", election);
    [...liste, ...((ligne && ligne.rattachements) || [])].forEach((e) => e && e.id && rattachementsRecus.set(e.id, e.tampon));
  }

  async function rejoindre(idElection, nouveauRole) {
    if (peer) quitter();
    election = idElection;
    role = nouveauRole;
    idsVus.clear();
    pairsConnus.clear();
    ecarts.clear();
    ecartes.clear();
    rattachementsRecus.clear();
    relirePairs();
    await relireRattachements();

    const id = role === "organisateur" ? idHote(idElection) : idAleatoire(idElection);
    peer = await creerPeerAvecEssais(id, role === "organisateur" ? 5 : 1);
    tentativesReconnexion = 0;

    // Un voisin nous appelle.
    peer.on("connection", (connexion) => {
      if (voisins.size >= VOISINS_MAX) {
        // Contrat 2 : refuser poliment et renvoyer vers d'autres pairs.
        connexion.on("open", () => {
          connexion.send(emballer(TYPES.PAIRS, { pairs: listePairsAPartager() }));
          setTimeout(() => connexion.close(), 500);
        });
        return;
      }
      brancher(connexion);
    });
    peer.on("disconnected", () => {
      signalerEtat();
      programmerReconnexion();
    });
    peer.on("open", () => {
      // Signal retrouvé après une coupure (BF38) : on se relie de nouveau et on rattrape.
      tentativesReconnexion = 0;
      signalerEtat();
      completerVoisins();
      demanderRattrapage();
    });
    peer.on("error", surErreurPeer);

    if (role !== "organisateur") {
      try {
        await entrer();
      } catch (erreur) {
        quitter();
        throw erreur;
      }
    }

    demarrerParticipation();
    signalerEtat();
    return peer.id;
  }

  /** Entre dans le réseau par l'hôte, ou à défaut par un témoin déjà connu. */
  async function entrer() {
    const candidats = [idHote(election), ...melanger([...pairsConnus])];
    let derniereErreur = null;
    for (const idPair of candidats) {
      try {
        await appeler(idPair);
        return;
      } catch (erreur) {
        derniereErreur = erreur;
        pairsConnus.delete(idPair);
      }
    }
    throw derniereErreur || new Error("Aucun témoin joignable.");
  }

  /** Ouvre une connexion vers un pair et attend qu'elle soit prête (échec après DELAI_APPEL). */
  function appeler(idPair) {
    return new Promise((resoudre, rejeter) => {
      if (!peer || idPair === peer.id || voisins.has(idPair)) return resoudre();
      if (ecartes.has(idPair)) return rejeter(new Error(`Pair ${idPair} écarté`));
      const connexion = peer.connect(idPair, { reliable: true });
      sortantes.add(connexion);
      let minuteur = null;
      const echec = (erreur) => {
        clearTimeout(minuteur);
        appelsEnCours.delete(idPair);
        try {
          connexion.close();
        } catch {
          /* déjà fermée */
        }
        rejeter(erreur instanceof Error ? erreur : new Error(`Pair ${idPair} injoignable`));
      };
      minuteur = setTimeout(() => echec(new Error(`Pair ${idPair} injoignable`)), DELAI_APPEL);
      appelsEnCours.set(idPair, echec);
      connexion.on("open", () => {
        clearTimeout(minuteur);
        appelsEnCours.delete(idPair);
        resoudre();
      });
      connexion.on("error", echec);
      brancher(connexion);
    });
  }

  /** Qui a ouvert cette connexion ? Sert à départager deux appels simultanés entre les mêmes appareils. */
  function dialeur(connexion) {
    return sortantes.has(connexion) ? peer.id : connexion.peer;
  }

  /** Branche les événements d'une connexion (entrante ou sortante). */
  function brancher(connexion) {
    connexion.on("open", () => {
      if (!peer || ecartes.has(connexion.peer)) return connexion.close();
      const existante = voisins.get(connexion.peer);
      if (existante && existante !== connexion && existante.open) {
        // Deux connexions entre les mêmes appareils : les deux côtés gardent celle du plus petit appelant.
        if (dialeur(existante) < dialeur(connexion)) {
          connexion.close();
          return;
        }
        existante.close();
      }
      voisins.set(connexion.peer, connexion);
      pairsConnus.add(connexion.peer);
      retenirPairs();
      connexion.send(emballer(TYPES.BONJOUR, { role }));
      signalerEtat();
      envoyerInventaire(connexion.peer); // rattrapage dans les deux sens (BF25)
    });
    connexion.on("data", (donnees) => recevoir(donnees, connexion));
    connexion.on("close", () => {
      if (voisins.get(connexion.peer) !== connexion) return; // connexion écartée ou jamais ouverte
      voisins.delete(connexion.peer);
      signalerEtat();
      completerVoisins();
    });
    connexion.on("error", () => {
      if (voisins.get(connexion.peer) !== connexion) return;
      voisins.delete(connexion.peer);
      signalerEtat();
    });
  }

  /** Erreurs du Peer après son ouverture. */
  function surErreurPeer(erreur) {
    if (erreur && erreur.type === "peer-unavailable") {
      // PeerJS signale un pair absent sur le Peer, pas sur la connexion : on fait échouer l'appel en cours.
      const trouve = /peer (\S+)\s*$/.exec(erreur.message || "");
      const echec = trouve && appelsEnCours.get(trouve[1]);
      if (echec) echec(erreur);
      return;
    }
    if (peer && peer.disconnected) programmerReconnexion();
  }

  /** Retente la connexion au serveur de signalisation, avec un délai qui double (1 s, 2 s… 30 s). */
  function programmerReconnexion() {
    if (!peer || minuteurReconnexion) return;
    const delai = Math.min(1000 * 2 ** tentativesReconnexion, 30000);
    minuteurReconnexion = setTimeout(() => {
      minuteurReconnexion = null;
      if (!peer || !peer.disconnected) return;
      tentativesReconnexion++;
      try {
        peer.reconnect();
      } catch {
        /* on réessaiera */
      }
      programmerReconnexion(); // s'arrête tout seul dès que « open » remet tentativesReconnexion à 0
    }, delai);
  }

  /** Se relie à des pairs connus, pris au hasard, jusqu'à avoir au moins VOISINS_MIN voisins. */
  async function completerVoisins() {
    if (completionEnCours || !peer) return;
    completionEnCours = true;
    try {
      const candidats = melanger([...pairsConnus].filter((id) => id !== peer.id && !voisins.has(id)));
      for (const idPair of candidats) {
        if (!peer || voisins.size >= VOISINS_MIN) break;
        try {
          await appeler(idPair);
        } catch {
          pairsConnus.delete(idPair); // pair injoignable
        }
      }
    } finally {
      completionEnCours = false;
    }
  }

  function listePairsAPartager() {
    return [...voisins.keys()].concat([...pairsConnus]).filter((id, i, t) => t.indexOf(id) === i);
  }

  function quitter() {
    clearInterval(minuteurParticipation);
    clearInterval(minuteurVerification);
    clearTimeout(minuteurReconnexion);
    minuteurReconnexion = null;
    appelsEnCours.clear();
    ecarts.clear();
    fermerAppairage();
    const ancien = peer;
    peer = null; // d'abord : les « close » qui suivent ne doivent plus rien relancer
    voisins.forEach((c) => c.close());
    voisins.clear();
    if (ancien) ancien.destroy();
    signalerEtat();
  }

  // ====================================================================================
  // 6. Envoi, réception, propagation de proche en proche
  // ====================================================================================
  function diffuser(type, contenu, saufPair = null) {
    const enveloppe = emballer(type, contenu);
    memoriserId(enveloppe.id);
    transmettre(enveloppe, saufPair);
    return enveloppe.id;
  }

  function transmettre(enveloppe, saufPair = null) {
    voisins.forEach((connexion, idPair) => {
      if (idPair !== saufPair && connexion.open) connexion.send(enveloppe);
    });
  }

  function envoyerA(idPair, type, contenu) {
    const connexion = voisins.get(idPair);
    if (!connexion || !connexion.open) return false;
    connexion.send(emballer(type, contenu));
    return true;
  }

  /** Met le message dans la file : ainsi FICHE, RATTRAPAGE et BULLETIN sont traités dans l'ordre d'arrivée. */
  function recevoir(enveloppe, connexion) {
    fileTraitement = fileTraitement
      .then(() => traiterEntrant(enveloppe, connexion))
      .catch((erreur) => console.error("Réseau : message non traité", erreur));
  }

  async function traiterEntrant(enveloppe, connexion) {
    if (!enveloppeValide(enveloppe)) return; // autre version ou autre élection : ignoré
    if (idsVus.has(enveloppe.id)) return; // déjà vu : ni traité, ni retransmis
    memoriserId(enveloppe.id);

    // Réaction propre au réseau, puis aux écouteurs des autres modules.
    const valide = await traiter(enveloppe, connexion);
    if (valide === false) return; // règle : on ne retransmet que les messages valides

    (ecouteurs.get(enveloppe.type) || []).forEach((f) => f(enveloppe.contenu, enveloppe));

    if (TYPES_PROPAGES.has(enveloppe.type)) transmettre(enveloppe, connexion.peer);
  }

  function surMessage(type, fonction) {
    if (!ecouteurs.has(type)) ecouteurs.set(type, []);
    ecouteurs.get(type).push(fonction);
  }

  /**
   * Réaction attendue pour chaque type (contrat 4).
   * Renvoie false si le message est invalide (il n'est alors ni signalé ni retransmis).
   */
  async function traiter(enveloppe, connexion) {
    const c = enveloppe.contenu;
    switch (enveloppe.type) {
      case TYPES.BONJOUR:
        envoyerA(connexion.peer, TYPES.PAIRS, { pairs: listePairsAPartager() });
        await envoyerFiche(connexion.peer); // BF25 : l'arrivant reçoit la fiche si on l'a
        return true;

      case TYPES.PAIRS:
        (Array.isArray(c.pairs) ? c.pairs : []).forEach((id) => typeof id === "string" && pairsConnus.add(id));
        retenirPairs();
        completerVoisins();
        return true;

      case TYPES.FICHE:
        return recevoirFiche(c.fiche);

      case TYPES.BULLETIN:
        return recevoirBulletin(c.bulletin, connexion);

      case TYPES.ACCUSE:
        return recevoirAccuse(c.empreinte);

      case TYPES.INVENTAIRE:
        return repondreInventaire(c.empreintes, connexion);

      case TYPES.RATTRAPAGE:
        return recevoirRattrapage(c.bulletins, connexion);

      case TYPES.ANNULATION:
        return recevoirAnnulation(c);

      case TYPES.RATTACHEMENTS:
        return recevoirRattachements(c.elections, enveloppe.de);

      case TYPES.PARTICIPATION:
        return true; // affiché par le tableau de bord et la projection via surMessage

      case TYPES.CLOTURE:
        return recevoirCloture(c.ordre);

      case TYPES.EMPREINTE_REGISTRE:
        return comparerRegistre(c, connexion);

      case TYPES.ALERTE:
        return true; // seul l'organisateur l'affiche (BF26) ; les autres la retransmettent

      case TYPES.APPAIRAGE:
        return recevoirAppairage(c);

      default:
        return true;
    }
  }

  // ====================================================================================
  // 7. Fiche de l'élection (BF25) · sprint 1 (11/12)
  // ====================================================================================
  // Lien de la carte { e, o } nécessaire à Securite.verifierFiche (contrat 1).
  // Il est effacé de la barre d'adresse après lecture : la page le donne à Reseau.definirLien,
  // sinon on le cherche dans la table « cartes » (champ `lien`, à confirmer avec Erna et Arnold).
  let lienCarte = null;

  function definirLien(lien) {
    lienCarte = lien && lien.e && lien.o ? { e: lien.e, o: lien.o } : null;
  }

  async function lireLien() {
    if (lienCarte) return lienCarte;
    const carte = await Stockage.lire("cartes", election);
    return carte && carte.lien ? carte.lien : null;
  }

  /**
   * Envoie à un voisin ce que cet appareil sait déjà : la fiche, puis (dans cet ordre, car le voisin
   * traite les messages un par un) les annulations, la clôture et les rattachements.
   */
  async function envoyerFiche(idPair) {
    if (!registreDispo()) return;
    const fiche = await Registre.lireFiche(election);
    if (!fiche) return;
    envoyerA(idPair, TYPES.FICHE, { fiche });
    for (const annulation of await Stockage.lireTout("annulations")) {
      const { signature, ...carte } = annulation;
      envoyerA(idPair, TYPES.ANNULATION, { carte, signature });
    }
    const ligne = await Stockage.lire("elections", election);
    if (ligne && ligne.ordreCloture) envoyerA(idPair, TYPES.CLOTURE, { ordre: ligne.ordreCloture });
    if (role === "organisateur" && rattachementsRecus.size) {
      envoyerA(idPair, TYPES.RATTACHEMENTS, { elections: rattachementsConnus() });
    }
  }

  async function recevoirFiche(fiche) {
    if (!fiche || fiche.id !== election) return false; // autre élection : ignorée
    if (await Registre.lireFiche(election)) return false; // déjà gardée : pas retransmise
    const lien = await lireLien();
    if (!lien) return false; // sans le lien de la carte, impossible de reconnaître l'organisateur
    if (!(await Securite.verifierFiche(fiche, lien))) return false;
    await Registre.ecrireFiche(fiche);
    demanderRattrapage(); // sans fiche, les bulletins étaient refusés : on les redemande
    return true;
  }

  // ====================================================================================
  // 8. Bulletins : diffusion (BF21) et envoi différé (BF38) · sprint 2 (15/12 et 18/12)
  // ====================================================================================

  /**
   * Envoie le bulletin scellé de cet appareil.
   * Hors connexion : le bulletin est rangé dans la table « envois » et partira au retour du réseau.
   * La coche ✓ ne s'affiche que lorsque { atteint: true } (un témoin a renvoyé ACCUSE).
   */
  const accusesAttendus = new Map(); // empreinte → fonction qui résout l'attente de envoyerBulletin

  async function envoyerBulletin(bulletin) {
    if (role === "spectateur") throw new Error("Un spectateur ne peut pas envoyer de bulletin.");
    const empreinte = Empreinte.calculer(bulletin);
    // Rangé « en attente » avant tout : il n'en sort qu'à l'ACCUSE (recevoirAccuse), même si la page se ferme.
    await Registre.mettreEnAttente(election, bulletin); // partira au retour du réseau (BF38)
    // Notre propre registre le contient aussi, avec les mêmes règles que pour un bulletin reçu (départage compris).
    if (await Registre.lireFiche(election)) await accepterBulletin(bulletin, null, { avecAccuse: false });
    else await Registre.ajouterBulletin(election, bulletin);

    if (nombreTemoins() === 0) return { atteint: false };

    return { atteint: await emettreEtAttendre(bulletin, empreinte) };
  }

  /** Diffuse un bulletin puis attend un ACCUSE (true) ou la fin du délai (false). */
  function emettreEtAttendre(bulletin, empreinte) {
    const attente = new Promise((resoudre) => {
      const minuteur = setTimeout(() => {
        accusesAttendus.delete(empreinte);
        resoudre(false);
      }, DELAI_ACCUSE);
      accusesAttendus.set(empreinte, () => {
        clearTimeout(minuteur);
        accusesAttendus.delete(empreinte);
        resoudre(true);
      });
    });
    diffuser(TYPES.BULLETIN, { bulletin });
    return attente;
  }

  /**
   * Contrôle et range un bulletin reçu (BULLETIN ou RATTRAPAGE).
   * Renvoie true seulement si le bulletin est nouveau et valide : lui seul est retransmis.
   * Un bulletin déjà connu reçoit quand même l'ACCUSE, pour que l'expéditeur sache qu'il est arrivé.
   */
  async function accepterBulletin(bulletin, connexion, { avecAccuse = true, apresCloture = false } = {}) {
    if (!bulletin || bulletin.election !== election) return false;
    const fiche = await Registre.lireFiche(election);
    if (!fiche) return false; // sans fiche, impossible de contrôler

    const empreinte = Empreinte.calculer(bulletin);
    const connue = (await Registre.listerEmpreintes(election)).includes(empreinte);
    let nouveau = false;

    if (!connue) {
      const etat = await Registre.etatPourControle(election);
      // Rattrapage de la comparaison des registres : un retardataire reçoit des bulletins déposés avant la clôture.
      if (apresCloture) etat.clos = false;
      const resultat = await Securite.controler(bulletin, fiche, etat);
      if (resultat.valide) {
        nouveau = (await Registre.ajouterBulletin(election, bulletin)).ajoute;
      } else if (resultat.raison === "deja-vote") {
        nouveau = (await Registre.departager(election, bulletin)).garde; // BF23
      } else {
        return false; // refusé : ni accusé, ni retransmis
      }
      if (!nouveau) return false; // le bulletin déjà gardé l'emporte
    }

    if (avecAccuse && connexion) envoyerA(connexion.peer, TYPES.ACCUSE, { empreinte });
    return nouveau;
  }

  async function recevoirBulletin(bulletin, connexion) {
    return accepterBulletin(bulletin, connexion);
  }

  async function recevoirAccuse(empreinte) {
    const resoudre = accusesAttendus.get(empreinte);
    if (resoudre) resoudre();
    await Registre.retirerEnvoi(empreinte);
    return false; // un accusé ne se retransmet jamais
  }

  /** Vide la table « envois » dès qu'un voisin est de nouveau relié (BF38). */
  async function viderEnvoisEnAttente() {
    if (viderEnCours || !peer || !registreDispo() || nombreTemoins() === 0) return;
    viderEnCours = true;
    try {
      for (const envoi of await Registre.lireEnvois(election)) {
        if (nombreTemoins() === 0) break; // réseau reperdu : le reste attendra
        // Une fois l'ACCUSE reçu, recevoirAccuse retire la ligne de « envois ».
        await emettreEtAttendre(envoi.bulletin, envoi.empreinte);
      }
    } catch (erreur) {
      console.error("Réseau : envois en attente non vidés", erreur);
    } finally {
      viderEnCours = false;
    }
  }

  // ====================================================================================
  // 9. Rattrapage (BF25) · sprint 2 (17/12)
  // ====================================================================================
  /** Envoie la liste de nos empreintes à un voisin : il répondra par les bulletins qui nous manquent. */
  async function envoyerInventaire(idPair) {
    if (!registreDispo()) return;
    const fiche = await Registre.lireFiche(election);
    if (!fiche) return; // sans fiche on refuserait les bulletins : recevoirFiche relancera le rattrapage
    envoyerA(idPair, TYPES.INVENTAIRE, { empreintes: await Registre.listerEmpreintes(election) });
  }

  /** Demande le rattrapage à un ou deux voisins pris au hasard. */
  async function demanderRattrapage() {
    for (const idPair of melanger([...voisins.keys()]).slice(0, 2)) {
      await envoyerInventaire(idPair);
    }
  }

  async function repondreInventaire(empreintesRecues, connexion) {
    if (!registreDispo() || !Array.isArray(empreintesRecues)) return false;
    const manquants = await Registre.bulletinsManquants(election, empreintesRecues);
    for (let i = 0; i < manquants.length; i += TAILLE_PAQUET) {
      envoyerA(connexion.peer, TYPES.RATTRAPAGE, { bulletins: manquants.slice(i, i + TAILLE_PAQUET) });
    }
    return false; // question entre deux voisins : ni retransmise, ni signalée
  }

  async function recevoirRattrapage(bulletins, connexion) {
    if (!registreDispo() || !Array.isArray(bulletins)) return false;
    for (const bulletin of bulletins) {
      // Même contrôle qu'un BULLETIN, mais sans ACCUSE : ce n'est pas l'envoi d'un électeur.
      const nouveau = await accepterBulletin(bulletin, connexion, { avecAccuse: false, apresCloture: true });
      if (nouveau) {
        // Les autres voisins le reçoivent aussi, pour que les registres convergent plus vite.
        const enveloppe = emballer(TYPES.BULLETIN, { bulletin });
        memoriserId(enveloppe.id);
        transmettre(enveloppe, connexion.peer);
      }
    }
    return false;
  }

  // ====================================================================================
  // 10. Participation et état de la connexion (BF10, BF27) · sprint 2 (20/12)
  // ====================================================================================
  function demarrerParticipation() {
    clearInterval(minuteurParticipation);
    minuteurParticipation = setInterval(async () => {
      veiller();
      if (!peer || !registreDispo() || nombreTemoins() === 0) return;
      try {
        const votes = await Registre.compterBulletins(election);
        diffuser(TYPES.PARTICIPATION, { votes, temoins: nombreTemoins() });
      } catch (erreur) {
        console.error("Réseau : participation non diffusée", erreur);
      }
    }, PERIODE_PARTICIPATION);
  }

  /**
   * Plus aucun voisin (l'hôte est parti, puis revenu sur un autre appareil après un appairage) :
   * on retente d'entrer par l'hôte, puis par les témoins connus. Ajouté le 25/12 (BF09, BF28).
   */
  let veilleEnCours = false;
  async function veiller() {
    if (veilleEnCours || !peer || peer.disconnected || role === "organisateur" || voisins.size > 0) return;
    veilleEnCours = true;
    try {
      await entrer();
    } catch {
      /* personne pour l'instant : on réessaiera au prochain tour */
    } finally {
      veilleEnCours = false;
    }
  }

  function nombreTemoins() {
    return voisins.size;
  }

  function surEtat(fonction) {
    ecouteursEtat.push(fonction);
  }

  function signalerEtat() {
    const etat = { enLigne: !!peer && !peer.disconnected, temoins: nombreTemoins() };
    ecouteursEtat.forEach((f) => f(etat));
    if (etat.temoins > 0) viderEnvoisEnAttente();
  }

  // ====================================================================================
  // 11. Clôture (BF28) et comparaison des registres (BF26) · sprint 3 (22/12 et 26/12)
  // ====================================================================================

  /** L'élection est-elle déjà close (ou dépouillée) sur cet appareil ? */
  async function estClos() {
    const ligne = await Stockage.lire("elections", election);
    return !!ligne && (ligne.etat === "clos" || ligne.etat === "depouille");
  }

  /**
   * Marque l'élection « clos » et garde l'ordre signé : il contient la clé d'ouverture,
   * dont le dépouillement a besoin (Securite.ouvrirBulletins). Un spectateur n'a pas encore de ligne : on la crée.
   */
  async function marquerClos(ordre, fiche) {
    const ligne = (await Stockage.lire("elections", election)) || {
      id: election,
      titre: fiche.titre,
      role,
      creeLe: Date.now(),
    };
    await Stockage.ecrire("elections", { ...ligne, etat: ligne.etat === "depouille" ? "depouille" : "clos", ordreCloture: ordre });
  }

  /** Organisateur : l'ordre signé et la clé d'ouverture viennent de Securite.signerCloture. */
  async function cloturer(ordre) {
    if (role !== "organisateur") throw new Error("Seul l'organisateur peut clôturer l'élection.");
    if (!registreDispo()) throw new Error("Réseau : pas d'élection ouverte.");
    const fiche = await Registre.lireFiche(election);
    if (!fiche || !(await Securite.verifierCloture(ordre, fiche))) throw new Error("Ordre de clôture invalide.");
    await marquerClos(ordre, fiche); // refuse tout BULLETIN suivant, y compris sur cet appareil
    diffuser(TYPES.CLOTURE, { ordre });
    demarrerVerification();
  }

  async function recevoirCloture(ordre) {
    if (!registreDispo() || !ordre) return false;
    const fiche = await Registre.lireFiche(election);
    if (!fiche) return false;
    if (!(await Securite.verifierCloture(ordre, fiche))) return false; // ordre non signé par l'organisateur
    if (await estClos()) return false; // déjà clos : rien de nouveau à retransmettre
    await marquerClos(ordre, fiche);
    demarrerVerification();
    return true;
  }

  /** Après la clôture : on envoie plusieurs fois l'empreinte du registre, le temps que les retardataires se complètent. */
  function demarrerVerification() {
    clearInterval(minuteurVerification);
    let envois = 1;
    envoyerEmpreinteRegistre();
    minuteurVerification = setInterval(() => {
      if (!peer || envois++ >= ESSAIS_VERIFICATION) return clearInterval(minuteurVerification);
      envoyerEmpreinteRegistre();
    }, DELAI_VERIFICATION);
  }

  /** Envoie l'empreinte de notre registre à chaque voisin (pas de propagation : on compare avec lui seul). */
  async function envoyerEmpreinteRegistre() {
    if (!peer || !registreDispo()) return;
    try {
      const { empreinte, nombre } = await Registre.empreinte(election);
      voisins.forEach((_, idPair) => envoyerA(idPair, TYPES.EMPREINTE_REGISTRE, { empreinte, nombre }));
    } catch (erreur) {
      console.error("Réseau : empreinte du registre non envoyée", erreur);
    }
  }

  async function comparerRegistre(contenu, connexion) {
    if (!registreDispo() || !contenu || typeof contenu.empreinte !== "string" || !Number.isInteger(contenu.nombre)) return false;
    if (!(await estClos())) return false; // pas encore clos ici : il renverra son empreinte
    const idPair = connexion.peer;
    const moi = await Registre.empreinte(election);
    if (moi.empreinte === contenu.empreinte) {
      ecarts.delete(idPair);
      return false; // mêmes bulletins : rien à faire
    }
    const nombreDEcarts = (ecarts.get(idPair) || 0) + 1;
    ecarts.set(idPair, nombreDEcarts);
    if (nombreDEcarts >= ECARTS_MAX) {
      ecarts.delete(idPair);
      ecarter(idPair, `registre différent après la clôture (${contenu.nombre} bulletins chez lui, ${moi.nombre} chez nous)`);
      return false;
    }
    await envoyerInventaire(idPair); // il nous renvoie les bulletins qui nous manquent
    return false; // question entre deux voisins : ni retransmise, ni signalée
  }

  /** Coupe un voisin incohérent et prévient tout le monde (seul l'organisateur affiche l'ALERTE, BF26). */
  function ecarter(idPair, raison) {
    ecartes.add(idPair);
    pairsConnus.delete(idPair);
    retenirPairs();
    diffuser(TYPES.ALERTE, { pair: idPair, raison });
    const connexion = voisins.get(idPair);
    if (connexion) connexion.close();
  }

  // ====================================================================================
  // 12. Rattachements (BF35) et annulations de cartes (BF36) · sprint 3 (27/12)
  // ====================================================================================
  function rattachementsConnus() {
    return [...rattachementsRecus].map(([id, tampon]) => ({ id, tampon }));
  }

  /** Organisateur de l'élection qui a créé les cartes : elections = [{ id, tampon }] (contrat 4). */
  function annoncerRattachements(elections) {
    if (role !== "organisateur") throw new Error("Seul l'organisateur peut annoncer des rattachements.");
    (elections || []).forEach((e) => e && e.id && rattachementsRecus.set(e.id, e.tampon));
    diffuser(TYPES.RATTACHEMENTS, { elections });
    retenirRattachements().catch((erreur) => console.error("Réseau : rattachements non gardés", erreur));
  }

  /**
   * Seul l'hôte de l'élection peut annoncer des rattachements (on vérifie l'expéditeur d'origine).
   * Ce module relie un appareil à UNE élection : c'est la page « Mes élections » qui appelle
   * rejoindre() pour les autres, avec rattachementsConnus() ou surMessage("RATTACHEMENTS", …).
   */
  async function recevoirRattachements(elections, de) {
    if (de !== idHote(election) || !Array.isArray(elections)) return false;
    const valides = elections.filter(
      (e) => e && typeof e.id === "string" && /^[a-z0-9]{10}$/.test(e.id) && typeof e.tampon === "string"
    );
    if (valides.length === 0) return false;
    valides.forEach((e) => e.id !== election && rattachementsRecus.set(e.id, e.tampon));
    await retenirRattachements();
    return true;
  }

  /**
   * Organisateur : annulerCarte(annulation) avec ce que renvoie Cartes.annuler,
   * ou annulerCarte(corps, signature). Le message garde la forme { carte, signature } du contrat 4.
   */
  async function annulerCarte(annulation, signature) {
    if (role !== "organisateur") throw new Error("Seul l'organisateur peut annuler une carte.");
    const complete = signature === undefined ? annulation : { ...annulation, signature };
    const { signature: sig, ...corps } = complete;
    if (registreDispo()) await Registre.ecrireAnnulation(complete); // l'organisateur la garde aussi
    diffuser(TYPES.ANNULATION, { carte: corps, signature: sig });
  }

  async function recevoirAnnulation({ carte, signature } = {}) {
    if (!registreDispo() || !carte || typeof signature !== "string" || typeof Cartes === "undefined") return false;
    const annulation = { ...carte, signature };
    const fiche = await Registre.lireFiche(election);
    if (!fiche) return false;
    if (!(await Cartes.verifierAnnulation(annulation, fiche))) return false; // pas signée par l'organisateur
    if (await Stockage.lire("annulations", annulation.carte)) return false; // déjà connue : pas retransmise
    await Registre.ecrireAnnulation(annulation);
    return true;
  }

  // ====================================================================================
  // 13. Appairage de l'organisateur (BF09) et spectateurs (BF33) · sprint 3 (28/12)
  // ====================================================================================
  // Un second appareil prend le pilotage de l'élection. Il passe par un canal à part (un Peer
  // temporaire evote-pair-<code>), pas par le maillage de l'élection :
  //   nouveau → ancien  « demande »  { nonce }
  //   ancien  → nouveau « symbole »  { nonce }     les deux écrans affichent le MÊME symbole
  //   les deux utilisateurs comparent les écrans puis appellent confirmerAppairage()
  //   ancien  → nouveau « cles »     { donnees }   seulement quand les deux ont confirmé
  //   nouveau → ancien  « fin »
  // Les clés non exportables ne voyagent pas : « donnees » est ce que fournit l'appelant (fournirCles).
  const SYMBOLES = ["🌵", "🍀", "🚀", "🎲", "🔑", "🌙", "🐙", "🎸", "🍉", "🦊", "🔔", "🧭", "🍄", "🐢", "🎈", "🪁"];
  const ALPHABET_CODE = "abcdefghjkmnpqrstuvwxyz23456789";
  let appairage = null; // séance en cours (un seul appairage à la fois)
  const ecouteursAppairage = [];

  function surAppairage(fonction) {
    ecouteursAppairage.push(fonction);
  }

  function signalerAppairage(evenement) {
    ecouteursAppairage.forEach((f) => f(evenement));
  }

  function aleatoireDe(alphabet, longueur) {
    const octets = crypto.getRandomValues(new Uint8Array(longueur));
    return Array.from(octets, (o) => alphabet[o % alphabet.length]).join("");
  }

  /** Deux symboles tirés des deux nonces : un intermédiaire ne peut pas les choisir à notre place. */
  function symboleDepuis(nonceAncien, nonceNouveau) {
    const h = Empreinte.calculer(`${nonceAncien}|${nonceNouveau}`);
    return SYMBOLES[parseInt(h.slice(0, 8), 16) % SYMBOLES.length] + SYMBOLES[parseInt(h.slice(8, 16), 16) % SYMBOLES.length];
  }

  function fermerAppairage() {
    const seance = appairage;
    appairage = null;
    if (!seance) return;
    clearTimeout(seance.minuteur);
    try {
      if (seance.connexion) seance.connexion.close();
      seance.peer.destroy();
    } catch {
      /* déjà fermé */
    }
  }

  function envoyerAppairage(seance, etape, donnees = {}) {
    if (seance.connexion && seance.connexion.open) {
      seance.connexion.send({ v: VERSION, type: TYPES.APPAIRAGE, contenu: { etape, donnees } });
    }
  }

  function terminerAppairage(seance, evenement) {
    if (appairage !== seance) return;
    signalerAppairage(evenement);
    fermerAppairage();
  }

  /** Branche la connexion de l'appairage (côté ancien comme côté nouveau). */
  function brancherAppairage(seance, connexion) {
    seance.connexion = connexion;
    connexion.on("data", (message) => traiterAppairage(seance, message));
    connexion.on("close", () => terminerAppairage(seance, { etape: "erreur", raison: "connexion fermée" }));
    connexion.on("error", () => terminerAppairage(seance, { etape: "erreur", raison: "connexion perdue" }));
  }

  async function traiterAppairage(seance, message) {
    if (appairage !== seance || !message || message.v !== VERSION || message.type !== TYPES.APPAIRAGE) return;
    await recevoirAppairage(message.contenu, seance);
  }

  /**
   * Étapes proposées : "demande", "symbole", "confirme", "cles", "fin" (+ "refus").
   * Un message reçu par le maillage de l'élection est ignoré : l'appairage n'y circule jamais.
   */
  async function recevoirAppairage(contenu, seance = null) {
    if (!seance || appairage !== seance || !contenu) return false;
    const { etape, donnees = {} } = contenu;
    const ancien = seance.role === "ancien";
    switch (etape) {
      case "demande": // ancien : le nouvel appareil se présente
        if (!ancien || seance.nonceDistante || typeof donnees.nonce !== "string") return false;
        seance.nonceDistante = donnees.nonce;
        seance.symbole = symboleDepuis(seance.nonce, seance.nonceDistante);
        envoyerAppairage(seance, "symbole", { nonce: seance.nonce });
        signalerAppairage({ etape: "symbole", symbole: seance.symbole });
        return false;
      case "symbole": // nouveau : l'ancien répond avec son nonce
        if (ancien || seance.nonceDistante || typeof donnees.nonce !== "string") return false;
        seance.nonceDistante = donnees.nonce;
        seance.symbole = symboleDepuis(seance.nonceDistante, seance.nonce);
        signalerAppairage({ etape: "symbole", symbole: seance.symbole });
        return false;
      case "confirme":
        if (!seance.symbole) return false;
        seance.confirmeDistant = true;
        if (ancien) await envoyerCles(seance);
        return false;
      case "refus":
        terminerAppairage(seance, { etape: "erreur", raison: "refusé sur l'autre appareil" });
        return false;
      case "cles": // nouveau : seulement si CET utilisateur a déjà comparé et confirmé
        if (ancien || !seance.confirmeLocal) return false;
        signalerAppairage({ etape: "cles", donnees: donnees.cles });
        envoyerAppairage(seance, "fin");
        setTimeout(() => appairage === seance && fermerAppairage(), 500); // le temps que « fin » parte
        return false;
      case "fin":
        if (ancien) terminerAppairage(seance, { etape: "fin" });
        return false;
      default:
        return false;
    }
  }

  /** Ancien appareil : donne les clés quand les deux utilisateurs ont confirmé le symbole. */
  async function envoyerCles(seance) {
    if (!seance.confirmeLocal || !seance.confirmeDistant || seance.clesEnvoyees) return;
    seance.clesEnvoyees = true;
    try {
      const cles = typeof seance.fournirCles === "function" ? await seance.fournirCles() : null;
      envoyerAppairage(seance, "cles", { cles });
    } catch (erreur) {
      terminerAppairage(seance, { etape: "erreur", raison: erreur.message });
    }
  }

  /** Les deux utilisateurs ont comparé les symboles : accepte = true s'ils sont identiques, false sinon. */
  async function confirmerAppairage(accepte = true) {
    const seance = appairage;
    if (!seance || !seance.symbole) throw new Error("Aucun appairage en attente de confirmation.");
    if (!accepte) {
      envoyerAppairage(seance, "refus");
      terminerAppairage(seance, { etape: "erreur", raison: "symboles différents" });
      return;
    }
    seance.confirmeLocal = true;
    envoyerAppairage(seance, "confirme");
    if (seance.role === "ancien") await envoyerCles(seance); // part seulement si l'autre a déjà confirmé
  }

  /**
   * Ancien appareil : ouvre le canal et renvoie le code à montrer (QR ou texte).
   * fournirCles() : fonction async qui renvoie les données à transférer (rien d'autre ne sort de l'appareil).
   */
  async function ouvrirAppairage(fournirCles) {
    fermerAppairage();
    const code = aleatoireDe(ALPHABET_CODE, 6);
    const p = await creerPeer(`${PREFIXE}pair-${code}`);
    const seance = {
      role: "ancien",
      peer: p,
      connexion: null,
      nonce: aleatoireDe(ALPHABET_CODE, 16),
      nonceDistante: null,
      symbole: null,
      confirmeLocal: false,
      confirmeDistant: false,
      clesEnvoyees: false,
      fournirCles,
      minuteur: setTimeout(() => terminerAppairage(seance, { etape: "erreur", raison: "code expiré" }), DELAI_APPAIRAGE),
    };
    appairage = seance;
    p.on("connection", (connexion) => {
      if (seance.connexion) return connexion.close(); // un seul appareil par code
      brancherAppairage(seance, connexion);
    });
    p.on("error", (erreur) => terminerAppairage(seance, { etape: "erreur", raison: erreur.type || erreur.message }));
    return code.toUpperCase();
  }

  /** Nouvel appareil : se relie à l'ancien avec le code lu. Le symbole arrive ensuite par surAppairage. */
  async function rejoindreAppairage(code) {
    fermerAppairage();
    const propre = String(code || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (propre.length !== 6) throw new Error("Code d'appairage invalide.");
    const p = await creerPeer(undefined);
    const seance = {
      role: "nouveau",
      peer: p,
      connexion: null,
      nonce: aleatoireDe(ALPHABET_CODE, 16),
      nonceDistante: null,
      symbole: null,
      confirmeLocal: false,
      confirmeDistant: false,
      minuteur: setTimeout(() => terminerAppairage(seance, { etape: "erreur", raison: "code expiré" }), DELAI_APPAIRAGE),
    };
    appairage = seance;
    await new Promise((resoudre, rejeter) => {
      const echec = (erreur) => {
        terminerAppairage(seance, { etape: "erreur", raison: "code inconnu ou appareil injoignable" });
        rejeter(erreur instanceof Error ? erreur : new Error("Appairage impossible."));
      };
      p.on("error", echec); // « peer-unavailable » : le code ne correspond à aucun appareil
      const connexion = p.connect(`${PREFIXE}pair-${propre}`, { reliable: true });
      const delai = setTimeout(() => echec(new Error("Appareil injoignable.")), DELAI_APPEL);
      connexion.on("open", () => {
        clearTimeout(delai);
        p.off("error", echec);
        p.on("error", (erreur) => terminerAppairage(seance, { etape: "erreur", raison: erreur.type || erreur.message }));
        brancherAppairage(seance, connexion);
        envoyerAppairage(seance, "demande", { nonce: seance.nonce });
        resoudre();
      });
    });
  }

  // Spectateurs (BF33) : rejoindre(idElection, "spectateur").
  // Ils gardent une copie du registre et retransmettent, mais n'envoient jamais de BULLETIN
  // (envoyerBulletin et diffuser les refusent).

  // ====================================================================================
  // 13 bis. Réaction aux événements du navigateur
  // ====================================================================================
  if (typeof window !== "undefined") {
    // Retour du réseau (BF38) : se reconnecter tout de suite, rattraper, puis envoyer les votes en attente.
    window.addEventListener("online", () => {
      if (!peer) return;
      tentativesReconnexion = 0;
      if (peer.disconnected) {
        try {
          peer.reconnect();
        } catch {
          programmerReconnexion();
        }
      }
      completerVoisins();
      demanderRattrapage();
      viderEnvoisEnAttente();
    });
    // Application multi-pages : on libère l'identifiant avant de changer de page.
    window.addEventListener("pagehide", () => {
      if (peer) quitter();
    });
  }

  // ====================================================================================
  // 14. Fonctions publiques
  // ====================================================================================
  return Object.freeze({
    TYPES,
    rejoindre,
    quitter,
    diffuser: (type, contenu) => {
      // Garde-fous (BF33) : un spectateur n'émet jamais de bulletin ; clôture, annulation et
      // rattachement viennent de l'organisateur seulement.
      if (role === "spectateur" && type === TYPES.BULLETIN) throw new Error("Un spectateur ne peut pas envoyer de bulletin.");
      if (TYPES_ORGANISATEUR.has(type) && role !== "organisateur") throw new Error(`Seul l'organisateur peut envoyer ${type}.`);
      return diffuser(type, contenu);
    },
    envoyerA,
    surMessage,
    surEtat,
    definirLien,
    rattachementsConnus,
    surAppairage,
    confirmerAppairage,
    fermerAppairage,
    monIdentifiant: () => (peer ? peer.id : null),
    nombreTemoins,
    envoyerBulletin,
    demanderRattrapage,
    cloturer,
    annulerCarte,
    annoncerRattachements,
    ouvrirAppairage,
    rejoindreAppairage,
  });
})();
