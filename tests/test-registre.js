// Tests du registre : ce que le réseau (Titi) et les contrôles (Arold) demandent au stockage.
new BancDeTest().lancer(async (banc) => {
  // Une petite élection de 3 électeurs
  const election = await Securite.creerElection();
  const id = election.id;
  const cachet = await Securite.exporterPublique(election.signature.publique);
  const tampons = [await Securite.genererSignature(), await Securite.genererSignature(), await Securite.genererSignature()];
  const publics = await Promise.all(tampons.map((t) => Securite.exporterPublique(t.publique)));
  const fiche = await Securite.signerFiche({
    v: 1, id, titre: "Test", question: "?", type: "unique", regle: {}, choix: ["A", "B"],
    fin: Date.now() + 3600000, rang: 1,
    scellement: await Securite.exporterPublique(election.scellement.publique), cachet, tampons: publics,
  }, election.signature.privee);
  const tampon = (i) => ({ publique: publics[i], privee: tampons[i].privee });
  const sceller = (votes, i) => Securite.scellerBulletin(votes, fiche, tampon(i));
  await Stockage.oublierElection(id);
  await Stockage.ecrire("elections", { id, titre: "Test", role: "electeur", etat: "ouvert", creeLe: Date.now() });

  // 1. Fiche : rangée sans être modifiée, sa signature reste valide
  await Registre.ecrireFiche(fiche);
  const relue = await Registre.lireFiche(id);
  banc.verifier("Fiche relue intacte et toujours valide",
    await Securite.verifierFiche(relue, { e: id, o: await Securite.empreinteCle(cachet) }));

  // 2. Bulletins : un bulletin reçu deux fois n'est gardé qu'une fois
  const b1 = await sceller([1, 0], 0);
  const premier = await Registre.ajouterBulletin(id, b1);
  const encore = await Registre.ajouterBulletin(id, b1);
  banc.verifier("Bulletin ajouté une seule fois", premier.ajoute && !encore.ajoute && premier.empreinte === encore.empreinte);
  await Registre.ajouterBulletin(id, await sceller([0, 1], 1));
  banc.verifier("Compter les bulletins", (await Registre.compterBulletins(id)) === 2);
  banc.verifier("Lire les bulletins (contrat 7)", (await Registre.lireBulletins(id)).every((b) => b.v === 1 && b.election === id));

  // 3. Inventaire et rattrapage
  const empreintes = await Registre.listerEmpreintes(id);
  const manquants = await Registre.bulletinsManquants(id, [premier.empreinte]);
  banc.verifier("Inventaire : 2 empreintes", empreintes.length === 2);
  banc.verifier("Rattrapage : seulement le bulletin que l'autre n'a pas", manquants.length === 1 && manquants[0].tampon === publics[1]);
  const registre = await Registre.empreinte(id);
  banc.verifier("Empreinte du registre", registre.nombre === 2 && registre.empreinte === Empreinte.duRegistre(empreintes));

  // 4. État pour les 5 contrôles d'Arold
  const nouveau = await sceller([1, 0], 2);
  banc.verifier("Bulletin d'une carte neuve : valide", (await Securite.controler(nouveau, fiche, await Registre.etatPourControle(id))).valide);
  const deuxieme = await Securite.controler(await sceller([0, 1], 0), fiche, await Registre.etatPourControle(id));
  banc.verifier("Carte déjà utilisée : deja-vote", deuxieme.raison === "deja-vote");
  await Registre.ecrireAnnulation({ v: 1, election: id, carte: "TESTANNU", tampons: [publics[2]], signature: "-" });
  banc.verifier("Carte annulée : annulee", (await Securite.controler(nouveau, fiche, await Registre.etatPourControle(id))).raison === "annulee");
  await Stockage.supprimer("annulations", "TESTANNU");
  await Registre.changerEtat(id, "clos");
  banc.verifier("Après la clôture : clos", (await Securite.controler(nouveau, fiche, await Registre.etatPourControle(id))).raison === "clos");
  await Registre.changerEtat(id, "ouvert");

  // 5. Départage (BF23) : quel que soit l'ordre d'arrivée, le même bulletin est gardé
  const x = await sceller([1, 0], 2);
  const y = await sceller([0, 1], 2);
  const plusPetite = [Empreinte.calculer(x), Empreinte.calculer(y)].sort()[0];
  await Registre.departager(id, x);
  await Registre.departager(id, y);
  const ordre1 = (await Registre.listerEmpreintes(id)).includes(plusPetite);
  for (const e of [Empreinte.calculer(x), Empreinte.calculer(y)]) await Stockage.supprimer("bulletins", e);
  await Registre.departager(id, y);
  await Registre.departager(id, x);
  const ordre2 = (await Registre.listerEmpreintes(id)).includes(plusPetite);
  banc.verifier("Départage identique dans les deux ordres", ordre1 && ordre2 && (await Registre.compterBulletins(id)) === 3);

  // Relecture, point 3 : deux départages lancés en même temps ne gardent qu'un bulletin.
  for (const e of [Empreinte.calculer(x), Empreinte.calculer(y)]) await Stockage.supprimer("bulletins", e);
  await Promise.all([Registre.departager(id, x), Registre.departager(id, y)]);
  const gardes = (await Registre.lireBulletins(id)).filter((b) => b.tampon === x.tampon).map((b) => Empreinte.calculer(b));
  banc.verifier("Départages simultanés : un seul bulletin gardé", gardes.length === 1 && gardes[0] === plusPetite, `${gardes.length} gardé(s)`);

  // 6. Envois différés (hors connexion)
  const attente = await Registre.mettreEnAttente(id, b1);
  banc.verifier("Bulletin mis en attente", (await Registre.lireEnvois(id)).length === 1);
  await Registre.retirerEnvoi(attente);
  banc.verifier("Envoi retiré à l'arrivée de l'accusé", (await Registre.lireEnvois(id)).length === 0);

  // 7. État inconnu refusé
  let refuse = false;
  try { await Registre.changerEtat(id, "ferme"); } catch { refuse = true; }
  banc.verifier("État inconnu refusé", refuse);

  await Stockage.oublierElection(id);
});
