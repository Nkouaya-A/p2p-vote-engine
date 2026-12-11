/**
 * E-vote · Assistant de création d'une élection (4 étapes)        Responsable : Hélène
 * Page : pages/organisateur-assistant.html · BF01, BF02, BF04, BF36
 *
 *   ApercuBulletin   le téléphone et la carte de vote affichés à droite
 *   ListeCandidats   l'étape 2 : ajouter, modifier, déplacer, supprimer
 *   Assistant        les 4 étapes, la vérification des champs, la création
 */

class ApercuBulletin {
  constructor(brouillon) {
    this.b = brouillon;
    this.el = {
      titre: document.getElementById("apercu-titre"),
      telephone: document.getElementById("apercu-telephone"),
      carte: document.getElementById("apercu-carte"),
      election: document.getElementById("apercu-election"),
      question: document.getElementById("apercu-question"),
      attente: document.getElementById("apercu-attente"),
      choix: document.getElementById("apercu-choix"),
      blanc: document.getElementById("apercu-blanc"),
      carteElection: document.getElementById("carte-election"),
      carteQR: document.getElementById("carte-qr"),
      legende: document.getElementById("apercu-legende"),
    };
  }

  dessiner() {
    const montrerCarte = this.b.etape === 3;
    this.el.telephone.hidden = montrerCarte;
    this.el.carte.hidden = !montrerCarte;
    this.el.titre.textContent = montrerCarte ? "Aperçu d'une carte" : "Aperçu en direct";
    if (montrerCarte) this.dessinerCarte();
    else this.dessinerTelephone();
  }

  dessinerTelephone() {
    this.el.election.textContent = this.b.titre || "Nom de l'élection";
    this.el.question.textContent = Format.typographie(this.b.question || "Votre question");
    const remplis = this.b.candidatsRemplis;
    const enAttente = this.b.etape === 1 && remplis.length === 0;
    this.el.attente.hidden = !enAttente;
    this.el.blanc.hidden = enAttente || !this.b.voteBlanc;
    Gabarit.afficherListe(this.el.choix, enAttente ? [] : remplis.map((c, i) => {
      const carte = Gabarit.remplir(Gabarit.cloner("gabarit-apercu-candidat"), {
        initiales: Format.initiales(c.nom), nom: c.nom, liste: c.liste,
      });
      carte.querySelector(".ev-avatar").classList.add("est-couleur-" + (i % 3));
      return carte;
    }));
    this.el.legende.textContent = "Ce que verront les électeurs";
  }

  dessinerCarte() {
    this.el.carteElection.textContent = this.b.titre || "Nom de l'élection";
    if (!this.el.carteQR.firstChild) QRVisuel.placer(this.el.carteQR, Navigateur.racineSite() + "#v=1&e=apercu", "Exemple de QR code");
    this.el.legende.textContent = `${this.b.nombreElecteurs} cartes et ${this.b.reserve} cartes de réserve seront générées`;
  }
}

class ListeCandidats {
  constructor(brouillon, auChangement) {
    this.b = brouillon;
    this.auChangement = auChangement;
    this.conteneur = document.getElementById("candidats");
    this.glisse = null; // index de la ligne qu'on déplace à la souris
    this.ecouter();
  }

  dessiner() {
    Gabarit.afficherListe(this.conteneur, this.b.candidats.map((c, i) => this.creerLigne(c, i)));
  }

  creerLigne(candidat, index) {
    const ligne = Gabarit.cloner("gabarit-candidat");
    ligne.dataset.index = index;
    ligne.querySelector('[data-saisie="nom"]').value = candidat.nom;
    ligne.querySelector('[data-saisie="liste"]').value = candidat.liste;
    ligne.querySelector('[data-saisie="nom"]').setAttribute("aria-label", `Nom du candidat ${index + 1}`);
    ligne.querySelector('[data-saisie="liste"]').setAttribute("aria-label", `Liste du candidat ${index + 1}`);
    this.mettreAJourAvatar(ligne, candidat, index);
    return ligne;
  }

