// Tests du générateur de QR codes (BF05), puis une zone d'essai à scanner.
class EssaiQRCode {
  #texte = document.getElementById("texte");
  #niveau = document.getElementById("niveau");
  #zone = document.getElementById("zone");
  #infos = document.getElementById("infos");

  demarrer() {
    this.#texte.addEventListener("input", () => this.dessiner());
    this.#niveau.addEventListener("change", () => this.dessiner());
    this.dessiner();
  }

  dessiner() {
    try {
      const qr = QRCode.generer(this.#texte.value, { niveau: this.#niveau.value });
      this.#zone.replaceChildren(QRCode.versElement(qr));
      const octets = new TextEncoder().encode(this.#texte.value).length;
      this.#infos.textContent = `Version ${qr.version} · ${qr.taille} × ${qr.taille} modules · masque ${qr.masque} · ${octets} octets`;
    } catch (erreur) {
      this.#zone.replaceChildren();
      this.#infos.textContent = "Erreur : " + erreur.message;
    }
  }
}

new BancDeTest().lancer(async (banc) => {
  // 1. Taille : la plus petite version possible
  banc.verifier("« HELLO » tient en version 1 (21 × 21)", QRCode.generer("HELLO").taille === 21);
  const long = QRCode.generer("x".repeat(300));
  banc.verifier("300 octets → version plus grande", long.version > 1 && long.taille === long.version * 4 + 17, `version ${long.version}`);

  // 2. Les trois repères sont dans les coins (carré noir 7×7 au bord)
  const qr = QRCode.generer("https://nkouaya-a.github.io/p2p-vote-engine/#v=1&e=k3x9p2m7qa");
  const t = qr.taille;
  const repere = (x, y) => qr.modules[y][x] && qr.modules[y][x + 6] && qr.modules[y + 6][x] && qr.modules[y + 3][x + 3] && !qr.modules[y + 1][x + 1];
  banc.verifier("Trois repères aux coins", repere(0, 0) && repere(t - 7, 0) && repere(0, t - 7));

  // 3. Même texte → même QR code ; texte différent → QR différent
  const memes = JSON.stringify(QRCode.generer("abc").modules) === JSON.stringify(QRCode.generer("abc").modules);
  const autres = JSON.stringify(QRCode.generer("abc").modules) !== JSON.stringify(QRCode.generer("abd").modules);
  banc.verifier("Résultat stable et propre au texte", memes && autres);

  // 4. Correction d'erreurs : plus le niveau est fort, plus le QR est grand
  const tailles = ["L", "M", "Q", "H"].map((n) => QRCode.generer("x".repeat(100), { niveau: n }).version);
  banc.verifier("Niveaux L ≤ M ≤ Q ≤ H", tailles.every((v, i) => i === 0 || v >= tailles[i - 1]), tailles.join(" ≤ "));

  // 5. Accents et émojis (UTF-8)
  banc.verifier("Accents acceptés", QRCode.generer("Élection du BDE — Yaoundé ✓").version >= 1);

  // 6. Erreurs claires
  let erreurs = 0;
  try { QRCode.generer("abc", { niveau: "Z" }); } catch { erreurs++; }
  try { QRCode.generer("x".repeat(3000)); } catch { erreurs++; }
  banc.verifier("Niveau inconnu et texte trop long refusés", erreurs === 2);

  // 7. Rendu : un vrai élément SVG, noir sur blanc, avec marge
  const svg = QRCode.versElement(qr, { titre: "Carte de vote" });
  banc.verifier("Élément <svg> construit avec le DOM", svg instanceof SVGSVGElement && svg.querySelectorAll("rect, path").length === 2);
  banc.verifier("Marge de 4 modules", svg.getAttribute("viewBox") === `0 0 ${t + 8} ${t + 8}`);
  banc.verifier("Texte pour les lecteurs d'écran", svg.getAttribute("aria-label") === "Carte de vote");

  new EssaiQRCode().demarrer();
});
