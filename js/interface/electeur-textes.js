/**
 * E-vote · Textes de l'électeur en français et en anglais (bonus BF34)        Responsable : Erna
 *
 * Le texte français reste écrit en clair dans les pages et dans le code : c'est lui qui sert de clé.
 * En anglais, chaque texte est remplacé par celui du tableau ci-dessous ; un texte absent du tableau
 * reste en français (jamais de clé brute à l'écran).
 *
 * La langue vient de Navigation.langue() (même réglage que le reste de l'application). Le bouton
 * « EN » / « FR » de l'en-tête la change, la mémorise (LocalStorage, evote:langue) et recharge la page.
 *
 *   Textes.langue()                  → "fr" ou "en"
 *   Textes.t(texte, valeurs)         → le texte dans la langue choisie ; {nom} est remplacé par valeurs.nom
 *   Textes.pluriel(n, un, plusieurs, valeurs) → choisit le singulier (n ≤ 1) ou le pluriel ; {n} est ajouté aux valeurs
 *   Textes.appliquer(racine)         → traduit les textes, titres, placeholder et aria-label d'une page
 *   Textes.brancherBoutons()         → rend actifs le bouton #langue (FR / EN) et le bouton #theme (clair / sombre)
 */
class Textes {
  static #EN = {
    // ---------- Titres des pages ----------
    "E-vote · Accueil": "E-vote · Home",
    "E-vote · Vérification de votre carte": "E-vote · Checking your card",
    "E-vote · Votre bulletin": "E-vote · Your ballot",
    "E-vote · Confirmez votre vote": "E-vote · Confirm your vote",
    "E-vote · Votre vote est scellé": "E-vote · Your vote is sealed",
    "E-vote · Information": "E-vote · Information",
    "E-vote · Mes élections": "E-vote · My elections",
    "E-vote · Code de secours": "E-vote · Backup code",

    // ---------- Commun ----------
    "Aide": "Help",
    "Langue": "Language",
    "Autres actions": "Other actions",
    "Mode clair": "Light mode",
    "Mode sombre": "Dark mode",
    "Retour à l'accueil": "Back to home",
    "Comment voter ?": "How do I vote?",
    "Un vote se fait en trois étapes, sans compte ni mot de passe.": "Voting takes three steps, with no account or password.",
    "Scannez le QR code de votre carte avec l'appareil photo du téléphone.": "Scan your card's QR code with your phone's camera.",
    "Choisissez, vérifiez, puis maintenez le bouton pour voter.": "Choose, check, then hold the button to vote.",
    "Gardez votre code de reçu : il prouve que votre bulletin est dans le registre, sans révéler votre choix.": "Keep your receipt code: it proves your ballot is in the register, without revealing your choice.",
    "Compris": "Got it",
    "Confirmer": "Confirm",
    "Annuler": "Cancel",

    // ---------- Bandeau réseau ----------
    "Connecté · {n} témoin": "Connected · {n} witness",
    "Connecté · {n} témoins": "Connected · {n} witnesses",
    "Hors connexion": "Offline",
    "Connexion aux témoins…": "Connecting to witnesses…",
    "Aucun témoin joint pour le moment": "No witness reached yet",
    " · {n} vote en attente d'envoi": " · {n} vote waiting to be sent",
    " · {n} votes en attente d'envoi": " · {n} votes waiting to be sent",

    // ---------- Accueil ----------
    "Votez en toute confiance": "Vote with confidence",
    "Pour voter, scannez votre carte avec l'appareil photo de votre téléphone : le bulletin s'ouvre tout seul.": "To vote, scan your card with your phone's camera: the ballot opens by itself.",
    "Mes élections": "My elections",
    "Retrouvez et suivez vos votes": "Find and follow your votes",
    "Organiser une élection": "Organize an election",
    "Créez un vote en 4 étapes": "Create a vote in 4 steps",
    "Saisir mon code de secours": "Enter my backup code",
    "Aucun compte, aucun mot de passe.": "No account, no password.",

    // ---------- Code de secours ----------
    "Saisissez votre code de secours": "Enter your backup code",
    "Il est inscrit sous le QR code de votre carte de vote.": "It is printed under the QR code on your voting card.",
    "Code de secours": "Backup code",
    "8 caractères, le tiret est ajouté pour vous.": "8 characters; the dash is added for you.",
    "Astuce : les codes n'utilisent ni O ni 0, ni I ni 1. Aucune confusion possible.": "Tip: codes never use O or 0, I or 1. No mix-ups possible.",
    "Valider le code": "Submit code",

