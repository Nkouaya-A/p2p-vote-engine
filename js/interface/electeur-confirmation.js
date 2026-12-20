/**
 * Écran « Vérifiez votre choix » : récapitulatif puis bouton à maintenir (BF37).
 * Au bout du maintien : le bulletin est scellé et tamponné sur ce téléphone (BF17),
 * le reçu est rangé, puis le bulletin est envoyé aux témoins (ou mis en attente hors connexion, BF38).
 */
(async () => {
  const id = Electeur.idDeLaPage() || (await Reprise.electionCourante());
  const fiche = id ? await Registre.lireFiche(id) : null;
  const choix = id ? Electeur.choix(id) : null;
  if (!fiche) return Navigation.aller("accueil", { remplacer: true });
  if (!choix) return Electeur.aller("electeur-bulletin", id);
  const jointe = Electeur.rejoindre(id);
  Composants.bandeauReseau(document.getElementById("reseau"), { idElection: id });
  document.getElementById("titre-election").textContent = fiche.titre;
  document.getElementById("modifier").href = Electeur.adresse("electeur-bulletin", id);

  const resume = document.getElementById("resume");
  const ligne = (texte, detail) => {
    const li = document.createElement("li");
    li.className = "resume-ligne";
    const a = document.createElement("strong");
    a.textContent = texte;
    li.append(a);
    if (detail) {
      const b = document.createElement("span");
      b.className = "detail";
      b.textContent = detail;
      li.append(b);
    }
    resume.append(li);
  };
  if (choix.blanc) ligne(Textes.t("Vote blanc"));
  else choix.votes.forEach((v, i) => v > 0 && ligne(fiche.choix[i], fiche.type === "pondere" ? Textes.pluriel(v, "{n} point", "{n} points") : ""));

  const bouton = document.getElementById("voter");
  const erreur = document.getElementById("erreur");
  const libelle = bouton.querySelector(".ev-maintenir-libelle");
  const maintien = Composants.boutonAMaintenir(bouton, {
    duree: 1500,
    surValide: async () => {
      bouton.disabled = true;
      libelle.textContent = Textes.t("Scellement du bulletin…");
      try {
        await Promise.race([jointe, new Promise((r) => setTimeout(r, 5000))]); // sans réseau : le vote sera mis en attente
        await Electeur.voter(id, choix.votes);
        Electeur.oublierChoix(id);
        Electeur.aller("electeur-sceau", id);
      } catch (e) {
        if (e.cas) return Electeur.cas(e.cas, id);
        console.error("Envoi du vote :", e);
        erreur.textContent = Textes.t("Le vote n'a pas pu être scellé. Réessayez.");
        erreur.hidden = false;
        libelle.textContent = Textes.t("Maintenez pour voter");
        bouton.disabled = false;
        maintien.reinitialiser();
      }
    },
  });
})();
