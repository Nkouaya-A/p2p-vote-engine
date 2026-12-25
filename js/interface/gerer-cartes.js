/**
 * E-vote · Écran « Gérer les cartes »                              Responsable : Hélène
 * Page : pages/organisateur-gerer-cartes.html · BF35, BF36
 *
 *   Partager ces cartes   le code de rattachement (une autre élection se joint aux mêmes cartes)
 *   Élections rattachées  cette élection et celles qui ont rejoint ses cartes
 *   Carte perdue          annulation par le code de secours (signée, diffusée aux témoins)
 */
class EcranGererCartes {
  static PLACES = 3; // l'élection d'origine (rang 1) et deux élections rattachées (rangs 2 et 3)

  constructor(dossier) {
    this.dossier = dossier;
    this.$ = (id) => document.getElementById(id);
  }

  static async demarrer() {
    const dossier = await DossierElection.charger();
    if (!dossier || !dossier.cles) { Navigation.aller("organisateur-assistant", { remplacer: true }); return; }
    const ecran = new EcranGererCartes(dossier);
    await ecran.preparerCode();
    await ecran.dessiner();
    ecran.ecouter();
  }

  /** Le code de rattachement est créé une fois, puis gardé avec les clés de l'élection. */
  async preparerCode() {
    const d = this.dossier;
    if (!d.cles.codeRattachement) {
      d.cles = { ...d.cles, codeRattachement: Cartes.codeRattachement() };
      await Stockage.ecrire("cles", { ...d.cles, idElection: d.id });
    }
  }

  get rattachements() {
    return (this.dossier.election && this.dossier.election.rattachements) || [];
  }

  async annulations() {
    const toutes = await Stockage.lireTout("annulations");
    return toutes.filter((a) => a.election === this.dossier.id);
  }

  async dessiner() {
    const { fiche, election, cles } = this.dossier;
    this.$("contexte").textContent = fiche.titre;
    this.$("titre").textContent = fiche.titre;
    const attente = !election || election.etat === "attente";
    const pastille = this.$("etat");
    pastille.textContent = attente ? "Avant l'ouverture" : election.etat === "ouvert" ? "Vote ouvert" : "Vote clos";
    pastille.classList.toggle("est-attention", attente);
    pastille.classList.toggle("est-succes", !attente && election.etat === "ouvert");
    this.$("retour").href = Navigateur.adresse("organisateur-tableau-de-bord", this.dossier.id);

    // Partager ces cartes
    this.$("bloc-partage").hidden = !attente;
    this.$("partage-ferme").hidden = attente;
    this.$("code-rattachement").textContent = cles.codeRattachement;
    this.$("qr-rattachement").replaceChildren();
    QRVisuel.placer(this.$("qr-rattachement"), cles.codeRattachement, "QR code du code de rattachement");
    const libres = EcranGererCartes.PLACES - 1 - this.rattachements.length;
    this.$("places").textContent = `${libres} place${libres > 1 ? "s" : ""} libre${libres > 1 ? "s" : ""} sur ${EcranGererCartes.PLACES}`;

    // Élections rattachées
    const liste = [{ nom: fiche.titre, detail: "Votre élection : a créé les cartes", etat: "actif" }];
    this.rattachements.forEach((r) => liste.push({ nom: r.titre || "Élection rattachée", detail: "Rattachée à vos cartes", etat: "actif" }));
    while (liste.length < EcranGererCartes.PLACES) {
      liste.push({ nom: "Place libre", detail: `Une ${liste.length + 1}e élection peut encore se rattacher`, etat: "libre" });
    }
    this.$("rattachees").replaceChildren(...liste.map((e, i) => {
      const li = document.createElement("li");
      li.className = "ev-rattachee est-" + e.etat;
      const rond = document.createElement("span");
      rond.className = "ev-numero-rond";
      rond.textContent = String(i + 1);
      const bloc = document.createElement("div");
      const a = document.createElement("div");
      a.className = "ev-gras";
      a.textContent = e.nom;
      const b = document.createElement("div");
      b.className = "ev-petit ev-doux";
      b.textContent = e.detail;
      bloc.append(a, b);
      li.append(rond, bloc);
      return li;
    }));

    await this.dessinerReserve();
  }

  async dessinerReserve() {
    const reserve = this.dossier.fiche.reserve || 0;
    const restantes = Math.max(0, reserve - (await this.annulations()).length);
    const note = this.$("reserve-note");
    const n = 1 + this.rattachements.length;
    const valable = n > 1 ? `les ${n} élections` : "votre élection";
    note.textContent = reserve
      ? `Cartes de réserve : ${restantes} sur ${reserve}. Remettez-en une à l'électeur : elle est déjà valable pour ${valable}.`
      : "Aucune carte de réserve n'a été prévue pour cette élection.";
    note.className = "ev-note mt-3 " + (restantes ? "est-succes" : "est-attention");
  }

  ecouter() {
    const champ = this.$("code-perdu");
    const bouton = this.$("annuler");
    champ.addEventListener("input", () => {
      const brut = champ.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
      champ.value = brut.length > 4 ? brut.slice(0, 4) + "-" + brut.slice(4) : brut;
      bouton.disabled = brut.length !== 8;
      this.effacerMessage();
    });
    this.$("formulaire-annulation").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!bouton.disabled) this.annuler(champ.value);
    });
  }

  effacerMessage() {
    const aide = this.$("aide-code");
    aide.textContent = aide.dataset.aide;
    aide.classList.remove("ev-erreur", "ev-succes");
    this.$("code-perdu").closest(".ev-champ").classList.remove("est-en-erreur");
  }

  message(texte, erreur) {
    const aide = this.$("aide-code");
    aide.textContent = texte;
    aide.classList.toggle("ev-erreur", erreur);
    aide.classList.toggle("ev-succes", !erreur);
    this.$("code-perdu").closest(".ev-champ").classList.toggle("est-en-erreur", erreur);
  }

  /** Retrouve la carte dans les cartes imprimées, la signe « annulée » et la diffuse. */
  async annuler(saisie) {
    const { id, cles } = this.dossier;
    const code = saisie.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const imprimee = cles.cartesImprimables.find((c) => c.code.replace("-", "") === code);
    if (!imprimee) return this.message("Ce code ne correspond à aucune carte de cette élection. Vérifiez chaque caractère.", true);
    if (await Stockage.lire("annulations", code)) return this.message("Cette carte est déjà annulée.", true);

    const bouton = this.$("annuler");
    bouton.disabled = true;
    try {
      const lien = Cartes.lireLien(imprimee.lien);
      const tampons = await Cartes.importerTampons(lien.c);
      const annulation = await Cartes.annuler([{ code, tampons }], code, id, cles.signature);
      await Registre.ecrireAnnulation(annulation);
      try {
        await Reseau.rejoindre(id, "organisateur");
        await Reseau.annulerCarte(annulation);
      } catch (e) {
        console.error("Réseau indisponible : l'annulation est gardée sur cet appareil.", e);
      }
      this.$("code-perdu").value = "";
      this.message(`Carte ${imprimee.code} annulée. Elle est refusée dans toutes les élections rattachées.`, false);
      await this.dessinerReserve();
    } catch (e) {
      console.error("Annulation :", e);
      this.message("L'annulation a échoué. Réessayez.", true);
      bouton.disabled = false;
    }
  }
}

EcranGererCartes.demarrer();
