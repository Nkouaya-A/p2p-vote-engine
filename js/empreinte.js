/**
 * E-vote · Empreintes et reçus                                  Responsable : Adriana
 *
 * Une empreinte est un « résumé » de 64 caractères hexadécimaux calculé à partir d'un contenu :
 * le même contenu donne toujours la même empreinte, et on ne peut pas remonter au contenu.
 * L'algorithme (SHA-256, norme FIPS 180-4) est écrit ici par l'équipe, sans bibliothèque.
 *
 * Classe Empreinte, méthodes statiques :
 *   Empreinte.sha256(octets)              → Uint8Array de 32 octets (calcul brut)
 *   Empreinte.canonique(valeur)           → texte JSON aux clés triées (même objet = même texte partout)
 *   Empreinte.calculer(valeur)            → empreinte hexadécimale (64 caractères)
 *   Empreinte.versCode(empreinteHex)      → code lisible « K7F2-9QXM-3HTA-PW8C » (16 caractères)
 *   Empreinte.duRegistre(empreintes)      → empreinte d'un registre entier (ordre sans importance)
 *
 * Classe Recu, méthodes statiques (à charger après stockage.js) :
 *   Recu.creer(idElection, bulletin)      → Promise<recu> : calcule et range le reçu dans IndexedDB
 *   Recu.lire(idElection)                 → Promise<recu | undefined>
 *   Recu.estCompte(idElection)            → Promise<boolean> : le bulletin du reçu est-il dans le registre et parti d'ici ?
 *
 * Un reçu : { idElection, empreinte, code, creeLe }
 */
class Empreinte {
  // ---------- 1. Les constantes de SHA-256 ----------
  // K : les 32 premiers bits des parties décimales des racines cubiques des 64 premiers nombres premiers.
  static #K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  // H0 : valeurs de départ (racines carrées des 8 premiers nombres premiers).
  static #H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

  // Base 32 sans O, 0, I ni 1 (comme le code de secours) : 5 bits par caractère.
  static #ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  // Rotation à droite de n bits sur un mot de 32 bits.
  static #rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  // ---------- 2. Le calcul ----------
  static sha256(octets) {
    const rotr = Empreinte.#rotr;
    const K = Empreinte.#K;

    // a) Remplissage : message + un bit « 1 » + des zéros + la longueur en bits sur 8 octets.
    //    La taille totale devient un multiple de 64 octets (512 bits).
    const longueurBits = octets.length * 8;
    const taille = Math.ceil((octets.length + 9) / 64) * 64;
    const bloc = new Uint8Array(taille);
    bloc.set(octets);
    bloc[octets.length] = 0x80;
    const vue = new DataView(bloc.buffer);
    vue.setUint32(taille - 8, Math.floor(longueurBits / 2 ** 32));
    vue.setUint32(taille - 4, longueurBits >>> 0);

    // b) Traitement de chaque bloc de 64 octets.
    const H = Empreinte.#H0.slice();
    const W = new Uint32Array(64);
    for (let debut = 0; debut < taille; debut += 64) {
      // Les 16 premiers mots viennent du bloc, les 48 suivants sont mélangés à partir d'eux.
      for (let t = 0; t < 16; t++) W[t] = vue.getUint32(debut + t * 4);
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
        const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
      }

      // 64 tours de compression.
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const choix = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + choix + K[t] + W[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const majorite = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + majorite) >>> 0;
        h = g; g = f; f = e;
        e = (d + temp1) >>> 0;
        d = c; c = b; b = a;
        a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }

    // c) Résultat : les 8 mots, mis bout à bout (32 octets).
    const resultat = new Uint8Array(32);
    const sortie = new DataView(resultat.buffer);
    H.forEach((mot, i) => sortie.setUint32(i * 4, mot));
    return resultat;
  }

  // ---------- 3. Rendre un objet « canonique » ----------
  // Deux téléphones doivent obtenir le même texte pour le même bulletin,
  // même si les clés de l'objet ne sont pas dans le même ordre : on les trie.
  static canonique(valeur) {
    if (valeur === null || typeof valeur !== "object") return JSON.stringify(valeur);
    if (valeur instanceof ArrayBuffer || ArrayBuffer.isView(valeur)) {
      // Sinon JSON donnerait « {} » et deux bulletins différents auraient la même empreinte.
      throw new Error("Empreinte : convertir les octets en texte (base64url) avant le calcul");
    }
    if (Array.isArray(valeur)) return "[" + valeur.map((v) => Empreinte.canonique(v)).join(",") + "]";
    const cles = Object.keys(valeur).filter((k) => valeur[k] !== undefined).sort();
    return "{" + cles.map((k) => JSON.stringify(k) + ":" + Empreinte.canonique(valeur[k])).join(",") + "}";
  }

  static #versOctets(valeur) {
    if (valeur instanceof Uint8Array) return valeur;
    if (valeur instanceof ArrayBuffer) return new Uint8Array(valeur);
    const texte = typeof valeur === "string" ? valeur : Empreinte.canonique(valeur);
    return new TextEncoder().encode(texte);
  }

  static #versHex(octets) {
    return Array.from(octets, (o) => o.toString(16).padStart(2, "0")).join("");
  }

  static calculer(valeur) {
    return Empreinte.#versHex(Empreinte.sha256(Empreinte.#versOctets(valeur)));
  }

  // ---------- 4. Un code lisible pour le reçu ----------
  static versCode(empreinteHex) {
    let bits = "";
    for (let i = 0; i < 20; i += 2) bits += parseInt(empreinteHex.slice(i, i + 2), 16).toString(2).padStart(8, "0");
    let code = "";
    for (let i = 0; i < 16; i++) code += Empreinte.#ALPHABET[parseInt(bits.slice(i * 5, i * 5 + 5), 2)];
    return code.match(/.{4}/g).join("-");
  }

  // ---------- 5. Empreinte d'un registre entier ----------
  // Les témoins ne reçoivent pas les bulletins dans le même ordre : on trie avant de calculer.
  static duRegistre(empreintes) {
    return Empreinte.calculer([...empreintes].sort().join("\n"));
  }
}

class Recu {
  static async creer(idElection, bulletin) {
    const empreinte = Empreinte.calculer(bulletin);
    const recu = { idElection, empreinte, code: Empreinte.versCode(empreinte), creeLe: Date.now() };
    await Stockage.ecrire("recus", recu);
    return recu;
  }

  static lire(idElection) {
    return Stockage.lire("recus", idElection);
  }

  static async estCompte(idElection) {
    const recu = await Recu.lire(idElection);
    if (!recu) return false;
    // Notre registre contient le bulletin avant tout envoi : tant qu'il attend un accusé, il n'est pas compté.
    if (await Stockage.lire("envois", recu.empreinte)) return false;
    const ligne = await Stockage.lire("bulletins", recu.empreinte);
    return Boolean(ligne && ligne.idElection === idElection);
  }
}
