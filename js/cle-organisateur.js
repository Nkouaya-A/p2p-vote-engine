/**
 * E-vote · Fichier de clé et carte organisateur                 Responsable : Adriana
 *
 * Les clés privées de l'organisateur ne quittent jamais son téléphone, sauf dans un fichier
 * « evote-<id>.cle » chiffré (AES-GCM). Le secret qui l'ouvre est imprimé sur la carte
 * organisateur (QR : #v=1&org=<id>&k=<secret>). Il faut LES DEUX pour reprendre la main
 * sur un autre appareil (BF07, BF08). À charger après stockage.js et securite.js.
 *
 *   CleOrganisateur.creerSecret()                          → secret de 32 caractères (base64url)
 *   CleOrganisateur.lienCarte(idElection, secret)          → "#v=1&org=<id>&k=<secret>"
 *   CleOrganisateur.lireLien(adresse = location.hash)      → { id, secret } | null
 *   CleOrganisateur.exporter(id, cles, secret, cachet, fiche) → Promise<{ nom, texte }>  (le fichier) ;
 *                                                            fiche facultative : rangée dans le fichier, elle permet
 *                                                            de reprendre la main même si aucun témoin n'est en ligne
 *   CleOrganisateur.telecharger(fichier)                   → fait télécharger le fichier
 *   CleOrganisateur.importer(texte, lien, fiche)           → Promise<{ signature, scellement, cachet, fiche }>
 *                                                            fiche facultative (reprise sur un appareil neuf :
 *                                                            la fiche arrive ensuite par le réseau, on compare alors le cachet)
 *   CleOrganisateur.ranger(idElection, cles)               → Promise<void> : dans la table « cles »
 *   CleOrganisateur.estOrganisateur(fiche)                 → Promise<boolean>
 *   CleOrganisateur.effacerApresProcesVerbal(idElection)   → Promise<boolean> (BF24)
 *
 * cles = { signature, scellement } : les clés PRIVÉES (CryptoKey) données par Securite.creerElection.
 * Contenu chiffré du fichier : { signature: <PKCS#8>, scellement: <PKCS#8>, cachet, fiche? }.
 * Fichier : { v: 1, type: "evote-cle", election, sel, iv, chiffre } (base64url).
 */
class CleOrganisateur {
  static #INFO = "evote-cle-organisateur";

  static creerSecret() {
    return Securite.versBase64url(crypto.getRandomValues(new Uint8Array(24)));
  }

  static lienCarte(idElection, secret) {
    return `#v=1&org=${idElection}&k=${secret}`;
  }

  static lireLien(adresse = location.hash) {
    const parametres = new URLSearchParams(String(adresse).replace(/^.*#/, ""));
    const id = parametres.get("org");
    const secret = parametres.get("k");
    if (parametres.get("v") !== "1" || !/^[a-z0-9]{10}$/.test(id ?? "")) return null;
    if (!/^[A-Za-z0-9_-]{32}$/.test(secret ?? "")) return null;
    return { id, secret };
  }

  // Le secret est long et aléatoire : HKDF suffit pour en tirer une clé AES de 256 bits.
  static async #cleAes(secret, sel, idElection) {
    const base = await crypto.subtle.importKey("raw", Securite.depuisBase64url(secret), "HKDF", false, [
      "deriveKey",
    ]);
    return crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: sel, info: new TextEncoder().encode(`${CleOrganisateur.#INFO}:${idElection}`) },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  static async exporter(idElection, cles, secret, cachet, fiche = null) {
    const contenu = {
      signature: await Securite.exporterPrivee(cles.signature),
      scellement: await Securite.exporterPrivee(cles.scellement),
      cachet,
      ...(fiche ? { fiche } : {}),
    };
    const sel = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cle = await CleOrganisateur.#cleAes(secret, sel, idElection);
    const chiffre = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      cle,
      new TextEncoder().encode(JSON.stringify(contenu))
    );
    const fichier = {
      v: 1,
      type: "evote-cle",
      election: idElection,
      sel: Securite.versBase64url(sel),
      iv: Securite.versBase64url(iv),
      chiffre: Securite.versBase64url(chiffre),
    };
    return { nom: `evote-${idElection}.cle`, texte: JSON.stringify(fichier) };
  }

