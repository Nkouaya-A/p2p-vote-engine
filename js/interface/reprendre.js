/**
 * E-vote · Écran « Reprendre la main » sur un autre appareil        BF07, BF08
 * Page : pages/organisateur-reprendre.html (on y arrive en scannant la carte organisateur)
 *
 * 1. Lit le lien de la carte (#v=1&org=<id>&k=<secret>), puis l'efface de la barre d'adresse.
 * 2. Ouvre le fichier evote-<id>.cle avec le secret de la carte (CleOrganisateur.importer).
 * 3. Retrouve la fiche : dans le fichier de clé, sur l'appareil, sinon auprès des témoins en ligne (Reseau, en spectateur).
 * 4. Installe l'élection (PriseEnMain.installer) et ouvre le tableau de bord.
 */
class EcranReprise {
  static ATTENTE_FICHE = 20000; // ms pour recevoir la fiche des témoins

  constructor(lien) {
    this.lien = lien;
    this.$ = (id) => document.getElementById(id);
  }

  static demarrer() {
    const lien = CleOrganisateur.lireLien(location.hash);
    // Le secret ne reste ni dans la barre d'adresse, ni dans l'historique (comme la carte de vote, BF14).
    if (location.hash) history.replaceState(null, "", location.pathname);
    const ecran = new EcranReprise(lien);
    ecran.afficher();
    ecran.ecouter();
  }

  afficher() {
    this.$("etape-carte").hidden = !!this.lien;
    this.$("etape-fichier").hidden = !this.lien;
    if (this.lien) this.$("nom-attendu").textContent = `evote-${this.lien.id}.cle`;
  }

  statut(texte, erreur = false) {
    this.$("statut").textContent = texte;
    this.$("statut").classList.toggle("ev-erreur", erreur);
    this.$("fichier").classList.toggle("est-en-erreur", erreur);
  }

  async utiliser(fichier) {
    this.$("fichier-nom").textContent = fichier.name;
    this.$("fichier-detail").textContent = "Vérification…";
    this.$("fichier").classList.remove("est-vide");
    try {
      const texte = await fichier.text();
      // Première ouverture sans fiche : vérifie la carte et donne le cachet, pour reconnaître la fiche ensuite.
      const ouvert = await CleOrganisateur.importer(texte, this.lien);
      const fiche = ouvert.fiche || (await this.trouverFiche(ouvert.cachet));
      const id = await PriseEnMain.installer({
        fiche,
        fichierCle: { nom: fichier.name, texte },
        lienCarte: Navigateur.racineSite() + CleOrganisateur.lienCarte(this.lien.id, this.lien.secret),
      });
      this.$("fichier-detail").textContent = "Clés rangées sur cet appareil";
      this.statut("Vous êtes reconnu comme l'organisateur. Ouverture du tableau de bord…");
      setTimeout(() => Navigateur.aller("organisateur-tableau-de-bord", id), 800);
    } catch (erreur) {
      this.$("fichier-detail").textContent = "Choisir un autre fichier";
      this.statut(erreur.message, true);
    } finally {
      if (typeof Reseau !== "undefined") Reseau.quitter();
    }
  }

  /** La fiche est peut-être déjà là ; sinon un témoin en ligne la donne (vérifiée par son cachet). */
  async trouverFiche(cachet) {
    const id = this.lien.id;
    const locale = await Registre.lireFiche(id);
    if (locale) return locale;
    this.statut("Recherche de la fiche de l'élection auprès des témoins en ligne…");
    Reseau.definirLien({ e: id, o: await Securite.empreinteCle(cachet) });
    try {
      await Reseau.rejoindre(id, "spectateur");
    } catch {
      throw new Error("Aucun témoin de cette élection n'est en ligne : la fiche n'a pas pu être retrouvée. Réessayez quand un électeur a la page de l'élection ouverte.");
    }
    const fin = Date.now() + EcranReprise.ATTENTE_FICHE;
    while (Date.now() < fin) {
      const fiche = await Registre.lireFiche(id);
      if (fiche) return fiche;
      await new Promise((suite) => setTimeout(suite, 500));
    }
    throw new Error("La fiche n'est pas arrivée. Réessayez quand un électeur a la page de l'élection ouverte.");
  }

  ecouter() {
    this.$("fichier-choix").addEventListener("change", (e) => {
      const fichier = e.target.files[0];
      if (fichier) this.utiliser(fichier);
      e.target.value = ""; // permet de choisir de nouveau le même fichier après une erreur
    });
  }
}

EcranReprise.demarrer();
