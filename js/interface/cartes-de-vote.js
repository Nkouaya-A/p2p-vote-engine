/**
 * E-vote · Écran « Imprimez les cartes de vote »                  Responsable : Hélène
 * Page : pages/organisateur-cartes.html · BF05, BF36
 */
class EcranCartesDeVote {
  constructor(dossier) {
    this.dossier = dossier;
  }

  static async demarrer() {
    const dossier = await DossierElection.charger();
    if (!dossier) { Navigation.aller("organisateur-assistant", { remplacer: true }); return; }
    const ecran = new EcranCartesDeVote(dossier);
    ecran.afficherTextes();
    ecran.afficherPlanche();
    ecran.ecouter();
  }

  afficherTextes() {
    const { fiche, nombrePlanches } = this.dossier;
    const texte = (id, valeur) => (document.getElementById(id).textContent = valeur);
    texte("contexte", fiche.titre);
    texte("intro", `${fiche.electeurs} cartes, une par électeur. Chaque carte ne sert qu'une seule fois.`);
    texte("etape-planches", `Imprimez les ${nombrePlanches} planche${nombrePlanches > 1 ? "s" : ""}`);
    texte("imprimer", `Imprimer les ${fiche.electeurs} cartes`);
    texte("legende", `Planche 1 sur ${nombrePlanches} · traits de coupe en pointillés à l'impression`);
    if (fiche.reserve) texte("note-reserve", `Les ${fiche.reserve} cartes de réserve sont imprimées à la fin : gardez-les de côté pour remplacer une carte perdue.`);
  }

  /** Aperçu : les 8 premières cartes, comme sur la planche imprimée. */
  afficherPlanche() {
    const cartes = this.dossier.cartes.slice(0, 8).map((carte) => {
      const element = Gabarit.remplir(Gabarit.cloner("gabarit-carte-apercu"), {
        titre: this.dossier.fiche.titre, code: `Code : ${carte.code}`,
      });
      QRVisuel.placer(element.querySelector(".ev-qr"), carte.lien, "QR code de la carte " + carte.code);
      return element;
    });
    Gabarit.afficherListe(document.getElementById("planche"), cartes);
  }

  ecouter() {
    const ouvrir = () => Navigateur.ouvrirDocument("planche-cartes", this.dossier.id);
    document.getElementById("imprimer").addEventListener("click", ouvrir);
    document.getElementById("telecharger").addEventListener("click", ouvrir);
    document.getElementById("suite").addEventListener("click", (e) => {
      e.preventDefault();
      Navigateur.aller("organisateur-tableau-de-bord", this.dossier.id);
    });
  }
}

EcranCartesDeVote.demarrer();