  static telecharger(fichier) {
    const adresse = URL.createObjectURL(new Blob([fichier.texte], { type: "application/octet-stream" }));
    const lien = document.createElement("a");
    lien.href = adresse;
    lien.download = fichier.nom;
    document.body.append(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(adresse), 1000);
  }

  // Lève une erreur claire : l'écran l'affiche telle quelle.
  static async importer(texte, lien, fiche) {
    let fichier;
    try {
      fichier = JSON.parse(texte);
    } catch {
      throw new Error("Ce fichier n'est pas un fichier de clé E-vote.");
    }
    if (fichier?.v !== 1 || fichier.type !== "evote-cle") throw new Error("Ce fichier n'est pas un fichier de clé E-vote.");
    if (!lien) throw new Error("La carte organisateur n'a pas pu être lue.");
    if (lien.id !== fichier.election) throw new Error("Ce fichier et cette carte ne sont pas de la même élection.");
    if (fiche && fiche.id !== fichier.election) throw new Error("Ce fichier n'est pas celui de cette élection.");

    let contenu;
    try {
      const cle = await CleOrganisateur.#cleAes(lien.secret, Securite.depuisBase64url(fichier.sel), fichier.election);
      const clair = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: Securite.depuisBase64url(fichier.iv) },
        cle,
        Securite.depuisBase64url(fichier.chiffre)
      );
      contenu = JSON.parse(new TextDecoder().decode(clair));
    } catch {
      throw new Error("La carte organisateur n'ouvre pas ce fichier.");
    }
    if (fiche && contenu.cachet !== fiche.cachet) throw new Error("Ces clés ne sont pas celles de l'organisateur de cette élection.");

    // Signature : plus jamais exportable. Scellement : exportable jusqu'à la clôture (contrat 8, ordre de clôture).
    const cles = {
      signature: await Securite.importerPrivee(contenu.signature, "signature", false),
      scellement: await Securite.importerPrivee(contenu.scellement, "scellement", true),
      cachet: contenu.cachet,
      fiche: contenu.fiche ?? null, // la fiche rangée à la création (vérifiée ensuite par PriseEnMain)
    };
    if (fiche && !(await CleOrganisateur.scellementCorrespond(cles.scellement, fiche))) {
      throw new Error("Ces clés ne sont pas celles de l'organisateur de cette élection.");
    }
    return cles;
  }

  // La clé privée de scellement doit ouvrir ce que la clé publique de la fiche scelle : même module RSA (n).
  static async scellementCorrespond(clePrivee, fiche) {
    try {
      const privee = await crypto.subtle.exportKey("jwk", clePrivee);
      const publique = await crypto.subtle.exportKey("jwk", await Securite.importerScellement(fiche.scellement));
      return privee.n === publique.n && privee.e === publique.e;
    } catch {
      return false;
    }
  }

  // Garde ce qui est déjà dans « cles » (carte organisateur, cartes imprimables) et ajoute les clés.
  static async ranger(idElection, cles) {
    const ancien = (await Stockage.lire("cles", idElection)) ?? { idElection };
    const signature = cles.signature.extractable
      ? await Securite.importerPrivee(await Securite.exporterPrivee(cles.signature), "signature", false)
      : cles.signature;
    await Stockage.ecrire("cles", { ...ancien, idElection, signature, scellement: cles.scellement });
  }

  // Reconnaître l'organisateur : sa clé rangée signe un défi que le cachet de la fiche vérifie.
  static async estOrganisateur(fiche) {
    try {
      const ligne = await Stockage.lire("cles", fiche.id);
      if (!ligne?.signature) return false;
      const defi = Securite.aleatoire("abcdefghijklmnopqrstuvwxyz0123456789", 32);
      const signature = await Securite.signer(ligne.signature, defi);
      // « return await » : une erreur de verifier() est ainsi rattrapée par le catch (relecture, point 5).
      return await Securite.verifier(await Securite.importerVerification(fiche.cachet), defi, signature);
    } catch {
      return false;
    }
  }

  // BF24 : une fois le procès-verbal exporté, les clés privées et les tampons ne servent plus.
  static async effacerApresProcesVerbal(idElection) {
    await Stockage.effacerClesSensibles(idElection);
    const restant = (await Stockage.lire("cles", idElection)) ?? (await Stockage.lire("cartes", idElection));
    return restant === undefined;
  }
}