    // ---------- Vérification ----------
    "Vérification de votre carte": "Checking your card",
    "Quelques secondes…": "A few seconds…",
    "Carte reconnue": "Card recognized",
    "Le lien de votre carte est valide.": "Your card's link is valid.",
    "Élection authentique": "Authentic election",
    "Signée par l'organisation, rien n'a été modifié.": "Signed by the organizers; nothing has been altered.",
    "Connexion aux témoins": "Connecting to witnesses",
    "Quelques secondes.": "A few seconds.",
    "Votre bulletin s'ouvre dans un instant.": "Your ballot opens in a moment.",
    "Site officiel : {site}": "Official site: {site}",
    "{n} témoin connecté.": "{n} witness connected.",
    "{n} témoins connectés.": "{n} witnesses connected.",
    "Hors connexion : votre vote partira dès le retour du réseau.": "Offline: your vote will be sent as soon as the network is back.",

    // ---------- Bulletin ----------
    "Votre choix": "Your choice",
    "Choisissez une seule option.": "Choose one option only.",
    "Choisissez jusqu'à {max} options.": "Choose up to {max} options.",
    "Répartissez {points} points entre les options.": "Spread {points} points across the options.",
    "Vote blanc": "Blank vote",
    "Je ne souhaite soutenir aucune option": "I do not wish to support any option",
    "{n} point sur {total}": "{n} point out of {total}",
    "{n} points sur {total}": "{n} points out of {total}",
    "Retirer un point à {nom}": "Remove a point from {nom}",
    "Ajouter un point à {nom}": "Add a point to {nom}",
    "Continuer": "Continue",
    "Votre choix reste secret": "Your choice stays secret",

    // ---------- Confirmation ----------
    "Vérifiez votre choix": "Check your choice",
    "Une fois le vote envoyé, il ne peut plus être modifié. Personne ne peut relier ce choix à votre nom.": "Once sent, a vote cannot be changed. Nobody can link this choice to your name.",
    "Maintenez pour voter": "Hold to vote",
    "Scellement du bulletin…": "Sealing your ballot…",
    "Modifier mon choix": "Change my choice",
    "Le vote n'a pas pu être scellé. Réessayez.": "The vote could not be sealed. Please try again.",
    "{n} point": "{n} point",
    "{n} points": "{n} points",

    // ---------- Sceau et reçu ----------
    "Votre vote est scellé": "Your vote is sealed",
    "Envoi aux témoins…": "Sending to witnesses…",
    "Votre code de reçu": "Your receipt code",
    "Gardez-le : après la clôture, il permet de vérifier que votre bulletin figure bien dans le registre. Il ne révèle pas votre choix.": "Keep it: after the vote closes, it lets you check that your ballot is in the register. It does not reveal your choice.",
    "Suivre le scrutin": "Follow the vote",
    "Votre vote est enregistré sur ce téléphone": "Your vote is saved on this phone",
    "En attente d'envoi : il partira dès que vous retrouverez la connexion.": "Waiting to be sent: it will go as soon as you are back online.",
    "✓ Envoyé : un témoin a bien reçu votre bulletin.": "✓ Sent: a witness has received your ballot.",

    // ---------- Mes élections ----------
    "Une même carte peut servir dans plusieurs élections.": "One card can be used in several elections.",
    "Aucune élection sur ce téléphone. Scannez votre carte avec l'appareil photo.": "No election on this phone. Scan your card with the camera.",
    "Autres élections avec votre carte": "Other elections with your card",
    "Saisir un code de secours": "Enter a backup code",
    "✓ Voté": "✓ Voted",
    "Terminé": "Finished",
    "À voter": "To vote",
    "Ajouter": "Add",
    "Élection {id}": "Election {id}",

