/**
 * E-vote · Vérification automatique du reçu                     Responsable : Adriana
 *
 * L'électeur n'a rien à faire : dès que son bulletin arrive dans le registre de son téléphone,
 * l'écran passe à « ✓ Votre vote a été compté » (BF19). À charger après stockage.js et empreinte.js.
 *
 * États possibles :
 *   "sans-recu"   : ce téléphone n'a pas voté dans cette élection ;
 *   "en-attente"  : le reçu existe, le bulletin n'est pas encore dans le registre, ou attend son accusé ;
 *   "compte"      : le bulletin du reçu est dans le registre ;
 *   "absent"      : l'élection est close et le bulletin n'est pas dans le registre (à signaler).
 *
 * Utilisation :
 *   const suivi = new VerificationRecu(idElection, {
 *     surChangement: (etat, recu) => { … },     // appelée à chaque changement d'état
 *     estClose: async () => false,                // dit si l'élection est close (fourni par l'écran)
 *     intervalle: 3000,                           // millisecondes entre deux vérifications
 *   });
 *   suivi.demarrer();     suivi.arreter();     await suivi.verifier();
 *
 *   VerificationRecu.etat(idElection, close)        → Promise<{ etat, recu }>
 *   VerificationRecu.codeDansRegistre(code, empreintes) → boolean : un code tapé à la main
 *                                                     (« K7F2-9QXM-3HTA-PW8C ») est-il dans la liste publiée ?
 */
class VerificationRecu {
  #idElection;
  #surChangement;
  #estClose;
  #intervalle;
  #minuteur = null;
  #dernierEtat = null;

  constructor(idElection, { surChangement = () => {}, estClose = async () => false, intervalle = 3000 } = {}) {
    this.#idElection = idElection;
    this.#surChangement = surChangement;
    this.#estClose = estClose;
    this.#intervalle = intervalle;
  }

  static async etat(idElection, close = false) {
    const recu = await Recu.lire(idElection);
    if (!recu) return { etat: "sans-recu", recu: null };
    if (await Recu.estCompte(idElection)) return { etat: "compte", recu };
    return { etat: close ? "absent" : "en-attente", recu };
  }

  static codeDansRegistre(code, empreintes) {
    const propre = String(code).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (propre.length !== 16) return false;
    return empreintes.some((e) => Empreinte.versCode(e).replaceAll("-", "") === propre);
  }

  get etatActuel() {
    return this.#dernierEtat;
  }

  async verifier() {
    const { etat, recu } = await VerificationRecu.etat(this.#idElection, await this.#estClose());
    if (etat !== this.#dernierEtat) {
      this.#dernierEtat = etat;
      this.#surChangement(etat, recu);
    }
    // Une fois compté, plus rien ne peut changer : on arrête de vérifier.
    // « absent » peut encore changer : les registres se complètent après la clôture.
    if (etat === "compte") this.arreter();
    return etat;
  }

  demarrer() {
    this.arreter();
    this.verifier();
    this.#minuteur = setInterval(() => this.verifier(), this.#intervalle);
    return this;
  }

  arreter() {
    if (this.#minuteur !== null) clearInterval(this.#minuteur);
    this.#minuteur = null;
  }
}