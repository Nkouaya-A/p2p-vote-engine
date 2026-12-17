// Tests de la reprise après rafraîchissement (BF24).
new BancDeTest().lancer(async (banc) => {
  const ID = "testrepris";
  const election = (role, etat) => Stockage.ecrire("elections", { id: ID, titre: "Test", role, etat, creeLe: Date.now() });
  const ecran = async (nom, attendu) => {
    const obtenu = await Reprise.ecranPour(ID);
    banc.verifier(nom, obtenu === attendu, obtenu === attendu ? obtenu : `${obtenu} (attendu : ${attendu})`);
  };

  await Stockage.oublierElection(ID);
  await Stockage.oublierElection(ID + "2");

  // Organisateur
  await election("organisateur", "attente");
  await ecran("Organisateur, création pas finie", "organisateur-assistant");
  await Stockage.ecrire("fiches", { idElection: ID });
  await ecran("Organisateur, élection ouverte", "organisateur-tableau-de-bord");
  await election("organisateur", "depouille");
  await ecran("Organisateur, dépouillement fait", "resultats");
  await Stockage.oublierElection(ID);

  // Électeur
  await election("electeur", "ouvert");
  await ecran("Électeur sans carte", "en-direct");
  await Stockage.ecrire("cartes", { idElection: ID });
  await ecran("Électeur avec carte, pas encore voté", "electeur-bulletin");
  await Stockage.ecrire("envois", { empreinte: "x1", idElection: ID });
  await ecran("Vote préparé hors ligne", "en-direct");
  await Stockage.supprimer("envois", "x1");
  await Stockage.ecrire("recus", { idElection: ID, empreinte: "x1", code: "AAAA-AAAA-AAAA-AAAA" });
  await ecran("Électeur qui a voté", "en-direct");
  await election("electeur", "clos");
  await ecran("Scrutin clos", "en-direct");

  // Élection active
  await election("electeur", "ouvert");
  await Reprise.marquerActive(ID);
  banc.verifier("Élection courante retrouvée", (await Reprise.electionCourante()) === ID);

  // Deux élections en même temps (BDE et BDS)
  await Stockage.ecrire("elections", { id: ID + "2", titre: "Test 2", role: "electeur", etat: "ouvert", creeLe: Date.now() });
  banc.verifier("Deux élections : on passe par Mes élections", (await Reprise.reprendre()) === "electeur-mes-elections");

  await Stockage.oublierElection(ID);
  await Stockage.oublierElection(ID + "2");
});
