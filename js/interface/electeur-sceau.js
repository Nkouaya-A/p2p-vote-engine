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
  const garde = document.getElementById("garde-titre");
  const puce = document.getElementById("puce-garde");
  const verifier = async () => {
    if (await Electeur.envoiEnAttente(id)) {
      titre.textContent = Textes.t("Votre vote est prêt à partir");
      garde.textContent = Textes.t("Il partira dès que la connexion revient.");
      etat.textContent = Textes.t("En attente d'envoi : il est gardé sur ce téléphone.");
      puce.classList.replace("est-succes", "est-attention");
    } else {
      titre.textContent = Textes.t("Votre vote est enregistré");
      garde.textContent = Textes.t("Il est gardé en lieu sûr.");
      etat.textContent = Textes.t("Personne ne peut l'effacer.");
      puce.classList.replace("est-attention", "est-succes");
    }
  };
  verifier();
  setInterval(verifier, 2000);
})();
