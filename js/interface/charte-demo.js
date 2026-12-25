/**
 * E-vote · Page de démonstration de la charte (pages/charte.html)     Responsable : Bryan
 *
 *   DemoCharte   nuancier des variables de la charte (redessiné au changement de thème),
 *                bouton de thème et sélection d'un candidat
 */
class DemoCharte {
  static VARIABLES = ["fond", "surface", "texte", "texte-doux", "bordure", "ocean", "ocean-clair",
    "mandarine", "mandarine-clair", "soleil", "soleil-halo", "emeraude", "emeraude-clair",
    "emeraude-halo", "progression-vide", "brique", "brique-clair"];

  constructor() {
    this.boutonTheme = document.getElementById("bouton-theme");
    this.nuancier = document.getElementById("nuancier");
    this.gabarit = document.getElementById("gabarit-teinte");
  }

  static demarrer() {
    const demo = new DemoCharte();
    demo.ecouter();
    demo.libelleTheme();
    demo.dessinerNuancier();
  }

  /** Une case par variable : sa couleur passe par la propriété --teinte (aucun style écrit dans le HTML). */
  dessinerNuancier() {
    const styles = getComputedStyle(document.documentElement);
    const teintes = DemoCharte.VARIABLES.map((nom) => {
      const teinte = this.gabarit.content.firstElementChild.cloneNode(true);
      teinte.querySelector(".demo-teinte-couleur").style.setProperty("--teinte", `var(--ev-${nom})`);
      teinte.querySelector('[data-champ="nom"]').textContent = `--ev-${nom}`;
      teinte.querySelector('[data-champ="valeur"]').textContent = styles.getPropertyValue(`--ev-${nom}`).trim();
      return teinte;
    });
    this.nuancier.replaceChildren(...teintes);
  }

  libelleTheme() {
    this.boutonTheme.textContent = Navigation.theme() === "dark" ? "Thème clair" : "Thème sombre";
  }

  ecouter() {
    this.boutonTheme.addEventListener("click", () => {
      Navigation.basculerTheme();
      this.libelleTheme();
      this.dessinerNuancier();
    });
    // Démonstration de la sélection d'un candidat
    const cartes = document.querySelectorAll(".ev-carte-candidat");
    cartes.forEach((carte) => {
      carte.addEventListener("click", () => {
        cartes.forEach((c) => {
          c.classList.remove("est-choisie");
          c.setAttribute("aria-checked", "false");
        });
        carte.classList.add("est-choisie");
        carte.setAttribute("aria-checked", "true");
      });
    });
  }
}

DemoCharte.demarrer();
