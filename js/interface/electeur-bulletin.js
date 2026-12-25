/**
 * Écran « Votre bulletin » (BF15, BF16) : s'adapte au type de scrutin de la fiche (contrat 6).
 *   unique   : un seul choix (ou vote blanc)
 *   multiple : jusqu'à regle.max choix
 *   pondere  : regle.points points à répartir
 * Le choix est gardé le temps de l'onglet, puis confirmé sur l'écran suivant.
 */
(async () => {
  const id = Electeur.idDeLaPage() || (await Reprise.electionCourante());
  const fiche = id ? await Registre.lireFiche(id) : null;
  if (!fiche) return Navigation.aller("accueil", { remplacer: true });
  if ((await Electeur.etatCarte(id, fiche)) !== "ok") return Electeur.cas(await Electeur.etatCarte(id, fiche), id);
  Electeur.rejoindre(id);
  Composants.bandeauReseau(document.getElementById("reseau"), { idElection: id });

  const zone = document.getElementById("choix");
  const bouton = document.getElementById("continuer");
  const total = document.getElementById("total");
  document.getElementById("titre-election").textContent = fiche.titre;
  document.getElementById("question").textContent = fiche.question;
  const consigne = {
    unique: Textes.t("Choisissez une seule option."),
    multiple: Textes.t("Choisissez jusqu'à {max} options.", { max: fiche.regle.max }),
    pondere: Textes.t("Répartissez {points} points entre les options.", { points: fiche.regle.points }),
  }[fiche.type];
  document.getElementById("consigne").textContent = consigne;
  document.getElementById("consigne").hidden = fiche.type === "unique"; // la maquette n'ajoute rien sous la question

  // Maquette « Bulletin » : un rond coloré avec les initiales du candidat (mêmes couleurs que les résultats).
  const initiales = (nom) => nom.trim().split(/\s+/).slice(0, 2).map((m) => m[0]).join("").toUpperCase();
  const votes = new Array(fiche.choix.length).fill(0);
  let blanc = false;
  const sauvegarde = Electeur.choix(id);
  if (sauvegarde && sauvegarde.votes && sauvegarde.votes.length === votes.length) {
    sauvegarde.votes.forEach((v, i) => (votes[i] = v));
    blanc = !!sauvegarde.blanc;
  }

  const somme = () => votes.reduce((s, n) => s + n, 0);
  const el = (balise, classe, texte) => {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte !== undefined) e.textContent = texte;
    return e;
  };

  // Une ligne par option ; « maj » met à jour son apparence.
  const lignes = [];
  fiche.choix.forEach((nom, i) => {
    const ligne = el(fiche.type === "pondere" ? "div" : "label", "choix d-flex align-items-center gap-3 p-3 mb-3"); // un <label> renverrait un clic sur « − »
    const pastille = el("span", `pastille pastille-couleur-${(i % 6) + 1}`, initiales(nom));
    const textes = el("span", "flex-grow-1");
    textes.append(el("strong", "d-block", nom));
    ligne.append(pastille, textes);
    let maj;
    if (fiche.type === "pondere") {
      const moins = el("button", "pas", "−");
      const plus = el("button", "pas", "+");
      moins.type = plus.type = "button";
      moins.setAttribute("aria-label", Textes.t("Retirer un point à {nom}", { nom }));
      plus.setAttribute("aria-label", Textes.t("Ajouter un point à {nom}", { nom }));
      const valeur = el("output", "points", "0");
      moins.addEventListener("click", () => { blanc = false; votes[i] = Math.max(0, votes[i] - 1); rafraichir(); });
      plus.addEventListener("click", () => { blanc = false; if (somme() < fiche.regle.points) votes[i]++; rafraichir(); });
      ligne.classList.add("choix-points");
      ligne.append(moins, valeur, plus);
      maj = () => { valeur.textContent = String(votes[i]); ligne.classList.toggle("est-choisi", votes[i] > 0); };
    } else {
      const entree = el("input", "visually-hidden");
      entree.type = fiche.type === "unique" ? "radio" : "checkbox";
      entree.name = "choix";
      entree.checked = votes[i] > 0;
      entree.addEventListener("change", () => {
        blanc = false;
        if (fiche.type === "unique") votes.fill(0);
        votes[i] = entree.checked ? 1 : 0;
        if (fiche.type === "multiple" && somme() > fiche.regle.max) {
          votes[i] = 0;
          entree.checked = false;
        }
        rafraichir();
      });
      ligne.prepend(entree);
      ligne.append(el("span", "coche", "✓"));
      maj = () => { entree.checked = votes[i] > 0; };
    }
    lignes.push(maj);
    zone.append(ligne);
  });

  // Vote blanc : toujours proposé (tout à zéro, contrat 7).
  const ligneBlanc = el("label", "choix d-flex align-items-center gap-3 p-3 mb-3");
  const entreeBlanc = el("input", "visually-hidden");
  entreeBlanc.type = "checkbox";
  entreeBlanc.name = "blanc";
  entreeBlanc.addEventListener("change", () => {
    blanc = entreeBlanc.checked;
    if (blanc) votes.fill(0);
    rafraichir();
  });
  const textesBlanc = el("span", "flex-grow-1");
  textesBlanc.append(el("strong", "d-block", Textes.t("Vote blanc")), el("small", "", Textes.t("Aucun candidat")));
  ligneBlanc.append(entreeBlanc, el("span", "pastille pastille-neutre", "–"), textesBlanc, el("span", "coche", "✓"));
  zone.append(ligneBlanc);

  function rafraichir() {
    lignes.forEach((maj) => maj());
    entreeBlanc.checked = blanc;
    if (fiche.type === "pondere") {
      total.hidden = false;
      total.textContent = Textes.pluriel(somme(), "{n} point sur {total}", "{n} points sur {total}", { total: fiche.regle.points });
    }
    bouton.disabled = !(Securite.voteValide(votes, fiche) && (blanc || somme() > 0));
  }
  rafraichir();

  bouton.addEventListener("click", () => {
    Electeur.garderChoix(id, { votes, blanc });
    Electeur.aller("electeur-confirmation", id);
  });
})();
