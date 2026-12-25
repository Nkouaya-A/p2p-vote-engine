/**
 * E-vote · Données des écrans après le vote : en direct, projection, résultats   Responsable : Bryan
 *
 * Aucun affichage ici : ce fichier fabrique une « situation » de l'élection que les écrans dessinent.
 * À charger après stockage.js et comptage.js (et empreinte.js pour le procès-verbal).
 *
 *   SuiviElection.choisir(options)        → la source à suivre : démo (?demo=…) ou élection de l'appareil (?e=…)
 *   source.demarrer(fonction)             → appelle fonction(situation) à chaque changement
 *   source.arreter()
 *
 *   new DemoElection(etape)               → chiffres des maquettes ; etape : avant, ouvert, depouillement, resultats, film
 *   new ElectionLocale(id, { rejouer })   → relit IndexedDB toutes les 2 secondes
 *   new Depouillement(fiche, votes, inscrits).jouer(surEtape, { duree }) → ouvre les bulletins un par un
 *   Depouillement.ouvrir(idElection, ordre) → à la clôture : ouvre, compte et range le résultat (pour le réseau)
 *   ProcesVerbal.construire(situation)    → le procès-verbal en objet (export JSON)
 *   ProcesVerbal.telecharger(situation)   → télécharge proces-verbal-<id>.json
 *
 * Situation :
 *   { id, titre, question, type, regle, choix: ["Amina Ndzié", …], voteBlanc,
 *     etat: "attente" | "ouvert" | "clos" | "depouille",
 *     ouverture, fin, closLe,                        (millisecondes)
 *     inscrits, votants, temoins, recu,              (recu : "compte", "en-attente", "sans-recu")
 *     depouillement: { ouverts, total, partiel, dernier } | null,   (pendant le dépouillement)
 *     resultat,                                      (résultat de Comptage, une fois dépouillé)
 *     registre: [{ empreinte, recuLe }], empreinteRegistre }
 */
class Situation {
  /** Accepte la fiche du contrat 6 comme celle de l'assistant (type « plusieurs », choix { nom, liste }). */
  static normaliserFiche(fiche = {}) {
    const choix = (fiche.choix || []).map((c) => (typeof c === "string" ? c : c.nom));
    const type = fiche.type === "plusieurs" ? "multiple" : fiche.type || "unique";
    let regle = fiche.regle || {};
    if (type === "multiple" && !regle.max) regle = { max: choix.length };
    if (type === "pondere" && !regle.points) regle = { points: 10 };
    return { ...fiche, type, regle, choix, voteBlanc: fiche.voteBlanc !== false };
  }

  /** Les colonnes à afficher, dans l'ordre des choix, puis le vote blanc. */
  static options(situation, resultat) {
    const parIndex = new Map((resultat ? resultat.options : []).map((o) => [o.index, o]));
    const liste = situation.choix.map((nom, index) => {
      const o = parIndex.get(index);
      return {
        index, nom, initiales: Situation.initiales(nom), classe: `est-option-${(index % 6) + 1}`,
        voix: o ? o.voix : 0, pctVotants: o ? o.pctVotants : 0, pctExprimes: o ? o.pctExprimes : 0, estBlanc: false,
      };
    });
    if (situation.voteBlanc) {
      liste.push({
        index: -1, nom: Traduction.t("commun.blanc"), initiales: "–", classe: "est-blanc",
        voix: resultat ? resultat.blancs : 0, pctVotants: resultat ? resultat.pctBlancs : 0, pctExprimes: null, estBlanc: true,
      });
    }
    return liste;
  }

  static gagnants(situation, resultat) {
    return resultat ? resultat.tete.map((i) => situation.choix[i]) : [];
  }

  static initiales(nom) {
    const mots = String(nom || "").trim().split(/\s+/).filter(Boolean);
    if (mots.length === 0) return "";
    return (mots[0][0] + (mots.length > 1 ? mots[mots.length - 1][0] : "")).toUpperCase();
  }
}

class Depouillement {
  #fiche;
  #votes;
  #inscrits;
  #arrete = false;

