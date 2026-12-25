/**
 * E-vote · Tableau de bord de l'organisateur et clôture           Responsable : Hélène
 * Page : pages/organisateur-tableau-de-bord.html · BF10, BF12
 * Ajouter ?demo=1 à l'adresse pour afficher les chiffres de la maquette.
 *
 *   SourceVotes        lit les votes du registre local (rempli par le réseau de Titi)
 *   SourceDemo         mêmes méthodes, avec les chiffres de la maquette
 *   GraphiqueVotes     barres Chart.js par tranche de 10 minutes
 *   FilActivite        la liste « Activité en direct »
 *   CompteARebours     heures, minutes, secondes jusqu'à la clôture
 *   FenetreCloture     la fenêtre de confirmation avec le bouton à maintenir
 *   TableauDeBord      assemble le tout et gère l'état du vote
 */

class SourceVotes {
  static DIX_MINUTES = 600000;

  constructor(idElection) {
    this.idElection = idElection;
  }

  /** { total, recents, tranches[9], etiquettes[9] } : la dernière tranche se termine maintenant. */
  async lire() {
    const bulletins = await Stockage.lireParIndex("bulletins", "idElection", this.idElection);
    const maintenant = Date.now();
    const DIX = SourceVotes.DIX_MINUTES;
    const debut = Math.floor(maintenant / DIX) * DIX - 8 * DIX;
    const tranches = Array(9).fill(0);
    bulletins.forEach((b) => {
      const i = Math.floor((b.recuLe - debut) / DIX);
      if (i >= 0 && i < 9) tranches[i]++;
    });
    return {
      total: bulletins.length,
      recents: bulletins.filter((b) => maintenant - b.recuLe < DIX).length,
      tranches,
      etiquettes: tranches.map((_, i) => Format.heureCourte(debut + i * DIX)),
    };
  }

  nombreTemoins() {
    return typeof Reseau !== "undefined" && Reseau.nombreTemoins ? Reseau.nombreTemoins() : 0;
  }
}

class SourceDemo {
  async lire() {
    return {
      total: 142, recents: 12, tranches: [8, 18, 28, 44, 36, 52, 40, 34, 24],
      etiquettes: ["14 h", "14 h 10", "14 h 20", "14 h 30", "14 h 40", "14 h 50", "15 h", "15 h 10", "15 h 20"],
    };
  }

  nombreTemoins() {
    return 148;
  }

  static dossier() {
    const fin = new Date();
    fin.setHours(18, 0, 0, 0);
    if (fin < Date.now()) fin.setTime(Date.now() + 8076000); // 2 h 14 min 36 s, comme la maquette
    return new DossierElection("demo", { id: "demo", etat: "ouvert" }, { titre: "Élection BDE 2027", electeurs: 200, fin: fin.getTime() }, null);
  }

  static evenements() {
    const t = Date.now();
    return [
      { titre: "Nouveau vote reçu", quand: t - 8000 },
      { titre: "Nouveau vote reçu", quand: t - 21000 },
      { titre: "Un appareil a rejoint l'élection", quand: t - 40000, genre: "est-succes" },
      { titre: "Carte déjà utilisée : vote refusé", detail: "rejeté automatiquement", quand: t - 180000, genre: "est-attention" },
      { titre: "Nouveau vote reçu", quand: t - 240000 },
    ];
  }
}

