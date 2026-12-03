/**
 * E-vote · Générateur de QR codes (écrit par l'équipe, sans bibliothèque)   Responsable : Adriana
 *
 * Fonctions publiques :
 *   QRCode.generer(texte, options)  → { version, taille, niveau, masque, modules }
 *        options.niveau : "L", "M" (par défaut), "Q" ou "H" (niveau de correction d'erreurs)
 *        modules[y][x] vaut true pour un carré noir
 *   QRCode.versSVG(qr, options)     → texte SVG, prêt à insérer dans une page ou à imprimer
 *        options.marge : marge blanche en modules (4 par défaut, obligatoire pour la lecture)
 *        options.titre : texte lu par les lecteurs d'écran (par défaut « QR code »)
 *
 * Exemple :
 *   const qr = QRCode.generer("https://exemple.org/#v=1&e=k3x9p2m7qa");
 *   document.getElementById("zone").innerHTML = QRCode.versSVG(qr);
 *
 * Fonctionnement en 5 étapes (norme ISO/IEC 18004) :
 *   1. Encoder le texte en bits (mode « octets », UTF-8).
 *   2. Ajouter les octets de correction d'erreurs (Reed-Solomon).
 *   3. Dessiner les motifs fixes (repères, alignement, synchronisation).
 *   4. Placer les données en zigzag, puis appliquer le meilleur des 8 masques.
 *   5. Écrire les informations de format (niveau + masque) et de version.
 */
