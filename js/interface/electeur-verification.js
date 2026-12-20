/**
 * Écran « Vérification de votre carte » (BF13, BF14). Trois étapes réelles :
 *   1. lire le lien de la carte, ranger les tampons, effacer le # de la barre d'adresse ;
 *   2. recevoir la fiche d'un témoin et vérifier sa signature avec le lien (Securite.verifierFiche) ;
 *   3. se relier aux témoins (sans eux, le vote sera mis en attente et partira au retour du réseau).
 * Puis, selon l'état de la carte, on ouvre le bulletin ou un écran « cas particulier ».
 */
(async () => {
  const etapes = [...document.querySelectorAll(".verif-etape")];
  const marquer = (i, etat, detail) => {
    etapes[i].dataset.etat = etat;
    if (detail) etapes[i].querySelector("small").textContent = detail;
  };
  const adresseSite = document.getElementById("site-officiel");
  adresseSite.textContent = Textes.t("Site officiel : {site}", { site: location.host });

  let id = null;
  try {
    // 1. La carte
    marquer(0, "en-cours");
    let carte = null;
    if (location.hash) {
      carte = await Electeur.accueillirCarte();
      if (!carte) return Electeur.cas("carte-invalide");
    } else {
      id = Electeur.idDeLaPage() || (await Reprise.electionCourante());
      carte = id ? await Electeur.carte(id) : null;
      if (!carte) return Navigation.aller("accueil", { remplacer: true });
    }
    id = carte.idElection;
    marquer(0, "ok");

    // 2. La fiche signée
    marquer(1, "en-cours");
    const jointe = Electeur.rejoindre(id); // tourne en même temps : la fiche arrive par le réseau
    const fiche = await Electeur.attendreFiche(id, 15000);
    if (!fiche) {
      await jointe;
      return Electeur.cas(Reseau.nombreTemoins() === 0 ? "hors-ligne" : "carte-invalide", id);
    }
    document.getElementById("titre-election").textContent = fiche.titre;
    marquer(1, "ok");

    // 3. Les témoins
    marquer(2, "en-cours");
    const relie = await Promise.race([jointe, new Promise((r) => setTimeout(() => r(false), 4000))]);
    const temoins = Reseau.nombreTemoins();
    marquer(2, "ok", relie && temoins > 0 ? Textes.pluriel(temoins, "{n} témoin connecté.", "{n} témoins connectés.") : Textes.t("Hors connexion : votre vote partira dès le retour du réseau."));

    await Electeur.noterElection(fiche);
    await Reprise.marquerActive(id);
    const etat = await Electeur.etatCarte(id, fiche);
    await new Promise((r) => setTimeout(r, 500));
    if (etat !== "ok") return Electeur.cas(etat, id);
    Electeur.aller("electeur-bulletin", id);
  } catch (erreur) {
    console.error("Vérification de la carte :", erreur);
    Electeur.cas("hors-ligne", id);
  }
})();
