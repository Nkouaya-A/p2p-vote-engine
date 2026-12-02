/**
 * E-vote · Module de stockage (IndexedDB)                       Responsable : Adriana
 * Fonctions publiques :
 *   Stockage.ouvrir() → Promise<IDBDatabase> : ouvre la base (la crée la première fois)
 */
const Stockage = (() => {
  const NOM_BASE = "evote";
  const VERSION = 1;
  let base = null;

  function ouvrir() {
    if (base) return Promise.resolve(base); // déjà ouverte : on la réutilise

    return new Promise((resoudre, rejeter) => {
      const requete = indexedDB.open(NOM_BASE, VERSION);

      // Appelé seulement la 1re fois, ou quand VERSION augmente
      requete.onupgradeneeded = () => {
        const db = requete.result;

        // Élections présentes sur l'appareil, rangées par leur identifiant
        const elections = db.createObjectStore("elections", { keyPath: "id" });
        elections.createIndex("role", "role");

        // Fiche vérifiée de chaque élection
        db.createObjectStore("fiches", { keyPath: "idElection" });

        // Registre : un bulletin par fiche, rangé par son empreinte
        const bulletins = db.createObjectStore("bulletins", { keyPath: "empreinte" });
        bulletins.createIndex("idElection", "idElection");

        // Bulletins préparés hors connexion, en attente d'envoi
        db.createObjectStore("envois", { keyPath: "empreinte" });

        // Carte lue sur cet appareil (tampons, code de secours)
        db.createObjectStore("cartes", { keyPath: "idElection" });

        // Reçu de l'électeur
        db.createObjectStore("recus", { keyPath: "idElection" });

        // Clés de l'organisateur
        db.createObjectStore("cles", { keyPath: "idElection" });

        // Cartes annulées, rangées par l'identifiant de la carte
        db.createObjectStore("annulations", { keyPath: "carte" });
      };

      requete.onsuccess = () => {
        base = requete.result;
        resoudre(base);
      };
      requete.onerror = () => rejeter(requete.error);
    });
  }

  return { ouvrir };
})();