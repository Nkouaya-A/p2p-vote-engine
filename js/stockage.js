/**
 * E-vote · Module de stockage (IndexedDB)                       Responsable : Adriana
 *
 * Classe Stockage, méthodes statiques (toutes renvoient une promesse : utiliser await) :
 *   Stockage.ouvrir()                                  → ouvre la base (la crée la 1re fois)
 *   Stockage.ecrire(table, objet)                      → enregistre ou remplace une fiche
 *   Stockage.ajouterSiNouveau(table, objet)            → true si ajoutée, false si elle existait déjà
 *   Stockage.lire(table, cle)                          → la fiche, ou undefined
 *   Stockage.lireTout(table)                           → toutes les fiches d'une table
 *   Stockage.lireParIndex(table, index, valeur)        → les fiches qui ont cette valeur
 *   Stockage.compter(table, index?, valeur?)           → nombre de fiches
 *   Stockage.supprimer(table, cle)                     → supprime une fiche
 *   Stockage.remplacer(table, anciennesCles, objet)    → supprime ces fiches et écrit objet, en UNE transaction
 *   Stockage.effacerClesSensibles(idElection)          → vide « cartes » et « cles » pour une élection
 *   Stockage.oublierElection(idElection)               → efface toutes les données d'une élection
 *
 * Les clés Web Crypto (CryptoKey) se rangent telles quelles : une clé créée
 * « non exportable » le reste dans IndexedDB.
 */
class Stockage {
  static #NOM_BASE = "evote";
  static #VERSION = 1;
  static #ouverture = null; // la promesse d'ouverture, partagée par tous les appels

  // ---------- Ouverture ----------
  static ouvrir() {
    // Deux appels en même temps reçoivent la même promesse : la base n'est ouverte qu'une fois.
    if (!Stockage.#ouverture) {
      Stockage.#ouverture = Stockage.#ouvrirBase().catch((erreur) => {
        Stockage.#ouverture = null; // on pourra réessayer
        throw erreur;
      });
    }
    return Stockage.#ouverture;
  }

  static #ouvrirBase() {
    return new Promise((resoudre, rejeter) => {
      if (typeof indexedDB === "undefined") {
        rejeter(new Error("Ce navigateur ne permet pas d'enregistrer les données (IndexedDB absent)."));
        return;
      }
      const requete = indexedDB.open(Stockage.#NOM_BASE, Stockage.#VERSION);

      requete.onupgradeneeded = () => Stockage.#creerTables(requete.result);

      requete.onsuccess = () => {
        const base = requete.result;
        // Si une nouvelle version de la base est ouverte dans un autre onglet, on libère celle-ci.
        base.onversionchange = () => {
          base.close();
          Stockage.#ouverture = null;
        };
        resoudre(base);
      };
      requete.onerror = () => rejeter(requete.error);
      requete.onblocked = () => rejeter(new Error("Fermez les autres onglets E-vote, puis rechargez la page."));
    });
  }

  static #creerTables(db) {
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
  }

  // ---------- Outil interne : une transaction, attendue jusqu'au bout ----------
  // « action » reçoit la transaction et peut renvoyer une requête dont on veut le résultat.
  // On attend la FIN de la transaction (oncomplete) : la donnée est alors vraiment enregistrée.
  static async #transaction(tables, mode, action) {
    const db = await Stockage.ouvrir();
    return new Promise((resoudre, rejeter) => {
      const tx = db.transaction(tables, mode);
      const requete = action(tx);
      tx.oncomplete = () => resoudre(requete ? requete.result : undefined);
      tx.onerror = () => rejeter(tx.error);
      tx.onabort = () => rejeter(tx.error || new Error("Transaction annulée"));
    });
  }

  static #executer(table, mode, action) {
    return Stockage.#transaction(table, mode, (tx) => action(tx.objectStore(table)));
  }

  // ---------- Écrire ----------
  static ecrire(table, objet) {
    return Stockage.#executer(table, "readwrite", (t) => t.put(objet));
  }

  static async ajouterSiNouveau(table, objet) {
    let ajoute = true;
    await Stockage.#executer(table, "readwrite", (t) => {
      const requete = t.add(objet);
      requete.onerror = (evenement) => {
        if (requete.error.name === "ConstraintError") {
          // La clé existe déjà : ce n'est pas une panne, on l'indique simplement.
          ajoute = false;
          evenement.preventDefault(); // empêche l'annulation de la transaction
          evenement.stopPropagation();
        }
      };
    });
    return ajoute;
  }

  // ---------- Lire ----------
  static lire(table, cle) {
    return Stockage.#executer(table, "readonly", (t) => t.get(cle));
  }

  static lireTout(table) {
    return Stockage.#executer(table, "readonly", (t) => t.getAll());
  }

  static lireParIndex(table, index, valeur) {
    return Stockage.#executer(table, "readonly", (t) => t.index(index).getAll(valeur));
  }

  static compter(table, index, valeur) {
    return Stockage.#executer(table, "readonly", (t) => (index ? t.index(index).count(valeur) : t.count()));
  }

  // ---------- Supprimer ----------
  static supprimer(table, cle) {
    return Stockage.#executer(table, "readwrite", (t) => t.delete(cle));
  }

  // Départage (BF23) : l'ancien bulletin disparaît et le nouveau arrive ensemble, ou rien ne change.
  static remplacer(table, anciennesCles, objet) {
    return Stockage.#executer(table, "readwrite", (t) => {
      for (const cle of anciennesCles) t.delete(cle);
      t.put(objet);
    });
  }

  // Plusieurs tables dans UNE transaction : tout est effacé, ou rien.
  static effacerClesSensibles(idElection) {
    return Stockage.#transaction(["cartes", "cles"], "readwrite", (tx) => {
      tx.objectStore("cartes").delete(idElection);
      tx.objectStore("cles").delete(idElection);
    });
  }

  static oublierElection(idElection) {
    const tables = ["elections", "fiches", "bulletins", "envois", "cartes", "recus", "cles"];
    return Stockage.#transaction(tables, "readwrite", (tx) => {
      // Tables rangées directement par l'identifiant de l'élection
      tx.objectStore("elections").delete(idElection);
      for (const nom of ["fiches", "cartes", "recus", "cles"]) tx.objectStore(nom).delete(idElection);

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
    });
  }
}
