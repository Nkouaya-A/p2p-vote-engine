// Tests des données des écrans de Bryan : fiche, dépouillement, élection de l'appareil, procès-verbal.
new BancDeTest().lancer(async (banc) => {
  // 1. La fiche de l'assistant (type « plusieurs », choix { nom, liste }) est comprise
  const fiche = Situation.normaliserFiche({ type: "plusieurs", choix: [{ nom: "Amina Ndzié", liste: "BDE" }, { nom: "Paul Essomba", liste: "" }] });
  banc.verifier("Fiche de l'assistant comprise", fiche.type === "multiple" && fiche.regle.max === 2 && fiche.choix[0] === "Amina Ndzié");
  banc.verifier("Initiales", Situation.initiales("Amina Ndzié") === "AN" && Situation.initiales("Paul") === "P");

  // 2. Dépouillement bulletin par bulletin
  const base = { type: "unique", regle: {}, choix: ["A", "B"], voteBlanc: true };
  const votes = [[1, 0], [0, 1], [1, 0], [0, 0], null];
  const etapes = [];
  const final = await new Depouillement(base, votes, 10).jouer((e) => etapes.push(e), { duree: 50 });
  banc.verifier("Une étape par bulletin", etapes.length === 5 && etapes[4].ouverts === 5 && etapes[4].total === 5);
  banc.verifier("Résultat partiel puis final", etapes[0].partiel.votants === 1 && final.votants === 5 && final.nuls === 1 && final.blancs === 1);
  banc.verifier("Le dernier bulletin ouvert est transmis (pour les billes)", etapes[1].dernier[1] === 1);

  // 3. Colonnes : ordre de la fiche, puis le vote blanc
  const options = Situation.options({ ...base }, final);
  banc.verifier("Colonnes dans l'ordre + vote blanc", options.map((o) => o.nom).join(",") === "A,B,Vote blanc" && options[2].voix === 1);
  banc.verifier("Couleurs des options", options[0].classe === "est-option-1" && options[2].classe === "est-blanc");

  // 4. Élection rangée sur l'appareil (IndexedDB)
  const id = "testbryan1";
  await Stockage.oublierElection(id);
  await Stockage.ecrire("elections", { id, titre: "Test", role: "electeur", etat: "ouvert", creeLe: Date.now() });
  await Stockage.ecrire("fiches", { idElection: id, titre: "Test", question: "Qui ?", type: "unique", choix: [{ nom: "A", liste: "" }, { nom: "B", liste: "" }], electeurs: 10, fin: Date.now() + 60000 });
  for (const e of ["e1", "e2", "e3"]) await Stockage.ecrire("bulletins", { empreinte: e + id, idElection: id, bulletin: {}, recuLe: Date.now() });
  const vues = [];
  const locale = new ElectionLocale(id);
  locale.demarrer((s) => vues.push(s));
  await new Promise((fin) => setTimeout(fin, 300));
  const s = vues[vues.length - 1];
  banc.verifier("Situation lue sur l'appareil", s && s.etat === "ouvert" && s.votants === 3 && s.inscrits === 10 && s.choix.join() === "A,B");
  banc.verifier("Empreinte du registre calculée", typeof s.empreinteRegistre === "string" && s.empreinteRegistre.length === 14, s.empreinteRegistre);

  // Après le dépouillement (Depouillement.ouvrir range ces champs), l'écran rejoue l'ouverture puis affiche le résultat.
  const resultat = Comptage.depouiller(Situation.normaliserFiche({ type: "unique", choix: ["A", "B"] }), [[1, 0], [1, 0], [0, 1]], 10);
  await Stockage.ecrire("elections", { id, titre: "Test", role: "electeur", etat: "depouille", votesOuverts: [[1, 0], [1, 0], [0, 1]], resultat, closLe: Date.now(), depouilleLe: Date.now() });
  await new Promise((fin) => setTimeout(fin, 3200));
  locale.arreter();
  const rejeu = vues.filter((v) => v.depouillement);
  const derniere = vues[vues.length - 1];
  banc.verifier("Dépouillement rejoué bulletin par bulletin", rejeu.length === 3 && rejeu[2].depouillement.ouverts === 3, `${rejeu.length} étapes`);
  banc.verifier("Puis le résultat officiel", derniere.etat === "depouille" && derniere.resultat.gagnant === "A");

  // 5. Procès-verbal
  const pv = ProcesVerbal.construire({ ...derniere, temoins: 4 });
  banc.verifier("Procès-verbal complet", pv.v === 1 && pv.chiffres.votants === 3 && pv.resultats[0].option === "A" && pv.gagnants[0] === "A");
  banc.verifier("Annexe : un bulletin par ligne", pv.integrite.bulletins.length === 3 && pv.integrite.bulletins[0].numero === 1);
  banc.verifier("Référence", /^EV-\d{4}-TESTBRYAN1$/.test(pv.reference), pv.reference);
  await Stockage.oublierElection(id);

  // 6. Mise en forme et langues
  banc.verifier("Pourcentage à la française", Nombres.pourcent(52.1) === "52,1\u202f%" && Nombres.pourcent(52.1, 0) === "52\u202f%");
  banc.verifier("Heure à la française", Nombres.heure(new Date(2027, 0, 18, 18, 0).getTime()) === "18 h 00");
  banc.verifier("Texte avec valeurs", Traduction.t("direct.participation", { votants: 142, inscrits: 200 }) === "Participation : 142 sur 200");
  Navigation.changerLangue("en");
  banc.verifier("Anglais", Traduction.t("direct.titre-ouvert") === "Voting is under way" && Nombres.pourcent(52.1) === "52.1%");
  Navigation.changerLangue("fr");
});