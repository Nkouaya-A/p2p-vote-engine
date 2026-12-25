// Tests du stockage (BF24) : tables, écriture, lecture, effacement, clés non exportables.
new BancDeTest().lancer(async (banc) => {
  const id = "teststock1";
  await Stockage.oublierElection(id);

  // 1. Ouverture : deux appels en même temps donnent la même base, avec ses 8 tables.
  const [a, b] = await Promise.all([Stockage.ouvrir(), Stockage.ouvrir()]);
  const tables = ["annulations", "bulletins", "cartes", "cles", "elections", "envois", "fiches", "recus"];
  banc.verifier("Une seule ouverture", a === b);
  banc.verifier("Les 8 tables existent", tables.every((t) => a.objectStoreNames.contains(t)), [...a.objectStoreNames].join(", "));

  // 2. Écrire, relire, remplacer
  await Stockage.ecrire("elections", { id, titre: "Test", role: "electeur", etat: "ouvert" });
  banc.verifier("Écrire puis relire", (await Stockage.lire("elections", id))?.titre === "Test");
  await Stockage.ecrire("elections", { id, titre: "Test modifié", role: "electeur", etat: "clos" });
  banc.verifier("Écrire remplace", (await Stockage.lire("elections", id))?.etat === "clos");
  banc.verifier("Lire une clé absente → undefined", (await Stockage.lire("elections", "inconnue")) === undefined);

  // 3. Un bulletin reçu deux fois n'est gardé qu'une fois
  const bulletin = { empreinte: "e1-" + id, idElection: id, bulletin: {} };
  banc.verifier("Ajouter un nouveau bulletin", (await Stockage.ajouterSiNouveau("bulletins", bulletin)) === true);
  banc.verifier("Le même bulletin est refusé sans erreur", (await Stockage.ajouterSiNouveau("bulletins", bulletin)) === false);
  await Stockage.ajouterSiNouveau("bulletins", { ...bulletin, empreinte: "e2-" + id });
  banc.verifier("Compter par élection", (await Stockage.compter("bulletins", "idElection", id)) === 2);
  banc.verifier("Lire par index", (await Stockage.lireParIndex("bulletins", "idElection", id)).length === 2);

  // 4. Une clé non exportable le reste après un passage dans IndexedDB
  const paire = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  await Stockage.ecrire("cles", { idElection: id, signature: paire.privateKey });
  const relue = (await Stockage.lire("cles", id)).signature;
  banc.verifier("Clé rangée telle quelle", relue instanceof CryptoKey && relue.extractable === false);
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, relue, new Uint8Array([1, 2, 3]));
  banc.verifier("La clé relue signe encore", signature.byteLength === 64);

  // 5. Effacements
  await Stockage.ecrire("cartes", { idElection: id, tampons: [] });
  await Stockage.effacerClesSensibles(id);
  banc.verifier("Clés sensibles effacées",
    (await Stockage.lire("cles", id)) === undefined && (await Stockage.lire("cartes", id)) === undefined);
  banc.verifier("Le reste est gardé", (await Stockage.lire("elections", id)) !== undefined);
  await Stockage.oublierElection(id);
  banc.verifier("Élection oubliée entièrement",
    (await Stockage.lire("elections", id)) === undefined && (await Stockage.compter("bulletins", "idElection", id)) === 0);

  // 6. Une table qui n'existe pas donne une erreur claire
  let erreur = "";
  try { await Stockage.lire("inexistante", 1); } catch (e) { erreur = e.name; }
  banc.verifier("Table inconnue refusée", erreur === "NotFoundError", erreur);
});
