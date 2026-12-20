/**
 * E-vote · Petits outils d'affichage des écrans de Bryan           Responsable : Bryan
 * (en direct, projection, résultats, procès-verbal). À charger après traduction.js.
 *
 *   Modele      cloner un <template> et remplir ses champs [data-champ]
 *   Nombres     pourcentages, heures et dates à la française (ou à l'anglaise)
 *   Minuterie   compte à rebours heures / minutes / secondes
 *   QRSalle     QR code en éléments SVG (générateur QRCode d'Adriana)
 *   Toile       met à l'échelle une page dessinée pour 1920 × 1080 (projection)
 */
class Modele {
  static cloner(id) {
    return document.getElementById(id).content.firstElementChild.cloneNode(true);
  }

  /** Écrit chaque valeur dans l'élément [data-champ="cle"] (texte seulement, jamais de HTML). */
  static remplir(element, valeurs) {
    for (const [cle, valeur] of Object.entries(valeurs)) {
      const cible = element.querySelector(`[data-champ="${cle}"]`);
      if (cible) cible.textContent = valeur;
    }
    return element;
  }
}

class Nombres {
  static #locale() {
    return Traduction.langue() === "en" ? "en-GB" : "fr-FR";
  }

  /** 52.1 → « 52,1 % » ; avec decimales = 0 → « 52 % ». */
  static pourcent(valeur, decimales = 1) {
    const texte = Number(valeur || 0).toLocaleString(Nombres.#locale(), {
      minimumFractionDigits: decimales, maximumFractionDigits: decimales,
    });
    return Traduction.langue() === "en" ? `${texte}%` : `${texte} %`;
  }

  static entier(valeur) {
    return Number(valeur || 0).toLocaleString(Nombres.#locale());
  }

  static voix(n) {
    return Traduction.t("commun.voix", { n: Nombres.entier(n) });
  }

  /** « 18 h 00 » en français, « 18:00 » en anglais. */
  static heure(ms) {
    const d = new Date(ms);
    const m = String(d.getMinutes()).padStart(2, "0");
    return Traduction.langue() === "en" ? `${d.getHours()}:${m}` : `${d.getHours()} h ${m}`;
  }

  static date(ms) {
    return new Date(ms).toLocaleDateString(Nombres.#locale(), { day: "numeric", month: "long", year: "numeric" });
  }

  /** ["Amina", "Paul"] → « Amina et Paul » (« Amina and Paul » en anglais). */
  static liste(noms) {
    return new Intl.ListFormat(Nombres.#locale(), { type: "conjunction" }).format(noms);
  }

  static deuxChiffres(n) {
    return String(n).padStart(2, "0");
  }
}

class Minuterie {
  #cases;
  #cible = null;
  #minuteur = null;

  /** cases = { heures, minutes, secondes } : les éléments qui affichent les chiffres. */
  constructor(cases) {
    this.#cases = cases;
  }

  viser(instant) {
    if (instant === this.#cible) return;
    this.#cible = instant;
    clearInterval(this.#minuteur);
    this.#afficher();
    this.#minuteur = setInterval(() => this.#afficher(), 1000);
  }

  arreter() {
    clearInterval(this.#minuteur);
  }

  #afficher() {
    const reste = Math.max(0, Math.floor(((this.#cible || 0) - Date.now()) / 1000));
    this.#cases.heures.textContent = Nombres.deuxChiffres(Math.floor(reste / 3600));
    this.#cases.minutes.textContent = Nombres.deuxChiffres(Math.floor((reste % 3600) / 60));
    this.#cases.secondes.textContent = Nombres.deuxChiffres(reste % 60);
    if (reste === 0) clearInterval(this.#minuteur);
  }
}

class QRSalle {
  static #NS = "http://www.w3.org/2000/svg";

  /** Toujours noir sur blanc : sinon certains appareils photo ne le lisent pas. */
  static creer(texte, titre) {
    const qr = QRCode.generer(texte, { niveau: "M" });
    const svg = document.createElementNS(QRSalle.#NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${qr.taille} ${qr.taille}`);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", titre);

    let trace = "";
    qr.modules.forEach((ligne, y) => ligne.forEach((noir, x) => { if (noir) trace += `M${x},${y}h1v1h-1z`; }));
    const fond = document.createElementNS(QRSalle.#NS, "rect");
    fond.setAttribute("width", qr.taille);
    fond.setAttribute("height", qr.taille);
    fond.setAttribute("fill", "#FFFFFF");
    const carres = document.createElementNS(QRSalle.#NS, "path");
    carres.setAttribute("d", trace);
    carres.setAttribute("fill", "#0E1E3A");
    svg.append(fond, carres);
    return svg;
  }

  static placer(conteneur, texte, titre) {
    conteneur.replaceChildren(QRSalle.creer(texte, titre));
  }
}

class Toile {
  /** La page est dessinée en 1920 × 1080 puis réduite ou agrandie pour remplir l'écran de la salle. */
  static adapter(element, largeur = 1920, hauteur = 1080) {
    const calculer = () => {
      const echelle = Math.min(innerWidth / largeur, innerHeight / hauteur);
      element.style.setProperty("--echelle", echelle);
    };
    calculer();
    addEventListener("resize", calculer);
  }
}