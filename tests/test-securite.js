// Tests de la sécurité et des cartes (BF03, BF05, BF06, BF13, BF14, BF17, BF22, BF23, BF28, BF35, BF36).
new BancDeTest().lancer(async (banc) => {
  const sans = ({ signature, ...reste }) => reste;
  const base = "https://x.github.io/p2p/";
  const bde = await Securite.creerElection();
  const cachet = await Securite.exporterPublique(bde.signature.publique);
  const o = await Securite.empreinteCle(cachet);
  const cartes = await Cartes.creerCartes(5);
  const fiche = await Securite.signerFiche(
    {
      v: 1,
      id: bde.id,
      titre: "BDE",
      question: "Q",
      type: "unique",
      regle: {},
      choix: ["A", "B", "C"],
      fin: 0,
      rang: 1,
      scellement: await Securite.exporterPublique(bde.scellement.publique),
      cachet,
      tampons: Cartes.tamponsPublics(cartes, 1),
    },
    bde.signature.privee
  );
  banc.verifier(
    "5 cartes, codes de secours tous différents",
    new Set(cartes.map((c) => c.code)).size === 5
  );
  const lien = Cartes.lireLien(Cartes.construireLien(base, bde.id, o, cartes[0]));
  banc.verifier(
    "Lien de la carte relu",
    lien?.e === bde.id && lien.o === o && lien.s === cartes[0].code
  );
  banc.verifier("Lien mal formé refusé", Cartes.lireLien("#v=1&e=abc&o=court") === null);
  location.hash = Cartes.construireLien(base, bde.id, o, cartes[0]).split("#")[1];
  const depuisAdresse = Cartes.lireLien();
  Cartes.effacerAdresse();
  banc.verifier(
    "Lien lu dans l'adresse puis effacé",
    depuisAdresse?.e === bde.id && location.hash === ""
  );
  banc.verifier("Fiche rang 1 valide", await Securite.verifierFiche(fiche, lien));
  banc.verifier(
    "Fiche rang 2 sans rattachement rejetée",
    !(await Securite.verifierFiche(
      await Securite.signerFiche({ ...fiche, rang: 2 }, bde.signature.privee),
      lien
    ))
  );
  const tampons = await Cartes.importerTampons(lien.c);
  banc.verifier(
    "Clé publique retrouvée depuis le tampon",
    tampons.every((t, i) => t.publique === cartes[0].tampons[i].publique)
  );
  banc.verifier(
    "Tampon importé non exportable",
    await crypto.subtle.exportKey("pkcs8", tampons[0].privee).then(
      () => false,
      () => true
    )
  );
  const multiple = { ...fiche, type: "multiple", regle: { max: 2 } };
  const pondere = { ...fiche, type: "pondere", regle: { points: 10 } };
  banc.verifier(
    "voteValide : unique",
    Securite.voteValide([0, 1, 0], fiche) &&
      Securite.voteValide([0, 0, 0], fiche) &&
      !Securite.voteValide([1, 1, 0], fiche) &&
      !Securite.voteValide([2, 0, 0], fiche) &&
      !Securite.voteValide([1, 0], fiche)
  );
  banc.verifier(
    "voteValide : multiple",
    Securite.voteValide([1, 1, 0], multiple) && !Securite.voteValide([1, 1, 1], multiple)
  );
  banc.verifier(
    "voteValide : pondéré",
    Securite.voteValide([5, 3, 2], pondere) &&
      !Securite.voteValide([5, 3, 3], pondere) &&
      !Securite.voteValide([1.5, 0, 0], pondere) &&
      !Securite.voteValide([-1, 0, 0], pondere)
  );
  let refuse = false;
  try {
    await Securite.scellerBulletin([1, 1, 0], fiche, tampons[0]);
  } catch {
    refuse = true;
  }
  banc.verifier("scellerBulletin refuse un vote non conforme", refuse);
  const b1 = await Securite.scellerBulletin([0, 1, 0], fiche, tampons[0]);
  banc.verifier(
    "Bulletin : scellé 342 caractères, signature 86",
    b1.scelle.length === 342 && b1.signature.length === 86
  );
  const b1bis = await Securite.scellerBulletin([0, 1, 0], fiche, tampons[0]);
  banc.verifier("Deux votes identiques, scellés différents", b1.scelle !== b1bis.scelle);
  const etat = { tamponsUtilises: [], tamponsAnnules: [], clos: false };
  banc.verifier("Contrôle : bulletin valide", (await Securite.controler(b1, fiche, etat)).valide);
  banc.verifier(
    "Contrôle : autre élection",
    (await Securite.controler({ ...b1, election: "zzzzzzzzzz" }, fiche, etat)).raison === "election"
  );
  banc.verifier(
    "Contrôle : tampon hors fiche",
    (await Securite.controler({ ...b1, tampon: cartes[1].tampons[1].publique }, fiche, etat))
      .raison === "tampon"
  );
  banc.verifier(
    "Contrôle : signature fausse",
    (await Securite.controler({ ...b1, signature: b1bis.signature }, fiche, etat)).raison ===
      "tampon"
  );
  banc.verifier(
    "Contrôle : scellé remplacé",
    (await Securite.controler({ ...b1, scelle: b1bis.scelle }, fiche, etat)).raison === "tampon"
  );
  const t2 = await Cartes.importerTampons(cartes[1].tampons.map((t) => t.privee));
  const court = { v: 1, election: fiche.id, tampon: t2[0].publique, scelle: "abc" };
  const bCourt = { ...court, signature: await Securite.signer(t2[0].privee, court) };
  banc.verifier(
    "Contrôle : scellé non conforme",
    (await Securite.controler(bCourt, fiche, etat)).raison === "scelle"
  );
  banc.verifier(
    "Contrôle : après clôture",
    (await Securite.controler(b1, fiche, { ...etat, clos: true })).raison === "clos"
  );
  banc.verifier(
    "Contrôle : double vote",
    (await Securite.controler(b1bis, fiche, { ...etat, tamponsUtilises: [b1.tampon] })).raison ===
      "deja-vote"
  );
  banc.verifier(
    "Contrôle : objet vide",
    (await Securite.controler({}, fiche, etat)).raison === "election"
  );
  banc.verifier(
    "Départage : la plus petite empreinte",
    Securite.departager("b7", "a9") === "a9" && Securite.departager("a9", "b7") === "a9"
  );
  const saisi = " " + cartes[2].code.slice(0, 4).toLowerCase() + "-" + cartes[2].code.slice(4);
  const ann = await Cartes.annuler(cartes, saisi, bde.id, bde.signature.privee);
  banc.verifier(
    "Annulation depuis le code saisi (minuscules, tiret)",
    ann && ann.carte === cartes[2].code && ann.tampons.length === 3
  );
  banc.verifier(
    "Annulation code inconnu = null",
    (await Cartes.annuler(cartes, "ZZZZZZZZ", bde.id, bde.signature.privee)) === null
  );
  banc.verifier("Annulation vérifiée", await Cartes.verifierAnnulation(ann, fiche));
  banc.verifier(
    "Annulation modifiée rejetée",
    !(await Cartes.verifierAnnulation(
      { ...ann, tampons: cartes[3].tampons.map((t) => t.publique) },
      fiche
    ))
  );
  const autre = await Securite.creerElection();
  banc.verifier(
    "Annulation d'un autre organisateur rejetée",
    !(await Cartes.verifierAnnulation(
      await Cartes.annuler(cartes, cartes[2].code, bde.id, autre.signature.privee),
      fiche
    ))
  );
  const t3 = await Cartes.importerTampons(cartes[2].tampons.map((t) => t.privee));
  const b3 = await Securite.scellerBulletin([1, 0, 0], fiche, t3[0]);
  banc.verifier(
    "Contrôle : carte annulée",
    (await Securite.controler(b3, fiche, { ...etat, tamponsAnnules: ann.tampons })).raison ===
      "annulee"
  );
  banc.verifier(
    "Code de rattachement XXXX-XXXX",
    /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(Cartes.codeRattachement())
  );
  const bds = await Securite.creerElection();
  const cachetBds = await Securite.exporterPublique(bds.signature.publique);
  const accord = await Cartes.accorderRattachement(
    fiche,
    cartes,
    { election: bds.id, cachet: cachetBds },
    bde.signature.privee,
    []
  );
  const accord3 = await Cartes.accorderRattachement(
    fiche,
    cartes,
    { election: "x", cachet: "y" },
    bde.signature.privee,
    [2]
  );
  const aucun = await Cartes.accorderRattachement(fiche, cartes, {}, bde.signature.privee, [2, 3]);
  banc.verifier(
    "Rattachement : rang 2, puis 3, puis plus rien",
    accord.rang === 2 && accord3.rang === 3 && aucun === null
  );
  banc.verifier(
    "Rattachement : tampons du rang 2",
    JSON.stringify(accord.tampons) === JSON.stringify(Cartes.tamponsPublics(cartes, 2))
  );
  const ficheBds = await Securite.signerFiche(
    {
      v: 1,
      id: bds.id,
      titre: "BDS",
      question: "Q",
      type: "multiple",
      regle: { max: 2 },
      choix: ["X", "Y", "Z"],
      fin: 0,
      rang: accord.rang,
      scellement: await Securite.exporterPublique(bds.scellement.publique),
      cachet: cachetBds,
      tampons: accord.tampons,
      rattachement: accord.rattachement,
    },
    bds.signature.privee
  );
  banc.verifier(
    "Fiche rattachée valide avec le lien de la carte BDE",
    await Securite.verifierFiche(ficheBds, lien)
  );
  banc.verifier(
    "Fiche rattachée : rang changé rejeté",
    !(await Securite.verifierFiche(
      await Securite.signerFiche({ ...ficheBds, rang: 3 }, bds.signature.privee),
      lien
    ))
  );
  const intrus = await Securite.creerElection();
  const cachetIntrus = await Securite.exporterPublique(intrus.signature.publique);
  banc.verifier(
    "Fiche rattachée : autre organisateur rejeté",
    !(await Securite.verifierFiche(
      await Securite.signerFiche({ ...ficheBds, cachet: cachetIntrus }, intrus.signature.privee),
      lien
    ))
  );
  const faux = sans(accord.rattachement);
  const fauxSigne = { ...faux, signature: await Securite.signer(intrus.signature.privee, faux) };
  banc.verifier(
    "Fiche rattachée : rattachement signé par un intrus rejeté",
    !(await Securite.verifierFiche(
      await Securite.signerFiche({ ...ficheBds, rattachement: fauxSigne }, bds.signature.privee),
      lien
    ))
  );
  const bBds = await Securite.scellerBulletin([1, 0, 1], ficheBds, tampons[1]);
  banc.verifier(
    "Vote BDS avec le tampon 2 de la même carte : valide",
    (await Securite.controler(bBds, ficheBds, etat)).valide
  );
  const avecTampon1 = await Securite.scellerBulletin([1, 0, 0], ficheBds, tampons[0]);
  banc.verifier(
    "Tampon 1 refusé dans l'élection BDS",
    (await Securite.controler(avecTampon1, ficheBds, etat)).raison === "tampon"
  );
  banc.verifier(
    "Bulletin BDE refusé dans BDS",
    (await Securite.controler(b1, ficheBds, etat)).raison === "election"
  );
  banc.verifier("Annulation BDE valable dans BDS", await Cartes.verifierAnnulation(ann, ficheBds));
  const ouverture = await Securite.exporterPrivee(bde.scellement.privee);
  const ordre = await Securite.signerCloture(bde.id, bde.signature.privee, ouverture);
  banc.verifier("Ordre de clôture valide", await Securite.verifierCloture(ordre, fiche));
  banc.verifier(
    "Ordre signé par un autre rejeté",
    !(await Securite.verifierCloture(
      await Securite.signerCloture(bde.id, autre.signature.privee, ouverture),
      fiche
    ))
  );
  const mauvaise = await Securite.exporterPrivee(autre.scellement.privee);
  banc.verifier(
    "Ordre avec une mauvaise clé d'ouverture rejeté",
    !(await Securite.verifierCloture(
      await Securite.signerCloture(bde.id, bde.signature.privee, mauvaise),
      fiche
    ))
  );
  banc.verifier(
    "Ordre d'une autre élection rejeté",
    !(await Securite.verifierCloture(ordre, ficheBds))
  );
  const cle = await Securite.importerScellement(fiche.scellement);
  const nul = { scelle: await Securite.sceller(cle, JSON.stringify({ v: [1, 1, 1], n: "x" })) };
  const casse = { scelle: await Securite.sceller(cle, "pas du json") };
  const votes = await Securite.ouvrirBulletins([b1, b3, nul, casse], ordre, fiche);
  banc.verifier(
    "Ouverture : votes lus, nuls = null",
    JSON.stringify(votes) === JSON.stringify([[0, 1, 0], [1, 0, 0], null, null])
  );
  const grand = {
    ...pondere,
    choix: Array.from({ length: 50 }, (_, i) => "C" + i),
    regle: { points: 100 },
  };
  const bGrand = await Securite.scellerBulletin(
    Array.from({ length: 50 }, () => 1),
    grand,
    tampons[0]
  );
  banc.verifier("50 choix tiennent dans le scellé", bGrand.scelle.length === 342);
});
