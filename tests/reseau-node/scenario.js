const { creerAppareil, verifier, jusqua, attendre, bilan } = require("./harness.js");

const compter = (app, id) => app.Registre.compterBulletins(id);

(async () => {
  // ---------- Mise en place : l'organisateur crée l'élection ----------
  const org = creerAppareil("org");
  const election = await org.Securite.creerElection();
  const id = election.id;
  const cachet = await org.Securite.exporterPublique(election.signature.publique);
  const cartes = await org.Cartes.creerCartes(10);
  const fiche = await org.Securite.signerFiche(
    {
      v: 1, id, titre: "Test réseau", question: "Qui ?", type: "unique", regle: {}, choix: ["A", "B", "C"],
      fin: Date.now() + 3600000, rang: 1,
      scellement: await org.Securite.exporterPublique(election.scellement.publique),
      cachet, tampons: org.Cartes.tamponsPublics(cartes, 1),
    },
    election.signature.privee
  );
  const lien = { e: id, o: await org.Securite.empreinteCle(cachet) };
  await org.Registre.ecrireFiche(fiche);
  await org.Stockage.ecrire("elections", { id, titre: "Test réseau", role: "organisateur", etat: "ouvert", creeLe: Date.now() });
  await org.Reseau.rejoindre(id, "organisateur");

  const electeur = async (nom, role = "electeur") => {
    const app = creerAppareil(nom);
    app.Reseau.definirLien(lien);
    app.alertes = [];
    app.Reseau.surMessage("ALERTE", (c) => app.alertes.push(c));
    await app.Reseau.rejoindre(id, role);
    return app;
  };
  const voter = async (app, i, choix = [1, 0, 0]) => {
    const t = (await app.Cartes.importerTampons(cartes[i].tampons.map((x) => x.privee)))[0];
    const bulletin = await app.Securite.scellerBulletin(choix, fiche, { publique: cartes[i].tampons[0].publique, privee: t.privee });
    return app.Reseau.envoyerBulletin(bulletin);
  };

  // ---------- S1 : arrivée, fiche, maillage ----------
  const [A, B, C] = [await electeur("A"), await electeur("B"), await electeur("C")];
  verifier("S1 : tous reçoivent la fiche", await jusqua("fiche", async () => (await Promise.all([A, B, C].map((a) => a.Registre.lireFiche(id)))).every(Boolean)));
  verifier("S1 : maillage (chacun a des témoins)", [A, B, C].every((a) => a.Reseau.nombreTemoins() >= 1), [A, B, C].map((a) => a.Reseau.nombreTemoins()).join(","));

  // ---------- S2 : diffusion d'un bulletin ----------
  const r1 = await voter(A, 0);
  verifier("S2 : ACCUSE reçu (atteint)", r1.atteint === true);
  verifier("S2 : le bulletin arrive partout", await jusqua("b1", async () => (await Promise.all([org, B, C].map((a) => compter(a, id)))).every((n) => n === 1)));
  const dbl = await voter(B, 0, [0, 1, 0]); // même carte : double vote
  await attendre(300);
  verifier("S2 : double vote refusé (toujours 1 bulletin partout)", (await Promise.all([org, A, B, C].map((a) => compter(a, id)))).every((n) => n === 1), JSON.stringify(dbl));

  // ---------- S3 : rattrapage d'un appareil qui revient ----------
  C.Reseau.quitter();
  await attendre(100);
  await voter(A, 1);
  await voter(B, 2, [0, 0, 1]);
  verifier("S3 : C absent, les autres ont 3 bulletins", await jusqua("3", async () => (await Promise.all([org, A, B].map((a) => compter(a, id)))).every((n) => n === 3)));
  await C.Reseau.rejoindre(id, "electeur");
  verifier("S3 : C rattrape ses 2 bulletins manquants", await jusqua("rattrapage", async () => (await compter(C, id)) === 3));

  // ---------- S3 bis : envoi différé (hors connexion) ----------
  const solo = await electeur("Solo");
  await jusqua("fiche solo", async () => !!(await solo.Registre.lireFiche(id)));
  solo.Reseau.quitter();
  const hors = await voter(solo, 3);
  verifier("S3 bis : hors connexion → atteint = false et rangé en attente", hors.atteint === false && (await solo.Registre.lireEnvois(id)).length === 1);
  await solo.Reseau.rejoindre(id, "electeur");
  verifier("S3 bis : au retour du réseau, le vote part et la file se vide", (await jusqua("envoi", async () => (await compter(org, id)) === 4)) && (await jusqua("vide", async () => (await solo.Registre.lireEnvois(id)).length === 0)));

  // ---------- S4 : annulation d'une carte ----------
  const annulation = await org.Cartes.annuler(cartes, cartes[7].code, id, election.signature.privee);
  await org.Reseau.annulerCarte(annulation);
  verifier("S4 : l'annulation arrive chez les électeurs", await jusqua("annul", async () => (await Promise.all([A, B, C].map((a) => a.Stockage.lire("annulations", cartes[7].code)))).every(Boolean)));
  await voter(B, 7);
  await attendre(300);
  verifier("S4 : un bulletin de carte annulée est refusé partout", (await Promise.all([org, A, C].map((a) => compter(a, id)))).every((n) => n === 4));
  // annulation signée par un faux organisateur
  const intrus = await org.Securite.genererSignature();
  const fausse = await org.Cartes.annuler(cartes, cartes[6].code, id, intrus.privee);
  const { signature: sigFausse, ...corpsFaux } = fausse;
  org.Reseau.diffuser("ANNULATION", { carte: corpsFaux, signature: sigFausse });
  await attendre(400);
  verifier("S4 : annulation mal signée ignorée", !(await A.Stockage.lire("annulations", cartes[6].code)));
  // un arrivant tardif reçoit les annulations
  const tard = await electeur("Tard");
  verifier("S4 : un arrivant reçoit les annulations existantes", await jusqua("annul tard", async () => !!(await tard.Stockage.lire("annulations", cartes[7].code))));

  // ---------- S5 : rattachements ----------
  org.Reseau.annoncerRattachements([{ id: "abcde12345", tampon: "TAMPON" }]);
  verifier("S5 : les électeurs apprennent le rattachement", await jusqua("ratt", async () => [A, B, C].every((a) => a.Reseau.rattachementsConnus().length === 1)));
  let refus = false;
  try { A.Reseau.annoncerRattachements([{ id: "zzzzzzzzzz", tampon: "x" }]); } catch { refus = true; }
  verifier("S5 : un électeur ne peut pas annoncer de rattachement", refus);

  // ---------- S6 : spectateur ----------
  const spec = await electeur("Spec", "spectateur");
  let bloque = false;
  try { await voter(spec, 5); } catch { bloque = true; }
  let bloque2 = false;
  try { spec.Reseau.diffuser("BULLETIN", {}); } catch { bloque2 = true; }
  verifier("S6 : un spectateur ne peut pas envoyer de bulletin", bloque && bloque2);
  verifier("S6 : mais il garde une copie du registre", await jusqua("spec", async () => (await compter(spec, id)) === 4));

  // ---------- S7 : clôture ----------
  const ordre = await org.Securite.signerCloture(id, election.signature.privee, await org.Securite.exporterPrivee(election.scellement.privee));
  let refuse = false;
  try { await A.Reseau.cloturer(ordre); } catch { refuse = true; }
  verifier("S7 : un électeur ne peut pas clôturer", refuse);
  const tous = [org, A, B, C, solo, tard, spec];
  await org.Reseau.cloturer(ordre);
  const clos = async (a) => (await a.Stockage.lire("elections", id))?.etat === "clos";
  verifier("S7 : la clôture arrive partout", await jusqua("clos", async () => (await Promise.all(tous.map(clos))).every(Boolean)));
  verifier("S7 : l'ordre signé est gardé (pour le dépouillement)", (await Promise.all(tous.map((a) => a.Stockage.lire("elections", id)))).every((l) => l.ordreCloture && l.ordreCloture.signature === ordre.signature));
  await voter(A, 8);
  verifier("S7 : un bulletin après la clôture est refusé partout", (await Promise.all(tous.map((a) => compter(a, id)))).every((n) => n === 4));
  // faux ordre de clôture (autre clé) : ignoré
  const x = creerAppareil("x");
  const fauxOrdre = await x.Securite.signerCloture(id, intrus.privee, ordre.ouverture);
  verifier("S7 : un ordre signé par un autre est invalide", (await org.Securite.verifierCloture(fauxOrdre, fiche)) === false);

  // ---------- S8 : un retardataire arrive après la clôture ----------
  const D = await electeur("D");
  verifier("S8 : D reçoit fiche + clôture + bulletins manquants après la clôture", await jusqua("D", async () => (await clos(D)) && (await compter(D, id)) === 4, 12000));
  const empreintes = await Promise.all([org, A, B, C, D].map((a) => a.Registre.empreinte(id)));
  verifier("S8 : tous les registres ont la même empreinte", new Set(empreintes.map((e) => e.empreinte)).size === 1, empreintes.map((e) => e.nombre).join(","));

  // ---------- S8 bis : dépouillement sur chaque appareil, à partir de l'ordre de clôture (BF29) ----------
  for (const a of [A, D, spec]) await a.Depouillement.siNecessaire(id);
  const resultats = await Promise.all([A, D, spec].map((a) => a.Stockage.lire("elections", id)));
  verifier("S8 bis : électeur, retardataire et spectateur dépouillent seuls après la clôture",
    resultats.every((l) => l.etat === "depouille" && l.resultat && l.resultat.votants === 4));
  verifier("S8 bis : le même résultat partout", new Set(resultats.map((l) => JSON.stringify(l.resultat))).size === 1);

  // ---------- S9 : un appareil incohérent est écarté ----------
  const E = await electeur("E");
  await jusqua("E", async () => (await clos(E)) && (await compter(E, id)) === 4, 12000);
  await E.Registre.ajouterBulletin(id, { v: 1, election: id, tampon: "faux", scelle: "x".repeat(342), signature: "y" });
  const alertes = () => [org, A, B, C, D, solo, tard, spec].flatMap((a) => a.alertes || []);
  // l'écart est testé à la prochaine série d'empreintes : on relance la vérification en rejoignant la clôture
  const ok = await jusqua("alerte", async () => alertes().length > 0, 30000);
  verifier("S9 : une ALERTE signale l'appareil incohérent", ok, JSON.stringify(alertes()[0] || {}));
  const sains = [org, A, B, C, D];
  const emp2 = await Promise.all(sains.map((a) => a.Registre.empreinte(id)));
  verifier("S9 : les appareils sains restent identiques entre eux", new Set(emp2.map((e) => e.empreinte)).size === 1);

  // ---------- S10 : appairage ----------
  const P1 = creerAppareil("P1"), P2 = creerAppareil("P2");
  const ev1 = [], ev2 = [];
  P1.Reseau.surAppairage((e) => ev1.push(e));
  P2.Reseau.surAppairage((e) => ev2.push(e));
  const code = await P1.Reseau.ouvrirAppairage(async () => ({ secret: "cle-de-test" }));
  verifier("S10 : un code de 6 caractères", /^[A-Z2-9]{6}$/.test(code), code);
  let mauvais = false;
  try { await P2.Reseau.rejoindreAppairage("ZZZZZZ"); } catch { mauvais = true; }
  verifier("S10 : un code inconnu est refusé", mauvais);
  await P2.Reseau.rejoindreAppairage(code);
  verifier("S10 : les deux écrans affichent le même symbole", await jusqua("sym", async () => ev1.some((e) => e.symbole) && ev2.some((e) => e.symbole)) && ev1.find((e) => e.symbole).symbole === ev2.find((e) => e.symbole).symbole, ev1.find((e) => e.symbole)?.symbole);
  await P1.Reseau.confirmerAppairage(true);
  await attendre(300);
  verifier("S10 : pas de clés tant que le nouvel appareil n'a pas confirmé", !ev2.some((e) => e.etape === "cles"));
  await P2.Reseau.confirmerAppairage(true);
  verifier("S10 : après les deux confirmations, les clés passent", await jusqua("cles", async () => ev2.some((e) => e.etape === "cles" && e.donnees && e.donnees.secret === "cle-de-test")));
  verifier("S10 : l'ancien appareil est prévenu de la fin", await jusqua("fin", async () => ev1.some((e) => e.etape === "fin")));
  // refus
  const Q1 = creerAppareil("Q1"), Q2 = creerAppareil("Q2");
  const eq1 = [], eq2 = [];
  Q1.Reseau.surAppairage((e) => eq1.push(e));
  Q2.Reseau.surAppairage((e) => eq2.push(e));
  const code2 = await Q1.Reseau.ouvrirAppairage(async () => ({ secret: "ne-doit-pas-sortir" }));
  await Q2.Reseau.rejoindreAppairage(code2);
  await jusqua("sym2", async () => eq1.some((e) => e.symbole) && eq2.some((e) => e.symbole));
  await Q2.Reseau.confirmerAppairage(false); // les symboles ne correspondent pas
  verifier("S10 : un refus arrête tout, sans clés", await jusqua("refus", async () => eq1.some((e) => e.etape === "erreur")) && !eq2.some((e) => e.etape === "cles"));

  // changement de page : l'organisateur garde ses rattachements
  const avant = org.Reseau.rattachementsConnus().length;
  org.Reseau.quitter();
  await attendre(100);
  await org.Reseau.rejoindre(id, "organisateur");
  verifier("S11 : les rattachements survivent à un changement de page", avant === 1 && org.Reseau.rattachementsConnus().length === 1);

  const { ok: n, ko } = bilan();
  console.log(`\n${n} réussis, ${ko} échoués`);
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error("ERREUR", e); process.exit(2); });
