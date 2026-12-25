/**
 * E-vote · Écran « Votre élection est créée » (carte organisateur)   Responsable : Hélène
 * Page : pages/organisateur-carte-organisateur.html · BF07
 */
class EcranCarteOrganisateur {
  constructor(dossier) {
    this.dossier = dossier;
    this.caseLieuSur = document.getElementById("en-lieu-sur");
    this.lienSuite = document.getElementById("suite");
  }

  static async demarrer() {
    const dossier = await DossierElection.charger();
    if (!dossier) { Navigation.aller("organisateur-assistant", { remplacer: true }); return; }
    const ecran = new EcranCarteOrganisateur(dossier);
    ecran.afficher();
    ecran.ecouter();
  }

  afficher() {
    const { fiche, cles } = this.dossier;
    document.getElementById("contexte").textContent = fiche.titre;
    document.getElementById("carte-titre").textContent = fiche.titre;
    QRVisuel.placer(document.getElementById("carte-qr"), cles.carteOrganisateur.lien, "QR code de la carte organisateur");
    // Fichier de clé (BF07) : fait à la création. Une élection créée avant le 25/12 n'en a pas.
    const fichier = cles.fichierCle;
    document.getElementById("fichier-cle").hidden = !fichier;
    document.getElementById("fichier-cle-aide").hidden = !fichier;
    if (fichier) document.getElementById("fichier-cle-nom").textContent = fichier.nom;
  }

  ecouter() {
    // Le PDF est produit par la fenêtre d'impression du navigateur (« Enregistrer au format PDF »).
    const ouvrir = () => Navigateur.ouvrirDocument("carte-organisateur", this.dossier.id);
    document.getElementById("telecharger").addEventListener("click", ouvrir);
    document.getElementById("imprimer").addEventListener("click", ouvrir);
    document.getElementById("fichier-cle").addEventListener("click", () => CleOrganisateur.telecharger(this.dossier.cles.fichierCle));

    // On ne passe à la suite qu'après avoir confirmé que la carte est rangée.
    this.caseLieuSur.addEventListener("change", () => this.lienSuite.setAttribute("aria-disabled", String(!this.caseLieuSur.checked)));
    this.lienSuite.addEventListener("click", (e) => {
      e.preventDefault();
      if (this.caseLieuSur.checked) Navigateur.aller("organisateur-cartes", this.dossier.id);
    });
  }
}

EcranCarteOrganisateur.demarrer();