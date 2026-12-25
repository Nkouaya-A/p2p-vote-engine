/**
 * E-vote · Comptage des voix                                     Responsable : Adriana
 *
 * Reçoit les votes ouverts par Securite.ouvrirBulletins (un tableau de nombres par bulletin,
 * ou null pour un bulletin nul) et calcule les résultats du procès-verbal (BF29).
 *
 * Utilisation :
 *   const comptage = new Comptage(fiche, inscrits);   // fiche = contrat 6
 *   comptage.ajouter(votes);                          // un bulletin à la fois (dépouillement en direct)
 *   comptage.ajouterTous(listeDeVotes);
 *   comptage.resultat();                              // → voir la forme plus bas
 *
 *   Comptage.depouiller(fiche, listeDeVotes, inscrits) → le résultat en une seule ligne
 *   Comptage.pourcentage(partie, total)                → nombre à une décimale (52.1), 0 si total = 0
 *
 * Forme du résultat :
 *   { inscrits, votants, abstentions, participation,
 *     blancs, nuls, exprimes, pctBlancs,
 *     options: [{ index, nom, voix, pctVotants, pctExprimes }],   // triées, la plus forte d'abord
 *     tete: [index…], egalite, gagnant }                           // gagnant = nom, ou null
 *
 * Règles (contrat 7) :
 *   - null, mauvaise longueur, nombre négatif ou non entier, règle de la fiche non respectée → nul ;
 *   - que des 0 → blanc ;
 *   - exprimés = votants − blancs − nuls ;
 *   - « unique » et « multiple » : 1 voix par case cochée ; « pondere » : les points s'additionnent
 *     et pctExprimes = part des points distribués (pctVotants vaut alors null).
 */
class Comptage {
  #fiche;
  #inscrits;
  #voix;
  #votants = 0;
  #blancs = 0;
  #nuls = 0;

  constructor(fiche, inscrits) {
    if (!fiche || !Array.isArray(fiche.choix)) throw new Error("Comptage : fiche invalide");
    if (!["unique", "multiple", "pondere"].includes(fiche.type)) {
      throw new Error(`Comptage : type de scrutin inconnu « ${fiche.type} »`);
    }
    // Sans sa règle, chaque bulletin serait compté nul sans rien dire (relecture, point 4).
    if (fiche.type === "multiple" && !(Number.isInteger(fiche.regle?.max) && fiche.regle.max > 0)) {
      throw new Error("Comptage : regle.max manquante pour un vote à plusieurs choix");
    }
    if (fiche.type === "pondere" && !(Number.isInteger(fiche.regle?.points) && fiche.regle.points > 0)) {
      throw new Error("Comptage : regle.points manquante pour un vote pondéré");
    }
    if (!Number.isInteger(inscrits) || inscrits < 0) throw new Error("Comptage : nombre d'inscrits invalide");
    this.#fiche = fiche;
    this.#inscrits = inscrits;
    this.#voix = new Array(fiche.choix.length).fill(0);
  }

  static pourcentage(partie, total) {
    if (!total) return 0;
    return Math.round((partie / total) * 1000) / 10;
  }

  static depouiller(fiche, listeDeVotes, inscrits) {
    const comptage = new Comptage(fiche, inscrits);
    comptage.ajouterTous(listeDeVotes);
    return comptage.resultat();
  }

  // Renvoie "valide", "blanc" ou "nul" : utile aussi pour l'écran de dépouillement.
  classer(votes) {
    if (!this.#estConforme(votes)) return "nul";
    return votes.every((n) => n === 0) ? "blanc" : "valide";
  }

  ajouter(votes) {
    this.#votants++;
    const sorte = this.classer(votes);
    if (sorte === "nul") this.#nuls++;
    else if (sorte === "blanc") this.#blancs++;
    else votes.forEach((n, i) => (this.#voix[i] += n));
    return sorte;
  }

  ajouterTous(listeDeVotes) {
    for (const votes of listeDeVotes) this.ajouter(votes);
    return this;
  }

  resultat() {
    const votants = this.#votants;
    const exprimes = votants - this.#blancs - this.#nuls;
    const pondere = this.#fiche.type === "pondere";
    const totalPoints = this.#voix.reduce((somme, n) => somme + n, 0);

    const options = this.#fiche.choix
      .map((nom, index) => {
        const voix = this.#voix[index];
        return {
          index,
          nom,
          voix,
          pctVotants: pondere ? null : Comptage.pourcentage(voix, votants),
          pctExprimes: Comptage.pourcentage(voix, pondere ? totalPoints : exprimes),
        };
      })
      .sort((a, b) => b.voix - a.voix || a.index - b.index);

    const meilleur = options.length ? options[0].voix : 0;
    const tete = meilleur > 0 ? options.filter((o) => o.voix === meilleur).map((o) => o.index) : [];
    const egalite = tete.length > 1;

    return {
      inscrits: this.#inscrits,
      votants,
      abstentions: Math.max(0, this.#inscrits - votants),
      participation: Comptage.pourcentage(votants, this.#inscrits),
      blancs: this.#blancs,
      nuls: this.#nuls,
      exprimes,
      pctBlancs: Comptage.pourcentage(this.#blancs, votants),
      options,
      tete,
      egalite,
      gagnant: tete.length === 1 ? this.#fiche.choix[tete[0]] : null,
    };
  }

  // Même règles que Securite.voteValide (contrat 7), sans dépendre de securite.js.
  #estConforme(votes) {
    const fiche = this.#fiche;
    if (!Array.isArray(votes) || votes.length !== fiche.choix.length) return false;
    if (!votes.every((n) => Number.isInteger(n) && n >= 0)) return false;
    const total = votes.reduce((somme, n) => somme + n, 0);
    if (fiche.type === "unique") return votes.every((n) => n <= 1) && total <= 1;
    if (fiche.type === "multiple") return votes.every((n) => n <= 1) && total <= fiche.regle.max;
    return total <= fiche.regle.points;
  }
}