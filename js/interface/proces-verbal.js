/**
 * E-vote · Procès-verbal imprimable                               Responsable : Bryan
 * Page : imprimables/proces-verbal.html · BF31 (HTML imprimable, PDF par l'impression, JSON)
 *
 *   DocumentProcesVerbal   remplit le procès-verbal à partir de la situation finale de l'élection
 *   ?imprimer=1 dans l'adresse ouvre directement la fenêtre d'impression (bouton « Procès-verbal (PDF) »).
 *   Une fois le procès-verbal exporté (JSON ou impression), les clés et les tampons de l'organisateur
 *   sont effacés de l'appareil (BF24, CleOrganisateur.effacerApresProcesVerbal) ; les résultats restent.
 */
class DocumentProcesVerbal {
  #situation = null;
  #source = null;
  #rempli = false;

  constructor() {
    document.getElementById("imprimer").addEventListener("click", () => window.print());
    document.getElementById("exporter-json").addEventListener("click", () => {
      if (!this.#situation) return;
      ProcesVerbal.telecharger(this.#situation);
      this.#effacerCles();
    });
    // « Imprimer ou enregistrer en PDF » : la fenêtre d'impression vient de se fermer.
    window.addEventListener("afterprint", () => this.#effacerCles());
  }

  static async demarrer() {
    Traduction.appliquer();
    const documentPV = new DocumentProcesVerbal();
    documentPV.#source = await SuiviElection.choisir({ rejouer: false, reseau: false });
    documentPV.#source.demarrer((situation) => documentPV.recevoir(situation));
  }

  recevoir(s) {
    // On n'écrit le procès-verbal qu'une fois, sur le résultat définitif.
    if (!s || this.#rempli || s.etat !== "depouille" || !s.resultat) return;
    this.#rempli = true;
    this.#source.arreter();
    this.#situation = s;
    this.#remplir(s);
    this.#imprimerSiDemande();
  }

  #remplir(s) {
    const r = s.resultat;
    const champ = (id, texte) => (document.getElementById(id).textContent = texte);
    const dateHeure = (ms) => (ms ? Traduction.t("pv.date-heure", { date: Nombres.date(ms), heure: Nombres.heure(ms) }) : "—");

    document.title = `${Traduction.t("pv.titre-document")} · ${s.titre}`;
    champ("reference", `${Traduction.langue() === "en" ? "Ref." : "Réf."} ${ProcesVerbal.reference(s)}`);
    champ("titre", s.titre);
    champ("question", Traduction.t("pv.question", { question: s.question }));
    champ("type", DocumentProcesVerbal.#type(s));
    champ("ouverture", dateHeure(s.ouverture));
    champ("cloture", dateHeure(s.closLe));
    champ("inscrits", Nombres.entier(r.inscrits));
    champ("votants", Traduction.t("pv.votants-pct", { votants: Nombres.entier(r.votants), pct: Nombres.pourcent(r.participation, 0) }));
    champ("abstentions", Nombres.entier(r.abstentions));
    champ("blancs", Nombres.entier(r.blancs));
    champ("nuls", Nombres.entier(r.nuls));
    champ("exprimes", Nombres.entier(r.exprimes));

    const lignes = Situation.options(s, r).map((o) => Modele.remplir(Modele.cloner("gabarit-ligne-resultat"), {
      option: o.nom, voix: Nombres.entier(o.voix), votants: Nombres.pourcent(o.pctVotants),
      exprimes: o.estBlanc ? "—" : Nombres.pourcent(o.pctExprimes),
    }));
    document.getElementById("lignes-resultats").replaceChildren(...lignes);

    const gagnants = Situation.gagnants(s, r);
    const voixGagnant = Nombres.voix(r.options[0] ? r.options[0].voix : 0);
    champ("phrase-resultat", gagnants.length === 1
      ? Traduction.t("pv.resultat-gagnant", { nom: gagnants[0], voix: voixGagnant })
      : Traduction.t("pv.resultat-egalite", { noms: Nombres.liste(gagnants), voix: voixGagnant }));

    champ("integrite", Traduction.t("pv.integrite-texte", {
      n: Nombres.entier(s.temoins), code: s.empreinteRegistre || "—", total: Nombres.entier(s.registre.length),
    }));
    const annexe = s.registre.map((ligne, i) => Modele.remplir(Modele.cloner("gabarit-ligne-annexe"), {
      numero: String(i + 1).padStart(3, "0"),
      empreinte: Empreinte.versCode(ligne.empreinte).slice(0, 14),
      heure: DocumentProcesVerbal.#heurePrecise(ligne.recuLe),
    }));
    document.getElementById("lignes-annexe").replaceChildren(...annexe);
    champ("genere", Traduction.t("pv.genere", { date: Nombres.date(Date.now()), heure: Nombres.heure(Date.now()) }));
  }

  static #type(s) {
    if (s.type === "multiple") return Traduction.t("pv.type-multiple", { max: s.regle.max });
    if (s.type === "pondere") return Traduction.t("pv.type-pondere", { points: s.regle.points });
    return Traduction.t("pv.type-unique");
  }

  static #heurePrecise(ms) {
    if (!ms) return "—";
    const d = new Date(ms);
    return Traduction.t("pv.heure-precise", {
      h: d.getHours(), m: Nombres.deuxChiffres(d.getMinutes()), s: Nombres.deuxChiffres(d.getSeconds()),
    });
  }

  /** BF24 : sur l'appareil de l'organisateur, une élection dépouillée n'a plus besoin de ses clés. */
  async #effacerCles() {
    const s = this.#situation;
    if (!s || SuiviElection.estDemo() || typeof CleOrganisateur === "undefined") return;
    const election = await Stockage.lire("elections", s.id);
    if (!election || election.role !== "organisateur" || election.etat !== "depouille") return;
    if (!(await Stockage.lire("cles", s.id)) && !(await Stockage.lire("cartes", s.id))) return; // déjà fait
    if (await CleOrganisateur.effacerApresProcesVerbal(s.id)) {
      const message = document.getElementById("cles-effacees");
      message.textContent = Traduction.t("pv.cles-effacees");
      message.hidden = false;
    }
  }

  async #imprimerSiDemande() {
    if (new URLSearchParams(location.search).get("imprimer") !== "1") return;
    await document.fonts.ready;
    setTimeout(() => window.print(), 300);
  }
}

DocumentProcesVerbal.demarrer();