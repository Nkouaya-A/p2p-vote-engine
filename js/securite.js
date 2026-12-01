/**
 * E-vote · Sécurité (Web Crypto)                                    Responsable : Arnold
 *
 * Fonctions publiques (toutes statiques, `async` quand elles renvoient une promesse) :
 *   Securite.genererScellement()                   → { publique, privee }   paire RSA-OAEP 2048 bits
 *   Securite.genererSignature()                    → { publique, privee }   paire ECDSA P-256
 *   Securite.sceller(clePublique, texte)           → texte scellé (base64url)
 *   Securite.ouvrir(clePrivee, scelle)             → texte d'origine
 *   Securite.signer(clePrivee, donnees)            → signature (base64url)
 *   Securite.verifier(clePublique, donnees, signature) → true ou false
 *   Securite.exporterPublique(cle)                 → clé publique en base64url
 *   Securite.importerScellement(texte)             → clé publique RSA-OAEP
 *   Securite.importerVerification(texte)           → clé publique ECDSA
 *   Securite.exporterPrivee(cle)                   → clé privée en base64url
 *   Securite.importerPrivee(texte, usage, exportable = false) → clé privée ; usage : "scellement" ou "signature"
 *   Securite.empreinteCle(texte)                   → empreinte courte d'une clé exportée (cachet)
 *   Securite.canonique(objet)                      → texte JSON aux clés triées (celui qui est signé)
 *   Securite.aleatoire(alphabet, longueur)         → texte aléatoire (Web Crypto, sans biais)
 *   Securite.creerElection()                       → { id, scellement, signature } : identifiant (10 caractères
 *                                                    a-z0-9) et deux paires de clés (BF03)
 *   Securite.signerFiche(champs, clePrivee)        → fiche signée (contrat 6) ; remplace une ancienne signature
 *   Securite.verifierFiche(fiche, lien)            → true si l'identifiant, le cachet et la signature
 *                                                    correspondent ; lien = { e, o } lu par Cartes.lireLien
 *   Securite.versBase64url(octets) / Securite.depuisBase64url(texte)
 *
 * `donnees` est un texte ou un objet ; un objet est signé sous sa forme canonique.
 * Formats : docs/contrats.md (contrats 6 et 7).
 */
class Securite {
  static #SCELLEMENT = { name: "RSA-OAEP", hash: "SHA-256" };
  static #SIGNATURE = { name: "ECDSA", namedCurve: "P-256" };
  static #SIGNER = { name: "ECDSA", hash: "SHA-256" };

  static versBase64url(octets) {
    let texte = "";
    for (const octet of new Uint8Array(octets)) texte += String.fromCharCode(octet);
    return btoa(texte).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  }

  static depuisBase64url(texte) {
    const standard = texte.replaceAll("-", "+").replaceAll("_", "/");
    const complet = standard.padEnd(Math.ceil(standard.length / 4) * 4, "=");
    return Uint8Array.from(atob(complet), (c) => c.charCodeAt(0));
  }

  static canonique(valeur) {
    if (Array.isArray(valeur)) return `[${valeur.map((v) => Securite.canonique(v)).join(",")}]`;
    if (valeur !== null && typeof valeur === "object") {
      const champs = Object.keys(valeur)
        .filter((cle) => valeur[cle] !== undefined)
        .sort()
        .map((cle) => `${JSON.stringify(cle)}:${Securite.canonique(valeur[cle])}`);
      return `{${champs.join(",")}}`;
    }
    return JSON.stringify(valeur);
  }

