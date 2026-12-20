// Test manuel du réseau (tests.html) : une élection jetable, avec le vrai PeerJS et les vrais modules.
(() => {
  const $ = (id) => document.getElementById(id);
  const appareil = new URLSearchParams(location.search).get("appareil") || "organisateur";
  const NOMBRE_ELECTEURS = 5;

  // Chaque « appareil » a sa propre base : sans cela, les onglets d'un navigateur partageraient le registre.
  const ouvrirBase = indexedDB.open.bind(indexedDB);
  indexedDB.open = (nom, version) => ouvrirBase(`${nom}-test-${appareil}`, version);

  let idElection = null;
  let role = appareil === "organisateur" ? "organisateur" : "electeur";
  let election = null; // clés de l'organisateur (perdues si la page est rechargée)
  let carte = null; // carte de l'électeur, lue dans le lien

  $("appareil").textContent = appareil;

  function noter(texte) {
    const heure = new Date().toLocaleTimeString("fr-FR");
    $("journal").textContent = `[${heure}] ${texte}\n` + $("journal").textContent;
  }

  /** Lance une action et écrit l'erreur dans le journal au lieu de la perdre. */
  const essayer = (action) => async () => {
    try {
      await action();
    } catch (erreur) {
      noter(`Erreur : ${erreur.type || ""} ${erreur.message}`);
    }
  };

  async function actualiser() {
    if (!idElection) return;
    const { empreinte, nombre } = await Registre.empreinte(idElection);
    const ligne = await Stockage.lire("elections", idElection);
    $("bulletins").textContent = nombre;
    $("attente").textContent = (await Registre.lireEnvois(idElection)).length;
    $("empreinte").textContent = empreinte.slice(0, 12);
    $("etat").textContent = ligne?.etat === "clos" ? "close" : "ouverte";
  }

  async function rejoindre() {
    $("moi").textContent = await Reseau.rejoindre(idElection, role);
    $("couper").disabled = false;
    $("revenir").disabled = true;
    noter(`Relié en tant que ${role}.`);
  }

  async function heberger() {
    $("heberger").disabled = true;
    election = await Securite.creerElection();
    idElection = election.id;
    const cachet = await Securite.exporterPublique(election.signature.publique);
    const cartes = await Cartes.creerCartes(NOMBRE_ELECTEURS);
    const fiche = await Securite.signerFiche(
      {
        v: 1, id: idElection, titre: "Essai réseau", question: "Qui ?", type: "unique", regle: {},
        choix: ["A", "B", "C"], fin: Date.now() + 3600000, rang: 1,
        scellement: await Securite.exporterPublique(election.scellement.publique),
        cachet, tampons: Cartes.tamponsPublics(cartes, 1),
      },
      election.signature.privee
    );
    await Registre.ecrireFiche(fiche);
    await Stockage.ecrire("elections", { id: idElection, titre: fiche.titre, role, etat: "ouvert", creeLe: Date.now() });
    await rejoindre();

    const base = location.origin + location.pathname;
    const o = await Securite.empreinteCle(cachet);
    cartes.forEach((c, i) => {
      const lien = document.createElement("a");
      lien.href = Cartes.construireLien(`${base}?appareil=${idElection}-E${i + 1}`, idElection, o, c);
      lien.target = "_blank";
      lien.className = "d-block";
      lien.textContent = `Électeur ${i + 1}`;
      $("liens").append(lien);
    });
    $("cloturer").disabled = false;
  }

  Reseau.surEtat(({ enLigne, temoins }) => {
    $("temoins").textContent = temoins;
    $("enligne").textContent = enLigne ? "en ligne" : "hors ligne";
  });
  Reseau.surMessage(Reseau.TYPES.TEST, (contenu, enveloppe) => noter(`Reçu de ${enveloppe.de} : ${contenu.texte}`));
  Reseau.surMessage(Reseau.TYPES.FICHE, () => {
    noter("Fiche reçue et vérifiée.");
    if (carte) $("voter").disabled = false;
  });
  Reseau.surMessage(Reseau.TYPES.CLOTURE, () => noter("Ordre de clôture reçu."));
  Reseau.surMessage(Reseau.TYPES.ALERTE, (c) => noter(`ALERTE : ${c.pair} écarté, ${c.raison}`));

  $("heberger").addEventListener("click", essayer(heberger));
  $("voter").addEventListener(
    "click",
    essayer(async () => {
      const fiche = await Registre.lireFiche(idElection);
      const [tampon] = await Cartes.importerTampons(carte.c);
      const bulletin = await Securite.scellerBulletin([1, 0, 0], fiche, tampon);
      noter("Vote en cours d'envoi…");
      const { atteint } = await Reseau.envoyerBulletin(bulletin);
      noter(atteint ? "✓ Un témoin a reçu le bulletin." : "Pas d'accusé : bulletin gardé en attente (ou refusé).");
    })
  );
  $("couper").addEventListener("click", () => {
    Reseau.quitter();
    $("moi").textContent = "—";
    $("couper").disabled = true;
    $("revenir").disabled = false;
    noter("Réseau coupé.");
  });
  $("revenir").addEventListener("click", essayer(rejoindre));
  $("cloturer").addEventListener(
    "click",
    essayer(async () => {
      const ordre = await Securite.signerCloture(
        idElection,
        election.signature.privee,
        await Securite.exporterPrivee(election.scellement.privee)
      );
      await Reseau.cloturer(ordre);
      noter("Élection close.");
    })
  );
  $("envoyer").addEventListener("click", () => {
    const texte = $("texte").value.trim();
    if (!texte) return;
    Reseau.diffuser(Reseau.TYPES.TEST, { texte });
    noter(`Envoyé : ${texte}`);
    $("texte").value = "";
  });

  setInterval(() => actualiser().catch((erreur) => noter(`Erreur : ${erreur.message}`)), 1000);

  // Un lien d'électeur a été ouvert : on rejoint tout de suite.
  const lien = Cartes.lireLien();
  if (lien) {
    carte = lien;
    idElection = lien.e;
    role = "electeur";
    $("heberger").hidden = true;
    $("cloturer").hidden = true;
    Reseau.definirLien(lien);
    essayer(async () => {
      await rejoindre();
      if (await Registre.lireFiche(idElection)) $("voter").disabled = false;
    })();
  }
})();
