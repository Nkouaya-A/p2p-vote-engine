/**
 * E-vote · Parcours organisateur : classes communes à tous les écrans     Responsable : Hélène
 *
 * Aucune ligne de HTML ici : les morceaux de page sont des <template> dans les fichiers .html,
 * que la classe Gabarit clone puis remplit.
 *
 *   Gabarit           cloner un <template> et remplir ses champs [data-champ]
 *   Format            dates, heures, initiales
 *   QRVisuel          dessiner un QR code (module QRCode d'Adriana) en éléments SVG
 *   Navigateur        lire l'élection de l'adresse (?e=…) et changer d'écran
 *   Brouillon         élection en cours de création, enregistrée à chaque saisie
 *   FabriqueElection  transformer un brouillon en élection : fiche, cartes, carte organisateur
 *   DossierElection   relire une élection créée (fiche, clés, cartes, état)
 *   PriseEnMain       installer l'élection sur un nouvel appareil (fichier de clé + carte, ou appairage)
 *   BoutonAMaintenir  une action qui ne part qu'après un appui maintenu
 *   Impression        ouvrir la fenêtre d'impression quand la page le demande
 *
 * Données rangées (contrat 5) :
 *   elections : { id, titre, role: "organisateur", etat, creeLe, vueLe, brouillon? }
 *   fiches    : { idElection, fiche, recueLe } : fiche signée du contrat 6 (plus listes, voteBlanc, electeurs, reserve)
 *   cles      : { idElection, signature, scellement, cartesImprimables: [{ code, lien, reserve }], carteOrganisateur,
 *                 fichierCle: { nom, texte } }   fichier evote-<id>.cle chiffré, fait à la création (BF07)
 */

class Gabarit {
  /** Copie le contenu du <template id="…"> de la page. */
  static cloner(id) {
    return document.getElementById(id).content.firstElementChild.cloneNode(true);
  }

  /** Écrit chaque valeur dans l'élément [data-champ="cle"] correspondant (texte seulement). */
  static remplir(element, valeurs) {
    for (const [cle, valeur] of Object.entries(valeurs)) {
      const cible = element.matches(`[data-champ="${cle}"]`) ? element : element.querySelector(`[data-champ="${cle}"]`);
      if (cible) cible.textContent = valeur;
    }
    return element;
  }

  /** Remplace tout le contenu d'un conteneur par une liste d'éléments. */
  static afficherListe(conteneur, elements) {
    conteneur.replaceChildren(...elements);
  }
}

class Format {
  static heure(ms) {
    const d = new Date(ms);
    return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
  }

  static heureCourte(ms) {
    return Format.heure(ms).replace(/ h 00$/, " h");
  }

  static dateCourte(ms) {
    return new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  }

  static initiales(nom) {
    const mots = (nom || "").trim().split(/\s+/).filter(Boolean);
    if (mots.length === 0) return "";
    return (mots[0][0] + (mots.length > 1 ? mots[mots.length - 1][0] : "")).toUpperCase();
  }

  /** Espace insécable avant ? ! : ; comme le veut la typographie française. */
  static typographie(texte) {
    return texte.replace(/ ([?!:;])/g, "\u00a0$1");
  }

  static deuxChiffres(n) {
    return String(n).padStart(2, "0");
  }
}

class QRVisuel {
  static NS = "http://www.w3.org/2000/svg";