  static async genererScellement() {
    const paire = await crypto.subtle.generateKey(
      { ...Securite.#SCELLEMENT, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
      true,
      ["encrypt", "decrypt"]
    );
    return { publique: paire.publicKey, privee: paire.privateKey };
  }

  static async genererSignature() {
    const paire = await crypto.subtle.generateKey(Securite.#SIGNATURE, true, ["sign", "verify"]);
    return { publique: paire.publicKey, privee: paire.privateKey };
  }

  static async sceller(clePublique, texte) {
    const scelle = await crypto.subtle.encrypt(
      { name: "RSA-OAEP" },
      clePublique,
      new TextEncoder().encode(texte)
    );
    return Securite.versBase64url(scelle);
  }

  static async ouvrir(clePrivee, scelle) {
    const clair = await crypto.subtle.decrypt(
      { name: "RSA-OAEP" },
      clePrivee,
      Securite.depuisBase64url(scelle)
    );
    return new TextDecoder().decode(clair);
  }

  static #octets(donnees) {
    const texte = typeof donnees === "string" ? donnees : Securite.canonique(donnees);
    return new TextEncoder().encode(texte);
  }

  static async signer(clePrivee, donnees) {
    const signature = await crypto.subtle.sign(
      Securite.#SIGNER,
      clePrivee,
      Securite.#octets(donnees)
    );
    return Securite.versBase64url(signature);
  }

  static async verifier(clePublique, donnees, signature) {
    try {
      return await crypto.subtle.verify(
        Securite.#SIGNER,
        clePublique,
        Securite.depuisBase64url(signature),
        Securite.#octets(donnees)
      );
    } catch {
      return false;
    }
  }

  static async exporterPublique(cle) {
    const format = cle.algorithm.name === "ECDSA" ? "raw" : "spki";
    return Securite.versBase64url(await crypto.subtle.exportKey(format, cle));
  }

  static importerScellement(texte) {
    return crypto.subtle.importKey(
      "spki",
      Securite.depuisBase64url(texte),
      Securite.#SCELLEMENT,
      true,
      ["encrypt"]
    );
  }

  static importerVerification(texte) {
    return crypto.subtle.importKey(
      "raw",
      Securite.depuisBase64url(texte),
      Securite.#SIGNATURE,
      true,
      ["verify"]
    );
  }

  static async exporterPrivee(cle) {
    return Securite.versBase64url(await crypto.subtle.exportKey("pkcs8", cle));
  }

  static importerPrivee(texte, usage, exportable = false) {
    const parametres = usage === "scellement" ? Securite.#SCELLEMENT : Securite.#SIGNATURE;
    const droits = usage === "scellement" ? ["decrypt"] : ["sign"];
    return crypto.subtle.importKey(
      "pkcs8",
      Securite.depuisBase64url(texte),
      parametres,
      exportable,
      droits
    );
  }

  static async empreinteCle(texte) {
    const condense = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
    return Securite.versBase64url(new Uint8Array(condense).slice(0, 16));
  }

  static aleatoire(alphabet, longueur) {
    const limite = 256 - (256 % alphabet.length);
    let texte = "";
    while (texte.length < longueur) {
      for (const octet of crypto.getRandomValues(new Uint8Array(longueur * 2))) {
        if (octet < limite && texte.length < longueur) texte += alphabet[octet % alphabet.length];
      }
    }
    return texte;
  }

  static async creerElection() {
    return {
      id: Securite.aleatoire("abcdefghijklmnopqrstuvwxyz0123456789", 10),
      scellement: await Securite.genererScellement(),
      signature: await Securite.genererSignature(),
    };
  }

  static async signerFiche(champs, clePrivee) {
    const { signature: _ancienne, ...sansSignature } = champs;
    return { ...sansSignature, signature: await Securite.signer(clePrivee, sansSignature) };
  }

  static async verifierFiche(fiche, lien) {
    try {
      if (fiche.v !== 1 || fiche.id !== lien.e) return false;
      if ((await Securite.empreinteCle(fiche.cachet)) !== lien.o) return false;
      const { signature, ...sansSignature } = fiche;
      const cle = await Securite.importerVerification(fiche.cachet);
      return await Securite.verifier(cle, sansSignature, signature);
    } catch {
      return false;
    }
  }
}
