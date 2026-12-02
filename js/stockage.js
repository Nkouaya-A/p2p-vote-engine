/**
 * E-vote · Module de stockage (IndexedDB)                       Responsable : Adriana
 *
 * Fonctions publiques (toutes renvoient une promesse : utiliser await) :
 *   Stockage.ouvrir()                                  → ouvre la base (la crée la 1re fois)
 *   Stockage.ecrire(table, objet)                      → enregistre ou remplace une fiche
 *   Stockage.ajouterSiNouveau(table, objet)            → true si ajoutée, false si elle existait déjà
 *   Stockage.lire(table, cle)                          → la fiche, ou undefined
 *   Stockage.lireTout(table)                           → toutes les fiches d'une table
 *   Stockage.lireParIndex(table, index, valeur)        → les fiches qui ont cette valeur
 *   Stockage.compter(table, index?, valeur?)           → nombre de fiches
 *   Stockage.supprimer(table, cle)                     → supprime une fiche
 *   Stockage.effacerClesSensibles(idElection)          → vide « cartes » et « cles » pour une élection
 *   Stockage.oublierElection(idElection)               → efface toutes les données d'une élection
 *
 * Les clés Web Crypto (CryptoKey) se rangent telles quelles : une clé créée
 * « non exportable » le reste dans IndexedDB.
 */
const Stockage = (() => {
  const NOM_BASE = "evote";
  const VERSION = 1;
  let base = null;

  // ---------- Ouverture ----------
  function ouvrir() {
    if (base) return Promise.resolve(base);

    return new Promise((resoudre, rejeter) => {
      const requete = indexedDB.open(NOM_BASE, VERSION);

      requete.onupgradeneeded = () => {
        const db = requete.result;

        const elections = db.createObjectStore("elections", { keyPath: "id" });
        elections.createIndex("role", "role");

        db.createObjectStore("fiches", { keyPath: "idElection" });

        const bulletins = db.createObjectStore("bulletins", { keyPath: "empreinte" });
        bulletins.createIndex("idElection", "idElection");

        const envois = db.createObjectStore("envois", { keyPath: "empreinte" });
        envois.createIndex("idElection", "idElection");

        db.createObjectStore("cartes", { keyPath: "idElection" });
        db.createObjectStore("recus", { keyPath: "idElection" });
        db.createObjectStore("cles", { keyPath: "idElection" });
        db.createObjectStore("annulations", { keyPath: "carte" });
      };

      requete.onsuccess = () => {
        base = requete.result;
        // Si une nouvelle version de la base est ouverte dans un autre onglet, on libère celle-ci.
        base.onversionchange = () => {
          base.close();
          base = null;
        };
        resoudre(base);
      };
      requete.onerror = () => rejeter(requete.error);
    });
  }

  // ---------- Outil interne : une opération = une transaction ----------
  // « action » reçoit la table et renvoie une requête IndexedDB.
  // On attend la FIN de la transaction (oncomplete) : la donnée est alors vraiment enregistrée.
  async function executer(table, mode, action) {
    const db = await ouvrir();
    return new Promise((resoudre, rejeter) => {
      const tx = db.transaction(table, mode);
      const requete = action(tx.objectStore(table));
      tx.oncomplete = () => resoudre(requete ? requete.result : undefined);
      tx.onerror = () => rejeter(tx.error);
      tx.onabort = () => rejeter(tx.error || new Error("Transaction annulée"));
    });
  }

  // ---------- Écrire ----------
  function ecrire(table, objet) {
    return executer(table, "readwrite", (t) => t.put(objet));
  }

  async function ajouterSiNouveau(table, objet) {
    const db = await ouvrir();
    return new Promise((resoudre, rejeter) => {
      const tx = db.transaction(table, "readwrite");
      let ajoute = true;
      const requete = tx.objectStore(table).add(objet);
      requete.onerror = (evenement) => {
        if (requete.error.name === "ConstraintError") {
          // La clé existe déjà : ce n'est pas une panne, on l'indique simplement.
          ajoute = false;
          evenement.preventDefault(); // empêche l'annulation de la transaction
          evenement.stopPropagation();
        }
      };
      tx.oncomplete = () => resoudre(ajoute);
      tx.onerror = () => rejeter(tx.error);
      tx.onabort = () => rejeter(tx.error || new Error("Transaction annulée"));
    });
  }

  // ---------- Lire ----------
  function lire(table, cle) {
    return executer(table, "readonly", (t) => t.get(cle));
  }

  function lireTout(table) {
    return executer(table, "readonly", (t) => t.getAll());
  }

  function lireParIndex(table, index, valeur) {
    return executer(table, "readonly", (t) => t.index(index).getAll(valeur));
  }

  function compter(table, index, valeur) {
    return executer(table, "readonly", (t) =>
      index ? t.index(index).count(valeur) : t.count()
    );
  }

  // ---------- Supprimer ----------
  function supprimer(table, cle) {
    return executer(table, "readwrite", (t) => t.delete(cle));
  }

  // Plusieurs tables dans UNE transaction : tout est effacé, ou rien.
  async function effacerClesSensibles(idElection) {
    const db = await ouvrir();
    return new Promise((resoudre, rejeter) => {
      const tx = db.transaction(["cartes", "cles"], "readwrite");
      tx.objectStore("cartes").delete(idElection);
      tx.objectStore("cles").delete(idElection);
      tx.oncomplete = () => resoudre();
      tx.onerror = () => rejeter(tx.error);
      tx.onabort = () => rejeter(tx.error || new Error("Transaction annulée"));
    });
  }

  async function oublierElection(idElection) {
    const db = await ouvrir();
    const tables = ["elections", "fiches", "bulletins", "envois", "cartes", "recus", "cles"];
    return new Promise((resoudre, rejeter) => {
      const tx = db.transaction(tables, "readwrite");

      // Tables rangées directement par l'identifiant de l'élection
      tx.objectStore("elections").delete(idElection);
      for (const nom of ["fiches", "cartes", "recus", "cles"]) {
        tx.objectStore(nom).delete(idElection);
      }

      // Tables qui contiennent plusieurs fiches par élection : on les parcourt avec l'index
      for (const nom of ["bulletins", "envois"]) {
        const table = tx.objectStore(nom);
        const parcours = table.index("idElection").openKeyCursor(IDBKeyRange.only(idElection));
        parcours.onsuccess = () => {
          const curseur = parcours.result;
          if (curseur) {
            table.delete(curseur.primaryKey);
            curseur.continue();
          }
        };
      }

      tx.oncomplete = () => resoudre();
      tx.onerror = () => rejeter(tx.error);
      tx.onabort = () => rejeter(tx.error || new Error("Transaction annulée"));
    });
  }

  return {
    ouvrir,
    ecrire,
    ajouterSiNouveau,
    lire,
    lireTout,
    lireParIndex,
    compter,
    supprimer,
    effacerClesSensibles,
    oublierElection,
  };
})();