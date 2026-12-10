const champ = document.getElementById("code");
const bouton = document.getElementById("valider");
const formulaire = document.getElementById("formulaire-code");

champ.addEventListener("input", (e) => {
  const enEffacement = e.inputType && e.inputType.startsWith("delete");

  let saisie = champ.value
    .toUpperCase()
    .replace(/[^A-HJ-NP-Z2-9]/g, "")
    .slice(0, 8);

  if (saisie.length > 4 || (saisie.length === 4 && !enEffacement)) {
    saisie = saisie.slice(0, 4) + "-" + saisie.slice(4);
  }

  champ.value = saisie;
  bouton.disabled = saisie.replace("-", "").length !== 8;
});

formulaire.addEventListener("submit", (e) => {
  e.preventDefault();
  if (bouton.disabled) return;

  //provisoire : la vraie vérification du code sera faites par Arold
  window.location.href = "electeur-verification.html";
});
