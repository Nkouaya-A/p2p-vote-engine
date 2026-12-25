/**
 * E-vote · Écran « Résultats » de l'organisateur (ordinateur)      Responsable : Bryan
 * Page : pages/resultats.html · BF30 (dépouillement, résultats), BF31 (procès-verbal)
 *
 *   LegendeVoix       une ligne par option : nom, pourcentage, voix, barre
 *   DonutVoix         l'anneau de la répartition des voix (Chart.js)
 *   EcranResultats    dépouillement en cours, puis résultats et exports
 */
class LegendeVoix {
  #liste;

  constructor(liste) {
    this.#liste = liste;
  }

  /** Renvoie les éléments créés : le donut y lit la couleur de chaque option. */
  afficher(options) {
    const plusGrand = Math.max(1, ...options.map((o) => o.pctVotants));
    const lignes = options.map((option) => {
      const ligne = Modele.remplir(Modele.cloner("gabarit-legende"), {
        nom: option.nom,
        chiffres: Traduction.t("resultats.option-detail", {
          pct: Nombres.pourcent(option.pctVotants, 0), voix: Nombres.voix(option.voix),
        }),
      });
      ligne.classList.add(option.classe);
      ligne.querySelector(".ev-avancement").style.setProperty("--part", (option.pctVotants / plusGrand) * 0.94);
      return ligne;
    });
    this.#liste.replaceChildren(...lignes);
    return lignes;
  }
}

class DonutVoix {
  #canvas;
  #graphique = null;

  constructor(canvas) {
    this.#canvas = canvas;
  }

  /** couleurs : lues sur les pastilles de la légende, pour suivre la charte et le thème. */
  afficher(options, lignes) {
    const couleurs = lignes.map((ligne) => getComputedStyle(ligne.querySelector(".ev-point")).backgroundColor);
    const fond = getComputedStyle(document.body).getPropertyValue("--ev-surface").trim();
    const donnees = {
      labels: options.map((o) => o.nom),
      datasets: [{ data: options.map((o) => o.voix), backgroundColor: couleurs, borderColor: fond, borderWidth: 3 }],
    };
    if (this.#graphique) {
      this.#graphique.data = donnees;
      this.#graphique.update();
      return;
    }
    this.#graphique = new Chart(this.#canvas, {
      type: "doughnut",
      data: donnees,
      options: {
        cutout: "68%", responsive: false, animation: { duration: 900 },
        plugins: { legend: { display: false }, tooltip: { enabled: true } },
      },
    });
  }
}

class EcranResultats {
  #el;
  #legende;
  #donut;
  #situation = null;
  #affiche = "";