    // ---------- Cas particuliers ----------
    "Cette carte a déjà été utilisée": "This card has already been used",
    "Un vote a déjà été enregistré avec cette carte. Une carte ne sert qu'une seule fois.": "A vote has already been recorded with this card. A card can only be used once.",
    "Le vote n'est pas encore ouvert": "Voting has not opened yet",
    "Revenez à l'heure annoncée par l'organisateur : votre carte restera valable.": "Come back at the time announced by the organizer: your card will remain valid.",
    "Réessayer": "Try again",
    "Le vote est terminé": "Voting is over",
    "Les bulletins sont fermés. Vous pouvez suivre le dépouillement.": "Ballots are closed. You can follow the count.",
    "Connexion interrompue": "Connection lost",
    "Votre téléphone ne joint pas les autres appareils de l'élection. Activez le Wi-Fi ou les données, rapprochez-vous de la salle, puis réessayez.": "Your phone cannot reach the other devices of the election. Turn on Wi-Fi or mobile data, move closer to the room, then try again.",
    "Code non reconnu": "Code not recognized",
    "Ce code ne correspond à aucune carte lue sur ce téléphone. Vérifiez les 8 caractères, ou scannez le QR code de votre carte avec l'appareil photo.": "This code does not match any card read on this phone. Check the 8 characters, or scan your card's QR code with the camera.",
    "Saisir un autre code": "Enter another code",
    "Cette carte a été annulée": "This card has been cancelled",
    "Elle a été déclarée perdue ou remplacée. Voyez l'organisateur pour obtenir une carte de remplacement.": "It was reported lost or replaced. See the organizer to get a replacement card.",
    "Carte illisible": "Unreadable card",
    "Le lien de cette carte est incomplet ou ne vient pas de l'organisateur de cette élection. Scannez-la de nouveau, ou saisissez son code de secours.": "This card's link is incomplete or does not come from this election's organizer. Scan it again, or enter its backup code.",
    "Vote en attente d'envoi": "Vote waiting to be sent",
    "Votre vote est gardé sur ce téléphone et partira dès le retour de la connexion. Vous pouvez fermer cette page : rouvrez E-vote plus tard.": "Your vote is kept on this phone and will be sent as soon as the connection is back. You can close this page and reopen E-vote later.",
    "Voir mon reçu": "See my receipt",
    "Aucun candidat": "No candidate",
    "Maintenir pour voter": "Hold to vote",
    "Une fois scellé, votre vote ne pourra plus être modifié.": "Once sealed, your vote can no longer be changed.",
    "Votre vote est enregistré": "Your vote is recorded",
    "Votre choix a été scellé.": "Your choice has been sealed.",
    "Personne ne peut le lire.": "No one can read it.",
    "Il est gardé en lieu sûr.": "It is kept safe.",
    "Personne ne peut l'effacer.": "No one can erase it.",
    "Votre code de reçu :": "Your receipt code:",
    "En attente d'envoi : il est gardé sur ce téléphone.": "Waiting to be sent: it is kept on this phone.",

    // ---------- Alignement sur les maquettes (cas particuliers, code, accueil) ----------
    "Cette carte a déjà servi": "This card has already been used",
    "Un vote a été enregistré avec cette carte à {heure}. Chaque carte ne vaut qu'une voix.": "A vote was recorded with this card at {heure}. Each card is worth only one vote.",
    "Un vote a été enregistré avec cette carte. Chaque carte ne vaut qu'une voix.": "A vote was recorded with this card. Each card is worth only one vote.",
    "C'est vous ?": "Was that you?",
    "Tout va bien : votre vote est en sécurité et sera compté.": "All is well: your vote is safe and will be counted.",
    "Ce n'est pas vous ?": "Not you?",
    "Prévenez l'organisateur de l'élection.": "Tell the election organizer.",
    "Suivre l'élection": "Follow the election",
    "ouverture à {heure}": "opens at {heure}",
    "Votre bulletin s'affichera dès l'ouverture.": "Your ballot will appear as soon as voting opens.",
    "Gardez votre carte, elle servira à l'ouverture": "Keep your card, you will need it when voting opens",
    "Il s'est clôturé à {heure}. Cette carte ne peut plus servir à voter.": "It closed at {heure}. This card can no longer be used to vote.",
    "Le vote est clôturé. Cette carte ne peut plus servir à voter.": "Voting is closed. This card can no longer be used to vote.",
    "Voir les résultats": "See the results",
    "Elle a été déclarée perdue. L'organisateur l'a remplacée : elle ne permet plus de voter.": "It was reported lost. The organizer replaced it: it no longer allows voting.",
    "Vous avez reçu une nouvelle carte ?": "Did you receive a new card?",
    "Scannez-la avec l'appareil photo : elle remplace l'ancienne.": "Scan it with your camera: it replaces the old one.",
    "Vous n'avez rien déclaré ?": "Did you not report anything?",
    "Votre vote est prêt à partir": "Your vote is ready to be sent",
    "Pas de connexion": "No connection",
    "Votre vote est gardé sur ce téléphone. Envoi automatique dès le retour du réseau.": "Your vote is kept on this phone. It will be sent automatically when the network is back.",
    "Votre choix est scellé.": "Your choice is sealed.",
    "Personne ne peut le lire, même hors connexion.": "No one can read it, even offline.",
    "Il partira dès que la connexion revient.": "It will be sent as soon as the connection is back.",
    "À condition que ce soit avant {heure}.": "As long as that is before {heure}.",
    "À condition que le vote ne soit pas clos.": "As long as voting is not closed.",
    "Votre vote est en sécurité sur ce téléphone. Reconnexion en cours…": "Your vote is safe on this phone. Reconnecting…",
    "Saisissez votre code": "Enter your code",
    "Ce code ne correspond à aucune carte de cette élection. Vérifiez chaque caractère.": "This code does not match any card for this election. Check each character.",
    "Comment scanner ma carte ?": "How do I scan my card?",
    "Scanner à nouveau ma carte": "Scan my card again",
    "Suivre une élection": "Follow an election",
    "Avec l'appareil photo, scannez l'écran": "Use your camera to scan the screen",
    "heures": "hours",
    "minutes": "minutes",
    "secondes": "seconds",
  };

  static langue() {
    return Navigation.langue();
  }

  static t(texte, valeurs = {}) {
    const modele = Textes.langue() === "en" ? (Textes.#EN[texte] ?? texte) : texte;
    return modele.replace(/\{(\w+)\}/g, (_, nom) => (nom in valeurs ? String(valeurs[nom]) : `{${nom}}`));
  }

  static pluriel(n, un, plusieurs, valeurs = {}) {
    return Textes.t(n > 1 ? plusieurs : un, { ...valeurs, n });
  }

  static appliquer(racine = document) {
    if (Textes.langue() !== "en") return;
    // Un texte écrit sur plusieurs lignes dans le HTML se retrouve avec des retours à la ligne : on les ramène à des espaces.
    const traduire = (texte) => Textes.#EN[texte.replace(/\s+/g, " ").trim()];
    const noeuds = document.createTreeWalker(racine.body || racine, NodeFilter.SHOW_TEXT);
    for (let n = noeuds.nextNode(); n; n = noeuds.nextNode()) {
      const en = traduire(n.nodeValue);
      if (en) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), () => en);
    }
    for (const attribut of ["aria-label", "placeholder", "title"]) {
      racine.querySelectorAll(`[${attribut}]`).forEach((el) => {
        const en = traduire(el.getAttribute(attribut));
        if (en) el.setAttribute(attribut, en);
      });
    }
    if (racine === document) {
      const titre = traduire(document.title);
      if (titre) document.title = titre;
    }
  }

  static brancherBoutons() {
    Textes.#brancherTheme();
    const bouton = document.getElementById("langue");
    if (!bouton) return;
    const autre = Textes.langue() === "en" ? "fr" : "en";
    bouton.textContent = autre.toUpperCase();
    bouton.setAttribute("aria-label", autre === "en" ? "English" : "Français");
    bouton.lang = autre;
    bouton.addEventListener("click", () => {
      Navigation.changerLangue(autre);
      location.reload();
    });
  }

  /** Bouton lune / soleil : montre le thème qu'on obtiendra en cliquant. */
  static #brancherTheme() {
    const bouton = document.getElementById("theme");
    if (!bouton) return;
    const afficher = () => {
      const sombre = Navigation.theme() === "dark";
      bouton.replaceChildren(IconeSVG.creer(sombre ? IconeSVG.SOLEIL : IconeSVG.LUNE));
      bouton.setAttribute("aria-label", Textes.t(sombre ? "Mode clair" : "Mode sombre"));
    };
    afficher();
    bouton.addEventListener("click", () => {
      Navigation.changerTheme(Navigation.theme() === "dark" ? "light" : "dark");
      afficher();
    });
  }
}

