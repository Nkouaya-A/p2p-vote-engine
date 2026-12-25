// Tests du fichier de clé, de la carte organisateur (BF07, BF08) et de l'effacement (BF24).
new BancDeTest().lancer(async (banc) => {
  const election = await Securite.creerElection();
  const id = election.id;
  const cachet = await Securite.exporterPublique(election.signature.publique);
  const scellement = await Securite.exporterPublique(election.scellement.publique);
  const fiche = { id, cachet, scellement };
  const cles = { signature: election.signature.privee, scellement: election.scellement.privee };
  await Stockage.oublierElection(id);

  // 1. Carte organisateur
  const secret = CleOrganisateur.creerSecret();
  const lien = CleOrganisateur.lireLien(CleOrganisateur.lienCarte(id, secret));
  banc.verifier("Lien de la carte lu", lien?.id === id && lien.secret === secret, CleOrganisateur.lienCarte(id, "…"));
  banc.verifier("Lien mal formé refusé", CleOrganisateur.lireLien("#v=1&org=abc&k=court") === null);

  // 2. Export : le fichier ne contient aucune clé en clair
  const fichier = await CleOrganisateur.exporter(id, cles, secret, cachet);
  const enClair = await Securite.exporterPrivee(cles.signature);
  banc.verifier("Nom du fichier", fichier.nom === `evote-${id}.cle`, fichier.nom);
  banc.verifier("Aucune clé lisible dans le fichier", !fichier.texte.includes(enClair.slice(40, 80)));

  // 3. Import avec la bonne carte
  const reprises = await CleOrganisateur.importer(fichier.texte, lien, fiche);
  banc.verifier("Clé de signature non exportable", reprises.signature.extractable === false);
  banc.verifier("Clé de scellement exportable (ordre de clôture)", reprises.scellement.extractable === true);
  const sansFiche = await CleOrganisateur.importer(fichier.texte, lien);
  banc.verifier("Sans fiche (appareil neuf) : le cachet est rendu pour comparer plus tard", sansFiche.cachet === cachet);
  const avecFiche = await CleOrganisateur.exporter(id, cles, secret, cachet, fiche);
  banc.verifier("La fiche rangée dans le fichier ressort à l'import", (await CleOrganisateur.importer(avecFiche.texte, lien)).fiche?.id === id);

  // 4. Mauvaise carte, mauvais fichier
  const echec = async (fonction) => { try { await fonction(); return ""; } catch (e) { return e.message; } };
  const autreCarte = { id, secret: CleOrganisateur.creerSecret() };
  banc.verifier("Une autre carte n'ouvre pas le fichier",
    (await echec(() => CleOrganisateur.importer(fichier.texte, autreCarte, fiche))).includes("n'ouvre pas"));
  banc.verifier("Carte d'une autre élection refusée",
    (await echec(() => CleOrganisateur.importer(fichier.texte, { id: "zzzzzzzzzz", secret }, fiche))).includes("pas de la même"));
  banc.verifier("Fichier abîmé refusé",
    (await echec(() => CleOrganisateur.importer("{ pas du json", lien, fiche))).includes("pas un fichier"));
  const autreScellement = await Securite.exporterPublique((await Securite.creerElection()).scellement.publique);
  banc.verifier("Clé de scellement différente de celle de la fiche refusée",
    (await echec(() => CleOrganisateur.importer(fichier.texte, lien, { ...fiche, scellement: autreScellement }))).includes("pas celles"));

  // 5. Reconnaissance de l'organisateur
  banc.verifier("Pas encore reconnu (aucune clé rangée)", (await CleOrganisateur.estOrganisateur(fiche)) === false);
  await Stockage.ecrire("cles", { idElection: id, carteOrganisateur: { lien: "#…" } });
  await CleOrganisateur.ranger(id, reprises);
  banc.verifier("Reconnu comme organisateur", (await CleOrganisateur.estOrganisateur(fiche)) === true);
  banc.verifier("Les données de la carte sont gardées", (await Stockage.lire("cles", id))?.carteOrganisateur?.lien === "#…");
  const autre = await Securite.genererSignature();
  const ficheEtrangere = { id, cachet: await Securite.exporterPublique(autre.publique) };
  banc.verifier("Pas reconnu pour une fiche d'un autre organisateur", (await CleOrganisateur.estOrganisateur(ficheEtrangere)) === false);

  // 6. Ranger des clés exportables : la signature devient non exportable
  await CleOrganisateur.ranger(id, cles);
  banc.verifier("Signature rangée non exportable", (await Stockage.lire("cles", id)).signature.extractable === false);

  // 7. Effacement après le procès-verbal
  await Stockage.ecrire("cartes", { idElection: id, tampons: [] });
  banc.verifier("Clés effacées après le procès-verbal", (await CleOrganisateur.effacerApresProcesVerbal(id)) === true);
  banc.verifier("Plus reconnu après l'effacement", (await CleOrganisateur.estOrganisateur(fiche)) === false);

  await Stockage.oublierElection(id);
});