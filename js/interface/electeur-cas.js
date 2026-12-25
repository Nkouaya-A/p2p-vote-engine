/**
 * Écrans « cas particuliers » : une seule page, choisie par ?cas=<code> (maquettes « Erreur · … »).
 * Chaque cas dit ce qui se passe et ce que la personne peut faire.
 *
 * Champs d'un cas : icone, ton, titre, texte, sous (ligne sous le titre), compte (compte à rebours jusqu'à
 * l'ouverture), encadre (questions / réponses), puces, bandeau, progression, pied, action, autre.
 * Les heures viennent du téléphone (élection, fiche, reçu) ; sans elles, la phrase est écrite sans heure.
 */
(async () => {
  const id = Electeur.idDeLaPage() || (await Reprise.electionCourante().catch(() => null));
  const cas = new URLSearchParams(location.search).get("cas");
  const $ = (nom) => document.getElementById(nom);

  // ---------- Ce que le téléphone sait de l'élection ----------
  const election = id ? await Stockage.lire("elections", id).catch(() => null) : null;
  const ligneFiche = id ? await Stockage.lire("fiches", id).catch(() => null) : null;
  const fiche = (ligneFiche && ligneFiche.fiche) || ligneFiche || {};
  const recu = id ? await Stockage.lire("recus", id).catch(() => null) : null;
  const titreElection = fiche.titre || (election && election.titre) || "";
  const ouverture = (election && election.ouvertLe) || fiche.ouverture || null;
  const cloture = (election && election.closLe) || fiche.fin || null;

  const heure = (ms) => {
    const d = new Date(ms);
    if (Textes.langue() === "en") return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
    return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const avecHeure = (ms, avec, sans) => (ms ? Textes.t(avec, { heure: heure(ms) }) : sans);

  const ICONES = {
    horloge: '<svg viewBox="0 0 24 24" width="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/></svg>',
    drapeau: '<svg viewBox="0 0 24 24" width="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 21V4h11l-2 4 2 4H6"/></svg>',
  };

  const suivre = { texte: "Suivre l'élection", page: "en-direct", avecId: true, bleu: true };
  const accueil = { texte: "Retour à l'accueil", page: "accueil" };
  const CAS = {
    "deja-vote": {
      icone: "!", ton: "est-attention",
      titre: "Cette carte a déjà servi",
      texte: avecHeure(
        recu && recu.creeLe,
        "Un vote a été enregistré avec cette carte à {heure}. Chaque carte ne vaut qu'une voix.",
        "Un vote a été enregistré avec cette carte. Chaque carte ne vaut qu'une voix."
      ),
      encadre: [
        ["C'est vous ?", "Tout va bien : votre vote est en sécurité et sera compté."],
        ["Ce n'est pas vous ?", "Prévenez l'organisateur de l'élection."],
      ],
      action: suivre,
    },
    "pas-ouvert": {
      icone: "horloge", ton: "est-info",
      titre: "Le vote n'est pas encore ouvert",
      sous: ouverture
        ? `${titreElection ? `${titreElection} · ` : ""}${Textes.t("ouverture à {heure}", { heure: heure(ouverture) })}`
        : titreElection,
      compte: ouverture,
      texte: "Votre bulletin s'affichera dès l'ouverture.",
      pied: "Gardez votre carte, elle servira à l'ouverture",
    },
    termine: {
      icone: "drapeau", ton: "est-neutre",
      titre: "Le vote est terminé",
      texte: avecHeure(
        cloture,
        "Il s'est clôturé à {heure}. Cette carte ne peut plus servir à voter.",
        "Le vote est clôturé. Cette carte ne peut plus servir à voter."
      ),
      action: { texte: "Voir les résultats", page: "en-direct", avecId: true, bleu: true },
    },
    "hors-ligne": {
      icone: "!", ton: "est-attention",
      titre: "Connexion interrompue",
      texte: "Votre téléphone ne joint pas les autres appareils de l'élection. Activez le Wi-Fi ou les données, rapprochez-vous de la salle, puis réessayez.",
      action: { texte: "Réessayer", page: "electeur-verification", avecId: true }, autre: accueil,
    },
    "code-inconnu": {
      icone: "?", ton: "est-erreur",
      titre: "Code non reconnu",
      texte: "Ce code ne correspond à aucune carte lue sur ce téléphone. Vérifiez les 8 caractères, ou scannez le QR code de votre carte avec l'appareil photo.",
      action: { texte: "Saisir un autre code", page: "electeur-code" }, autre: accueil,
    },
    "carte-annulee": {
      icone: "✕", ton: "est-erreur",
      titre: "Cette carte a été annulée",
      texte: "Elle a été déclarée perdue. L'organisateur l'a remplacée : elle ne permet plus de voter.",
      encadre: [
        ["Vous avez reçu une nouvelle carte ?", "Scannez-la avec l'appareil photo : elle remplace l'ancienne."],
        ["Vous n'avez rien déclaré ?", "Prévenez l'organisateur de l'élection."],
      ],
      action: suivre,
    },
    "carte-invalide": {
      icone: "?", ton: "est-erreur",
      titre: "Carte illisible",
      texte: "Le lien de cette carte est incomplet ou ne vient pas de l'organisateur de cette élection. Scannez-la de nouveau, ou saisissez son code de secours.",
      action: { texte: "Saisir mon code de secours", page: "electeur-code" }, autre: accueil,
    },
    "en-attente": {
      icone: "✓", ton: "est-attention",
      titre: "Votre vote est prêt à partir",
      bandeau: ["Pas de connexion", "Votre vote est gardé sur ce téléphone. Envoi automatique dès le retour du réseau."],
      progression: 2,
      puces: [
        ["est-succes", "Votre choix est scellé.", "Personne ne peut le lire, même hors connexion."],
        [
          "est-attention", "Il partira dès que la connexion revient.",
          avecHeure(cloture, "À condition que ce soit avant {heure}.", "À condition que le vote ne soit pas clos."),
        ],
      ],
      action: suivre,
    },
  };

  const c = CAS[cas] || CAS["carte-invalide"];
  document.title = Textes.t("E-vote · Information");

  // ---------- Dessin ----------
  const icone = $("icone");
  if (ICONES[c.icone]) icone.innerHTML = ICONES[c.icone]; // dessins fixes écrits ci-dessus, jamais du texte reçu
  else icone.textContent = c.icone;
  $("halo").classList.add(c.ton);
  $("titre-cas").textContent = Textes.t(c.titre);
  if (c.sous) {
    $("sous-cas").textContent = c.sous;
    $("sous-cas").hidden = false;
  }
  if (c.texte) {
    $("texte-cas").textContent = Textes.t(c.texte);
    $("texte-cas").hidden = false;
  }
  if (c.pied) {
    $("pied-cas").textContent = Textes.t(c.pied);
    $("pied-cas").hidden = false;
  }

  if (c.bandeau) {
    const bandeau = $("bandeau-cas");
    bandeau.querySelector("strong").textContent = Textes.t(c.bandeau[0]);
    bandeau.querySelector(".ev-sous-bandeau").textContent = Textes.t(c.bandeau[1]);
    bandeau.hidden = false;
  }
  if (c.progression) {
    [...$("progression-cas").children].forEach((segment, i) => segment.classList.toggle("est-fait", i < c.progression));
    $("progression-cas").hidden = false;
  }

  if (c.puces) {
    const liste = $("puces");
    liste.replaceChildren(
      ...c.puces.map(([ton, titre, texte]) => {
        const li = document.createElement("li");
        li.className = ton;
        const puce = document.createElement("span");
        puce.className = "cas-puce";
        puce.textContent = "✓";
        const bloc = document.createElement("div");
        const t = document.createElement("strong");
        t.textContent = Textes.t(titre);
        const d = document.createElement("small");
        d.className = "detail d-block";
        d.textContent = Textes.t(texte);
        bloc.append(t, d);
        li.append(puce, bloc);
        return li;
      })
    );
    liste.hidden = false;
  }

  if (c.encadre) {
    const boite = $("encadre");
    boite.replaceChildren(
      ...c.encadre.map(([question, reponse]) => {
        const bloc = document.createElement("div");
        const q = document.createElement("strong");
        q.className = "d-block";
        q.textContent = Textes.t(question);
        const r = document.createElement("small");
        r.className = "detail d-block";
        r.textContent = Textes.t(reponse);
        bloc.append(q, r);
        return bloc;
      })
    );
    boite.hidden = false;
  }

  // Compte à rebours jusqu'à l'ouverture : à zéro, on relance la vérification de la carte.
  if (c.compte) {
    const cases = { heures: $("heures"), minutes: $("minutes"), secondes: $("secondes") };
    const deux = (n) => String(n).padStart(2, "0");
    let minuteur = null;
    const attendait = c.compte > Date.now(); // sans attente réelle, pas de relance (évite une boucle)
    const tic = () => {
      const reste = Math.max(0, Math.floor((c.compte - Date.now()) / 1000));
      cases.heures.textContent = deux(Math.floor(reste / 3600));
      cases.minutes.textContent = deux(Math.floor((reste % 3600) / 60));
      cases.secondes.textContent = deux(reste % 60);
      if (reste === 0) {
        clearInterval(minuteur);
        if (attendait) Electeur.aller("electeur-verification", id);
      }
    };
    minuteur = setInterval(tic, 1000);
    tic();
    $("compte").hidden = false;
  }

  const lien = (element, choix) => {
    element.textContent = Textes.t(choix.texte);
    element.href = Electeur.adresse(choix.page, choix.avecId ? id : null);
  };
  if (c.action) {
    const action = $("action");
    lien(action, c.action);
    action.classList.toggle("est-bleu", !!c.action.bleu);
  } else {
    $("action").hidden = true;
  }
  if (c.autre) {
    const autre = $("autre");
    lien(autre, c.autre);
    autre.hidden = false;
  }
})();
