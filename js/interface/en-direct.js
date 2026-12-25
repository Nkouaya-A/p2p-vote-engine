/**
 * E-vote · Écran « En direct » du téléphone                        Responsable : Bryan
 * Page : pages/en-direct.html · BF19 (vote en cours), BF30 (dépouillement animé et résultat)
 *
 *   ColonnesEnDirect   une colonne par option : nombre, barre, avatar, nom
 *   PluieDeBilles      chaque bulletin ouvert part de l'urne vers sa colonne
 *   Confettis          la fête quand le résultat est officiel
 *   EcranEnDirect      choisit ce qu'il faut montrer selon l'état de l'élection
 */
class ColonnesEnDirect {
  static HAUTEUR_MAX = 280; // hauteur de la barre (px) pour 100 % des voix
  #conteneur;
  #cle = "";
  #elements = new Map(); // index de l'option → bouton de la colonne
  #surChoix;

  constructor(conteneur, surChoix) {
    this.#conteneur = conteneur;
    this.#surChoix = surChoix;
  }

  /** Reconstruit les colonnes seulement si la liste des options a changé. */
  preparer(options) {
    const cle = options.map((o) => o.nom).join("|");
    if (cle === this.#cle) return;
    this.#cle = cle;
    this.#elements.clear();
    const colonnes = options.map((option) => {
      const colonne = Modele.remplir(Modele.cloner("gabarit-colonne"), { nom: option.nom, initiales: option.initiales });
      colonne.classList.add(option.classe);
      colonne.addEventListener("click", () => this.#surChoix(option.index));
      this.#elements.set(option.index, colonne);
      return colonne;
    });
    this.#conteneur.replaceChildren(...colonnes);
  }

  /** scelle : chiffres cachés ; tete : indices des options en tête. */
  afficher(options, { scelle, tete = [] }) {
    const total = options.reduce((somme, o) => somme + o.voix, 0) || 1;
    for (const option of options) {
      const colonne = this.#elements.get(option.index);
      colonne.querySelector('[data-champ="nombre"]').textContent = scelle ? "—" : Nombres.entier(option.voix);
      const hauteur = scelle ? 0 : (option.voix / total) * ColonnesEnDirect.HAUTEUR_MAX;
      colonne.querySelector(".ev-colonne-barre").style.setProperty("--hauteur", `${hauteur}px`);
      colonne.classList.toggle("est-en-tete", !scelle && tete.includes(option.index));
      colonne.disabled = scelle;
      colonne.setAttribute("aria-label", scelle ? option.nom : `${option.nom} · ${Nombres.voix(option.voix)}`);
    }
  }

  barre(index) {
    const colonne = this.#elements.get(index);
    return colonne ? colonne.querySelector(".ev-colonne-barre") : null;
  }

  classe(index) {
    const colonne = this.#elements.get(index);
    return colonne ? [...colonne.classList].find((c) => c.startsWith("est-option") || c === "est-blanc") : "";
  }
}

class PluieDeBilles {
  #scene;
  #urne;
  #colonnes;
  #enVol = 0;

  constructor(scene, urne, colonnes) {
    this.#scene = scene;
    this.#urne = urne;
    this.#colonnes = colonnes;
  }

  /** votes : le bulletin ouvert (un nombre par option). null = bulletin nul, pas de bille. */
  lancer(votes) {
    if (!votes || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const indices = votes.every((n) => n === 0) ? [-1] : votes.map((n, i) => (n > 0 ? i : null)).filter((i) => i !== null);
    indices.forEach((index, rang) => setTimeout(() => this.#envoyer(index), rang * 90));
  }

  #envoyer(index) {
    const barre = this.#colonnes.barre(index);
    if (!barre || this.#enVol > 24) return; // au-delà, l'écran deviendrait illisible
    const repere = this.#scene.getBoundingClientRect();
    const depart = this.#urne.getBoundingClientRect();
    const arrivee = barre.getBoundingClientRect();
    const x0 = depart.left + depart.width / 2 - repere.left;
    const y0 = depart.top + depart.height / 2 - repere.top;
    const x1 = arrivee.left + arrivee.width / 2 - repere.left;
    const y1 = arrivee.top - 8 - repere.top;

    const bille = document.createElement("span");
    bille.className = `ev-bille ${this.#colonnes.classe(index)}`;
    this.#scene.append(bille);
    this.#enVol++;
    const vol = bille.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(0.6)`, opacity: 0 },
        { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 40}px) scale(1)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${x1}px, ${y1}px) scale(1)`, opacity: 1 },
      ],
      { duration: 900, easing: "cubic-bezier(.3,.7,.4,1)" }
    );
    vol.onfinish = () => {
      bille.remove();
      this.#enVol--;
    };
  }
}

class Confettis {
  static #COULEURS = ["est-option-1", "est-option-2", "est-option-3", "est-option-4"];
  #conteneur;

  constructor(conteneur) {
    this.#conteneur = conteneur;
  }

  lancer() {
    if (!this.#conteneur.hidden) return;
    const morceaux = Array.from({ length: 34 }, (_, i) => {
      const morceau = document.createElement("span");
      morceau.className = `ev-confetti ${Confettis.#COULEURS[i % 4]}`;
      morceau.style.setProperty("--x", ((i * 37) % 100).toFixed(1));
      morceau.style.setProperty("--angle", `${(i * 53) % 180}deg`);
      morceau.style.setProperty("--duree", `${3.5 + ((i * 7) % 10) / 4}s`);
      morceau.style.setProperty("--delai", `${-((i * 13) % 40) / 10}s`);
      return morceau;
    });
    this.#conteneur.replaceChildren(...morceaux);
    this.#conteneur.hidden = false;
  }

  retirer() {
    this.#conteneur.hidden = true;
    this.#conteneur.replaceChildren();
  }
}

class EcranEnDirect {
  #el;
  #colonnes;
  #billes;
  #confettis;
  #minuterie;
  #situation = null;
  #ouverts = 0;

  constructor() {
    const $ = (id) => document.getElementById(id);
    this.#el = {
      progression: $("progression"), surtitre: $("surtitre"), titre: $("titre"), scene: $("scene"),
      attente: $("attente"), participation: $("participation"), urne: $("urne"),
      piedScelle: $("pied-scelle"), piedDepouillement: $("pied-depouillement"), piedResultat: $("pied-resultat"),
      enTete: $("en-tete"), ouverts: $("ouverts"), barreOuverts: $("barre-ouverts"),
      detail: $("detail"), bandeauTitre: $("bandeau-titre"),
      jauge: $("jauge"), barreParticipation: $("barre-participation"), pourcentage: $("pourcentage"),
    };
    this.#colonnes = new ColonnesEnDirect($("colonnes"), (index) => this.#detailler(index));
    this.#billes = new PluieDeBilles(this.#el.scene, this.#el.urne, this.#colonnes);
    this.#confettis = new Confettis($("confettis"));
    this.#minuterie = new Minuterie({ heures: $("heures"), minutes: $("minutes"), secondes: $("secondes") });
  }

  static async demarrer() {
    Traduction.appliquer();
    const ecran = new EcranEnDirect();
    const source = await SuiviElection.choisir();
    source.demarrer((situation) => situation && ecran.afficher(situation));
  }

  afficher(situation) {
    this.#situation = situation;
    if (situation.etat === "depouille" && situation.resultat) this.#resultat(situation);
    else if (situation.etat === "clos" || situation.etat === "depouille") this.#depouillement(situation);
    else this.#vote(situation);
  }

  // ---------- Avant l'ouverture et pendant le vote : tout est scellé ----------
  #vote(s) {
    const ouvert = s.etat === "ouvert";
    this.#entete(
      Traduction.t(ouvert ? "direct.surtitre-ouvert" : "direct.surtitre-attente", { titre: s.titre }),
      Traduction.t(ouvert ? "direct.titre-ouvert" : "direct.titre-attente")
    );
    this.#el.attente.hidden = false;
    this.#minuterie.viser(ouvert ? s.fin : s.ouverture);
    this.#jauge(s, ouvert);
    this.#scene("est-scelle");
    const options = Situation.options(s, null);
    this.#colonnes.preparer(options);
    this.#colonnes.afficher(options, { scelle: true });
    this.#pied("scelle");
  }

