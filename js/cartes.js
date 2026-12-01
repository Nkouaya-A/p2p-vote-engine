/**
 * E-vote · Cartes de vote                                           Responsable : Arnold
 *
 * À charger après js/securite.js.
 *
 * Une carte : { code, tampons } où `code` est le code de secours (8 caractères) et `tampons` la liste
 * de 3 paires { publique, privee } (ECDSA, base64url). Voir docs/contrats.md (contrats 1 et 6).
 *
 * Fonctions publiques (statiques) :
 *   Cartes.creerCartes(nombre)                     → Promise<Carte[]>      cartes avec 3 tampons et un code de secours unique
 *   Cartes.tamponsPublics(cartes, rang)            → string[]              clés publiques du tampon `rang` (1 à 3) : champ `tampons` de la fiche
 *   Cartes.construireLien(base, idElection, cachet, carte) → string        lien du QR code ; `cachet` = empreinte de la clé de signature de l'organisateur
 *   Cartes.lireLien(adresse = location.hash)       → { e, o, c, s } ou null   lit le lien d'une carte ; null si le format est invalide
 *   Cartes.effacerAdresse()                        → void                  retire le # de la barre d'adresse (history.replaceState)
 *   Cartes.importerTampons(c)                      → Promise<CryptoKey[]>  tampons non exportables, prêts à signer
 */
class Cartes {
  static ALPHABET_SECOURS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  static async creerCartes(nombre) {
    const codes = new Set();
    const cartes = [];
    for (let i = 0; i < nombre; i++) {
      let code;
      do {
        code = Securite.aleatoire(Cartes.ALPHABET_SECOURS, 8);
      } while (codes.has(code));
      codes.add(code);
      const tampons = [];
      for (let rang = 0; rang < 3; rang++) {
        const paire = await Securite.genererSignature();
        tampons.push({
          publique: await Securite.exporterPublique(paire.publique),
          privee: await Securite.exporterPrivee(paire.privee),
        });
      }
      cartes.push({ code, tampons });
    }
    return cartes;
  }

  static tamponsPublics(cartes, rang) {
    return cartes.map((carte) => carte.tampons[rang - 1].publique);
  }

  static construireLien(base, idElection, cachet, carte) {
    const cles = carte.tampons.map((tampon) => tampon.privee).join(".");
    return `${base}#v=1&e=${idElection}&o=${cachet}&c=${cles}&s=${carte.code}`;
  }

  static lireLien(adresse = location.hash) {
    const apresDiese = adresse.includes("#") ? adresse.slice(adresse.indexOf("#") + 1) : adresse;
    const params = new URLSearchParams(apresDiese);
    const e = params.get("e");
    const o = params.get("o");
    const c = (params.get("c") ?? "").split(".");
    const s = params.get("s");
    const valide =
      params.get("v") === "1" &&
      /^[a-z0-9]{10}$/.test(e ?? "") &&
      /^[A-Za-z0-9_-]{22}$/.test(o ?? "") &&
      c.length === 3 &&
      c.every((cle) => /^[A-Za-z0-9_-]{184}$/.test(cle)) &&
      /^[A-HJ-NP-Z2-9]{8}$/.test(s ?? "");
    return valide ? { e, o, c, s } : null;
  }

  static effacerAdresse() {
    history.replaceState(null, "", location.pathname + location.search);
  }

  static importerTampons(c) {
    return Promise.all(c.map((cle) => Securite.importerPrivee(cle, "signature")));
  }
}
