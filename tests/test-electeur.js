// Écrans de l'électeur (Erna) : composants et logique commune, sans réseau.
new BancDeTest().lancer(async (banc) => {
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- 1. Bouton à maintenir ----------
  const bouton = document.getElementById("essai-maintien");
  let valide = 0;
  const maintien = Composants.boutonAMaintenir(bouton, { duree: 300, surValide: () => valide++ });
  bouton.dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true }));
  await attendre(120);
  bouton.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  await attendre(450);
  banc.verifier("Relâcher trop tôt ne valide rien", valide === 0 && bouton.style.getPropertyValue("--progression") === "0");
  bouton.dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true }));
  await attendre(900);
  banc.verifier("Maintenir jusqu'au bout valide une seule fois", valide === 1);
  maintien.reinitialiser();
  bouton.dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true }));
  await attendre(900);
  banc.verifier("Réinitialisé : le bouton peut valider de nouveau", valide === 2);

  // ---------- 2. Fenêtre de confirmation ----------
  let attente = Composants.confirmer({ titre: "Titre", texte: "Texte" });
  document.querySelectorAll("dialog button")[0].click();
  banc.verifier("Confirmer renvoie true", (await attente) === true);
  attente = Composants.confirmer({ titre: "Titre", texte: "Texte" });
  document.querySelectorAll("dialog button")[1].click();
  banc.verifier("Annuler renvoie false", (await attente) === false);
  attente = Composants.informer({ titre: "Info", lignes: ["a", "b"] });
  banc.verifier("Une fenêtre d'information n'a qu'un bouton", document.querySelectorAll("dialog button").length === 1);
  document.querySelector("dialog button").click();
  await attente;
  banc.verifier("La fenêtre se retire de la page", document.querySelectorAll("dialog").length === 0);

  // ---------- 3. Adresses ----------
  const adresse = new URL(Electeur.adresse("electeur-cas", "abcdefghij", { cas: "termine" }));
  banc.verifier("Adresse d'une page avec l'élection et le cas", adresse.pathname.endsWith("/pages/electeur-cas.html") && adresse.searchParams.get("e") === "abcdefghij" && adresse.searchParams.get("cas") === "termine");

  // ---------- 4. Une élection d'essai ----------
  const election = await Securite.creerElection();
  const id = election.id;
  const cartes = await Cartes.creerCartes(2);
  const cachet = await Securite.exporterPublique(election.signature.publique);
  const o = await Securite.empreinteCle(cachet);
  const fiche = await Securite.signerFiche({
    v: 1, id, titre: "Essai électeur", question: "Qui ?", type: "unique", regle: {}, choix: ["A", "B"],
    fin: Date.now() + 3600000, rang: 1, scellement: await Securite.exporterPublique(election.scellement.publique),
    cachet, tampons: Cartes.tamponsPublics(cartes, 1),
  }, election.signature.privee);
  await Registre.ecrireFiche(fiche);

  // ---------- 5. Lecture du lien de la carte ----------
  history.replaceState(null, "", location.pathname + Cartes.construireLien("", id, o, cartes[0]).replace(/^.*#/, "#"));
  const carte = await Electeur.accueillirCarte();
  banc.verifier("Le lien de la carte est lu et rangé", !!carte && carte.idElection === id && carte.tampons.length === 3 && carte.code === cartes[0].code);
  banc.verifier("Le # est effacé de la barre d'adresse", location.hash === "");
  const rangee = await Electeur.carte(id);
  banc.verifier("Les tampons rangés ne sont pas exportables", rangee.tampons.every((t) => !t.privee.extractable));
  history.replaceState(null, "", location.pathname + "#v=1&e=mauvais");
  banc.verifier("Un lien illisible est refusé", (await Electeur.accueillirCarte()) === null);
  history.replaceState(null, "", location.pathname);

  // ---------- 6. La fiche, vérifiée avec le lien ----------
  banc.verifier("La fiche déjà rangée est reconnue", (await Electeur.attendreFiche(id, 500))?.id === id);
  await Stockage.ecrire("cartes", { ...rangee, lien: { e: id, o: "x".repeat(22) } });
  banc.verifier("Un lien qui ne correspond pas à l'organisateur la refuse", (await Electeur.attendreFiche(id, 500)) === null);
  await Stockage.ecrire("cartes", rangee);

  // ---------- 7. État de la carte ----------
  banc.verifier("Carte neuve : ok", (await Electeur.etatCarte(id, fiche)) === "ok");
  await Electeur.noterElection(fiche);
  const ligne = await Stockage.lire("elections", id);
  banc.verifier("L'élection est notée sur ce téléphone (rôle électeur)", ligne.role === "electeur" && ligne.titre === "Essai électeur");
  await Registre.changerEtat(id, "attente");
  banc.verifier("Vote pas encore ouvert", (await Electeur.etatCarte(id, fiche)) === "pas-ouvert");
  await Registre.changerEtat(id, "clos");
  banc.verifier("Vote terminé", (await Electeur.etatCarte(id, fiche)) === "termine");
  await Registre.changerEtat(id, "ouvert");
  const tampon = Electeur.tampon(rangee, fiche);
  await Registre.ecrireAnnulation({ v: 1, election: id, carte: cartes[0].code, tampons: cartes[0].tampons.map((t) => t.publique), signature: "s" });
  banc.verifier("Carte annulée", (await Electeur.etatCarte(id, fiche)) === "carte-annulee");
  await Stockage.supprimer("annulations", cartes[0].code);

  // ---------- 8. Vote déjà fait, envoi en attente ----------
  const bulletin = await Securite.scellerBulletin([1, 0], fiche, tampon);
  const recu = await Recu.creer(id, bulletin);
  banc.verifier("Reçu rangé : carte déjà utilisée", (await Electeur.etatCarte(id, fiche)) === "deja-vote");
  banc.verifier("Sans envoi en attente, rien à signaler", (await Electeur.envoiEnAttente(id)) === false);
  await Registre.mettreEnAttente(id, bulletin);
  banc.verifier("Bulletin dans « envois » : envoi en attente", (await Electeur.envoiEnAttente(id)) === true);
  await Registre.retirerEnvoi(recu.empreinte);
  banc.verifier("Après l'accusé, plus rien en attente", (await Electeur.envoiEnAttente(id)) === false);

  // ---------- 9. Le choix en cours de saisie ----------
  Electeur.garderChoix(id, { votes: [0, 1], blanc: false });
  banc.verifier("Le choix est gardé le temps de l'onglet", JSON.stringify(Electeur.choix(id)) === '{"votes":[0,1],"blanc":false}');
  Electeur.oublierChoix(id);
  banc.verifier("Puis oublié", Electeur.choix(id) === null);

  // ---------- 9 bis. Élection rattachée : la même carte sert deux fois ----------
  const autre = await Securite.creerElection();
  const cachetB = await Securite.exporterPublique(autre.signature.publique);
  const accord = await Cartes.accorderRattachement(fiche, cartes, { election: autre.id, cachet: cachetB }, election.signature.privee, [1]);
  const ficheB = await Securite.signerFiche({
    v: 1, id: autre.id, titre: "Rattachée", question: "Et vous ?", type: "unique", regle: {}, choix: ["X", "Y"],
    fin: Date.now() + 3600000, rang: accord.rang, scellement: await Securite.exporterPublique(autre.scellement.publique),
    cachet: cachetB, tampons: accord.tampons, rattachement: accord.rattachement,
  }, autre.signature.privee);
  await Registre.ecrireFiche(ficheB);
  banc.verifier("Sans carte d'origine, rien à rattacher", (await Electeur.rattacher("inconnu123", autre.id)) === null);
  const copie = await Electeur.rattacher(id, autre.id);
  banc.verifier("La carte est rangée sous l'élection rattachée", copie.idElection === autre.id && copie.lien.e === id);
  const ficheLue = await Electeur.attendreFiche(autre.id, 500);
  banc.verifier("La fiche rattachée est reconnue avec le lien de la carte d'origine", ficheLue?.id === autre.id);
  const tamponB = Electeur.tampon(copie, ficheB);
  const bulletinB = await Securite.scellerBulletin([0, 1], ficheB, tamponB);
  const controleB = await Securite.controler(bulletinB, ficheB, { tamponsUtilises: [], tamponsAnnules: [], clos: false });
  banc.verifier("Le tampon de rang 2 de la même carte vote dans l'élection rattachée", controleB.valide === true);
  await Stockage.oublierElection(autre.id);

  // ---------- 10. Français / anglais ----------
  const langueAvant = Navigation.langue();
  Navigation.changerLangue("en");
  banc.verifier("En anglais, un texte connu est traduit", Textes.t("Maintenez pour voter") === "Hold to vote");
  banc.verifier("Les valeurs {n} sont remplacées", Textes.pluriel(2, "{n} point", "{n} points") === "2 points");
  banc.verifier("Un texte inconnu reste en français (jamais de clé brute)", Textes.t("Texte inconnu") === "Texte inconnu");
  Navigation.changerLangue("fr");
  banc.verifier("En français, le texte reste tel quel", Textes.t("Maintenez pour voter") === "Maintenez pour voter");
  Navigation.changerLangue(langueAvant);

  await Stockage.oublierElection(id);
});