  constructor(fiche, votes, inscrits) {
    this.#fiche = Situation.normaliserFiche(fiche);
    this.#votes = votes;
    this.#inscrits = inscrits;
  }

  /** Ouvre les bulletins un par un : surEtape({ ouverts, total, partiel, dernier }) après chacun. */
  async jouer(surEtape, { duree = 20000 } = {}) {
    const comptage = new Comptage(this.#fiche, this.#inscrits);
    const total = this.#votes.length;
    const pause = total ? Math.min(400, duree / total) : 0;
    for (let i = 0; i < total && !this.#arrete; i++) {
      comptage.ajouter(this.#votes[i]);
      surEtape({ ouverts: i + 1, total, partiel: comptage.resultat(), dernier: this.#votes[i] });
      await new Promise((suite) => setTimeout(suite, pause));
    }
    return comptage.resultat();
  }

  arreter() {
    this.#arrete = true;
  }

  /** À la clôture (réseau, Titi) : ouvre les bulletins du registre, compte, et range le résultat. */
  static async ouvrir(idElection, ordre) {
    const election = await Stockage.lire("elections", idElection);
    const ligne = await Stockage.lire("fiches", idElection);
    const fiche = ligne && ligne.fiche ? ligne.fiche : ligne;
    const lignes = await Stockage.lireParIndex("bulletins", "idElection", idElection);
    const votes = await Securite.ouvrirBulletins(lignes.map((l) => l.bulletin), ordre, fiche);
    const inscrits = fiche.electeurs ?? fiche.tampons?.length ?? votes.length;
    const resultat = Comptage.depouiller(Situation.normaliserFiche(fiche), votes, inscrits);
    await Stockage.ecrire("elections", {
      ...election, etat: "depouille", votesOuverts: votes, resultat,
      closLe: election.closLe ?? Date.now(), depouilleLe: Date.now(),
    });
    return resultat;
  }
}

class DemoElection {
  static ETAPES = ["avant", "ouvert", "depouillement", "resultats", "film"];
  #etape;
  #fonction = null;
  #minuteurs = [];
  #depouillement = null;

  constructor(etape = "ouvert") {
    this.#etape = DemoElection.ETAPES.includes(etape) ? etape : "ouvert";
  }

  demarrer(fonction) {
    this.#fonction = fonction;
    const etape = this.#etape;
    if (etape === "avant") fonction(this.#base("attente"));
    if (etape === "ouvert") fonction(this.#base("ouvert"));
    if (etape === "resultats") fonction(this.#final());
    if (etape === "depouillement") this.#depouiller();
    if (etape === "film") {
      fonction(this.#base("ouvert"));
      this.#minuteurs.push(setTimeout(() => this.#depouiller(), 6000));
    }
  }

  arreter() {
    this.#minuteurs.forEach(clearTimeout);
    if (this.#depouillement) this.#depouillement.arreter();
  }

  // Les chiffres du procès-verbal des maquettes : 200 inscrits, 142 votants, 74 / 44 / 18 / 6.
  #base(etat) {
    const maintenant = Date.now();
    const prochaineHeure = new Date(maintenant);
    prochaineHeure.setHours(prochaineHeure.getHours() + 1, 0, 0, 0);
    return {
      id: "demo2027bd", titre: "Élection BDE 2027", question: "Qui doit présider le bureau ?",
      type: "unique", regle: {}, choix: ["Amina Ndzié", "Paul Essomba", "Brice Kamga"], voteBlanc: true,
      etat,
      ouverture: etat === "attente" ? prochaineHeure.getTime() : new Date(2027, 0, 18, 14, 0).getTime(),
      fin: maintenant + (2 * 3600 + 14 * 60 + 36) * 1000,
      closLe: new Date(2027, 0, 18, 18, 0).getTime(),
      inscrits: 200, votants: 142, temoins: 148, recu: "compte",
      depouillement: null, resultat: null,
      registre: [], empreinteRegistre: "8F3K-QX2M-T7ZA",
    };
  }

  #votes() {
    const votes = [
      ...Array.from({ length: 74 }, () => [1, 0, 0]),
      ...Array.from({ length: 44 }, () => [0, 1, 0]),
      ...Array.from({ length: 18 }, () => [0, 0, 1]),
      ...Array.from({ length: 6 }, () => [0, 0, 0]),
    ];
    // Mélange toujours identique (graine fixe) : la démo se rejoue de la même façon.
    let graine = 2027;
    const hasard = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let i = votes.length - 1; i > 0; i--) {
      const j = Math.floor(hasard() * (i + 1));
      [votes[i], votes[j]] = [votes[j], votes[i]];
    }
    return votes;
  }

  #registre(base) {
    if (typeof Empreinte === "undefined") return base;
    let instant = base.ouverture + 131000;
    const registre = Array.from({ length: base.votants }, (_, i) => {
      instant += 37000 + ((i * 7919) % 61000);
      return { empreinte: Empreinte.calculer(`bulletin-demo-${i}`), recuLe: instant };
    });
    const empreinteRegistre = Empreinte.versCode(Empreinte.duRegistre(registre.map((l) => l.empreinte))).slice(0, 14);
    return { ...base, registre, empreinteRegistre };
  }

  #final() {
    const base = this.#registre(this.#base("depouille"));
    return { ...base, resultat: Comptage.depouiller(base, this.#votes(), base.inscrits) };
  }

  async #depouiller() {
    const base = this.#base("clos");
    const duree = Number(new URLSearchParams(location.search).get("duree")) || 24000;
    this.#depouillement = new Depouillement(base, this.#votes(), base.inscrits);
    await this.#depouillement.jouer((etape) => this.#fonction({ ...base, depouillement: etape }), { duree });
    this.#minuteurs.push(setTimeout(() => this.#fonction(this.#final()), 1200));
  }
}

class ElectionLocale {
  #id;
  #fonction = null;
  #minuteur = null;
  #depouillement = null; // rejeu en cours
  #rejoue = false;

  /** rejouer : false pour le procès-verbal, qui n'a pas besoin de l'animation. */
  constructor(idElection, { rejouer = true } = {}) {
    this.#id = idElection;
    this.#rejoue = !rejouer;
  }

  demarrer(fonction) {
    this.#fonction = fonction;
    this.#lire();
    this.#minuteur = setInterval(() => this.#lire(), 2000);
  }

  arreter() {
    clearInterval(this.#minuteur);
    if (this.#depouillement) this.#depouillement.arreter();
  }

  async #lire() {
    if (this.#depouillement) return; // le rejeu du dépouillement envoie lui-même les situations
    const situation = await this.#situation();
    if (!situation) return this.#fonction(null);

    const election = await Stockage.lire("elections", this.#id);
    const recent = election.depouilleLe && Date.now() - election.depouilleLe < 60000;
    if (situation.etat === "depouille" && election.votesOuverts && recent && !this.#rejoue) {
      // Dépouillement tout juste terminé : on le rejoue bulletin par bulletin (BF30).
      this.#rejoue = true;
      const base = { ...situation, etat: "clos", resultat: null };
      this.#depouillement = new Depouillement(situation, election.votesOuverts, situation.inscrits);
      const duree = Math.min(20000, election.votesOuverts.length * 150);
      await this.#depouillement.jouer((etape) => this.#fonction({ ...base, depouillement: etape }), { duree });
      this.#depouillement = null;
    }
    this.#fonction(situation);
  }

  async #situation() {
    const election = await Stockage.lire("elections", this.#id);
    if (!election) return null;
    const ligne = await Stockage.lire("fiches", this.#id);
    const fiche = Situation.normaliserFiche((ligne && ligne.fiche) || ligne || {});
    const lignes = await Stockage.lireParIndex("bulletins", "idElection", this.#id);
    const registre = lignes.map((l) => ({ empreinte: l.empreinte, recuLe: l.recuLe }));

    return {
      id: this.#id, titre: fiche.titre || election.titre || "", question: fiche.question || "",
      type: fiche.type, regle: fiche.regle, choix: fiche.choix, voteBlanc: fiche.voteBlanc,
      etat: election.etat || "attente",
      ouverture: election.ouvertLe ?? election.creeLe ?? null, fin: fiche.fin ?? null, closLe: election.closLe ?? null,
      inscrits: fiche.electeurs ?? fiche.tampons?.length ?? election.inscrits ?? 0,
      votants: lignes.length,
      temoins: typeof Reseau !== "undefined" && Reseau.nombreTemoins ? Reseau.nombreTemoins() : 0,
      recu: await ElectionLocale.#recu(this.#id),
      depouillement: null,
      resultat: election.resultat ?? null,
      registre,
      empreinteRegistre: typeof Empreinte !== "undefined" && registre.length
        ? Empreinte.versCode(Empreinte.duRegistre(registre.map((l) => l.empreinte))).slice(0, 14)
        : null,
    };
  }

  static async #recu(id) {
    if (typeof Recu === "undefined") return "sans-recu";
    if (await Recu.estCompte(id)) return "compte";
    return (await Recu.lire(id)) ? "en-attente" : "sans-recu";
  }
}

class SuiviElection {
  static estDemo() {
    return new URLSearchParams(location.search).has("demo");
  }

  /** ?demo=ouvert (ou 1), ?demo=avant, ?demo=depouillement, ?demo=resultats, ?demo=film ; sinon ?e=<id>. */
  static async choisir(options = {}) {
    const parametres = new URLSearchParams(location.search);
    if (parametres.has("demo")) return new DemoElection(parametres.get("demo"));
    let id = parametres.get("e");
    if (!id && typeof Reprise !== "undefined") id = await Reprise.electionCourante();
    if (!id) {
      const elections = await Stockage.lireTout("elections");
      id = elections.length ? elections[elections.length - 1].id : null;
    }
    return id ? new ElectionLocale(id, options) : new DemoElection("ouvert");
  }

  /** Garde le mode de la page (démo ou élection) dans les liens vers les autres écrans. */
  static suffixe(situation, etapeDemo = "resultats") {
    return SuiviElection.estDemo() ? `?demo=${etapeDemo}` : `?e=${encodeURIComponent(situation.id)}`;
  }
}

class ProcesVerbal {
  static reference(situation) {
    const annee = new Date(situation.closLe || Date.now()).getFullYear();
    return `EV-${annee}-${String(situation.id).toUpperCase()}`;
  }

  static construire(situation) {
    const r = situation.resultat;
    return {
      v: 1,
      reference: ProcesVerbal.reference(situation),
      election: {
        id: situation.id, titre: situation.titre, question: situation.question,
        type: situation.type, regle: situation.regle, choix: situation.choix,
      },
      dates: { ouverture: situation.ouverture, cloture: situation.closLe, genereLe: Date.now() },
      chiffres: {
        inscrits: r.inscrits, votants: r.votants, abstentions: r.abstentions, participation: r.participation,
        blancs: r.blancs, nuls: r.nuls, exprimes: r.exprimes,
      },
      resultats: r.options
        .slice()
        .sort((a, b) => a.index - b.index)
        .map((o) => ({ option: o.nom, voix: o.voix, pctVotants: o.pctVotants, pctExprimes: o.pctExprimes })),
      gagnants: Situation.gagnants(situation, r),
      egalite: r.egalite,
      integrite: {
        appareils: situation.temoins,
        empreinteRegistre: situation.empreinteRegistre,
        bulletins: situation.registre.map((l, i) => ({ numero: i + 1, empreinte: l.empreinte, recuLe: l.recuLe })),
      },
    };
  }

  static telecharger(situation) {
    const texte = JSON.stringify(ProcesVerbal.construire(situation), null, 2);
    const adresse = URL.createObjectURL(new Blob([texte], { type: "application/json" }));
    const lien = document.createElement("a");
    lien.href = adresse;
    lien.download = `proces-verbal-${situation.id}.json`;
    document.body.append(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(adresse), 1000);
  }
}