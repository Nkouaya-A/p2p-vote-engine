/**
 * E-vote · Projection sur l'écran de la salle                      Responsable : Bryan
 * Page : pages/projection.html · BF32
 *
 *   EcranProjection   montre une des quatre vues selon l'état de l'élection :
 *                     avant l'ouverture · vote ouvert (QR code, participation) · dépouillement · résultats
 *   Le contenu des votes n'est jamais affiché avant la clôture : seule la participation est visible.
 */
class EcranProjection {
  static VUES = { attente: "vue-avant", ouvert: "vue-ouvert", clos: "vue-depouillement", depouille: "vue-resultats" };
  #el;
  #minuterie;
  #qrPour = "";
  #resultatAffiche = "";

  constructor() {
    const $ = (id) => document.getElementById(id);
    this.#el = {
      etat: $("etat"), qr: $("qr"), votants: $("votants"), sur: $("sur"), barreParticipation: $("barre-participation"),
      dejaVote: $("deja-vote"), temoins: $("temoins"), ouvreA: $("ouvre-a"),
      ouverts: $("ouverts"), barreOuverts: $("barre-ouverts"),
      gagnantAvatar: $("gagnant-avatar"), gagnantNom: $("gagnant-nom"), gagnantPhrase: $("gagnant-phrase"), gagnantVoix: $("gagnant-voix"),
      barres: $("barres"), piedParticipation: $("pied-participation"), piedVotants: $("pied-votants"),
      piedBlancs: $("pied-blancs"), piedVerifie: $("pied-verifie"),
    };
    this.#minuterie = new Minuterie({ heures: $("heures"), minutes: $("minutes"), secondes: $("secondes") });
  }

  static async demarrer() {
    Traduction.appliquer();
    Toile.adapter(document.getElementById("toile"));
    const ecran = new EcranProjection();
    // Spectateur : sur l'ordinateur de l'organisateur, le tableau de bord reste l'hôte du réseau.
    const source = await SuiviElection.choisir({ reseau: "spectateur" });
    source.demarrer((situation) => situation && ecran.afficher(situation));
  }

  afficher(s) {
    const vue = EcranProjection.VUES[s.etat] || "vue-avant";
    // Dépouillé, mais le résultat n'est pas encore là : on reste sur le dépouillement.
    const voulue = s.etat === "depouille" && !s.resultat ? "vue-depouillement" : vue;
    for (const id of Object.values(EcranProjection.VUES)) document.getElementById(id).hidden = id !== voulue;

    document.querySelectorAll('[data-champ="titre"]').forEach((e) => (e.textContent = s.titre));
    document.querySelectorAll('[data-champ="question"]').forEach((e) => (e.textContent = s.question));
    document.title = `E-vote · ${s.titre}`;

    if (voulue === "vue-avant") this.#avant(s);
    else if (voulue === "vue-ouvert") this.#ouvert(s);
    else if (voulue === "vue-depouillement") this.#depouillement(s);
    else this.#resultat(s);
  }

  #etat(cle, classe) {
    this.#el.etat.textContent = Traduction.t(cle);
    this.#el.etat.className = `ev-etat ${classe || ""}`;
  }

  #avant(s) {
    this.#etat("etat.bientot");
    this.#el.ouvreA.textContent = Traduction.t("projection.ouvre-a", { heure: Nombres.heure(s.ouverture) });
  }

  #ouvert(s) {
    this.#etat("etat.ouvert", "est-officiel");
    const part = s.inscrits ? Math.min(1, s.votants / s.inscrits) : 0;
    this.#el.votants.textContent = Nombres.entier(s.votants);
    this.#el.sur.textContent = Traduction.t("projection.sur", { n: Nombres.entier(s.inscrits) });
    this.#el.barreParticipation.style.setProperty("--part", part);
    this.#el.dejaVote.textContent = Traduction.t("projection.deja-vote", { pct: Nombres.pourcent(part * 100, 0) });
    this.#el.temoins.textContent = Traduction.t("projection.temoins", { n: Nombres.entier(s.temoins) });
    this.#minuterie.viser(s.fin);

    // Le QR code mène à la page En direct de cette élection (spectateur) ; on ne le refait que s'il change.
    const adresse = new URL("en-direct.html", location.href).href + SuiviElection.suffixe(s, "ouvert");
    if (adresse !== this.#qrPour) {
      this.#qrPour = adresse;
      QRSalle.placer(this.#el.qr, adresse, Traduction.t("projection.suivez"));
    }
  }

  #depouillement(s) {
    this.#etat("etat.clos", "est-clos");
    this.#minuterie.arreter();
    const d = s.depouillement || { ouverts: 0, total: s.votants };
    this.#el.ouverts.textContent = Traduction.t("projection.x-sur-y", { x: Nombres.entier(d.ouverts), y: Nombres.entier(d.total) });
    this.#el.barreOuverts.style.setProperty("--part", d.total ? d.ouverts / d.total : 0);
  }

  #resultat(s) {
    this.#etat("etat.officiel", "est-officiel");
    this.#minuterie.arreter();
    const r = s.resultat;
    // Relu toutes les 2 secondes : on ne redessine que si les chiffres ont changé.
    const signature = JSON.stringify([r, s.temoins]);
    if (signature === this.#resultatAffiche) return;
    this.#resultatAffiche = signature;

    const options = Situation.options(s, r);
    const noms = Situation.gagnants(s, r);
    const premiere = options.filter((o) => r.tete.includes(o.index))[0] || options[0];
    this.#el.gagnantAvatar.className = `ev-gagnant-avatar ${premiere.classe}`;
    this.#el.gagnantAvatar.textContent = noms.length === 1 ? premiere.initiales : "=";
    this.#el.gagnantNom.textContent = Nombres.liste(noms);
    this.#el.gagnantPhrase.textContent = Traduction.t(noms.length === 1 ? "projection.remporte" : "projection.ex-aequo");
    this.#el.gagnantVoix.textContent = Traduction.t("projection.pastille-gagnant", {
      pct: Nombres.pourcent(premiere.pctVotants, 0), voix: Nombres.voix(premiere.voix),
    });

    const barres = options.map((o) => {
      const barre = Modele.remplir(Modele.cloner("gabarit-barre-salle"), {
        nom: o.nom,
        chiffres: Traduction.t("projection.ligne-option", { pct: Nombres.pourcent(o.pctVotants, 0), voix: Nombres.voix(o.voix) }),
      });
      barre.classList.add(o.classe);
      barre.querySelector(".ev-avancement").style.setProperty("--part", o.pctVotants / 100);
      return barre;
    });
    this.#el.barres.replaceChildren(...barres);

    this.#el.piedParticipation.textContent = Traduction.t("projection.pied-participation", { pct: Nombres.pourcent(r.participation, 0) });
    this.#el.piedVotants.textContent = Traduction.t("projection.pied-votants", { votants: Nombres.entier(r.votants), inscrits: Nombres.entier(r.inscrits) });
    this.#el.piedBlancs.textContent = Traduction.t("projection.pied-blancs", { n: Nombres.entier(r.blancs) });
    this.#el.piedVerifie.textContent = Traduction.t("direct.verifie", { n: Nombres.entier(s.temoins) });
  }
}

EcranProjection.demarrer();