/**
 * Petites icônes dessinées en éléments SVG (createElementNS), sans écrire de HTML dans le JavaScript.
 * Une icône = { taille, epaisseur, formes: [[balise, { attribut: valeur }], …] }.
 */
class IconeSVG {
  static #NS = "http://www.w3.org/2000/svg";
  static SOLEIL = { taille: 18, epaisseur: 2, formes: [["circle", { cx: 12, cy: 12, r: 4 }], ["path", { d: "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" }]] };
  static LUNE = { taille: 18, epaisseur: 2, formes: [["path", { d: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" }]] };
  static HORLOGE = { taille: 30, epaisseur: 2, formes: [["circle", { cx: 12, cy: 12, r: 8 }], ["path", { d: "M12 8v4l2.5 2" }]] };
  static DRAPEAU = { taille: 30, epaisseur: 2, formes: [["path", { d: "M6 21V4h11l-2 4 2 4H6" }]] };

  static creer({ taille, epaisseur, formes }) {
    const svg = document.createElementNS(IconeSVG.#NS, "svg");
    const attributs = { viewBox: "0 0 24 24", width: taille, height: taille, fill: "none", stroke: "currentColor",
      "stroke-width": epaisseur, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
    Object.entries(attributs).forEach(([nom, valeur]) => svg.setAttribute(nom, valeur));
    for (const [balise, valeurs] of formes) {
      const forme = document.createElementNS(IconeSVG.#NS, balise);
      Object.entries(valeurs).forEach(([nom, valeur]) => forme.setAttribute(nom, valeur));
      svg.append(forme);
    }
    return svg;
  }
}

// « ?langue=en » dans l'adresse : on change la langue et on la retient (comme Traduction, de Bryan).
const langueDemandee = new URLSearchParams(location.search).get("langue");
if (langueDemandee === "fr" || langueDemandee === "en") Navigation.changerLangue(langueDemandee);

Textes.appliquer();
Textes.brancherBoutons();