  mettreAJourAvatar(ligne, candidat, index) {
    const avatar = ligne.querySelector(".ev-avatar");
    avatar.textContent = Format.initiales(candidat.nom) || index + 1;
    avatar.className = "ev-avatar " + (candidat.nom.trim() ? "est-couleur-" + (index % 3) : "est-vide");
  }

  focaliser(index, selecteur) {
    const ligne = this.conteneur.querySelector(`.ev-candidat-ligne[data-index="${index}"]`);
    if (ligne) ligne.querySelector(selecteur).focus();
  }

  deplacer(de, vers) {
    if (this.b.deplacerCandidat(de, vers)) {
      this.dessiner();
      this.auChangement();
    }
  }

  ecouter() {
    // Saisie du nom ou de la liste
    this.conteneur.addEventListener("input", (e) => {
      const ligne = e.target.closest(".ev-candidat-ligne");
      const index = Number(ligne.dataset.index);
      const candidat = this.b.candidats[index];
      candidat[e.target.dataset.saisie] = e.target.value;
      this.mettreAJourAvatar(ligne, candidat, index);
      this.auChangement();
    });

    // Suppression
    this.conteneur.addEventListener("click", (e) => {
      const bouton = e.target.closest("[data-supprimer]");
      if (!bouton) return;
      this.b.supprimerCandidat(Number(bouton.closest(".ev-candidat-ligne").dataset.index));
      this.dessiner();
      this.auChangement();
    });

    // Déplacement à la souris (glisser-déposer)
    this.conteneur.addEventListener("dragstart", (e) => {
      const ligne = e.target.closest(".ev-candidat-ligne");
      this.glisse = Number(ligne.dataset.index);
      ligne.classList.add("est-deplacee");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setDragImage(ligne, 20, 30);
    });
    this.conteneur.addEventListener("dragover", (e) => e.preventDefault());
    this.conteneur.addEventListener("drop", (e) => {
      e.preventDefault();
      const cible = e.target.closest(".ev-candidat-ligne");
      if (cible && this.glisse !== null) this.deplacer(this.glisse, Number(cible.dataset.index));
      this.glisse = null;
    });
    this.conteneur.addEventListener("dragend", () => { this.glisse = null; this.dessiner(); });

    // Déplacement au clavier : flèches haut et bas sur la poignée
    this.conteneur.addEventListener("keydown", (e) => {
      if (!e.target.classList.contains("ev-poignee") || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      const i = Number(e.target.closest(".ev-candidat-ligne").dataset.index);
      const j = Math.max(0, Math.min(this.b.candidats.length - 1, e.key === "ArrowUp" ? i - 1 : i + 1));
      this.deplacer(i, j);
      this.focaliser(j, ".ev-poignee");
    });
  }

  ajouter() {
    this.b.ajouterCandidat();
    this.dessiner();
    this.auChangement();
    this.focaliser(this.b.candidats.length - 1, ".est-nom");
  }
}

class Assistant {
  static TYPES = { unique: "Un seul choix", plusieurs: "Plusieurs choix", pondere: "Vote pondéré" };

  constructor(brouillon) {
    this.b = brouillon;
    this.apercu = new ApercuBulletin(brouillon);
    this.candidats = new ListeCandidats(brouillon, () => this.changement());
    this.$ = (id) => document.getElementById(id);
  }

  /** Point d'entrée : charge le brouillon et affiche la bonne étape. */
  static async demarrer() {
    const brouillon = await Brouillon.charger(Navigateur.parametre("e"));
    const assistant = new Assistant(brouillon);
    assistant.remplirChamps();
    assistant.ecouter();
    assistant.afficherEtape();
  }

  /** Après chaque saisie : redessiner l'aperçu et enregistrer (rien n'est perdu si la page se recharge). */
  changement() {
    this.$("erreur-candidats").hidden = true;
    this.apercu.dessiner();
    this.b.enregistrer();
  }

