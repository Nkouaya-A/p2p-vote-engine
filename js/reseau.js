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
 *   <script src="../js/securite.js"></script>      (Arold)
 *   <script src="../js/stockage.js"></script>      (Adriana)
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
 *   Reseau.monIdentifiant()                  → string | null
 *   Reseau.nombreTemoins()                   → number           voisins reliés en ce moment (BF27)
 *   Reseau.envoyerBulletin(bulletin)         → Promise<{ atteint: boolean }>  BF21 + BF38 (envoi différé)
 *   Reseau.demanderRattrapage()              → Promise<void>    BF25
 *   Reseau.cloturer(ordre)                   → Promise<void>    BF28 (organisateur)
 *   Reseau.annulerCarte(carte, signature)    → void             BF36 (organisateur)
 *   Reseau.annoncerRattachements(elections)  → void             BF35 (organisateur)
 *   Reseau.ouvrirAppairage()                 → Promise<string>  BF09 : code temporaire à mettre dans le QR
 *   Reseau.rejoindreAppairage(code)          → Promise<void>    BF09 : côté nouvel appareil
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
  const TAILLE_MEMOIRE_IDS = 5000; // nombre d'id de messages déjà vus que l'on garde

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
    TYPES.EMPREINTE_REGISTRE,
    TYPES.ALERTE,
    TYPES.TEST,
  ]);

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

  /** Crée le Peer. L'organisateur prend l'identifiant fixe evote-<idElection>. */
  function creerPeer(id) {
    return new Promise((resoudre, rejeter) => {
      if (typeof Peer === "undefined") {
        rejeter(new Error("PeerJS n'est pas chargé (voir l'en-tête de js/reseau.js)."));
        return;
      }
      const p = new Peer(id);
      p.on("open", () => resoudre(p));
      p.on("error", (erreur) => rejeter(erreur));
    });
  }

  async function rejoindre(idElection, nouveauRole) {
    election = idElection;
    role = nouveauRole;
    const id = role === "organisateur" ? idHote(idElection) : idAleatoire(idElection);
    peer = await creerPeer(id);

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
      // TODO sprint 2 (BF38) : peer.reconnect() avec délai croissant.
    });

    if (role !== "organisateur") {
      // Entrer par l'hôte. TODO sprint 1 : si l'hôte est hors ligne, essayer un témoin
      // déjà connu (pairsConnus, à relire dans IndexedDB via Stockage).
      await appeler(idHote(idElection));
    }

    demarrerParticipation();
    signalerEtat();
    return peer.id;
  }

  /** Ouvre une connexion vers un pair et attend qu'elle soit prête. */
  function appeler(idPair) {
    return new Promise((resoudre, rejeter) => {
      if (voisins.has(idPair) || idPair === peer.id) return resoudre();
      const connexion = peer.connect(idPair, { reliable: true });
      connexion.on("open", () => resoudre());
      connexion.on("error", rejeter);
      brancher(connexion);
    });
  }

  /** Branche les événements d'une connexion (entrante ou sortante). */
  function brancher(connexion) {
    connexion.on("open", () => {
      voisins.set(connexion.peer, connexion);
      pairsConnus.add(connexion.peer);
      connexion.send(emballer(TYPES.BONJOUR, { role }));
      signalerEtat();
    });
    connexion.on("data", (donnees) => recevoir(donnees, connexion));
    connexion.on("close", () => {
      voisins.delete(connexion.peer);
      signalerEtat();
      completerVoisins();
    });
    connexion.on("error", () => {
      voisins.delete(connexion.peer);
      signalerEtat();
    });
  }

  /** Se relie à des pairs connus jusqu'à avoir au moins VOISINS_MIN voisins. */
  async function completerVoisins() {
    // TODO sprint 1 (08/12) : choisir au hasard parmi pairsConnus, ne pas dépasser VOISINS_MAX.
    for (const idPair of pairsConnus) {
      if (voisins.size >= VOISINS_MIN) break;
      if (!voisins.has(idPair) && idPair !== peer.id) {
        try {
          await appeler(idPair);
        } catch {
          pairsConnus.delete(idPair); // pair injoignable
        }
      }
    }
  }

  function listePairsAPartager() {
    return [...voisins.keys()].concat([...pairsConnus]).filter((id, i, t) => t.indexOf(id) === i);
  }

  function quitter() {
    clearInterval(minuteurParticipation);
    voisins.forEach((c) => c.close());
    voisins.clear();
    if (peer) peer.destroy();
    peer = null;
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

  async function recevoir(enveloppe, connexion) {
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
        // TODO sprint 1 (11/12, BF25) : envoyer aussi FICHE si on la possède.
        return true;

      case TYPES.PAIRS:
        (c.pairs || []).forEach((id) => pairsConnus.add(id));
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
        return recevoirRattrapage(c.bulletins);

      case TYPES.ANNULATION:
        return recevoirAnnulation(c);

      case TYPES.RATTACHEMENTS:
        return recevoirRattachements(c.elections);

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
  async function recevoirFiche(fiche) {
    // TODO : const ok = await Securite.verifierFiche(fiche);       (Arold, contrat 6)
    // TODO : si ok, await Stockage.ecrireFiche(election, fiche);   (Adriana, contrat 5)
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
  async function envoyerBulletin(bulletin) {
    // TODO : const empreinte = await Empreinte.calculer(bulletin);  (Adriana)
    // TODO : si nombreTemoins() === 0 → await Stockage.ajouterEnvoi(empreinte, bulletin);
    //        return { atteint: false };
    // TODO : diffuser(TYPES.BULLETIN, { bulletin }) puis attendre ACCUSE (avec délai max).
    return { atteint: false };
  }

  async function recevoirBulletin(bulletin, connexion) {
    // TODO : const resultat = await Securite.controlerBulletin(bulletin);  (5 contrôles, Arold)
    // TODO : si invalide → return false (non retransmis)
    // TODO : si déjà dans le registre → return false
    // TODO : await Stockage.ecrireBulletin(...) ; puis envoyerA(connexion.peer, ACCUSE, { empreinte })
    return true;
  }

  async function recevoirAccuse(empreinte) {
    // TODO : retirer le bulletin de la table « envois » et résoudre la promesse de envoyerBulletin.
    return true;
  }

  /** Vide la table « envois » dès qu'un voisin est de nouveau relié (BF38). */
  async function viderEnvoisEnAttente() {
    // TODO sprint 2 (18/12) : lire Stockage « envois », renvoyer chaque bulletin.
  }

  // ====================================================================================
  // 9. Rattrapage (BF25) · sprint 2 (17/12)
  // ====================================================================================
  async function demanderRattrapage() {
    // TODO : const empreintes = await Stockage.listerEmpreintes(election);
    // TODO : envoyer INVENTAIRE { empreintes } à un ou deux voisins.
  }

  async function repondreInventaire(empreintesRecues, connexion) {
    // TODO : calculer les bulletins que l'autre n'a pas et répondre RATTRAPAGE { bulletins }.
    return true;
  }

  async function recevoirRattrapage(bulletins) {
    // TODO : contrôler chaque bulletin comme un BULLETIN (recevoirBulletin), sans ACCUSE.
    return true;
  }

  // ====================================================================================
  // 10. Participation et état de la connexion (BF10, BF27) · sprint 2 (20/12)
  // ====================================================================================
  function demarrerParticipation() {
    clearInterval(minuteurParticipation);
    minuteurParticipation = setInterval(async () => {
      // TODO : const votes = await Stockage.compterBulletins(election);
      // diffuser(TYPES.PARTICIPATION, { votes, temoins: nombreTemoins() });
    }, PERIODE_PARTICIPATION);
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
  async function cloturer(ordre) {
    // Organisateur seulement : ordre signé + clé d'ouverture préparés par Securite (Arold).
    diffuser(TYPES.CLOTURE, { ordre });
    await envoyerEmpreinteRegistre();
  }

  async function recevoirCloture(ordre) {
    // TODO : const ok = await Securite.verifierOrdreCloture(ordre); si non → return false
    // TODO : marquer l'élection « clos » (Stockage) : tout BULLETIN suivant est refusé
    // TODO : await envoyerEmpreinteRegistre();
    return true;
  }

  async function envoyerEmpreinteRegistre() {
    // TODO : const { empreinte, nombre } = await Empreinte.registre(election);  (Adriana)
    // diffuser(TYPES.EMPREINTE_REGISTRE, { empreinte, nombre });
  }

  async function comparerRegistre({ empreinte, nombre }, connexion) {
    // TODO : si écart et l'autre en a plus → envoyer INVENTAIRE pour compléter.
    // TODO : si incohérence persistante → couper ce voisin et diffuser ALERTE { pair, raison }
    //        (seul l'organisateur l'affiche, BF26).
    return true;
  }

  // ====================================================================================
  // 12. Rattachements (BF35) et annulations de cartes (BF36) · sprint 3 (27/12)
  // ====================================================================================
  function annoncerRattachements(elections) {
    diffuser(TYPES.RATTACHEMENTS, { elections });
  }

  async function recevoirRattachements(elections) {
    // TODO : l'électeur rejoint aussi ces élections (page Mes élections, Erna).
    return true;
  }

  function annulerCarte(carte, signature) {
    diffuser(TYPES.ANNULATION, { carte, signature });
  }

  async function recevoirAnnulation({ carte, signature }) {
    // TODO : const ok = await Cartes.verifierAnnulation(carte, signature);  (Arold)
    // TODO : si ok → Stockage.ecrireAnnulation(...) ; sinon return false
    return true;
  }

  // ====================================================================================
  // 13. Appairage de l'organisateur (BF09) et spectateurs (BF33) · sprint 3 (28/12)
  // ====================================================================================
  async function ouvrirAppairage() {
    // TODO : créer un code temporaire, attendre l'appareil qui le présente,
    //        afficher le même symbole sur les deux écrans, puis transférer les clés (Arold).
    return "";
  }

  async function rejoindreAppairage(code) {
    // TODO : se connecter avec le code, échanger APPAIRAGE { etape, donnees }.
  }

  async function recevoirAppairage({ etape, donnees }) {
    // TODO : étapes proposées : "demande", "symbole", "confirme", "cles", "fin".
    return true;
  }

  // Spectateurs (BF33) : rejoindre(idElection, "spectateur").
  // Ils gardent une copie du registre et retransmettent, mais n'envoient jamais de BULLETIN.

  // ====================================================================================
  // 14. Fonctions publiques
  // ====================================================================================
  return Object.freeze({
    TYPES,
    rejoindre,
    quitter,
    diffuser: (type, contenu) => diffuser(type, contenu),
    envoyerA,
    surMessage,
    surEtat,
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
