// Tests du comptage (BF29). Vecteur de référence : le procès-verbal des maquettes Figma.
new BancDeTest().lancer(async (banc) => {
  const fiche = {
    id: "k3x9p2m7qa", type: "unique", regle: {},
    choix: ["Amina Ndzié", "Paul Essomba", "Brice Kamga"],
  };
  // Fabrique « n » bulletins identiques.
  const fois = (n, votes) => Array.from({ length: n }, () => votes);

  // 1. Le procès-verbal des maquettes : 200 inscrits, 142 votants, 6 blancs.
  const votes = [
    ...fois(74, [1, 0, 0]),
    ...fois(44, [0, 1, 0]),
    ...fois(18, [0, 0, 1]),
    ...fois(6, [0, 0, 0]),
  ];
  const r = Comptage.depouiller(fiche, votes, 200);
  banc.verifier("Votants", r.votants === 142, `${r.votants}`);
  banc.verifier("Participation 71 %", r.participation === 71, `${r.participation} %`);
  banc.verifier("Abstentions", r.abstentions === 58, `${r.abstentions}`);
  banc.verifier("Blancs (4,2 % des votants)", r.blancs === 6 && r.pctBlancs === 4.2, `${r.blancs} · ${r.pctBlancs} %`);
  banc.verifier("Suffrages exprimés", r.exprimes === 136, `${r.exprimes}`);
  const [amina, paul, brice] = r.options;
  banc.verifier("Amina : 74 voix, 52,1 % / 54,4 %",
    amina.nom === "Amina Ndzié" && amina.voix === 74 && amina.pctVotants === 52.1 && amina.pctExprimes === 54.4);
  banc.verifier("Paul : 44 voix, 31,0 % / 32,4 %",
    paul.voix === 44 && paul.pctVotants === 31 && paul.pctExprimes === 32.4);
  banc.verifier("Brice : 18 voix, 12,7 % / 13,2 %",
    brice.voix === 18 && brice.pctVotants === 12.7 && brice.pctExprimes === 13.2);
  banc.verifier("Gagnante : Amina Ndzié", r.gagnant === "Amina Ndzié" && !r.egalite);

  // 2. Bulletins nuls : null, mauvaise longueur, deux cases pour un choix unique, nombre négatif.
  const nuls = Comptage.depouiller(fiche, [null, [1, 0], [1, 1, 0], [-1, 0, 0], [0.5, 0, 0], [1, 0, 0]], 10);
  banc.verifier("Les bulletins non conformes sont nuls", nuls.nuls === 5 && nuls.exprimes === 1, `${nuls.nuls} nuls`);

  // 3. Égalité : pas de gagnant.
  const egal = Comptage.depouiller(fiche, [[1, 0, 0], [0, 1, 0]], 5);
  banc.verifier("Égalité détectée", egal.egalite && egal.gagnant === null && egal.tete.length === 2);

  // 4. Choix multiple (au plus 2).
  const multiple = { ...fiche, type: "multiple", regle: { max: 2 } };
  const m = Comptage.depouiller(multiple, [[1, 1, 0], [1, 0, 0], [1, 1, 1], [0, 0, 0]], 4);
  banc.verifier("Multiple : 3 cases sur 2 permises → nul", m.nuls === 1 && m.blancs === 1 && m.exprimes === 2);
  banc.verifier("Multiple : voix par case", m.options[0].voix === 2 && m.options[1].voix === 1);

  // 5. Vote pondéré (10 points).
  const pondere = { ...fiche, type: "pondere", regle: { points: 10 } };
  const p = Comptage.depouiller(pondere, [[6, 4, 0], [2, 3, 5], [9, 9, 0]], 3);
  banc.verifier("Pondéré : plus de 10 points → nul", p.nuls === 1, `${p.nuls}`);
  banc.verifier("Pondéré : points additionnés", p.options[0].voix === 8 && p.options[0].pctExprimes === 40,
    `${p.options[0].nom} ${p.options[0].voix} pts, ${p.options[0].pctExprimes} %`);

  // 6. Dépouillement en direct, un bulletin à la fois.
  const direct = new Comptage(fiche, 200);
  banc.verifier("Classement d'un bulletin", direct.ajouter([0, 1, 0]) === "valide" && direct.ajouter([0, 0, 0]) === "blanc");
  banc.verifier("Résultat partiel", direct.resultat().votants === 2 && direct.resultat().exprimes === 1);

  // 7. Aucun votant : pas de division par zéro.
  const vide = Comptage.depouiller(fiche, [], 50);
  banc.verifier("Aucun votant", vide.participation === 0 && vide.gagnant === null && vide.options[0].pctExprimes === 0);

  // 8. Une fiche au type inconnu est refusée.
  let refuse = false;
  try { new Comptage({ ...fiche, type: "plusieurs" }, 10); } catch { refuse = true; }
  banc.verifier("Type de scrutin inconnu refusé", refuse);

  // 9. Règle manquante (relecture, point 4) : refusée au lieu de tout compter nul.
  const refusee = (f) => { try { new Comptage(f, 10); return false; } catch { return true; } };
  banc.verifier("Plusieurs choix sans regle.max refusé", refusee({ ...fiche, type: "multiple", regle: {} }));
  banc.verifier("Pondéré sans regle.points refusé", refusee({ ...fiche, type: "pondere", regle: {} }));
});