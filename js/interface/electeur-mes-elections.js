/**
 * Page « Mes élections » : toutes les élections suivies sur ce téléphone, avec l'état de chacune,
 * et celles où la même carte sert aussi (rattachement, BF35) annoncées par l'organisateur.
 */
(async () => {
  const el = (balise, classe, texte) => {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte !== undefined) e.textContent = texte;
    return e;
  };
  Composants.bandeauReseau(document.getElementById("reseau"));
  const liste = document.getElementById("liste");
  const rattachees = document.getElementById("rattachees");

  const elections = (await Stockage.lireTout("elections")).filter((e) => e.role === "electeur").sort((a, b) => (b.vueLe || 0) - (a.vueLe || 0));
  document.getElementById("vide").hidden = elections.length > 0;

  const carteElection = (titre, pastille, ton, lien) => {
    const a = el("a", "lien-carte d-flex align-items-center gap-3 p-3 mb-3");
    a.href = lien;
    const textes = el("span", "flex-grow-1");
    textes.append(el("strong", "d-block", titre));
    a.append(textes, el("span", `ev-pastille ${ton}`, pastille), el("span", "detail", "›"));
    return a;
  };

  for (const e of elections) {
    const aVote = !!(await Stockage.lire("recus", e.id));
    const clos = e.etat === "clos" || e.etat === "depouille";
    const [pastille, ton] = aVote ? [Textes.t("✓ Voté"), "est-succes"] : clos ? [Textes.t("Terminé"), "est-attention"] : [Textes.t("À voter"), "est-a-voter"];
    const page = aVote || clos ? "en-direct" : "electeur-bulletin";
    const li = el("li");
    li.append(carteElection(e.titre, pastille, ton, Electeur.adresse(page, e.id)));
    liste.append(li);
  }

  // Élections rattachées annoncées par l'organisateur de l'élection courante (message RATTACHEMENTS).
  const suivies = new Set(elections.map((e) => e.id));
  const origine = elections.find((e) => e.etat !== "depouille");
  const afficherRattachees = async () => {
    const carte = await Electeur.carte(origine.id);
    const proposees = Reseau.rattachementsConnus().filter((r) => !suivies.has(r.id));
    document.getElementById("titre-rattachees").hidden = proposees.length === 0;
    rattachees.replaceChildren();
    for (const r of proposees) {
      const li = el("li");
      const a = carteElection(Textes.t("Élection {id}", { id: r.id }), Textes.t("Ajouter"), "est-attention", "#");
      a.addEventListener("click", async (evenement) => {
        evenement.preventDefault();
        // La même carte (mêmes 3 tampons) sert dans l'élection rattachée : on la range sous son identifiant.
        await Stockage.ecrire("cartes", { ...carte, idElection: r.id, luLe: Date.now() });
        Electeur.aller("electeur-verification", r.id);
      });
      li.append(a);
      rattachees.append(li);
    }
  };
  if (origine && typeof Reseau !== "undefined") {
    Reseau.surMessage("RATTACHEMENTS", afficherRattachees);
    afficherRattachees();
    Electeur.rejoindre(origine.id).then(afficherRattachees); // l'hôte renvoie les rattachements à l'arrivée
  }
})();
