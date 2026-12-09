const etapes = document.querySelectorAll(".verif-etape");
const DUREE = 900; // Durée en millisecondes (9000 ms = 9 secondes)

function passerEtape(i) {
  if (i >= etapes.length) {
    setTimeout(() => {
      window.location.href = "electeur-bulletin.html";
    }, 600);
    return;
  }

  etapes[i].dataset.etat = "en-cours";

  setTimeout(() => {
    etapes[i].dataset.etat = "ok";
    passerEtape(i + 1);
  }, DUREE);
}
passerEtape(0);
