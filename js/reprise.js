/**
 * E-vote · Reprise après rafraîchissement (BF24)               Responsable : Adriana
 *
 * Tout est déjà rangé dans IndexedDB. Ce module relit ces données
 * et décide sur quel écran la personne doit se trouver.
 *
 * Fonctions publiques :
 *   Reprise.marquerActive(idElection)       → retient l'élection sur laquelle on travaille
 *   Reprise.electionCourante()              → Promise<idElection | null> : la dernière élection active
 *   Reprise.ecranPour(idElection)           → Promise<page | null> : l'écran qui correspond à l'état
 *   Reprise.reprendre()                     → Promise<page | null> : l'écran de départ, toutes élections confondues
 *   Reprise.garder(pageActuelle)            → à appeler au chargement de chaque écran :
 *                                             renvoie vers le bon écran si l'état a changé
 *
 * L'élection active est notée dans la table « elections » (champ vueLe),
 * jamais dans le LocalStorage (réservé au thème et à la langue).
 */
const Reprise = (() => {
  async function marquerActive(idElection) {
    const election = await Stockage.lire("elections", idElection);
    if (!election) return;
    election.vueLe = Date.now();
    await Stockage.ecrire("elections", election);
  }

  async function electionCourante() {
    const elections = await Stockage.lireTout("elections");
    if (elections.length === 0) return null;
    elections.sort((a, b) => (b.vueLe || b.creeLe || 0) - (a.vueLe || a.creeLe || 0));
    return elections[0].id;
  }

  async function ecranPour(idElection) {
    const election = await Stockage.lire("elections", idElection);
    if (!election) return null;
    const { role, etat } = election;

    if (role === "organisateur") {
      if (etat === "depouille") return "resultats";
      const fiche = await Stockage.lire("fiches", idElection);
      if (!fiche) return "organisateur-assistant";      // création pas terminée
      return "organisateur-tableau-de-bord";             // attente, ouvert ou clos
    }

    if (role === "projection") return "projection";

    // Électeur (ou simple spectateur d'une élection)
    if (etat === "clos" || etat === "depouille") return "en-direct";
    const recu = await Stockage.lire("recus", idElection);
    if (recu) return "en-direct";                        // a déjà voté : on suit le scrutin
    const enAttente = await Stockage.compter("envois", "idElection", idElection);
    if (enAttente > 0) return "en-direct";               // vote préparé hors ligne, en cours d'envoi
    const carte = await Stockage.lire("cartes", idElection);
    if (carte) return "electeur-bulletin";               // carte vérifiée, pas encore voté
    return "en-direct";                                  // sans carte : il ne peut que suivre
  }

  async function reprendre() {
    const elections = await Stockage.lireTout("elections");
    if (elections.length === 0) return null;

    // Un électeur qui suit plusieurs élections (BDE, BDS…) choisit dans « Mes élections ».
    const electeur = elections.filter((e) => e.role === "electeur" && e.etat !== "depouille");
    if (electeur.length > 1) return "electeur-mes-elections";

    const id = await electionCourante();
    return ecranPour(id);
  }

  async function garder(pageActuelle) {
    const id = await electionCourante();
    if (!id) return null;
    const attendue = await ecranPour(id);
    // « Mes élections » reste toujours accessible ; ailleurs, on corrige l'écran si besoin.
    if (attendue && attendue !== pageActuelle && pageActuelle !== "electeur-mes-elections") {
      Navigation.aller(attendue, { remplacer: true });
      return attendue;
    }
    return null;
  }

  return { marquerActive, electionCourante, ecranPour, reprendre, garder };
})();