const QRCode = (() => {
  // ==========================================================================
  // Tables de la norme : pour chaque niveau et chaque version (1 à 40),
  // le nombre d'octets de correction par bloc et le nombre de blocs.
  // ==========================================================================
  const NIVEAUX = { L: 0, M: 1, Q: 2, H: 3 };
  const BITS_FORMAT_NIVEAU = { L: 1, M: 0, Q: 3, H: 2 };

  const CORRECTION_PAR_BLOC = [
    // L
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    // M
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    // Q
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    // H
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  ];

  const NOMBRE_DE_BLOCS = [
    // L
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    // M
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    // Q
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    // H
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  ];

  // Nombre de modules disponibles pour les données (hors motifs fixes) pour une version
  function modulesDeDonnees(version) {
    let total = (16 * version + 128) * version + 64;
    if (version >= 2) {
      const nbAlignements = Math.floor(version / 7) + 2;
      total -= (25 * nbAlignements - 10) * nbAlignements - 55;
      if (version >= 7) total -= 36;
    }
    return total;
  }

  // Nombre d'octets de données (hors correction) que peut contenir une version
  function capaciteEnOctets(version, niveau) {
    const n = NIVEAUX[niveau];
    return (
      Math.floor(modulesDeDonnees(version) / 8) -
      CORRECTION_PAR_BLOC[n][version] * NOMBRE_DE_BLOCS[n][version]
    );
  }

  // ==========================================================================
  // Étape 1 · Encoder le texte en bits
  // ==========================================================================
  function ajouterBits(bits, valeur, longueur) {
    for (let i = longueur - 1; i >= 0; i--) bits.push((valeur >>> i) & 1);
  }

  function encoderDonnees(octets, version, niveau) {
    const bits = [];
    ajouterBits(bits, 0b0100, 4); // mode « octets »
    ajouterBits(bits, octets.length, version <= 9 ? 8 : 16); // nombre d'octets
    for (const octet of octets) ajouterBits(bits, octet, 8);

    const capaciteBits = capaciteEnOctets(version, niveau) * 8;
    ajouterBits(bits, 0, Math.min(4, capaciteBits - bits.length)); // terminateur
    while (bits.length % 8 !== 0) bits.push(0); // compléter l'octet

    // Regrouper les bits en octets
    const resultat = [];
    for (let i = 0; i < bits.length; i += 8) {
      let octet = 0;
      for (let j = 0; j < 8; j++) octet = (octet << 1) | bits[i + j];
      resultat.push(octet);
    }
    // Remplissage réglementaire : 0xEC, 0x11, 0xEC, 0x11…
    for (let remplissage = 0xec; resultat.length < capaciteBits / 8; remplissage ^= 0xec ^ 0x11) {
      resultat.push(remplissage);
    }
    return resultat;
  }

  // ==========================================================================
  // Étape 2 · Correction d'erreurs Reed-Solomon (calculs dans le corps GF(256))
  // ==========================================================================
  // Dans GF(256), on additionne avec XOR, et on multiplie grâce à deux tables :
  // EXP[i] = 2^i et LOG[x] = i tel que 2^i = x (polynôme 0x11D imposé par la norme).
  const EXP = new Array(512);
  const LOG = new Array(256);
  (function construireTables() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function multiplier(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  // Polynôme générateur de degré n : (x - 2^0)(x - 2^1)…(x - 2^(n-1))
  function polynomeGenerateur(degre) {
    let poly = [1];
    for (let i = 0; i < degre; i++) {
      const suivant = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        suivant[j] ^= poly[j];
        suivant[j + 1] ^= multiplier(poly[j], EXP[i]);
      }
      poly = suivant;
    }
    return poly;
  }

  // Reste de la division des données par le polynôme générateur = octets de correction
  function octetsDeCorrection(donnees, degre) {
    const generateur = polynomeGenerateur(degre);
    const reste = new Array(degre).fill(0);
    for (const octet of donnees) {
      const facteur = octet ^ reste.shift();
      reste.push(0);
      for (let i = 0; i < degre; i++) reste[i] ^= multiplier(generateur[i + 1], facteur);
    }
    return reste;
  }

  // Découpe les données en blocs, calcule la correction de chacun, puis entrelace le tout
  function ajouterCorrection(donnees, version, niveau) {
    const n = NIVEAUX[niveau];
    const nbBlocs = NOMBRE_DE_BLOCS[n][version];
    const correctionParBloc = CORRECTION_PAR_BLOC[n][version];
    const totalOctets = Math.floor(modulesDeDonnees(version) / 8);
    const nbBlocsCourts = nbBlocs - (totalOctets % nbBlocs);
    const longueurBlocCourt = Math.floor(totalOctets / nbBlocs) - correctionParBloc;

    const blocsDonnees = [];
    const blocsCorrection = [];
    let position = 0;
    for (let i = 0; i < nbBlocs; i++) {
      const longueur = longueurBlocCourt + (i < nbBlocsCourts ? 0 : 1);
      const bloc = donnees.slice(position, position + longueur);
      position += longueur;
      blocsDonnees.push(bloc);
      blocsCorrection.push(octetsDeCorrection(bloc, correctionParBloc));
    }

    // Entrelacement : 1er octet de chaque bloc, puis 2e octet de chaque bloc, etc.
    const resultat = [];
    for (let i = 0; i <= longueurBlocCourt; i++) {
      for (const bloc of blocsDonnees) if (i < bloc.length) resultat.push(bloc[i]);
    }
    for (let i = 0; i < correctionParBloc; i++) {
      for (const bloc of blocsCorrection) resultat.push(bloc[i]);
    }
    return resultat;
  }

  // ==========================================================================
  // Étape 3 · La grille et ses motifs fixes
  // ==========================================================================
  function creerGrille(version) {
    const taille = version * 4 + 17;
    const modules = Array.from({ length: taille }, () => new Array(taille).fill(false));
    const reserve = Array.from({ length: taille }, () => new Array(taille).fill(false));
    return { version, taille, modules, reserve };
  }

  function fixer(grille, x, y, noir) {
    grille.modules[y][x] = noir;
    grille.reserve[y][x] = true; // module réservé : les données n'y iront pas
  }

  // Grand carré de repère (7×7) entouré d'un séparateur blanc
  function dessinerRepere(grille, cx, cy) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= grille.taille || y >= grille.taille) continue;
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        fixer(grille, x, y, distance !== 2 && distance !== 4);
      }
    }
  }

  // Petit carré d'alignement (5×5)
  function dessinerAlignement(grille, cx, cy) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        fixer(grille, cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }

  function positionsAlignement(version) {
    if (version === 1) return [];
    const nb = Math.floor(version / 7) + 2;
    const taille = version * 4 + 17;
    const pas = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (nb * 2 - 2)) * 2;
    const positions = [6];
    for (let p = taille - 7; positions.length < nb; p -= pas) positions.splice(1, 0, p);
    return positions;
  }

  function dessinerMotifsFixes(grille) {
    const { taille, version } = grille;

    // Lignes de synchronisation (alternance noir / blanc)
    for (let i = 0; i < taille; i++) {
      fixer(grille, 6, i, i % 2 === 0);
      fixer(grille, i, 6, i % 2 === 0);
    }

    // Trois repères dans les coins
    dessinerRepere(grille, 3, 3);
    dessinerRepere(grille, taille - 4, 3);
    dessinerRepere(grille, 3, taille - 4);

    // Motifs d'alignement (sauf là où ils toucheraient un repère)
    const positions = positionsAlignement(version);
    const nb = positions.length;
    for (let i = 0; i < nb; i++) {
      for (let j = 0; j < nb; j++) {
        const coinRepere = (i === 0 && j === 0) || (i === 0 && j === nb - 1) || (i === nb - 1 && j === 0);
        if (!coinRepere) dessinerAlignement(grille, positions[i], positions[j]);
      }
    }

    // Réserver les zones de format et de version (remplies à l'étape 5)
    ecrireFormat(grille, "M", 0);
    ecrireVersion(grille);
  }

  // ==========================================================================
  // Étape 4 · Placer les données en zigzag, puis choisir le meilleur masque
  // ==========================================================================
  function placerDonnees(grille, octets) {
    const { taille, modules, reserve } = grille;
    let i = 0;
    for (let droite = taille - 1; droite >= 1; droite -= 2) {
      if (droite === 6) droite = 5; // on saute la colonne de synchronisation
      for (let pas = 0; pas < taille; pas++) {
        for (let j = 0; j < 2; j++) {
          const x = droite - j;
          const versLeHaut = ((droite + 1) & 2) === 0;
          const y = versLeHaut ? taille - 1 - pas : pas;
          if (!reserve[y][x] && i < octets.length * 8) {
            modules[y][x] = ((octets[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
            i++;
          }
        }
      }
    }
  }

  const MASQUES = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x, y) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];

  // Inverse les modules de données là où le masque vaut vrai (appliquer deux fois = annuler)
  function appliquerMasque(grille, numero) {
    const { taille, modules, reserve } = grille;
    for (let y = 0; y < taille; y++) {
      for (let x = 0; x < taille; x++) {
        if (!reserve[y][x] && MASQUES[numero](x, y)) modules[y][x] = !modules[y][x];
      }
    }
  }

  // Note de « laideur » d'un QR code : plus elle est basse, plus il est facile à lire
  function penalite(grille) {
    const { taille, modules } = grille;
    let total = 0;
    const lire = (x, y, horizontal) => (horizontal ? modules[y][x] : modules[x][y]);

    for (const horizontal of [true, false]) {
      for (let a = 0; a < taille; a++) {
        // Règle 1 : 5 modules (ou plus) de même couleur à la suite
        let couleur = null;
        let suite = 0;
        for (let b = 0; b < taille; b++) {
          const m = lire(b, a, horizontal);
          if (m === couleur) {
            suite++;
            if (suite === 5) total += 3;
            else if (suite > 5) total += 1;
          } else {
            couleur = m;
            suite = 1;
          }
        }
        // Règle 3 : motif qui ressemble à un repère (1:1:3:1:1 avec 4 blancs)
        for (let b = 0; b + 10 < taille; b++) {
          const motif = [];
          for (let k = 0; k < 11; k++) motif.push(lire(b + k, a, horizontal) ? 1 : 0);
          const s = motif.join("");
          if (s === "10111010000" || s === "00001011101") total += 40;
        }
      }
    }

    // Règle 2 : carrés 2×2 d'une même couleur
    for (let y = 0; y < taille - 1; y++) {
      for (let x = 0; x < taille - 1; x++) {
        const c = modules[y][x];
        if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) total += 3;
      }
    }

    // Règle 4 : équilibre entre noirs et blancs
    let noirs = 0;
    for (const ligne of modules) for (const m of ligne) if (m) noirs++;
    const surface = taille * taille;
    const ecart = Math.ceil(Math.abs(noirs * 20 - surface * 10) / surface) - 1;
    total += Math.max(0, ecart) * 10;
    return total;
  }

  // ==========================================================================
  // Étape 5 · Informations de format et de version
  // ==========================================================================
  function ecrireFormat(grille, niveau, masque) {
    const donnees = (BITS_FORMAT_NIVEAU[niveau] << 3) | masque;
    let reste = donnees;
    for (let i = 0; i < 10; i++) reste = (reste << 1) ^ ((reste >>> 9) * 0x537);
    const bits = ((donnees << 10) | reste) ^ 0x5412; // 15 bits protégés (code BCH)
    const bit = (i) => ((bits >>> i) & 1) === 1;
    const t = grille.taille;

    // 1re copie : autour du repère en haut à gauche
    for (let i = 0; i <= 5; i++) fixer(grille, 8, i, bit(i));
    fixer(grille, 8, 7, bit(6));
    fixer(grille, 8, 8, bit(7));
    fixer(grille, 7, 8, bit(8));
    for (let i = 9; i < 15; i++) fixer(grille, 14 - i, 8, bit(i));

    // 2e copie : le long des deux autres repères
    for (let i = 0; i < 8; i++) fixer(grille, t - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) fixer(grille, 8, t - 15 + i, bit(i));
    fixer(grille, 8, t - 8, true); // module toujours noir
  }

  function ecrireVersion(grille) {
    const { version, taille } = grille;
    if (version < 7) return;
    let reste = version;
    for (let i = 0; i < 12; i++) reste = (reste << 1) ^ ((reste >>> 11) * 0x1f25);
    const bits = (version << 12) | reste; // 18 bits
    for (let i = 0; i < 18; i++) {
      const noir = ((bits >>> i) & 1) === 1;
      const a = taille - 11 + (i % 3);
      const b = Math.floor(i / 3);
      fixer(grille, a, b, noir);
      fixer(grille, b, a, noir);
    }
  }

  // ==========================================================================
  // Fonctions publiques
  // ==========================================================================
  function generer(texte, options = {}) {
    const niveau = options.niveau || "M";
    if (!(niveau in NIVEAUX)) throw new Error(`Niveau de correction inconnu : ${niveau}`);
    const octets = Array.from(new TextEncoder().encode(String(texte)));

    // Plus petite version qui peut contenir le texte
    let version = 1;
    while (version <= 40) {
      const enTete = 4 + (version <= 9 ? 8 : 16);
      if (enTete + octets.length * 8 <= capaciteEnOctets(version, niveau) * 8) break;
      version++;
    }
    if (version > 40) throw new Error("Texte trop long pour un QR code");

    const donnees = encoderDonnees(octets, version, niveau);
    const tousLesOctets = ajouterCorrection(donnees, version, niveau);

    const grille = creerGrille(version);
    dessinerMotifsFixes(grille);
    placerDonnees(grille, tousLesOctets);

    // Essayer les 8 masques et garder le moins pénalisé
    let meilleur = 0;
    let meilleureNote = Infinity;
    for (let m = 0; m < 8; m++) {
      appliquerMasque(grille, m);
      ecrireFormat(grille, niveau, m);
      const note = penalite(grille);
      if (note < meilleureNote) {
        meilleureNote = note;
        meilleur = m;
      }
      appliquerMasque(grille, m); // annuler
    }
    appliquerMasque(grille, meilleur);
    ecrireFormat(grille, niveau, meilleur);

    return { version, taille: grille.taille, niveau, masque: meilleur, modules: grille.modules };
  }

  function versSVG(qr, options = {}) {
    const marge = options.marge ?? 4;
    const titre = options.titre || "QR code";
    const cote = qr.taille + marge * 2;
    let chemin = "";
    for (let y = 0; y < qr.taille; y++) {
      for (let x = 0; x < qr.taille; x++) {
        if (qr.modules[y][x]) chemin += `M${x + marge},${y + marge}h1v1h-1z`;
      }
    }
    // Toujours noir sur blanc, même en thème sombre : sinon certains lecteurs échouent.
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cote} ${cote}" ` +
      `shape-rendering="crispEdges" role="img" aria-label="${titre}">` +
      `<rect width="${cote}" height="${cote}" fill="#FFFFFF"/>` +
      `<path d="${chemin}" fill="#000000"/></svg>`
    );
  }

  return { generer, versSVG };
})();