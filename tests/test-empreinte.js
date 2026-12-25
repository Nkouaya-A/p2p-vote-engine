// Tests de l'empreinte SHA-256 maison et du reçu (BF18).
new BancDeTest().lancer(async (banc) => {
  // Référence : la fonction SHA-256 intégrée au navigateur (uniquement pour le test)
  const reference = async (octets) => {
    const r = new Uint8Array(await crypto.subtle.digest("SHA-256", octets));
    return Array.from(r, (o) => o.toString(16).padStart(2, "0")).join("");
  };
  const enHex = (octets) => Array.from(octets, (o) => o.toString(16).padStart(2, "0")).join("");

  // 1. Valeurs officielles de la norme
  banc.verifier("SHA-256 de « » (vide)",
    Empreinte.calculer("") === "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  banc.verifier("SHA-256 de « abc »",
    Empreinte.calculer("abc") === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");

  // 2. Comparaison avec le navigateur, pour des tailles qui piègent le remplissage
  let identiques = 0;
  const tailles = [1, 55, 56, 63, 64, 65, 119, 120, 1000, 50000];
  for (const n of tailles) {
    const octets = crypto.getRandomValues(new Uint8Array(Math.min(n, 65536)));
    if (enHex(Empreinte.sha256(octets)) === (await reference(octets))) identiques++;
  }
  banc.verifier("Identique au navigateur", identiques === tailles.length, `${identiques}/${tailles.length} tailles`);

  // 3. Même objet, clés dans un autre ordre → même empreinte
  const a = { election: "k3x9p2m7qa", tampon: 2, scelle: "QUJD" };
  const b = { scelle: "QUJD", tampon: 2, election: "k3x9p2m7qa" };
  banc.verifier("L'ordre des clés ne change rien", Empreinte.calculer(a) === Empreinte.calculer(b));
  banc.verifier("Un seul caractère change tout", Empreinte.calculer(a) !== Empreinte.calculer({ ...a, scelle: "QUJE" }));

  // 4. Code du reçu
  const code = Empreinte.versCode(Empreinte.calculer(a));
  banc.verifier("Code du reçu au bon format", /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/.test(code), code);

  // 5. Registre : l'ordre d'arrivée ne compte pas
  banc.verifier("Empreinte du registre indépendante de l'ordre",
    Empreinte.duRegistre(["c", "a", "b"]) === Empreinte.duRegistre(["a", "b", "c"]));

  // 6. Reçu rangé dans IndexedDB, puis retrouvé dans le registre
  const id = "testrecu01";
  const recu = await Recu.creer(id, a);
  banc.verifier("Reçu enregistré", (await Recu.lire(id))?.code === recu.code, recu.code);
  banc.verifier("Pas encore compté (registre vide)", (await Recu.estCompte(id)) === false);
  await Stockage.ecrire("bulletins", { empreinte: recu.empreinte, idElection: id, bulletin: a, recuLe: Date.now() });
  banc.verifier("Compté dès que le bulletin est dans le registre", (await Recu.estCompte(id)) === true);
  await Stockage.oublierElection(id);

  // Zone d'essai libre
  const champ = document.getElementById("texte");
  const sortie = document.getElementById("sortie");
  const afficher = () => (sortie.textContent = Empreinte.calculer(champ.value));
  champ.addEventListener("input", afficher);
  afficher();
});
