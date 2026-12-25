/**
 * E-vote · Logique commune des écrans de l'électeur                 Responsable : Erna
 * BF13 à BF16, BF37, BF38. Relie les pages electeur-*.html aux modules du backend.
 *
 * À charger après : peerjs, stockage, securite, cartes, empreinte, registre, reseau, reprise,
 * navigation, composants. Chaque page ajoute ensuite son propre script (electeur-<page>.js).
 *
 * Données gardées sur le téléphone (IndexedDB, jamais dans le LocalStorage) :
 *   cartes     { idElection, lien: { e, o }, tampons: [{ publique, privee } × 3], code, luLe }
 *   elections  { id, titre, role: "electeur", etat, creeLe, vueLe }
 *   recus      { idElection, empreinte, code, creeLe }                      (Recu.creer)
 *
 * Classe Electeur, méthodes statiques :
 *   Electeur.idDeLaPage()                    → identifiant d'élection de l'adresse (?e=…) ou de Reprise
 *   Electeur.adresse(page, id, extra)        → adresse d'une page, avec ?e=<id>
 *   Electeur.aller(page, id, extra)          → ouvre la page (sans garder la page actuelle dans l'historique)
 *   Electeur.cas(code, id)                   → ouvre l'écran « cas particulier » (electeur-cas.html)
 *   Electeur.accueillirCarte()               → lit le lien de la carte, range la carte, efface l'adresse
 *   Electeur.carte(id)                       → la carte rangée pour cette élection, ou undefined
 *   Electeur.rejoindre(id)                   → Promise<boolean> : relié au réseau de témoins ? (jamais d'erreur)
 *   Electeur.rattacher(idOrigine, idRattachee) → Promise<carte|null>   la même carte sert dans l'élection rattachée (BF35)
 *   Electeur.attendreFiche(id, delai)        → Promise<fiche | null>, vérifiée avec le lien de la carte
 *   Electeur.noterElection(fiche)            → crée ou met à jour la ligne « elections » de cet appareil
 *   Electeur.etatCarte(id, fiche)            → "ok" | "carte-annulee" | "deja-vote" | "termine" | "pas-ouvert"
 *   Electeur.tampon(carte, fiche)            → le tampon de la carte pour cette élection (rang de la fiche)
 *   Electeur.voter(id, votes)                → Promise<{ recu, atteint }> : scelle, range le reçu, envoie
 *   Electeur.envoiEnAttente(id)              → Promise<boolean> : le bulletin n'a pas encore atteint un témoin
 *   Electeur.choix(id) / Electeur.garderChoix(id, choix) / Electeur.oublierChoix(id)
 *                                            → le choix en cours de saisie, gardé le temps de l'onglet
 */
class Electeur {
  // ---------- Aide ----------
  /** Le bouton « ? » de l'en-tête ouvre une aide courte (étapes du vote). */
  static brancherAide() {
    document.querySelectorAll(".ev-bouton-aide").forEach((bouton) =>
      bouton.addEventListener("click", () =>
        Composants.informer({
          titre: "Comment voter ?", // traduit par Composants
          texte: "Un vote se fait en trois étapes, sans compte ni mot de passe.",
          lignes: [
            "Scannez le QR code de votre carte avec l'appareil photo du téléphone.",
            "Choisissez, vérifiez, puis maintenez le bouton pour voter.",
            "Gardez votre code de reçu : il prouve que votre bulletin est dans le registre, sans révéler votre choix.",
          ],
        })
      )
    );
  }

  // ---------- Adresses ----------
  static idDeLaPage() {
    return new URLSearchParams(location.search).get("e");
  }

  static adresse(page, id = null, extra = {}) {
    const adresse = new URL(Navigation.url(page));
    if (id) adresse.searchParams.set("e", id);
    for (const [cle, valeur] of Object.entries(extra)) adresse.searchParams.set(cle, valeur);
    return adresse.href;
  }

  static aller(page, id = null, extra = {}) {
    location.replace(Electeur.adresse(page, id, extra));
  }

  static cas(code, id = null) {
    Electeur.aller("electeur-cas", id, { cas: code });
  }

  // ---------- La carte ----------
  /**
   * Lit le lien de la carte dans l'adresse (contrat 1), range les tampons dans IndexedDB
   * puis efface le # de la barre d'adresse. Renvoie la carte, ou null si le lien est illisible.
   */
  static async accueillirCarte() {
    const lien = Cartes.lireLien();
    if (!lien) return null;
    const tampons = await Cartes.importerTampons(lien.c);
    const carte = { idElection: lien.e, lien: { e: lien.e, o: lien.o }, tampons, code: lien.s, luLe: Date.now() };
    const ancienne = await Stockage.lire("cartes", lien.e);
    await Stockage.ecrire("cartes", ancienne ? { ...carte, luLe: ancienne.luLe } : carte);
    Cartes.effacerAdresse();
    return carte;
  }