  // ---------- Dépouillement : les bulletins s'ouvrent un par un ----------
  #depouillement(s) {
    const d = s.depouillement || { ouverts: 0, total: s.votants, partiel: null, dernier: null };
    this.#entete(
      Traduction.t("direct.surtitre-clos", { heure: Nombres.heure(s.closLe || s.fin || Date.now()) }),
      Traduction.t("direct.titre-clos")
    );
    this.#el.attente.hidden = true;
    this.#el.jauge.hidden = true;
    this.#minuterie.arreter();
    this.#scene("est-depouillement");

    const options = Situation.options(s, d.partiel);
    const tete = d.partiel ? d.partiel.tete : [];
    this.#colonnes.preparer(options);
    this.#colonnes.afficher(options, { scelle: false, tete });
    if (d.ouverts > this.#ouverts && d.dernier !== undefined) this.#billes.lancer(d.dernier);
    this.#ouverts = d.ouverts;

    const noms = Situation.gagnants(s, d.partiel);
    this.#el.enTete.textContent = noms.length === 1 ? Traduction.t("direct.en-tete", { nom: noms[0] })
      : noms.length > 1 ? Traduction.t("direct.egalite") : "";
    this.#el.ouverts.textContent = Traduction.t("direct.ouverts", {
      ouverts: Nombres.entier(d.ouverts), total: Nombres.entier(d.total),
    });
    this.#el.barreOuverts.style.setProperty("--part", d.total ? d.ouverts / d.total : 0);
    this.#pied("depouillement");
  }

  // ---------- Résultat officiel ----------
  #resultat(s) {
    const r = s.resultat;
    const noms = Situation.gagnants(s, r);
    const titre = noms.length === 1 ? Traduction.t("direct.titre-gagnant", { nom: noms[0] })
      : Traduction.t("direct.titre-egalite", { noms: Nombres.liste(noms) });
    this.#entete(Traduction.t("direct.surtitre-resultat"), titre);
    this.#el.progression.classList.add("est-termine");
    this.#el.attente.hidden = true;
    this.#el.jauge.hidden = true;
    this.#minuterie.arreter();
    this.#scene("est-resultat");

    const options = Situation.options(s, r);
    this.#colonnes.preparer(options);
    this.#colonnes.afficher(options, { scelle: false, tete: r.tete });
    this.#confettis.lancer();
    this.#el.bandeauTitre.textContent = s.recu === "compte"
      ? Traduction.t("direct.compte")
      : Traduction.t("direct.verifie", { n: Nombres.entier(s.temoins) });
    this.#pied("resultat");
  }

  /** Jauge de participation : seul le nombre de votants est connu, jamais leurs choix. */
  #jauge(s, ouvert) {
    this.#el.jauge.hidden = !ouvert;
    if (!ouvert) return;
    const part = s.inscrits ? Math.min(1, s.votants / s.inscrits) : 0;
    this.#el.participation.textContent = Traduction.t("direct.participation", {
      votants: Nombres.entier(s.votants), inscrits: Nombres.entier(s.inscrits),
    });
    this.#el.pourcentage.textContent = Nombres.pourcent(part * 100, 0);
    this.#el.barreParticipation.style.setProperty("--part", part);
    this.#el.barreParticipation.classList.toggle("est-pleine", part >= 1);
    this.#el.barreParticipation.setAttribute("aria-valuenow", String(Math.round(part * 100)));
  }

  #detailler(index) {
    const s = this.#situation;
    if (!s || !s.resultat) return;
    const option = Situation.options(s, s.resultat).find((o) => o.index === index);
    this.#el.detail.textContent = Traduction.t("direct.detail-option", {
      nom: option.nom, voix: Nombres.voix(option.voix), pct: Nombres.pourcent(option.pctVotants),
    });
  }

  #entete(surtitre, titre) {
    this.#el.surtitre.textContent = surtitre;
    if (this.#el.titre.textContent !== titre) this.#el.titre.textContent = titre;
    document.title = `E-vote · ${titre}`;
  }

  #scene(etat) {
    this.#el.scene.classList.remove("est-scelle", "est-depouillement", "est-resultat");
    this.#el.scene.classList.add(etat);
    if (etat !== "est-resultat") {
      this.#confettis.retirer();
      this.#el.progression.classList.remove("est-termine");
    }
  }

  #pied(quoi) {
    this.#el.piedScelle.hidden = quoi !== "scelle";
    this.#el.piedDepouillement.hidden = quoi !== "depouillement";
    this.#el.piedResultat.hidden = quoi !== "resultat";
  }
}

EcranEnDirect.demarrer();