class GraphiqueVotes {
  constructor(canvas) {
    const style = getComputedStyle(document.documentElement);
    const variable = (nom) => style.getPropertyValue(nom).trim();
    Chart.defaults.font.family = variable("--ev-police-texte");
    this.chart = new Chart(canvas, {
      type: "bar",
      data: { labels: [], datasets: [{ data: [], backgroundColor: variable("--ev-ocean"), borderRadius: 6, maxBarThickness: 64 }] },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.raw} vote${c.raw > 1 ? "s" : ""}` } } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: variable("--ev-texte-doux"), font: { size: 13 } } },
          y: { display: false, beginAtZero: true },
        },
      },
    });
  }

  mettreAJour(etiquettes, tranches) {
    this.chart.data.labels = etiquettes;
    this.chart.data.datasets[0].data = tranches;
    this.chart.update();
  }
}

class FilActivite {
  static MAXIMUM = 30;

  constructor(liste, evenements = []) {
    this.liste = liste;
    this.evenements = evenements;
  }

  ajouter(titre, detail = "", genre = "") {
    this.evenements.unshift({ titre, detail, genre, quand: Date.now() });
    this.evenements.length = Math.min(this.evenements.length, FilActivite.MAXIMUM);
    this.dessiner();
  }

  static ilYA(ms) {
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    return s < 60 ? `il y a ${s} s` : `il y a ${Math.floor(s / 60)} min`;
  }

  dessiner() {
    const elements = this.evenements.length
      ? this.evenements.map((e) => {
          const li = Gabarit.remplir(Gabarit.cloner("gabarit-activite"), {
            titre: e.titre, detail: FilActivite.ilYA(e.quand) + (e.detail ? " · " + e.detail : ""),
          });
          if (e.genre) li.classList.add(e.genre);
          return li;
        })
      : [Gabarit.remplir(Gabarit.cloner("gabarit-activite"), { titre: "En attente des premiers votes", detail: "Les événements s'afficheront ici" })];
    Gabarit.afficherListe(this.liste, elements);
  }
}

class CompteARebours {
  constructor(fin) {
    this.fin = fin;
    this.cases = ["heures", "minutes", "secondes"].map((id) => document.getElementById(id));
  }

  /** Affiche le temps restant et renvoie le nombre de millisecondes qui restent. */
  afficher(enCours) {
    const reste = Math.max(0, this.fin - Date.now());
    const r = enCours ? reste : 0;
    const valeurs = [Math.floor(r / 3600000), Math.floor((r % 3600000) / 60000), Math.floor((r % 60000) / 1000)];
    this.cases.forEach((c, i) => (c.textContent = Format.deuxChiffres(valeurs[i])));
    return reste;
  }
}

class FenetreCloture {
  constructor(surConfirmation) {
    this.fenetre = document.getElementById("fenetre-cloture");
    this.texte = document.getElementById("cloture-texte");
    new BoutonAMaintenir(document.getElementById("confirmer-cloture"), 1500, () => { this.fermer(); surConfirmation(); });
    document.getElementById("annuler-cloture").addEventListener("click", () => this.fermer());
  }

  ouvrir(votes, electeurs) {
    this.texte.textContent = `${votes} électeurs sur ${electeurs} ont voté. Après la clôture, plus personne ne pourra voter et les bulletins seront ouverts. Cette action est définitive.`;
    this.fenetre.showModal();
  }

  fermer() {
    if (this.fenetre.open) this.fenetre.close();
  }
}

class TableauDeBord {
  static ETATS = { attente: "Pas encore ouvert", ouvert: "Vote ouvert", clos: "Vote clos", depouille: "Dépouillé" };

  constructor(dossier, demo) {
    this.dossier = dossier;
    this.demo = demo;
    this.source = demo ? new SourceDemo() : new SourceVotes(dossier.id);
    this.graphique = new GraphiqueVotes(document.getElementById("graphique"));
    this.activite = new FilActivite(document.getElementById("activite"), demo ? SourceDemo.evenements() : []);
    this.compte = new CompteARebours(dossier.fiche.fin);
    this.fenetre = new FenetreCloture(() => this.cloturer());
    this.dernierTotal = null;
    this.clotureEnCours = false;
    this.$ = (id) => document.getElementById(id);
  }

  static async demarrer() {
    const demo = Navigateur.parametre("demo") === "1";
    const dossier = demo ? SourceDemo.dossier() : await DossierElection.charger();
    if (!dossier) { Navigation.aller("organisateur-assistant", { remplacer: true }); return; }
    const tableau = new TableauDeBord(dossier, demo);
    tableau.afficherEntete();
    tableau.afficherEtat();
    tableau.ecouter();
    await tableau.rafraichir();
    // Le vote est déjà ouvert (ou clos) : on redevient l'hôte du réseau après un rechargement.
    if (!demo && dossier.election.etat !== "attente") await tableau.connecter();
    tableau.compter();
    setInterval(() => tableau.compter(), 1000);
    setInterval(() => tableau.rafraichir(), 5000);
  }

  afficherEntete() {
    const { id, fiche } = this.dossier;
    this.$("contexte").textContent = fiche.titre;
    this.$("titre").textContent = fiche.titre;
    this.$("fin-prevue").textContent = `Fin prévue à ${Format.heure(fiche.fin)}`;
    this.$("gerer-cartes").href = Navigateur.adresse("organisateur-gerer-cartes", id);
    this.$("projection").href = Navigateur.adresse("projection", id);
    this.$("appairage").href = Navigateur.adresse("organisateur-appairage", id);
  }

  // ---------- Chiffres ----------
  async rafraichir() {
    const v = await this.source.lire();
    const electeurs = this.dossier.fiche.electeurs;
    if (!this.demo && this.dernierTotal !== null) {
      for (let i = this.dernierTotal; i < v.total; i++) this.activite.ajouter("Nouveau vote reçu");
    }
    this.dernierTotal = v.total;
    this.dernierLu = v;

    const pourcent = electeurs ? Math.round((v.total / electeurs) * 100) : 0;
    this.$("votes").textContent = v.total;
    this.$("votes-sur").textContent = `sur ${electeurs} électeurs · ${pourcent} %`;
    this.$("jauge").firstElementChild.style.width = pourcent + "%";
    this.$("jauge").setAttribute("aria-valuenow", pourcent);
    this.$("votes-recents").textContent = v.recents
      ? `+${v.recents} vote${v.recents > 1 ? "s" : ""} ces 10 dernières minutes`
      : "Aucun vote ces 10 dernières minutes";
    this.graphique.mettreAJour(v.etiquettes, v.tranches);

    const temoins = this.source.nombreTemoins();
    this.$("temoins").textContent = temoins;
    this.$("registres").classList.toggle("est-en-cours", temoins === 0);
    this.$("registres-titre").textContent = temoins ? "Tous les registres sont identiques" : "En attente des témoins";
    this.$("registres-detail").textContent = temoins ? "Vérifié automatiquement il y a 5 s" : "Les téléphones des électeurs gardent une copie du registre";
    this.activite.dessiner();
  }

  compter() {
    const etat = this.dossier.election.etat;
    const reste = this.compte.afficher(etat === "ouvert" || etat === "attente");
    if (etat === "ouvert" && reste === 0) this.cloturer(); // clôture automatique à l'heure de fin
  }

  // ---------- État du vote ----------
  afficherEtat() {
    const etat = this.dossier.election.etat;
    const pastille = this.$("etat");
    pastille.textContent = TableauDeBord.ETATS[etat] || etat;
    pastille.classList.toggle("est-succes", etat === "ouvert");
    pastille.classList.toggle("est-attention", etat === "attente");
    this.$("action").querySelector(".ev-anneau").hidden = etat !== "ouvert";
    this.$("action-libelle").textContent = { attente: "Ouvrir le vote", ouvert: "Maintenir pour clôturer" }[etat] || "Voir le dépouillement";
    this.$("cloture-titre").textContent = etat === "clos" || etat === "depouille" ? "Vote clôturé" : "Clôture dans";
  }

  /** L'organisateur est l'hôte : les électeurs reçoivent la fiche et lui envoient leurs bulletins. */
  async connecter() {
    try {
      await Reseau.rejoindre(this.dossier.id, "organisateur");
      return true;
    } catch (erreur) {
      console.error("Réseau indisponible :", erreur);
      this.activite.ajouter("Réseau indisponible", "vérifiez la connexion, puis rechargez la page", "est-attention");
      return false;
    }
  }

  async changerEtat(etat) {
    if (this.demo) this.dossier.election = { ...this.dossier.election, etat };
    else await this.dossier.changerEtat(etat);
    this.afficherEtat();
  }

  async cloturer() {
    if (this.clotureEnCours) return;
    this.clotureEnCours = true;
    this.fenetre.fermer();
    try {
      if (!this.demo) {
        // Ordre de clôture signé (contrat 8) : il contient la clé qui ouvrira les bulletins.
        const { id, cles } = this.dossier;
        const ordre = await Securite.signerCloture(id, cles.signature, await Securite.exporterPrivee(cles.scellement));
        await Reseau.cloturer(ordre);
        this.dossier.election = await Stockage.lire("elections", id); // garde l'ordre rangé par le réseau
      }
      await this.changerEtat("clos");
      this.activite.ajouter("Vote clôturé", "plus aucun bulletin accepté", "est-succes");
    } catch (erreur) {
      console.error("Clôture impossible :", erreur);
      this.activite.ajouter("Clôture impossible", erreur.message, "est-attention");
    } finally {
      this.clotureEnCours = false;
    }
  }

  ecouter() {
    this.$("action").addEventListener("click", async () => {
      const etat = this.dossier.election.etat;
      if (etat === "attente") {
        if (this.demo || (await this.connecter())) await this.changerEtat("ouvert");
      }
      else if (etat === "ouvert") this.fenetre.ouvrir(this.dernierLu ? this.dernierLu.total : 0, this.dossier.fiche.electeurs);
      else Navigation.aller("resultats");
    });
    // Les nouveaux votes sont ajoutés par rafraichir(), à partir du registre.
    if (typeof Reseau !== "undefined" && Reseau.surMessage) {
      Reseau.surMessage("BONJOUR", () => this.activite.ajouter("Un appareil a rejoint l'élection", "", "est-succes"));
    }
  }
}

TableauDeBord.demarrer();