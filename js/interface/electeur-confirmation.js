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

  document.getElementById("question").textContent = fiche.question;
  const initiales = (nom) => nom.trim().split(/\s+/).slice(0, 2).map((m) => m[0]).join("").toUpperCase();
  const carte = (nom, i, detail, choisi) => {
    const li = document.createElement("li");
    li.className = "resume-ligne" + (choisi ? " est-choisi" : "");
    const rond = document.createElement("span");
    rond.className = i === null ? "pastille pastille-neutre" : `pastille pastille-couleur-${(i % 6) + 1}`;
    rond.textContent = i === null ? "–" : initiales(nom);
    const textes = document.createElement("span");
    textes.className = "flex-grow-1";
    const a = document.createElement("strong");
    a.className = "d-block";
    a.textContent = nom;
    textes.append(a);
    if (detail) {
      const b = document.createElement("small");
      b.className = "detail";
      b.textContent = detail;
      textes.append(b);
    }
    li.append(rond, textes);
    if (choisi) {
      const coche = document.createElement("span");
      coche.className = "coche-ronde";
      coche.textContent = "✓";
      li.append(coche);
    }
    return li;
  };
  // Votre choix (dans la feuille du bas) ; le bulletin reste visible, grisé, derrière.
  const resume = document.getElementById("resume");
  if (choix.blanc) resume.append(carte(Textes.t("Vote blanc"), null, Textes.t("Aucun candidat"), true));
  else choix.votes.forEach((v, i) => v > 0 && resume.append(carte(fiche.choix[i], i, fiche.type === "pondere" ? Textes.pluriel(v, "{n} point", "{n} points") : "", true)));
  const fond = document.getElementById("fond");
  fiche.choix.forEach((nom, i) => fond.append(carte(nom, i, "", !choix.blanc && choix.votes[i] > 0)));
  fond.append(carte(Textes.t("Vote blanc"), null, Textes.t("Aucun candidat"), !!choix.blanc));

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
        libelle.textContent = Textes.t("Maintenir pour voter");
        bouton.disabled = false;
        maintien.reinitialiser();
      }
    },
  });
})();