  constructor() {
    const $ = (id) => document.getElementById(id);
    this.#el = {
      contexte: $("contexte"), vueDepouillement: $("vue-depouillement"), vueResultats: $("vue-resultats"),
      ouverts: $("ouverts"), barreOuverts: $("barre-ouverts"), etapeClos: $("etape-clos"), etapeRegistres: $("etape-registres"),
      titre: $("titre"), sousTitre: $("sous-titre"), exporterJson: $("exporter-json"),
      versionImprimable: $("version-imprimable"), pdf: $("proces-verbal-pdf"), donutVotants: $("donut-votants"),
      verifie: $("verifie"), empreinteRegistre: $("empreinte-registre"), voirBulletins: $("voir-bulletins"),
      chiffres: {
        inscrits: $("chiffre-inscrits"), votants: $("chiffre-votants"), participation: $("chiffre-participation"),
        abstentions: $("chiffre-abstentions"), blancs: $("chiffre-blancs"), nuls: $("chiffre-nuls"), exprimes: $("chiffre-exprimes"),
      },
    };
    this.#legende = new LegendeVoix($("legende"));
    this.#donut = new DonutVoix($("donut"));
    this.#el.exporterJson.addEventListener("click", () => this.#situation && ProcesVerbal.telecharger(this.#situation));
  }

  static async demarrer() {
    Traduction.appliquer();
    const ecran = new EcranResultats();
    const source = await SuiviElection.choisir();
    source.demarrer((situation) => situation && ecran.afficher(situation));
  }

  afficher(s) {
    this.#situation = s;
    this.#el.contexte.textContent = s.titre;
    if (s.etat === "attente" || s.etat === "ouvert") {
      // Pas encore clos : l'organisateur retourne à son tableau de bord.
      location.replace(`${Navigation.url("organisateur-tableau-de-bord")}?e=${encodeURIComponent(s.id)}`);
      return;
    }
    if (s.etat === "depouille" && s.resultat) this.#resultats(s);
    else this.#depouillement(s);
  }

  #depouillement(s) {
    this.#el.vueDepouillement.hidden = false;
    this.#el.vueResultats.hidden = true;
    const d = s.depouillement || { ouverts: 0, total: s.votants };
    this.#el.ouverts.textContent = Traduction.t("projection.x-sur-y", { x: Nombres.entier(d.ouverts), y: Nombres.entier(d.total) });
    this.#el.barreOuverts.style.setProperty("--part", d.total ? d.ouverts / d.total : 0);
    this.#el.etapeClos.textContent = Traduction.t("resultats.etape-clos", { heure: Nombres.heure(s.closLe || Date.now()) });
    this.#el.etapeRegistres.textContent = Traduction.t("resultats.etape-registres-detail", { n: Nombres.entier(s.temoins) });
  }

  #resultats(s) {
    this.#el.vueDepouillement.hidden = true;
    this.#el.vueResultats.hidden = false;
    // La situation est relue toutes les 2 secondes : on ne redessine que si les chiffres ont changé.
    const empreinte = JSON.stringify([s.resultat, s.empreinteRegistre, s.temoins]);
    if (empreinte === this.#affiche) return;
    this.#affiche = empreinte;

    const r = s.resultat;
    const noms = Situation.gagnants(s, r);
    this.#el.titre.textContent = noms.length === 1
      ? Traduction.t("direct.titre-gagnant", { nom: noms[0] })
      : Traduction.t("direct.titre-egalite", { noms: Nombres.liste(noms) });
    this.#el.sousTitre.textContent = Traduction.t("resultats.sous-titre", {
      date: Nombres.date(s.closLe), heure: Nombres.heure(s.closLe),
      votants: Nombres.entier(r.votants), inscrits: Nombres.entier(r.inscrits),
    });

    const options = Situation.options(s, r);
    const lignes = this.#legende.afficher(options);
    this.#donut.afficher(options, lignes);
    this.#el.donutVotants.textContent = Nombres.entier(r.votants);

    const c = this.#el.chiffres;
    c.inscrits.textContent = Nombres.entier(r.inscrits);
    c.votants.textContent = Nombres.entier(r.votants);
    c.participation.textContent = Nombres.pourcent(r.participation, 0);
    c.abstentions.textContent = Nombres.entier(r.abstentions);
    c.blancs.textContent = Nombres.entier(r.blancs);
    c.nuls.textContent = Nombres.entier(r.nuls);
    c.exprimes.textContent = Nombres.entier(r.exprimes);

    this.#el.verifie.textContent = Traduction.t("direct.verifie", { n: Nombres.entier(s.temoins) });
    this.#el.empreinteRegistre.textContent = Traduction.t("resultats.registres", { code: s.empreinteRegistre || "—" });
    this.#el.voirBulletins.textContent = `${Traduction.t("resultats.voir-bulletins", { n: Nombres.entier(r.votants) })} →`;

    const adressePV = new URL("../imprimables/proces-verbal.html", location.href).href + SuiviElection.suffixe(s);
    this.#el.versionImprimable.href = adressePV;
    this.#el.pdf.href = `${adressePV}&imprimer=1`;
    this.#el.voirBulletins.href = `${adressePV}#annexe`;
  }
}

EcranResultats.demarrer();