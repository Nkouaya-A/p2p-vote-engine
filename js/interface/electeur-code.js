/**
 * Saisie du code de secours (BF16, BF38). Le champ se met en forme tout seul :
 * majuscules, caractères interdits retirés (ni O, ni 0, ni I, ni 1), tiret après 4 caractères.
 *
 * Le code seul ne contient pas les clés de la carte : on le cherche parmi les cartes déjà lues sur ce
 * téléphone (carte scannée puis page fermée, onglet perdu…). Sans correspondance : « code non reconnu ».
 */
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

formulaire.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (bouton.disabled) return;
  const code = champ.value.replace("-", "");
  const carte = (await Stockage.lireTout("cartes")).find((c) => c.code === code);
  if (!carte) return Electeur.cas("code-inconnu");
  Electeur.aller("electeur-verification", carte.idElection);
});