  remplirChamps() {
    const $ = this.$;
    $("titre").value = this.b.titre;
    $("question").value = this.b.question;
    document.querySelector(`input[name="type"][value="${this.b.type}"]`).checked = true;
    $("vote-blanc").checked = this.b.voteBlanc;
    document.querySelector(`input[name="source"][value="${this.b.source}"]`).checked = true;
    $("nombre").value = this.b.nombre || "";
    $("reserve").textContent = this.b.reserve;
    $("date").value = this.b.date;
    $("heure-fin").value = this.b.heureFin;
  }

  // ---------- Affichage des étapes ----------
  afficherEtape() {
    const etape = this.b.etape;
    document.querySelectorAll("[data-section]").forEach((s) => (s.hidden = Number(s.dataset.section) !== etape));
    document.querySelectorAll(".ev-etape").forEach((li) => {
      const n = Number(li.dataset.etape);
      li.classList.toggle("est-faite", n < etape);
      li.classList.toggle("est-active", n === etape);
      li.classList.toggle("est-a-venir", n > etape);
      if (n === etape) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    document.querySelectorAll(".ev-etape-trait").forEach((t, i) => t.classList.toggle("est-fait", i + 1 < etape));
    this.$("retour").textContent = etape === 1 ? "Annuler" : "Retour";
    this.$("continuer").textContent = etape === 4 ? "Créer l'élection" : "Continuer";
    if (etape === 2) this.candidats.dessiner();
    if (etape === 3) this.afficherElecteurs();
    if (etape === 4) this.dessinerRecapitulatif();
    this.apercu.dessiner();
    window.scrollTo(0, 0);
  }

  afficherElecteurs() {
    const $ = this.$;
    const f = this.b.fichier;
    $("bloc-liste").hidden = this.b.source !== "liste";
    $("bloc-nombre").hidden = this.b.source !== "nombre";
    $("fichier").classList.toggle("est-vide", !f);
    $("fichier").classList.remove("est-en-erreur");
    $("fichier-nom").textContent = f ? f.nom : "Aucun fichier choisi";
    $("fichier-detail").textContent = f
      ? `${f.total} électeurs détectés · ${f.doublons ? f.doublons + (f.doublons > 1 ? " doublons retirés" : " doublon retiré") : "aucun doublon"}`
      : "Une ligne par électeur, au format .csv ou .txt";
    $("fichier-detail").className = "ev-petit " + (f ? "ev-succes" : "ev-doux");
    $("fichier-action").textContent = f ? "Remplacer" : "Choisir un fichier";
  }

  dessinerRecapitulatif() {
    const n = this.b.candidatsRemplis.length;
    const fin = this.b.fin;
    const lignes = [
      ["Élection", this.b.titre],
      ["Question", this.b.question],
      ["Type de vote", Assistant.TYPES[this.b.type]],
      ["Options", `${n} candidat${n > 1 ? "s" : ""}${this.b.voteBlanc ? " et le vote blanc" : ""}`],
      ["Électeurs", `${this.b.nombreElecteurs} cartes de vote`],
      ["Fin du vote", fin ? `${Format.dateCourte(fin)} à ${Format.heure(fin)}` : "—"],
    ];
    Gabarit.afficherListe(this.$("recap"), lignes.map(([intitule, valeur]) =>
      Gabarit.remplir(Gabarit.cloner("gabarit-recap"), { intitule, valeur })));
  }

  // ---------- Vérification avant de passer à l'étape suivante ----------
  signaler(idChamp, message) {
    const champ = this.$(idChamp);
    const bloc = champ.closest(".ev-champ");
    bloc.classList.add("est-en-erreur");
    bloc.querySelector(".ev-aide").textContent = message;
    champ.setAttribute("aria-invalid", "true");
    champ.focus();
  }

  effacerErreur(idChamp) {
    const champ = this.$(idChamp);
    const bloc = champ.closest(".ev-champ");
    const aide = bloc.querySelector(".ev-aide");
    bloc.classList.remove("est-en-erreur");
    champ.removeAttribute("aria-invalid");
    aide.textContent = aide.dataset.aide;
  }

  etapeValide() {
    const b = this.b;
    if (b.etape === 1) {
      if (!b.titre.trim()) { this.signaler("titre", "Donnez un nom à l'élection"); return false; }
      if (!b.question.trim()) { this.signaler("question", "Écrivez la question posée aux électeurs"); return false; }
    }
    if (b.etape === 2 && b.candidatsRemplis.length < 2) {
      this.$("erreur-candidats").hidden = false;
      return false;
    }
    if (b.etape === 3 && b.nombreElecteurs < 1) {
      if (b.source === "liste") {
        this.$("fichier").classList.add("est-en-erreur");
        this.$("fichier-detail").textContent = "Choisissez le fichier de la liste des électeurs";
        this.$("fichier-detail").className = "ev-petit ev-erreur";
      } else this.signaler("nombre", "Indiquez au moins un électeur");
      return false;
    }
    if (b.etape === 4 && (!b.fin || b.fin <= Date.now())) {
      this.$("erreur-fin").hidden = false;
      return false;
    }
    return true;
  }

  // ---------- Navigation entre les étapes ----------
  async suivant() {
    if (!this.etapeValide()) return;
    if (this.b.etape < 4) {
      this.b.etape++;
      await this.b.enregistrer();
      this.afficherEtape();
      return;
    }
    this.$("continuer").disabled = true;
    this.$("continuer").textContent = "Création…";
    const id = await new FabriqueElection(this.b).creer();
    Navigateur.aller("organisateur-carte-organisateur", id);
  }

  async precedent() {
    if (this.b.etape === 1) { location.assign("../index.html"); return; }
    this.b.etape--;
    await this.b.enregistrer();
    this.afficherEtape();
  }

  // ---------- Écoute des champs ----------
  ecouter() {
    const $ = this.$;
    const b = this.b;

    $("titre").addEventListener("input", (e) => { b.titre = e.target.value; this.effacerErreur("titre"); this.changement(); });
    $("question").addEventListener("input", (e) => { b.question = e.target.value; this.effacerErreur("question"); this.changement(); });
    document.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener("change", () => { b.type = r.value; this.changement(); }));

    $("ajouter-candidat").addEventListener("click", () => { $("erreur-candidats").hidden = true; this.candidats.ajouter(); });
    $("vote-blanc").addEventListener("change", (e) => { b.voteBlanc = e.target.checked; this.changement(); });

    document.querySelectorAll('input[name="source"]').forEach((r) => r.addEventListener("change", () => {
      b.source = r.value; this.afficherElecteurs(); this.changement();
    }));
    $("fichier-choix").addEventListener("change", async (e) => {
      if (!e.target.files[0]) return;
      await b.importerListe(e.target.files[0]);
      e.target.value = "";
      this.afficherElecteurs(); this.changement();
    });
    $("nombre").addEventListener("input", (e) => {
      b.nombre = Math.max(0, Math.min(5000, Number(e.target.value) || 0));
      this.effacerErreur("nombre"); this.changement();
    });
    $("reserve-moins").addEventListener("click", () => { b.changerReserve(-1); $("reserve").textContent = b.reserve; this.changement(); });
    $("reserve-plus").addEventListener("click", () => { b.changerReserve(1); $("reserve").textContent = b.reserve; this.changement(); });

    $("date").addEventListener("input", (e) => { b.date = e.target.value; $("erreur-fin").hidden = true; this.dessinerRecapitulatif(); this.changement(); });
    $("heure-fin").addEventListener("input", (e) => { b.heureFin = e.target.value; $("erreur-fin").hidden = true; this.dessinerRecapitulatif(); this.changement(); });

    $("formulaire").addEventListener("submit", (e) => { e.preventDefault(); this.suivant(); });
    $("retour").addEventListener("click", () => this.precedent());
  }
}

Assistant.demarrer();