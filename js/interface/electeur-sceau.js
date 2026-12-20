/**
 * Écran « Votre vote est scellé » : code de reçu (BF18) et état de l'envoi (BF19, BF38).
 * L'état « envoyé » n'apparaît qu'une fois qu'un témoin a accusé réception ; sinon le vote reste en attente
 * sur ce téléphone et part tout seul au retour du réseau (tant que cette page, ou une autre page E-vote, est ouverte).
 */
(async () => {
  const id = Electeur.idDeLaPage() || (await Reprise.electionCourante());
  const recu = id ? await Recu.lire(id) : null;
  if (!recu) return Navigation.aller("accueil", { remplacer: true });
  Electeur.rejoindre(id); // relance l'envoi des votes en attente
  Composants.bandeauReseau(document.getElementById("reseau"), { idElection: id });
  document.getElementById("code-recu").textContent = recu.code;
  document.getElementById("suivre").href = Electeur.adresse("en-direct", id);
  await Reprise.marquerActive(id);

  const etat = document.getElementById("etat-envoi");
  const titre = document.getElementById("titre-sceau");
  const verifier = async () => {
    if (await Electeur.envoiEnAttente(id)) {
      titre.textContent = Textes.t("Votre vote est enregistré sur ce téléphone");
      etat.textContent = Textes.t("En attente d'envoi : il partira dès que vous retrouverez la connexion.");
    } else {
      titre.textContent = Textes.t("Votre vote est scellé");
      etat.textContent = Textes.t("✓ Envoyé : un témoin a bien reçu votre bulletin.");
    }
  };
  verifier();
  setInterval(verifier, 2000);
})();
