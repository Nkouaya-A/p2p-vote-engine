// Tests de la vérification automatique du reçu (BF19).
new BancDeTest().lancer(async (banc) => {
  const id = "testverif1";
  await Stockage.oublierElection(id);
  const bulletin = { v: 1, election: id, tampon: "T1", scelle: "QUJD", signature: "S1" };

  banc.verifier("Sans reçu", (await VerificationRecu.etat(id)).etat === "sans-recu");

  const recu = await Recu.creer(id, bulletin);
  banc.verifier("Reçu créé, bulletin pas encore reçu", (await VerificationRecu.etat(id)).etat === "en-attente");
  banc.verifier("Élection close sans le bulletin → absent", (await VerificationRecu.etat(id, true)).etat === "absent");

  // Suivi automatique : l'état change dès que le bulletin arrive dans le registre.
  const etats = [];
  const suivi = new VerificationRecu(id, { surChangement: (etat) => etats.push(etat), intervalle: 100 });
  suivi.demarrer();
  await new Promise((fin) => setTimeout(fin, 250));
  await Stockage.ecrire("bulletins", { empreinte: recu.empreinte, idElection: id, bulletin, recuLe: Date.now() });
  await new Promise((fin) => setTimeout(fin, 300));
  suivi.arreter();
  banc.verifier("« ✓ Votre vote a été compté » sans rien toucher", etats.join(" → ") === "en-attente → compte", etats.join(" → "));

  // Bulletin dans notre registre mais sans accusé d'un témoin : pas encore compté.
  await Stockage.ecrire("envois", { empreinte: recu.empreinte, idElection: id, bulletin, creeLe: Date.now() });
  banc.verifier("En attente d'envoi → pas « compté »", (await VerificationRecu.etat(id)).etat === "en-attente");
  await Stockage.supprimer("envois", recu.empreinte);

  // Un bulletin arrivé après la clôture (rattrapage) fait sortir de « absent ».
  await Stockage.supprimer("bulletins", recu.empreinte);
  const apres = [];
  const tardif = new VerificationRecu(id, { surChangement: (etat) => apres.push(etat), estClose: async () => true, intervalle: 100 });
  tardif.demarrer();
  await new Promise((fin) => setTimeout(fin, 250));
  await Stockage.ecrire("bulletins", { empreinte: recu.empreinte, idElection: id, bulletin, recuLe: Date.now() });
  await new Promise((fin) => setTimeout(fin, 300));
  tardif.arreter();
  banc.verifier("« absent » puis « compté » après un rattrapage", apres.join(" → ") === "absent → compte", apres.join(" → "));

  // Code tapé à la main contre la liste publiée.
  const liste = ["aa".repeat(32), recu.empreinte, "bb".repeat(32)];
  banc.verifier("Code retrouvé dans la liste", VerificationRecu.codeDansRegistre(recu.code, liste), recu.code);
  banc.verifier("Code tapé en minuscules sans tirets", VerificationRecu.codeDansRegistre(recu.code.toLowerCase().replaceAll("-", ""), liste));
  banc.verifier("Code absent de la liste", !VerificationRecu.codeDansRegistre(recu.code, ["aa".repeat(32)]));

  await Stockage.oublierElection(id);
});