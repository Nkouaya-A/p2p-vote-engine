/**
 * Écrans « cas particuliers » : une seule page, choisie par ?cas=<code>.
 * Chaque cas dit ce qui se passe et ce que la personne peut faire.
 */
(async () => {
  const id = Electeur.idDeLaPage() || (await Reprise.electionCourante().catch(() => null));
  const cas = new URLSearchParams(location.search).get("cas");
  const suivre = { texte: "Suivre le scrutin", page: "en-direct", avecId: true };
  const accueil = { texte: "Retour à l'accueil", page: "accueil" };
  const CAS = {
    "deja-vote": { icone: "✓", ton: "est-succes", titre: "Cette carte a déjà été utilisée", texte: "Un vote a déjà été enregistré avec cette carte. Une carte ne sert qu'une seule fois.", action: suivre },
    "pas-ouvert": { icone: "…", ton: "est-attention", titre: "Le vote n'est pas encore ouvert", texte: "Revenez à l'heure annoncée par l'organisateur : votre carte restera valable.", action: { texte: "Réessayer", page: "electeur-verification", avecId: true } },
    termine: { icone: "■", ton: "est-attention", titre: "Le vote est terminé", texte: "Les bulletins sont fermés. Vous pouvez suivre le dépouillement.", action: suivre },
    "hors-ligne": { icone: "!", ton: "est-erreur", titre: "Connexion interrompue", texte: "Votre téléphone ne joint pas les autres appareils de l'élection. Activez le Wi-Fi ou les données, rapprochez-vous de la salle, puis réessayez.", action: { texte: "Réessayer", page: "electeur-verification", avecId: true }, autre: accueil },
    "code-inconnu": { icone: "?", ton: "est-erreur", titre: "Code non reconnu", texte: "Ce code ne correspond à aucune carte lue sur ce téléphone. Vérifiez les 8 caractères, ou scannez le QR code de votre carte avec l'appareil photo.", action: { texte: "Saisir un autre code", page: "electeur-code" }, autre: accueil },
    "carte-annulee": { icone: "✕", ton: "est-erreur", titre: "Cette carte a été annulée", texte: "Elle a été déclarée perdue ou remplacée. Voyez l'organisateur pour obtenir une carte de remplacement.", action: accueil },
    "carte-invalide": { icone: "?", ton: "est-erreur", titre: "Carte illisible", texte: "Le lien de cette carte est incomplet ou ne vient pas de l'organisateur de cette élection. Scannez-la de nouveau, ou saisissez son code de secours.", action: { texte: "Saisir mon code de secours", page: "electeur-code" }, autre: accueil },
    "en-attente": { icone: "↻", ton: "est-attention", titre: "Vote en attente d'envoi", texte: "Votre vote est gardé sur ce téléphone et partira dès le retour de la connexion. Vous pouvez fermer cette page : rouvrez E-vote plus tard.", action: { texte: "Voir mon reçu", page: "electeur-sceau", avecId: true }, autre: accueil },
  };
  const c = CAS[cas] || CAS["carte-invalide"];
  document.getElementById("icone").textContent = c.icone;
  document.getElementById("halo").classList.add(c.ton);
  document.getElementById("titre-cas").textContent = Textes.t(c.titre);
  document.getElementById("texte-cas").textContent = Textes.t(c.texte);
  document.title = Textes.t("E-vote · Information");
  const lien = (element, choix) => {
    element.textContent = Textes.t(choix.texte);
    element.href = Electeur.adresse(choix.page, choix.avecId ? id : null);
  };
  lien(document.getElementById("action"), c.action);
  if (c.autre) {
    const autre = document.getElementById("autre");
    lien(autre, c.autre);
    autre.hidden = false;
  }
})();
