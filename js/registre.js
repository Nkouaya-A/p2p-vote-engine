/**
 * E-vote · Registre d'une élection                              Responsable : Adriana
 *
 * Ce dont le réseau (Titi) et les contrôles (Arold) ont besoin, rangé dans IndexedDB.
 * À charger après stockage.js, empreinte.js et securite.js.
 *
 * Classe Registre, méthodes statiques (toutes renvoient une promesse) :
 *   Fiche
 *     Registre.ecrireFiche(fiche)                        → range une fiche déjà vérifiée (contrat 6)
 *     Registre.lireFiche(idElection)                     → la fiche, ou undefined
 *   Bulletins reçus (table « bulletins »)
 *     Registre.ajouterBulletin(idElection, bulletin)     → { ajoute, empreinte } (ajoute = false s'il y était déjà)
 *     Registre.departager(idElection, bulletin)          → { garde, empreinte } : règle BF23 pour un « deja-vote »
 *     Registre.lireBulletins(idElection)                 → les bulletins (contrat 7)
 *     Registre.listerEmpreintes(idElection)              → les empreintes (message INVENTAIRE)
 *     Registre.bulletinsManquants(idElection, empreintes) → les bulletins que l'autre n'a pas (RATTRAPAGE)
 *     Registre.compterBulletins(idElection)              → nombre de bulletins (PARTICIPATION)
 *     Registre.empreinte(idElection)                     → { empreinte, nombre } (EMPREINTE_REGISTRE)
 *     Registre.etatPourControle(idElection)              → { tamponsUtilises, tamponsAnnules, clos } pour Securite.controler
 *   Envois différés (table « envois », BF38)
 *     Registre.mettreEnAttente(idElection, bulletin)     → empreinte
 *     Registre.lireEnvois(idElection)                    → [{ empreinte, idElection, bulletin, creeLe }]
 *     Registre.retirerEnvoi(empreinte)                   → à l'arrivée de l'ACCUSE
 *   Divers
 *     Registre.ecrireAnnulation(annulation)              → range une annulation déjà vérifiée (BF36)
 *     Registre.changerEtat(idElection, etat)             → "attente", "ouvert", "clos" ou "depouille"
 */
class Registre {
  // ---------- Fiche ----------
  // La fiche est rangée dans une enveloppe : on ne lui ajoute aucun champ, sinon sa signature ne serait plus valide.
  static ecrireFiche(fiche) {
    return Stockage.ecrire("fiches", { idElection: fiche.id, fiche, recueLe: Date.now() });
  }

  static async lireFiche(idElection) {
    return (await Stockage.lire("fiches", idElection))?.fiche;
  }

  // ---------- Bulletins ----------
  static async ajouterBulletin(idElection, bulletin) {
    const empreinte = Empreinte.calculer(bulletin);
    const ajoute = await Stockage.ajouterSiNouveau("bulletins", { empreinte, idElection, bulletin, recuLe: Date.now() });
    return { ajoute, empreinte };
  }

  // Deux bulletins avec le même tampon : tous les téléphones gardent celui dont l'empreinte est la plus petite.
  static async departager(idElection, bulletin) {
    const empreinte = Empreinte.calculer(bulletin);
    const lignes = await Stockage.lireParIndex("bulletins", "idElection", idElection);
    const ancienne = lignes.find((l) => l.bulletin.tampon === bulletin.tampon);
    if (!ancienne) return { garde: (await Registre.ajouterBulletin(idElection, bulletin)).ajoute, empreinte };
    if (Securite.departager(ancienne.empreinte, empreinte) === ancienne.empreinte) return { garde: false, empreinte };
    await Stockage.supprimer("bulletins", ancienne.empreinte);
    await Stockage.ecrire("bulletins", { empreinte, idElection, bulletin, recuLe: Date.now() });
    return { garde: true, empreinte };
  }

  static async lireBulletins(idElection) {
    return (await Stockage.lireParIndex("bulletins", "idElection", idElection)).map((l) => l.bulletin);
  }

  static async listerEmpreintes(idElection) {
    return (await Stockage.lireParIndex("bulletins", "idElection", idElection)).map((l) => l.empreinte);
  }

  static async bulletinsManquants(idElection, empreintesDeLAutre) {
    const connues = new Set(empreintesDeLAutre);
    const lignes = await Stockage.lireParIndex("bulletins", "idElection", idElection);
    return lignes.filter((l) => !connues.has(l.empreinte)).map((l) => l.bulletin);
  }

  static compterBulletins(idElection) {
    return Stockage.compter("bulletins", "idElection", idElection);
  }

  static async empreinte(idElection) {
    const empreintes = await Registre.listerEmpreintes(idElection);
    return { empreinte: Empreinte.duRegistre(empreintes), nombre: empreintes.length };
  }

  static async etatPourControle(idElection) {
    const lignes = await Stockage.lireParIndex("bulletins", "idElection", idElection);
    // Une annulation vaut dans toutes les élections rattachées : on les prend toutes.
    const annulations = await Stockage.lireTout("annulations");
    const election = await Stockage.lire("elections", idElection);
    return {
      tamponsUtilises: lignes.map((l) => l.bulletin.tampon),
      tamponsAnnules: annulations.flatMap((a) => a.tampons),
      clos: election?.etat === "clos" || election?.etat === "depouille",
    };
  }

  // ---------- Envois différés ----------
  static async mettreEnAttente(idElection, bulletin) {
    const empreinte = Empreinte.calculer(bulletin);
    await Stockage.ecrire("envois", { empreinte, idElection, bulletin, creeLe: Date.now() });
    return empreinte;
  }

  static lireEnvois(idElection) {
    return Stockage.lireParIndex("envois", "idElection", idElection);
  }

  static retirerEnvoi(empreinte) {
    return Stockage.supprimer("envois", empreinte);
  }

  // ---------- Divers ----------
  static ecrireAnnulation(annulation) {
    return Stockage.ecrire("annulations", annulation);
  }

  static async changerEtat(idElection, etat) {
    if (!["attente", "ouvert", "clos", "depouille"].includes(etat)) throw new Error(`Registre : état inconnu « ${etat} »`);
    const election = await Stockage.lire("elections", idElection);
    if (!election) throw new Error("Registre : élection inconnue sur cet appareil");
    await Stockage.ecrire("elections", { ...election, etat });
  }
}
