/**
 * E-vote · Reprise après rafraîchissement (BF24)               Responsable : Adriana
 *
 * Tout est déjà rangé dans IndexedDB. Cette classe relit ces données
 * et décide sur quel écran la personne doit se trouver.
 *
 * Classe Reprise, méthodes statiques (à charger après stockage.js) :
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
class Reprise {
  static async marquerActive(idElection) {
    const election = await Stockage.lire("elections", idElection);
    if (!election) return;
    election.vueLe = Date.now();
    await Stockage.ecrire("elections", election);
  }

  static async electionCourante() {
    const elections = await Stockage.lireTout("elections");
    if (elections.length === 0) return null;
    elections.sort((a, b) => (b.vueLe || b.creeLe || 0) - (a.vueLe || a.creeLe || 0));
    return elections[0].id;
  }

  static async ecranPour(idElection) {
    const election = await Stockage.lire("elections", idElection);
    if (!election) return null;
    if (election.role === "organisateur") return Reprise.#ecranOrganisateur(election);
    if (election.role === "projection") return "projection";
    return Reprise.#ecranElecteur(election);
  }

  static async #ecranOrganisateur({ id, etat }) {
    if (etat === "depouille") return "resultats";
    const fiche = await Stockage.lire("fiches", id);
    if (!fiche) return "organisateur-assistant";       // création pas terminée
    return "organisateur-tableau-de-bord";              // attente, ouvert ou clos
  }

  // Électeur (ou simple spectateur d'une élection)
  static async #ecranElecteur({ id, etat }) {
    if (etat === "clos" || etat === "depouille") return "en-direct";
    if (await Stockage.lire("recus", id)) return "en-direct";                     // a déjà voté : on suit le scrutin
    if ((await Stockage.compter("envois", "idElection", id)) > 0) return "en-direct"; // vote hors ligne en cours d'envoi
    if (await Stockage.lire("cartes", id)) return "electeur-bulletin";           // carte vérifiée, pas encore voté
    return "en-direct";                                                           // sans carte : il ne peut que suivre
  }

  static async reprendre() {
    const elections = await Stockage.lireTout("elections");
    if (elections.length === 0) return null;

    // Un électeur qui suit plusieurs élections (BDE, BDS…) choisit dans « Mes élections ».
    const electeur = elections.filter((e) => e.role === "electeur" && e.etat !== "depouille");
    if (electeur.length > 1) return "electeur-mes-elections";

    return Reprise.ecranPour(await Reprise.electionCourante());
  }

  static async garder(pageActuelle) {
    const id = await Reprise.electionCourante();
    if (!id) return null;
    const attendue = await Reprise.ecranPour(id);
    // « Mes élections » reste toujours accessible ; ailleurs, on corrige l'écran si besoin.
    if (attendue && attendue !== pageActuelle && pageActuelle !== "electeur-mes-elections") {
      Navigation.aller(attendue, { remplacer: true });
      return attendue;
    }
    return null;
  }
}