  /** Renvoie un élément <svg> : toujours noir sur blanc pour rester lisible par les appareils photo. */
  static creer(texte, titre = "QR code") {
    const qr = QRCode.generer(texte, { niveau: "M" });
    const svg = document.createElementNS(QRVisuel.NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${qr.taille} ${qr.taille}`);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", titre);
    svg.classList.add("ev-qr-svg");

    let trace = "";
    qr.modules.forEach((ligne, y) => ligne.forEach((noir, x) => { if (noir) trace += `M${x},${y}h1v1h-1z`; }));
    const fond = document.createElementNS(QRVisuel.NS, "rect");
    fond.setAttribute("width", qr.taille);
    fond.setAttribute("height", qr.taille);
    fond.classList.add("ev-qr-fond");
    const carres = document.createElementNS(QRVisuel.NS, "path");
    carres.setAttribute("d", trace);
    carres.classList.add("ev-qr-carres");
    svg.append(fond, carres);
    return svg;
  }

  /** Place un QR code dans un conteneur (en remplaçant l'ancien). */
  static placer(conteneur, texte, titre) {
    conteneur.replaceChildren(QRVisuel.creer(texte, titre));
  }
}

class Navigateur {
  static parametre(nom) {
    return new URLSearchParams(location.search).get(nom);
  }

  /** L'élection de l'adresse (?e=…), sinon la dernière élection de cet organisateur. */
  static async idElection() {
    const id = Navigateur.parametre("e");
    if (id) return id;
    const miennes = await Stockage.lireParIndex("elections", "role", "organisateur");
    miennes.sort((a, b) => (b.vueLe || b.creeLe) - (a.vueLe || a.creeLe));
    return miennes[0] ? miennes[0].id : null;
  }

  static adresse(page, idElection, extra = "") {
    return Navigation.url(page) + (idElection ? "?e=" + encodeURIComponent(idElection) + extra : "");
  }

  static aller(page, idElection) {
    location.assign(Navigateur.adresse(page, idElection));
  }

  static ouvrirDocument(nom, idElection) {
    window.open(`../imprimables/${nom}.html?e=${encodeURIComponent(idElection)}&imprimer=1`, "_blank");
  }

  /** Adresse du site, imprimée sur les cartes : …/p2p-vote-engine/ */
  static racineSite() {
    const script = document.querySelector('script[src*="js/interface/organisateur.js"]');
    return new URL("../../", script ? script.src : location.href).href;
  }
}

class Hasard {
  static ALPHABET_CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans O, 0, I ni 1
  static MINUSCULES = "abcdefghijklmnopqrstuvwxyz0123456789";

  static texte(longueur, alphabet) {
    const octets = crypto.getRandomValues(new Uint8Array(longueur));
    return Array.from(octets, (o) => alphabet[o % alphabet.length]).join("");
  }

  static base64url(nombreOctets) {
    const octets = crypto.getRandomValues(new Uint8Array(nombreOctets));
    let binaire = "";
    octets.forEach((o) => (binaire += String.fromCharCode(o)));
    return btoa(binaire).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  static idElection() {
    return Hasard.texte(10, Hasard.MINUSCULES);
  }

  static codeCarte() {
    const c = Hasard.texte(8, Hasard.ALPHABET_CODE);
    return c.slice(0, 4) + "-" + c.slice(4);
  }

  /** Mélange de Fisher-Yates : l'ordre d'impression ne dit rien de l'ordre de distribution. */
  static melanger(liste) {
    for (let i = liste.length - 1; i > 0; i--) {
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [liste[i], liste[j]] = [liste[j], liste[i]];
    }
    return liste;
  }
}

class Brouillon {
  constructor(donnees = {}) {
    this.id = Hasard.idElection();
    this.etape = 1;
    this.titre = "";
    this.question = "";
    this.type = "unique";        // unique | plusieurs | pondere
    this.candidats = [];         // [{ nom, liste }]
    this.voteBlanc = true;
    this.source = "liste";       // liste | nombre | autre-election
    this.fichier = null;         // { nom, total, doublons }
    this.nombre = 0;
    this.reserve = 10;
    this.date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    this.heureFin = "18:00";
    Object.assign(this, donnees);
    if (this.candidats.length === 0) this.candidats = [{ nom: "", liste: "" }, { nom: "", liste: "" }];
  }

  /** Reprend le brouillon demandé, ou le dernier non terminé, ou en commence un nouveau. */
  static async charger(id) {
    if (id) {
      const election = await Stockage.lire("elections", id);
      if (election && election.brouillon) return new Brouillon(election.brouillon);
    }
    const miennes = await Stockage.lireParIndex("elections", "role", "organisateur");
    const enCours = miennes.filter((e) => e.brouillon).sort((a, b) => b.creeLe - a.creeLe)[0];
    return new Brouillon(enCours ? enCours.brouillon : {});
  }

  async enregistrer() {
    const ancienne = await Stockage.lire("elections", this.id);
    await Stockage.ecrire("elections", {
      id: this.id,
      titre: this.titre || "Nouvelle élection",
      role: "organisateur",
      etat: "attente",
      creeLe: ancienne ? ancienne.creeLe : Date.now(),
      vueLe: Date.now(),
      brouillon: { ...this },
    });
  }

  get candidatsRemplis() {
    return this.candidats.filter((c) => c.nom.trim());
  }

  get nombreElecteurs() {
    return this.source === "liste" ? (this.fichier ? this.fichier.total : 0) : this.nombre;
  }

  /** Date et heure de fin en millisecondes, ou null si elles ne sont pas valides. */
  get fin() {
    if (!this.date || !this.heureFin) return null;
    const d = new Date(this.date + "T" + this.heureFin);
    return isNaN(d) ? null : d.getTime();
  }

  ajouterCandidat() {
    this.candidats.push({ nom: "", liste: "" });
  }

  supprimerCandidat(index) {
    this.candidats.splice(index, 1);
  }

  deplacerCandidat(de, vers) {
    if (vers < 0 || vers >= this.candidats.length || de === vers) return false;
    const [candidat] = this.candidats.splice(de, 1);
    this.candidats.splice(vers, 0, candidat);
    return true;
  }

  /** Lecture de la liste : on compte les électeurs, sans garder leurs noms (le vote reste secret). */
  async importerListe(fichier) {
    const lignes = (await fichier.text()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    // Une première ligne « nom;prénom… » est un en-tête, pas un électeur.
    if (lignes.length && /^(nom|name|prénom|prenom|matricule|électeur|electeur)\b/i.test(lignes[0])) lignes.shift();
    const uniques = new Set(lignes.map((l) => l.toLowerCase().replace(/\s+/g, " ")));
    this.fichier = { nom: fichier.name, total: uniques.size, doublons: lignes.length - uniques.size };
  }

  changerReserve(pas) {
    this.reserve = Math.max(0, Math.min(200, this.reserve + pas));
  }
}

class FabriqueElection {
  static CHOIX_MAXIMUM = 2;  // vote « plusieurs choix »
  static POINTS = 10;        // vote pondéré

  constructor(brouillon) {
    this.brouillon = brouillon;
  }

  /** Crée les clés, les cartes de vote, la fiche signée (contrat 6) et la carte organisateur. */
  async creer() {
    const b = this.brouillon;
    const election = await Securite.creerElection();
    const cachet = await Securite.exporterPublique(election.signature.publique);
    const cartes = await Cartes.creerCartes(b.nombreElecteurs + b.reserve);

    const candidats = b.candidatsRemplis;
    const type = b.type === "plusieurs" ? "multiple" : b.type;
    const regle = {
      unique: {},
      multiple: { max: Math.min(FabriqueElection.CHOIX_MAXIMUM, candidats.length) },
      pondere: { points: FabriqueElection.POINTS },
    }[type];
    const fiche = await Securite.signerFiche({
      v: 1,
      id: b.id,
      titre: b.titre.trim(),
      question: b.question.trim(),
      type,
      regle,
      choix: candidats.map((c) => c.nom.trim()),
      listes: candidats.map((c) => c.liste.trim()),
      voteBlanc: b.voteBlanc,
      fin: b.fin,
      rang: 1,
      scellement: await Securite.exporterPublique(election.scellement.publique),
      cachet,
      tampons: Cartes.tamponsPublics(cartes, 1),
      electeurs: b.nombreElecteurs,
      reserve: b.reserve,
    }, election.signature.privee);

    // L'ordre d'impression est mélangé ; la réserve reste à la fin.
    const empreinteCachet = await Securite.empreinteCle(cachet);
    const imprimables = cartes.map((carte, i) => ({
      code: carte.code.slice(0, 4) + "-" + carte.code.slice(4),
      lien: Cartes.construireLien(Navigateur.racineSite(), b.id, empreinteCachet, carte),
      reserve: i >= b.nombreElecteurs,
    }));
    const normales = Hasard.melanger(imprimables.filter((c) => !c.reserve));

    // Le fichier de clé est fait maintenant : après ranger(), la clé de signature n'est plus exportable.
    // Il est chiffré par le secret de la carte organisateur : il faut les deux pour reprendre la main (BF07, BF08).
    const clesPrivees = { signature: election.signature.privee, scellement: election.scellement.privee };
    const secret = CleOrganisateur.creerSecret();
    const fichierCle = await CleOrganisateur.exporter(b.id, clesPrivees, secret, cachet, fiche);

    await Registre.ecrireFiche(fiche);
    await CleOrganisateur.ranger(b.id, clesPrivees);
    await Stockage.ecrire("cles", {
      ...(await Stockage.lire("cles", b.id)),
      cartesImprimables: [...normales, ...imprimables.filter((c) => c.reserve)],
      carteOrganisateur: this.fabriquerCarteOrganisateur(secret),
      fichierCle,
    });
    await Stockage.ecrire("elections", { id: b.id, titre: fiche.titre, role: "organisateur", etat: "attente", creeLe: Date.now(), vueLe: Date.now() });
    return b.id;
  }

  fabriquerCarteOrganisateur(secret) {
    return {
      lien: Navigateur.racineSite() + CleOrganisateur.lienCarte(this.brouillon.id, secret),
      empreinte: Empreinte.versCode(Empreinte.calculer(secret)).slice(0, 14),
      creeeLe: Date.now(),
    };
  }
}

class DossierElection {
  constructor(id, election, fiche, cles) {
    this.id = id;
    this.election = election;
    this.fiche = fiche;
    this.cles = cles;
  }

  /** Relit l'élection de l'adresse ; renvoie null si elle n'existe pas (encore) sur cet appareil. */
  static async charger() {
    const id = await Navigateur.idElection();
    if (!id) return null;
    const [election, fiche, cles] = await Promise.all([
      Stockage.lire("elections", id), Registre.lireFiche(id), Stockage.lire("cles", id),
    ]);
    return fiche && fiche.v === 1 ? new DossierElection(id, election, fiche, cles) : null;
  }

  get cartes() {
    return this.cles ? this.cles.cartesImprimables : [];
  }

  get nombrePlanches() {
    return Math.ceil(this.cartes.length / 8);
  }

  async changerEtat(etat) {
    this.election = { ...this.election, etat, [etat === "ouvert" ? "ouvertLe" : "closLe"]: Date.now() };
    await Stockage.ecrire("elections", this.election);
  }
}

/**
 * Un nouvel appareil devient l'organisateur (BF07, BF08, BF09). Il reçoit, par l'import du fichier
 * ou par l'appairage : la fiche signée, le fichier de clé chiffré et le lien de la carte organisateur.
 * Les clés privées sortent du fichier, vérifiées contre la fiche (cachet et clé de scellement).
 */
class PriseEnMain {
  /** Ce que l'ancien appareil transmet par l'appairage. Lève une erreur claire s'il n'a pas de fichier de clé. */
  static async donneesATransmettre(idElection) {
    const [fiche, cles] = await Promise.all([Registre.lireFiche(idElection), Stockage.lire("cles", idElection)]);
    if (!fiche) throw new Error("Cette élection n'est pas sur cet appareil.");
    if (!cles || !cles.fichierCle || !cles.carteOrganisateur) {
      throw new Error("Cette élection n'a pas de fichier de clé (créée avant le 25/12) : elle ne peut pas être transférée.");
    }
    return { fiche, fichierCle: cles.fichierCle, lienCarte: cles.carteOrganisateur.lien };
  }

  /** Installe l'élection ; renvoie son identifiant. donnees = { fiche, fichierCle: { nom, texte }, lienCarte } */
  static async installer({ fiche, fichierCle, lienCarte }) {
    const lien = CleOrganisateur.lireLien(lienCarte);
    if (!lien) throw new Error("La carte organisateur n'a pas pu être lue.");
    if (!fiche || fiche.v !== 1 || fiche.id !== lien.id) throw new Error("La fiche reçue n'est pas celle de cette élection.");
    // Vérifie la signature de la fiche, puis que les clés du fichier sont bien celles de son organisateur.
    if (!(await Securite.verifierFiche(fiche, { e: fiche.id, o: await Securite.empreinteCle(fiche.cachet) }))) {
      throw new Error("La fiche reçue n'est pas signée par son organisateur.");
    }
    const cles = await CleOrganisateur.importer(fichierCle.texte, lien, fiche);

    const id = fiche.id;
    if (!(await Registre.lireFiche(id))) await Registre.ecrireFiche(fiche);
    await CleOrganisateur.ranger(id, cles);
    const ancienne = await Stockage.lire("cles", id);
    await Stockage.ecrire("cles", {
      ...ancienne,
      carteOrganisateur: { lien: lienCarte, empreinte: Empreinte.versCode(Empreinte.calculer(lien.secret)).slice(0, 14), creeeLe: Date.now() },
      fichierCle,
    });
    // L'état vient du réseau s'il l'a déjà donné (clos, dépouillé) ; sinon le vote est en cours.
    const election = (await Stockage.lire("elections", id)) || { creeLe: Date.now() };
    await Stockage.ecrire("elections", {
      ...election, id, titre: fiche.titre, role: "organisateur",
      etat: election.etat && election.etat !== "attente" ? election.etat : "ouvert", vueLe: Date.now(),
    });
    return id;
  }
}

class BoutonAMaintenir {
  /** L'action ne part qu'après un appui continu de « duree » millisecondes (souris, doigt ou clavier). */
  constructor(bouton, duree, action) {
    this.bouton = bouton;
    this.duree = duree;
    this.action = action;
    this.anneau = bouton.querySelector(".ev-anneau");
    this.debut = null;
    this.image = null;
    this.ecouter();
  }

  ecouter() {
    this.bouton.addEventListener("pointerdown", (e) => this.commencer(e));
    ["pointerup", "pointerleave", "pointercancel"].forEach((t) => this.bouton.addEventListener(t, () => this.arreter()));
    this.bouton.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) this.commencer(e); });
    this.bouton.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") this.arreter(); });
    this.bouton.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  commencer(evenement) {
    if (this.bouton.disabled || this.debut !== null) return;
    evenement.preventDefault();
    this.image = requestAnimationFrame((t) => this.avancer(t));
  }

  avancer(instant) {
    if (this.debut === null) this.debut = instant;
    const progression = Math.min(1, (instant - this.debut) / this.duree);
    this.dessiner(progression);
    if (progression >= 1) {
      this.arreter();
      if (navigator.vibrate) navigator.vibrate(40);
      this.action();
    } else {
      this.image = requestAnimationFrame((t) => this.avancer(t));
    }
  }

  arreter() {
    cancelAnimationFrame(this.image);
    this.debut = null;
    this.dessiner(0);
  }

  dessiner(progression) {
    if (this.anneau) this.anneau.style.setProperty("--progression", progression);
  }
}

class Impression {
  /** Avec ?imprimer=1, ouvre la fenêtre d'impression dès que les polices sont prêtes. */
  static async siDemande() {
    if (Navigateur.parametre("imprimer") !== "1") return;
    await document.fonts.ready;
    setTimeout(() => window.print(), 300);
  }
}