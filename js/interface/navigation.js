/**
 * E-vote · Navigation et thème                                     Responsable : Bryan
 *
 * À charger dans le <head> de CHAQUE page, sans « defer » : le thème est ainsi
 * appliqué avant l'affichage, sans flash blanc en thème sombre.
 *
 *   <script src="../js/interface/navigation.js"></script>     (depuis pages/)
 *   <script src="js/interface/navigation.js"></script>        (depuis index.html)
 *
 * Fonctions publiques :
 *   Navigation.url(page)               → adresse d'une page de pages/, ex. Navigation.url("electeur-bulletin")
 *   Navigation.aller(page, options)    → ouvre une page. options.garderAncre : conserve le # (lien de la carte)
 *                                         options.remplacer : ne crée pas d'entrée dans l'historique
 *   Navigation.theme()                 → "light" ou "dark"
 *   Navigation.changerTheme(theme)     → applique et mémorise "light" ou "dark"
 *   Navigation.basculerTheme()         → passe d'un thème à l'autre
 *   Navigation.langue()                → "fr" (par défaut) ou "en"
 *   Navigation.changerLangue(langue)   → mémorise la langue
 *   Navigation.ancreContientCarte()    → true si l'adresse contient un lien de carte (#v=1&e=…)
 *   Navigation.ancreContientCarteOrganisateur() → true pour la carte organisateur (#v=1&org=…&k=…)
 *   Navigation.routeInitiale()         → utilisée par index.html (js/interface/entree.js) pour choisir le premier écran
 *
 * Seules les préférences d'affichage sont gardées dans le LocalStorage
 * (evote:theme, evote:langue). Toutes les autres données vont dans IndexedDB (voir js/stockage.js).
 */
const Navigation = (() => {
  const CLE_THEME = "evote:theme";
  const CLE_LANGUE = "evote:langue";

  // Racine du site, calculée à partir de l'emplacement de ce fichier (js/interface/navigation.js).
  // Fonctionne en local (Live Server) comme sur GitHub Pages (https://<compte>.github.io/<depot>/).
  const RACINE = new URL("../../", document.currentScript.src);

  // ---------- Préférences (LocalStorage protégé : il peut être indisponible) ----------
  function lirePreference(cle) {
    try {
      return localStorage.getItem(cle);
    } catch {
      return null;
    }
  }

  function ecrirePreference(cle, valeur) {
    try {
      localStorage.setItem(cle, valeur);
    } catch {
      /* navigation privée stricte : la préférence ne sera simplement pas gardée */
    }
  }

  // ---------- Thème ----------
  function themeSysteme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function theme() {
    const choisi = lirePreference(CLE_THEME);
    return choisi === "dark" || choisi === "light" ? choisi : themeSysteme();
  }

  function appliquerTheme(valeur) {
    document.documentElement.setAttribute("data-bs-theme", valeur);
    const couleurBarre = valeur === "dark" ? "#0E1A2B" : "#FCF9F4";
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    if (meta) meta.content = couleurBarre;
  }

  function changerTheme(valeur) {
    if (valeur !== "dark" && valeur !== "light") return;
    ecrirePreference(CLE_THEME, valeur);
    appliquerTheme(valeur);
  }

  function basculerTheme() {
    changerTheme(theme() === "dark" ? "light" : "dark");
  }

  // ---------- Langue (bonus BF34) ----------
  function langue() {
    return lirePreference(CLE_LANGUE) === "en" ? "en" : "fr";
  }

  function changerLangue(valeur) {
    if (valeur !== "fr" && valeur !== "en") return;
    ecrirePreference(CLE_LANGUE, valeur);
    document.documentElement.lang = valeur;
  }

  // ---------- Pages ----------
  function url(page) {
    return new URL(`pages/${page}.html`, RACINE).href;
  }

  function aller(page, options = {}) {
    let cible = url(page);
    if (options.garderAncre && location.hash) cible += location.hash;
    if (options.remplacer) location.replace(cible);
    else location.assign(cible);
  }

  function ancreContientCarte() {
    const parametres = new URLSearchParams(location.hash.slice(1));
    return parametres.has("v") && parametres.has("e");
  }

  // XMLHttpRequest (chapitre 4 du cours) : une requête HEAD sur la page, sans passer par le cache.
  function pageExiste(page) {
    return new Promise((resolu) => {
      const requete = new XMLHttpRequest();
      requete.addEventListener("load", () => resolu(requete.status >= 200 && requete.status < 300));
      requete.addEventListener("error", () => resolu(false));
      requete.addEventListener("abort", () => resolu(false));
      requete.open("HEAD", url(page) + "?v=" + Date.now());
      requete.send();
    });
  }

  function ancreContientCarteOrganisateur() {
    const parametres = new URLSearchParams(location.hash.slice(1));
    return parametres.has("v") && parametres.has("org") && parametres.has("k");
  }

  /**
   * Choix du premier écran quand on ouvre index.html :
   *  1. un lien de carte de vote (#v=1&e=…)      → vérification de l'électeur (le # est conservé) ;
   *  2. la carte organisateur (#v=1&org=…&k=…)   → reprendre la main (BF08, le # est conservé) ;
   *  3. une élection déjà sur l'appareil         → l'écran où l'on en était (Reprise, BF24),
   *     sauf si l'on vient d'une page du site (clic sur « E-vote ») ;
   *     un organisateur n'y retourne que s'il est reconnu par sa clé (CleOrganisateur, BF08) ;
   *  4. sinon                                    → accueil.
   * Reprise et CleOrganisateur sont chargés par index.html ; sans eux, on va à l'accueil.
   */
  async function routeInitiale() {
    if (ancreContientCarte()) {
      aller("electeur-verification", { garderAncre: true, remplacer: true });
      return;
    }
    if (ancreContientCarteOrganisateur()) {
      aller("organisateur-reprendre", { garderAncre: true, remplacer: true });
      return;
    }
    const reprise = await ecranDeReprise();
    if (reprise) {
      aller(reprise, { remplacer: true });
      return;
    }
    const accueilPret = await pageExiste("accueil");
    aller(accueilPret ? "accueil" : "charte", { remplacer: true });
  }

  async function ecranDeReprise() {
    if (typeof Reprise === "undefined") return null;
    // Clic sur « E-vote » depuis une page du site : on veut l'accueil, pas la reprise.
    if (document.referrer && new URL(document.referrer).origin === location.origin) return null;
    try {
      const page = await Reprise.reprendre();
      if (!page || !page.startsWith("organisateur-")) return page;
      // Pages de l'organisateur : seulement si cet appareil détient sa clé (sinon, quelqu'un d'autre l'utilise).
      const id = await Reprise.electionCourante();
      const ligne = id ? await Stockage.lire("fiches", id) : null;
      if (!ligne) return page === "organisateur-assistant" ? page : null; // création pas terminée
      return (await CleOrganisateur.estOrganisateur(ligne.fiche)) ? page : null;
    } catch (erreur) {
      console.error("Reprise impossible :", erreur);
      return null;
    }
  }

  // Appliqué immédiatement au chargement du script.
  appliquerTheme(theme());
  document.documentElement.lang = langue();

  // Si l'utilisateur n'a rien choisi, on suit le thème du téléphone en direct.
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (!lirePreference(CLE_THEME)) appliquerTheme(themeSysteme());
    });
  }

  return {
    url,
    aller,
    theme,
    changerTheme,
    basculerTheme,
    langue,
    changerLangue,
    ancreContientCarte,
    ancreContientCarteOrganisateur,
    routeInitiale,
  };
})();
