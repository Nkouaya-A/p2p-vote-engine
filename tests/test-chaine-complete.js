// Test de bout en bout : sécurité (Arold) + stockage, empreintes, comptage, reçu et clés (Adriana).
new BancDeTest().lancer(async (banc) => {
  // ---------- 1. L'organisateur crée l'élection ----------
  const election = await Securite.creerElection();
  const id = election.id;
  const cachet = await Securite.exporterPublique(election.signature.publique);
  const tampons = [];
  for (let i = 0; i < 12; i++) tampons.push(await Securite.genererSignature());
  const tamponsPublics = await Promise.all(tampons.map((t) => Securite.exporterPublique(t.publique)));

  const fiche = await Securite.signerFiche({
    v: 1, id, titre: "Délégué de classe", question: "Qui élisez-vous ?",
    type: "unique", regle: {}, choix: ["Amina", "Paul", "Brice"],
    fin: Date.now() + 3600000, rang: 1,
    scellement: await Securite.exporterPublique(election.scellement.publique),
    cachet, tampons: tamponsPublics,
  }, election.signature.privee);
  const lienVote = { e: id, o: await Securite.empreinteCle(cachet) };
  banc.verifier("Fiche signée et vérifiée", await Securite.verifierFiche(fiche, lienVote));

  // ---------- 2. Fichier de clé, puis reprise sur un autre appareil ----------
  const secret = CleOrganisateur.creerSecret();
  const fichier = await CleOrganisateur.exporter(id, { signature: election.signature.privee, scellement: election.scellement.privee }, secret, cachet);
  await Stockage.oublierElection(id);
  const cles = await CleOrganisateur.importer(fichier.texte, CleOrganisateur.lireLien(CleOrganisateur.lienCarte(id, secret)), fiche);
  await CleOrganisateur.ranger(id, cles);
  banc.verifier("Organisateur reconnu sur le nouvel appareil", await CleOrganisateur.estOrganisateur(fiche));

  // ---------- 3. Le vote : 11 électeurs sur 12 ----------
  const choix = [[1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 0, 1], [0, 0, 1], [0, 0, 0]];
  const etat = async () => ({
    tamponsUtilises: (await Stockage.lireParIndex("bulletins", "idElection", id)).map((l) => l.bulletin.tampon),
    tamponsAnnules: [],
    clos: false,
  });
  const recevoir = async (bulletin) => {
    const controle = await Securite.controler(bulletin, fiche, await etat());
    if (controle.valide) {
      await Stockage.ajouterSiNouveau("bulletins", { empreinte: Empreinte.calculer(bulletin), idElection: id, bulletin, recuLe: Date.now() });
    }
    return controle;
  };
  const tamponDe = (i) => ({ publique: tamponsPublics[i], privee: tampons[i].privee });

  // L'électeur n° 1 garde son reçu ; il est « en attente » tant que son bulletin n'est pas arrivé.
  const premier = await Securite.scellerBulletin(choix[0], fiche, tamponDe(0));
  const recu = await Recu.creer(id, premier);
  banc.verifier("Reçu en attente avant l'arrivée du bulletin", (await VerificationRecu.etat(id)).etat === "en-attente", recu.code);

  let acceptes = (await recevoir(premier)).valide ? 1 : 0;
  for (let i = 1; i < choix.length; i++) {
    if ((await recevoir(await Securite.scellerBulletin(choix[i], fiche, tamponDe(i)))).valide) acceptes++;
  }
  banc.verifier("11 bulletins acceptés", acceptes === 11, `${acceptes}`);
  banc.verifier("« ✓ Votre vote a été compté »", (await VerificationRecu.etat(id)).etat === "compte");

  const double = await recevoir(await Securite.scellerBulletin([0, 1, 0], fiche, tamponDe(0)));
  banc.verifier("Double vote rejeté", !double.valide && double.raison === "deja-vote", double.raison);
  banc.verifier("Toujours 11 bulletins dans le registre", (await Stockage.compter("bulletins", "idElection", id)) === 11);

  // ---------- 4. Clôture, ouverture des bulletins et comptage ----------
  const ordre = await Securite.signerCloture(id, cles.signature, await Securite.exporterPrivee(cles.scellement));
  banc.verifier("Ordre de clôture valide", await Securite.verifierCloture(ordre, fiche));
  const lignes = await Stockage.lireParIndex("bulletins", "idElection", id);
  const votes = await Securite.ouvrirBulletins(lignes.map((l) => l.bulletin), ordre, fiche);
  const r = Comptage.depouiller(fiche, votes, 12);
  banc.verifier("Participation : 11 votants sur 12, 1 abstention", r.votants === 11 && r.abstentions === 1 && r.participation === 91.7, `${r.participation} %`);
  banc.verifier("1 blanc, 10 suffrages exprimés", r.blancs === 1 && r.nuls === 0 && r.exprimes === 10);
  banc.verifier("Amina 5 voix (50 % des exprimés), Paul 3, Brice 2",
    r.options.map((o) => `${o.nom} ${o.voix}`).join(", ") === "Amina 5, Paul 3, Brice 2" && r.options[0].pctExprimes === 50,
    r.options.map((o) => `${o.nom} ${o.voix}`).join(", "));
  banc.verifier("Gagnante : Amina", r.gagnant === "Amina");

  // ---------- 4 bis. Dépouillement automatique dès que l'ordre de clôture est rangé (BF29) ----------
  await Stockage.ecrire("fiches", { idElection: id, fiche, recueLe: Date.now() });
  await Stockage.ecrire("elections", { id, titre: fiche.titre, role: "electeur", etat: "clos", creeLe: Date.now(), ordreCloture: ordre });
  banc.verifier("Dépouillement lancé par la page dès la clôture", await Depouillement.siNecessaire(id));
  const apres = await Stockage.lire("elections", id);
  banc.verifier("Résultat rangé : dépouillé, Amina en tête, 11 bulletins ouverts",
    apres.etat === "depouille" && apres.resultat.gagnant === "Amina" && apres.votesOuverts.length === 11, apres.etat);
  banc.verifier("Pas de second dépouillement si rien n'a changé", (await Depouillement.siNecessaire(id)) === false);
  // Un bulletin déposé avant la clôture arrive en retard (comparaison des registres) : on recompte, sans rejouer.
  const retard = await Securite.scellerBulletin([0, 1, 0], fiche, tamponDe(11));
  await Stockage.ajouterSiNouveau("bulletins", { empreinte: Empreinte.calculer(retard), idElection: id, bulletin: retard, recuLe: Date.now() });
  banc.verifier("Recompte après un bulletin en retard", await Depouillement.siNecessaire(id));
  const recompte = await Stockage.lire("elections", id);
  banc.verifier("12 votants, Paul 4 voix, heure du dépouillement inchangée",
    recompte.resultat.votants === 12 && recompte.resultat.options.find((o) => o.nom === "Paul").voix === 4 && recompte.depouilleLe === apres.depouilleLe);
  await Stockage.supprimer("bulletins", Empreinte.calculer(retard));

  // ---------- 5. Contrôle public et effacement ----------
  const empreintes = lignes.map((l) => l.empreinte);
  banc.verifier("Le code du reçu est dans la liste publiée", VerificationRecu.codeDansRegistre(recu.code, empreintes));
  banc.verifier("Empreinte du registre (64 caractères)", Empreinte.duRegistre(empreintes).length === 64, Empreinte.duRegistre(empreintes).slice(0, 16) + "…");
  banc.verifier("Clés effacées après le procès-verbal", await CleOrganisateur.effacerApresProcesVerbal(id));
  banc.verifier("Les bulletins restent consultables", (await Stockage.compter("bulletins", "idElection", id)) === 11);

  await Stockage.oublierElection(id);
});