  static carte(id) {
    return Stockage.lire("cartes", id);
  }

  static tampon(carte, fiche) {
    return carte.tampons[fiche.rang - 1];
  }

  // ---------- Réseau ----------
  /** Se relie aux témoins. Ne lève jamais d'erreur : sans réseau, le vote sera simplement mis en attente. */
  static async rejoindre(id) {
    try {
      const carte = await Electeur.carte(id);
      if (carte) Reseau.definirLien(carte.lien);
      await Reseau.rejoindre(id, "electeur");
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Une élection rattachée utilise la même carte : mêmes 3 tampons, même lien (celui de l'élection
   * d'origine, car la fiche rattachée est vérifiée contre lui). On la range sous le nouvel identifiant.
   */
  static async rattacher(idOrigine, idRattachee) {
    const carte = await Electeur.carte(idOrigine);
    if (!carte) return null;
    const copie = { ...carte, idElection: idRattachee, luLe: Date.now() };
    await Stockage.ecrire("cartes", copie);
    return copie;
  }

  /** Attend la fiche de l'élection (déjà rangée, ou reçue d'un témoin), puis la vérifie avec le lien de la carte. */
  static async attendreFiche(id, delai = 15000) {
    const carte = await Electeur.carte(id);
    const fin = Date.now() + delai;
    while (Date.now() < fin) {
      const fiche = await Registre.lireFiche(id);
      if (fiche) return carte && (await Securite.verifierFiche(fiche, carte.lien)) ? fiche : null;
      await new Promise((resoudre) => setTimeout(resoudre, 300));
    }
    return null;
  }

  // ---------- L'élection sur cet appareil ----------
  static async noterElection(fiche) {
    const ancienne = await Stockage.lire("elections", fiche.id);
    await Stockage.ecrire("elections", {
      creeLe: Date.now(),
      etat: "ouvert",
      ...ancienne,
      id: fiche.id,
      titre: fiche.titre,
      role: ancienne ? ancienne.role : "electeur",
      vueLe: Date.now(),
    });
  }

  static async etatCarte(id, fiche) {
    const carte = await Electeur.carte(id);
    const tampon = Electeur.tampon(carte, fiche).publique;
    const annulations = await Stockage.lireTout("annulations");
    if (annulations.some((a) => a.tampons.includes(tampon))) return "carte-annulee";
    if (await Stockage.lire("recus", id)) return "deja-vote";
    const election = await Stockage.lire("elections", id);
    if (election && (election.etat === "clos" || election.etat === "depouille")) return "termine";
    if ((await Registre.lireBulletins(id)).some((b) => b.tampon === tampon)) return "deja-vote";
    if (election && election.etat === "attente") return "pas-ouvert";
    return "ok";
  }

  // ---------- Voter ----------
  static async voter(id, votes) {
    const fiche = await Registre.lireFiche(id);
    const carte = await Electeur.carte(id);
    if (!fiche || !carte) throw new Error("Élection ou carte introuvable sur ce téléphone.");
    const etat = await Electeur.etatCarte(id, fiche);
    if (etat !== "ok") throw Object.assign(new Error(etat), { cas: etat });
    const bulletin = await Securite.scellerBulletin(votes, fiche, Electeur.tampon(carte, fiche));
    const recu = await Recu.creer(id, bulletin);
    // Le bulletin est rangé « en attente » avant l'envoi : si le téléphone s'éteint, il partira au retour.
    await Registre.mettreEnAttente(id, bulletin);
    const { atteint } = await Reseau.envoyerBulletin(bulletin);
    if (atteint) await Registre.retirerEnvoi(recu.empreinte);
    return { recu, atteint };
  }

  /** Vrai tant que le bulletin du reçu n'a pas été confirmé par un témoin (le registre local, lui, le contient déjà). */
  static async envoiEnAttente(id) {
    const recu = await Recu.lire(id);
    if (!recu) return false;
    return (await Registre.lireEnvois(id)).some((e) => e.empreinte === recu.empreinte);
  }

  // ---------- Le choix en cours de saisie ----------
  static choix(id) {
    try {
      return JSON.parse(sessionStorage.getItem(`evote:choix:${id}`));
    } catch {
      return null;
    }
  }

  static garderChoix(id, choix) {
    sessionStorage.setItem(`evote:choix:${id}`, JSON.stringify(choix));
  }

  static oublierChoix(id) {
    sessionStorage.removeItem(`evote:choix:${id}`);
  }
}

Electeur.brancherAide(); // les scripts sont en bas de page : le bouton « ? » existe déjà
