/**
 * E-vote · Écran « Piloter depuis un autre appareil »             BF09
 * Page : pages/organisateur-appairage.html
 *
 * Ancien appareil (?e=<id>, depuis le tableau de bord) : ouvre l'appairage (Reseau.ouvrirAppairage),
 * montre le code et son QR. Nouvel appareil (?code=… ou saisie) : Reseau.rejoindreAppairage.
 * Les deux écrans montrent le même symbole ; les clés ne passent qu'après les deux confirmations.
 * Ce qui passe : la fiche, le fichier de clé chiffré et le lien de la carte (PriseEnMain).
 */
class EcranAppairage {
  static ETAPES = ["etape-code", "etape-saisie", "etape-symbole", "etape-fin", "etape-erreur"];
  static DUREE = 120; // secondes de validité du code (Reseau : DELAI_APPAIRAGE)

  constructor(idElection) {
    this.id = idElection; // null sur le nouvel appareil
    this.ancien = !!idElection;
    this.minuteur = null;
    this.$ = (id) => document.getElementById(id);
  }

  static async demarrer() {
    const id = Navigateur.parametre("e");
    const ecran = new EcranAppairage(id && (await Stockage.lire("cles", id)) ? id : null);
    ecran.ecouter();
    Reseau.surAppairage((evenement) => ecran.surEvenement(evenement));
    if (ecran.ancien) await ecran.ouvrir();
    else await ecran.preparerSaisie();
  }

  montrer(etape) {
    EcranAppairage.ETAPES.forEach((nom) => (this.$(nom).hidden = nom !== etape));
  }

  // ---------- Ancien appareil ----------
  async ouvrir() {
    const fiche = await Registre.lireFiche(this.id);
    this.$("contexte").textContent = fiche ? fiche.titre : "";
    this.$("retour").href = Navigateur.adresse("organisateur-tableau-de-bord", this.id);
    this.$("retour").hidden = false;
    try {
      await PriseEnMain.donneesATransmettre(this.id); // vérifie tout de suite qu'il y a quelque chose à transmettre
      const code = await Reseau.ouvrirAppairage(() => PriseEnMain.donneesATransmettre(this.id));
      this.$("code-appairage").textContent = code;
      const adresse = Navigation.url("organisateur-appairage") + "?code=" + code;
      QRVisuel.placer(this.$("qr-appairage"), adresse, "QR code temporaire d'appairage");
      this.montrer("etape-code");
      this.compterValidite();
    } catch (erreur) {
      this.erreur(erreur.message);
    }
  }

  compterValidite() {
    clearInterval(this.minuteur);
    const fin = Date.now() + EcranAppairage.DUREE * 1000;
    const afficher = () => {
      const reste = Math.max(0, Math.round((fin - Date.now()) / 1000));
      this.$("validite").textContent = `Valable encore ${Math.floor(reste / 60)} min ${Format.deuxChiffres(reste % 60)} s.`;
      if (reste === 0) clearInterval(this.minuteur);
    };
    afficher();
    this.minuteur = setInterval(afficher, 1000);
  }

  // ---------- Nouvel appareil ----------
  async preparerSaisie() {
    const champ = this.$("saisie-code");
    const code = (Navigateur.parametre("code") || "").toUpperCase();
    this.montrer("etape-saisie");
    if (code) {
      champ.value = code;
      history.replaceState(null, "", location.pathname); // le code ne reste pas dans l'historique
      await this.relier(code);
    } else {
      champ.focus();
    }
  }

  async relier(code) {
    this.$("relier").disabled = true;
    this.$("relier").textContent = "Connexion…";
    try {
      await Reseau.rejoindreAppairage(code);
    } catch (erreur) {
      this.erreur("Code inconnu, expiré, ou appareil injoignable. Affichez un nouveau code sur l'autre appareil.");
    }
  }

  // ---------- Les deux ----------
  async surEvenement(evenement) {
    if (evenement.etape === "symbole") {
      clearInterval(this.minuteur);
      this.$("symbole").textContent = evenement.symbole;
      this.$("attente-autre").hidden = true;
      this.montrer("etape-symbole");
    } else if (evenement.etape === "cles") {
      await this.recevoir(evenement.donnees);
    } else if (evenement.etape === "fin") {
      this.terminer(
        "Transfert terminé",
        "Le nouvel appareil pilote maintenant l'élection. Fermez le tableau de bord sur cet appareil-ci : un seul appareil peut être l'hôte du réseau.",
        null
      );
    } else if (evenement.etape === "erreur") {
      this.erreur(EcranAppairage.raison(evenement.raison));
    }
  }

  /** Nouvel appareil : les données sont arrivées, on installe l'élection. */
  async recevoir(donnees) {
    try {
      const id = await PriseEnMain.installer(donnees || {});
      this.terminer(
        "Vous pilotez l'élection",
        "Les clés de l'élection sont rangées sur cet appareil. Vérifiez que le tableau de bord est fermé sur l'autre appareil, puis ouvrez-le ici.",
        Navigateur.adresse("organisateur-tableau-de-bord", id)
      );
    } catch (erreur) {
      this.erreur(erreur.message);
    }
  }

  terminer(titre, texte, lien) {
    clearInterval(this.minuteur);
    this.$("fin-titre").textContent = titre;
    this.$("fin-texte").textContent = texte;
    this.$("fin-lien").hidden = !lien;
    if (lien) this.$("fin-lien").href = lien;
    this.montrer("etape-fin");
  }

  erreur(texte) {
    clearInterval(this.minuteur);
    this.$("erreur-texte").textContent = texte;
    this.montrer("etape-erreur");
  }

  static raison(raison) {
    return {
      "code expiré": "Le code a expiré (2 minutes). Recommencez.",
      "symboles différents": "Les symboles étaient différents : rien n'a été transmis. Recommencez, en vérifiant que vous scannez bien votre appareil.",
      "refusé sur l'autre appareil": "L'autre appareil a indiqué un symbole différent : rien n'a été transmis.",
    }[raison] || `La connexion avec l'autre appareil a été perdue (${raison || "raison inconnue"}).`;
  }

  ecouter() {
    const champ = this.$("saisie-code");
    champ.addEventListener("input", () => {
      champ.value = champ.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      this.$("relier").disabled = champ.value.length !== 6;
    });
    this.$("formulaire-code").addEventListener("submit", (e) => {
      e.preventDefault();
      if (champ.value.length === 6) this.relier(champ.value);
    });
    this.$("identique").addEventListener("click", async () => {
      this.$("identique").disabled = true;
      this.$("different").disabled = true;
      this.$("attente-autre").hidden = false;
      try {
        await Reseau.confirmerAppairage(true);
      } catch (erreur) {
        this.erreur(erreur.message);
      }
    });
    this.$("different").addEventListener("click", () => Reseau.confirmerAppairage(false).catch(() => {}));
    this.$("recommencer").addEventListener("click", () => {
      Reseau.fermerAppairage();
      location.replace(this.ancien ? Navigateur.adresse("organisateur-appairage", this.id) : Navigation.url("organisateur-appairage"));
    });
  }
}

EcranAppairage.demarrer();
