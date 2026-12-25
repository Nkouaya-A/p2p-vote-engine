# Contrats entre les modules

Ce document fixe les formats que les modules s'échangent. Les six membres travaillent en parallèle : tant que chacun respecte ces formats, leurs parties s'emboîtent.

**À compléter et valider ensemble avant le jeudi 3 décembre.** Ensuite, toute modification passe par une Pull Request relue par les trois membres du backend, avec Bryan, Erna et Hélène prévenus.

| N° | Contrat | Écrit par | Statut |
|---|---|---|---|
| 1 | Lien de la carte | Arnold | En service |
| 2 | Identifiants PeerJS | Titi | En service |
| 3 | Enveloppe des messages réseau | Titi | En service |
| 4 | Types de messages réseau | Titi | En service |
| 5 | Tables IndexedDB | Adriana | En service (champs ajoutés le 25/12, voir la section 5) |
| 6 | Fiche de l'élection | Arnold | En service |
| 7 | Bulletin scellé | Arnold | En service |
| 8 | Fonctions publiques des modules backend | Titi, Arnold, Adriana | En service |
| 9 | Variables CSS et composants | Bryan, Erna | En service |

Statuts mis à jour le 25/12 : tous les contrats sont utilisés par le code de `main`.

---|---|---|---|
| 1 | Lien de la carte | Arnold | Proposé |
| 2 | Identifiants PeerJS | Titi | Proposé |
| 3 | Enveloppe des messages réseau | Titi | Proposé |
| 4 | Types de messages réseau | Titi | Proposé |
| 5 | Tables IndexedDB | Adriana | Proposé |
| 6 | Fiche de l'élection | Arnold | Proposé |
| 7 | Bulletin scellé | Arnold | Proposé |
| 8 | Fonctions publiques des modules backend | Titi, Arnold, Adriana | À écrire |
| 9 | Variables CSS et composants | Bryan, Erna | Proposé (Bryan) |

---

## 1. Lien de la carte (Arnold)

Le QR code de chaque carte contient un lien. Scanné avec l'appareil photo, il ouvre directement E-vote.

```
https://<compte>.github.io/<depot>/#v=1&e=<idElection>&o=<cachet>&c=<cle1>.<cle2>.<cle3>&s=<codeSecours>
```

| Paramètre | Contenu |
|---|---|
| `v` | Version du format (1) |
| `e` | Identifiant de l'élection qui a créé les cartes : 10 caractères `a-z0-9` |
| `o` | Cachet de l'organisateur : `Securite.empreinteCle` de sa clé publique de signature (SHA-256 tronqué à 16 octets, 22 caractères base64url) |
| `c` | Les 3 tampons secrets de la carte (clés privées ECDSA au format PKCS#8, base64url, 184 caractères chacune), séparés par des points. Le tampon n° 1 sert dans l'élection qui a créé les cartes, les n° 2 et 3 dans les élections rattachées |
| `s` | Code de secours (8 caractères, sans O, 0, I ni 1) |

- Tout est placé **après le `#`** : cette partie n'est jamais envoyée à GitHub Pages.
- Dès la lecture, la page range ces informations dans IndexedDB puis **efface le `#`** de la barre d'adresse (`history.replaceState`).
- Le lien ne contient **ni nom, ni choix**.

## 2. Identifiants PeerJS (Titi)

| Appareil | Identifiant PeerJS |
|---|---|
| Organisateur (hôte de l'élection) | `evote-<idElection>` |
| Électeur ou spectateur | `evote-<idElection>-<6 caractères aléatoires>` |
| Appairage de l'organisateur (temporaire) | `evote-pair-<6 caractères>` : le code montré à l'écran, en minuscules, valable 2 minutes |

Si l'hôte est hors ligne, un nouvel arrivant entre par n'importe quel témoin déjà connu (liste reçue par `PAIRS`).
Chaque appareil garde **5 à 8 voisins** ; au-delà, il refuse poliment les nouvelles connexions et renvoie vers d'autres pairs.

## 3. Enveloppe des messages réseau (Titi)

```json
{
  "v": 1,
  "type": "BULLETIN",
  "election": "k3x9p2m7qa",
  "de": "evote-k3x9p2m7qa-f81c2d",
  "id": "m-1733050800000-4821",
  "heure": 1733050800000,
  "contenu": { }
}
```

| Champ | Rôle |
|---|---|
| `v` | Version du format. Un message d'une autre version est ignoré. |
| `type` | Un des types du tableau suivant. |
| `election` | Identifiant de l'élection concernée. |
| `de` | Identifiant PeerJS de l'expéditeur. |
| `id` | Identifiant unique : un message déjà vu n'est ni traité ni retransmis. |
| `heure` | Information seulement. **La clôture se décide sur l'ordre de clôture signé, jamais sur cette heure.** |
| `contenu` | Dépend du type. |

## 4. Types de messages réseau (Titi)

| Type | Envoyé par | Contenu | Réaction attendue |
|---|---|---|---|
| `BONJOUR` | Tout nouvel arrivant | `{ role }` : organisateur, electeur ou spectateur | Répondre par `PAIRS` et `FICHE`, puis par les `ANNULATION`, la `CLOTURE` et les `RATTACHEMENTS` (hôte) déjà connus |
| `PAIRS` | Tout témoin | `{ pairs: [...] }` | Se relier à des voisins jusqu'à en avoir 5 à 8 |
| `FICHE` | Organisateur, puis tout témoin | `{ fiche }` (contrat 6) | Vérifier la signature (Arnold), puis la garder |
| `RATTACHEMENTS` | Hôte de l'élection qui a créé les cartes | `{ elections: [{ id, tampon }] }` | Le téléphone de l'électeur rejoint aussi ces élections (page Mes élections) |
| `BULLETIN` | Électeur, puis chaque témoin | `{ bulletin }` (contrat 7) | 5 contrôles (Arnold). S'il est valide et nouveau : l'enregistrer et le retransmettre aux voisins, sauf l'expéditeur |
| `INVENTAIRE` | Nouvel arrivant ou appareil revenu | `{ empreintes: [...] }` | Répondre par `RATTRAPAGE` |
| `RATTRAPAGE` | Tout témoin | `{ bulletins: [...] }` | Contrôler chaque bulletin comme un `BULLETIN` |
| `ACCUSE` | Témoin qui reçoit un `BULLETIN` valide ou déjà connu | `{ empreinte }` | L'expéditeur retire le bulletin de `envois` ; sans accusé sous 5 secondes, il l'y range |
| `ANNULATION` | Organisateur | `{ carte, signature }` | Vérifier la signature, enregistrer : la carte est refusée dans toutes les élections rattachées |
| `PARTICIPATION` | Tout témoin, toutes les 5 secondes | `{ votes, temoins }` | Mettre à jour le tableau de bord et la projection |
| `CLOTURE` | Organisateur | `{ ordre }` : ordre signé et clé d'ouverture | Vérifier, refuser les bulletins suivants, envoyer `EMPREINTE_REGISTRE` |
| `EMPREINTE_REGISTRE` | Tout témoin, après la clôture (6 fois, toutes les 5 secondes) | `{ empreinte, nombre }` | Comparer avec ce voisin seulement ; en cas d'écart, envoyer `INVENTAIRE` ; au 3e écart de suite, l'écarter et envoyer `ALERTE` |
| `ALERTE` | Témoin qui écarte un voisin | `{ pair, raison }` | La retransmettre ; seul l'organisateur l'affiche |
| `APPAIRAGE` | Appareils de l'organisateur, sur un canal à part (jamais par le maillage) | `{ etape, donnees }` : `demande`, `symbole`, `confirme`, `cles`, `fin`, `refus` | Les clés ne partent qu'après confirmation du même symbole sur les deux écrans |

`TEST` (`contenu` libre) ne sert qu'aux pages d'essai.

Seuls `FICHE`, `RATTACHEMENTS`, `BULLETIN`, `ANNULATION`, `PARTICIPATION`, `CLOTURE`, `ALERTE` et `TEST` se propagent de proche en proche ; les autres restent entre deux voisins.

**À valider (Arnold)** : après la clôture, un bulletin reçu par `RATTRAPAGE` est encore accepté, pour qu'un retardataire se complète. Rien ne prouve qu'il a été déposé avant la clôture.

Règles communes : un message déjà vu est ignoré ; on ne retransmet que les messages valides ; aucun message ne contient un choix en clair avant la clôture.

## 5. Tables IndexedDB (Adriana)

Base `evote`, version 1.

| Table | Clé | Contenu | Index |
|---|---|---|---|
| `elections` | `id` | `{ id, titre, role, etat, creeLe, vueLe }` ; `etat` : attente, ouvert, clos, depouille ; `role` : organisateur, electeur, spectateur. Champs ajoutés en cours de route : `ouvertLe`, `closLe` (tableau de bord) ; `ordreCloture`, `rattachements` (réseau) ; `votesOuverts`, `resultat`, `depouilleLe` (dépouillement, `Depouillement.ouvrir`) | `role` |
| `fiches` | `idElection` | `{ idElection, fiche, recueLe }` : la fiche vérifiée (contrat 6) dans une enveloppe, sans champ ajouté (sa signature reste valide) | — |
| `bulletins` | `empreinte` | `{ empreinte, idElection, bulletin, recuLe }` | `idElection` |
| `envois` | `empreinte` | `{ empreinte, idElection, bulletin, creeLe }` : bulletins préparés hors connexion, en attente d'envoi | `idElection` |
| `cartes` | `idElection` | Carte lue par cet appareil : tampons (CryptoKey **non exportables**), code de secours | — |
| `recus` | `idElection` | `{ idElection, empreinte, code, creeLe }` : reçu de l'électeur | — |
| `cles` | `idElection` | `{ idElection, signature, scellement, carteOrganisateur, cartesImprimables, fichierCle }` : `signature` non exportable ; `scellement` exportable jusqu'à la clôture (ordre de clôture) ; `fichierCle` = `{ nom, texte }`, le fichier `evote-<id>.cle` chiffré, fait à la création (la clé de signature n'est plus exportable ensuite) | — |
| `annulations` | `carte` | Cartes annulées, avec la signature de l'organisateur | — |

- Le LocalStorage ne garde que les préférences : `evote:theme`, `evote:langue`.
- Après l'export du procès-verbal, les tables `cartes` et `cles` de l'élection sont vidées.

## 6. Fiche de l'élection (Arnold)

```json
{
  "v": 1,
  "id": "k3x9p2m7qa",
  "titre": "Élection du BDE",
  "question": "Qui doit présider le BDE ?",
  "type": "unique",
  "regle": {},
  "choix": ["Alice", "Bob", "Chantal"],
  "fin": 1733054400000,
  "rang": 1,
  "scellement": "<clé publique RSA-OAEP, base64url>",
  "cachet": "<clé publique ECDSA de l'organisateur, base64url>",
  "tampons": ["<clé publique ECDSA, base64url>", "..."],
  "signature": "<base64url>"
}
```

| Champ | Contenu |
|---|---|
| `v` | Version du format (1) |
| `id` | Identifiant de l'élection (10 caractères `a-z0-9`) |
| `titre`, `question` | Textes affichés à l'électeur |
| `type` | `unique`, `multiple` ou `pondere` |
| `regle` | `{}` pour `unique` ; `{ "max": 2 }` pour `multiple` ; `{ "points": 10 }` pour `pondere` |
| `choix` | Libellés des choix. **Le rang dans le tableau (0, 1, 2…) sert d'identifiant** |
| `fin` | Heure de fin prévue (millisecondes). Information : la clôture réelle est l'ordre de clôture signé |
| `rang` | Tampon utilisé par les cartes dans cette élection : 1, 2 ou 3 (voir contrat 1, paramètre `c`) |
| `scellement` | Clé publique qui chiffre les bulletins (RSA-OAEP 2048 bits, format SPKI) |
| `cachet` | Clé publique de signature de l'organisateur (ECDSA P-256, format brut de 65 octets) |
| `tampons` | Modèles des tampons : la clé publique du tampon de rang `rang` de **chaque** carte (réserve comprise). Sans identifiant de carte, pour que deux élections rattachées ne puissent pas être reliées |
| `rattachement` | Seulement pour une élection rattachée (rang 2 ou 3) : l'accord signé par l'organisateur qui a créé les cartes (voir contrat 8, Cartes) |
| `signature` | Signature ECDSA du `cachet`, calculée sur la fiche **sans** ce champ, en forme canonique |

- **Encodage** : toutes les clés et signatures sont en base64url, sans `=`. Une signature ECDSA fait 64 octets (86 caractères).
- **Forme canonique** : objet JSON dont les clés sont triées par ordre alphabétique à tous les niveaux, sans espaces (`Securite.canonique`). C'est ce texte qui est signé, quel que soit l'ordre des champs reçus.
- **Vérification par le téléphone de l'électeur** (`Securite.verifierFiche`) : 1) `id` = paramètre `e` du lien ; 2) `empreinteCle(cachet)` = paramètre `o` du lien ; 3) la signature est valide avec `cachet`. Pour une fiche rattachée, 1) et 2) se font avec `rattachement.origine` et `rattachement.cachetOrigine`, puis on vérifie que l'accord est bien signé par cette clé et qu'il désigne cette élection, ce cachet et ce rang. Une fiche qui échoue est ignorée.
- Une fiche ne change pas une fois le vote ouvert (l'ajout d'une carte, BF11, est un bonus : hors périmètre pour l'instant).

## 7. Bulletin scellé (Arnold)

```json
{
  "v": 1,
  "election": "k3x9p2m7qa",
  "tampon": "<clé publique ECDSA du tampon de la carte, base64url>",
  "scelle": "<choix chiffré, base64url>",
  "signature": "<base64url>"
}
```

| Champ | Contenu |
|---|---|
| `v` | Version du format (1) |
| `election` | Identifiant de l'élection |
| `tampon` | Clé publique du tampon utilisé : doit figurer dans `tampons` de la fiche |
| `scelle` | Le choix, chiffré avec `scellement` (RSA-OAEP). Toujours 256 octets (342 caractères), quel que soit le choix |
| `signature` | Signature ECDSA avec le tampon, calculée sur le bulletin **sans** ce champ, en forme canonique |

**Contenu scellé** : le texte JSON `{ "v": [..], "n": "<aléa>" }`.
- `v` : un nombre par choix, dans l'ordre de `choix`. `unique` : un seul 1, les autres 0. `multiple` : des 0 et des 1, au plus `max` fois 1. `pondere` : des points, de somme inférieure ou égale à `points`. Tout à 0 = vote blanc.
- `n` : 16 caractères aléatoires, pour que deux votes identiques ne donnent pas le même scellé.
- Un bulletin dont le contenu ne respecte pas ces règles est compté **nul** au dépouillement (jamais rejeté avant la clôture, puisqu'il est illisible).

**Les cinq contrôles** (`Securite.controler(bulletin, fiche, etat)`), dans cet ordre. `raison` dit lequel a échoué :
1. **Appartenance** (`election`) : `v` = 1 et `election` = `id` de la fiche ;
2. **Tampon valide** (`tampon`, ou `annulee` pour une carte annulée) : `tampon` figure dans `tampons` de la fiche, n'est pas dans `etat.tamponsAnnules`, et la signature est valide ;
3. **Scellé conforme** (`scelle`) : `scelle` est du base64url qui décode en exactement 256 octets ;
4. **Avant la clôture** (`clos`) : `etat.clos` est faux ;
5. **Carte non encore utilisée** (`deja-vote`) : `tampon` n'est pas dans `etat.tamponsUtilises`.

`etat` = `{ tamponsUtilises: [...], tamponsAnnules: [...], clos }`, rempli par celui qui appelle à partir de la table `bulletins`, de la table `annulations` (champ `tampons` de chaque annulation) et de l'ordre de clôture. La carte déjà utilisée est contrôlée en dernier : un bulletin `deja-vote` est donc valide pour tout le reste, et on applique le départage.

**Empreinte du bulletin** (clé de la table `bulletins`, contenu de `INVENTAIRE`) : calculée par Adriana (`empreinte.js`) sur le texte canonique du bulletin complet, signature comprise. À valider avec elle.

**Départage** (BF23) : si deux bulletins ont le même `tampon`, on garde celui dont l'empreinte est la plus petite (comparaison `<` de JavaScript), sur tous les appareils : `Securite.departager(empreinteEnregistree, empreinteRecue)` renvoie celle à garder.

## 8. Fonctions publiques des modules backend

À écrire par chaque membre du backend : nom de chaque fonction, ce qu'elle reçoit, ce qu'elle renvoie. Exemple :

```
Reseau.rejoindre(idElection, role)       → Promise<void>
Reseau.diffuser(type, contenu)           → void
Reseau.surMessage(type, fonction)        → void
Securite.scellerBulletin(choix, fiche)   → Promise<Bulletin>
Stockage.lireBulletins(idElection)       → Promise<Bulletin[]>
```

### Réseau (Titi, `js/reseau.js`, objet `Reseau`)

Ordre de chargement : PeerJS, puis `stockage.js`, `securite.js`, `cartes.js`, `empreinte.js`, `registre.js`, `reseau.js`.

```
Reseau.rejoindre(idElection, role)       → Promise<string> (identifiant PeerJS) ; role : "organisateur" | "electeur" | "spectateur"
Reseau.quitter()                         → void
Reseau.monIdentifiant()                  → string | null
Reseau.nombreTemoins()                   → number
Reseau.definirLien({ e, o })             → void (avant rejoindre : sert à vérifier la fiche reçue)
Reseau.envoyerBulletin(bulletin)         → Promise<{ atteint: boolean }>
Reseau.demanderRattrapage()              → Promise<void>
Reseau.cloturer(ordre)                   → Promise<void> (organisateur ; ordre = Securite.signerCloture)
Reseau.annulerCarte(annulation)          → Promise<void> (organisateur ; annulation = Cartes.annuler)
Reseau.annoncerRattachements(elections)  → void (organisateur ; [{ id, tampon }])
Reseau.rattachementsConnus()             → [{ id, tampon }]
Reseau.ouvrirAppairage(fournirCles)      → Promise<string> (code à montrer) ; fournirCles() → Promise<données>
Reseau.rejoindreAppairage(code)          → Promise<void>
Reseau.confirmerAppairage(accepte)       → Promise<void>
Reseau.fermerAppairage()                 → void
Reseau.surAppairage(fonction)            → void ; { etape: "symbole", symbole } | { etape: "cles", donnees } | { etape: "fin" } | { etape: "erreur", raison }
Reseau.surEtat(fonction)                 → void ; { enLigne, temoins }
Reseau.surMessage(type, fonction)        → void ; fonction(contenu, enveloppe)
Reseau.diffuser(type, contenu)           → string (id du message)
Reseau.envoyerA(idPair, type, contenu)   → boolean
```

- Chaque page de l'application doit rappeler `rejoindre` après son chargement : changer de page coupe les connexions.
- `envoyerBulletin` : afficher la coche « envoyé » seulement si `atteint` vaut `true` ; sinon le bulletin est en attente et partira seul.
- Après la clôture, l'ordre signé est dans la ligne `elections`, champ `ordreCloture` (pour `Securite.ouvrirBulletins`). Les rattachements sont gardés dans le champ `rattachements` de la même ligne.
- Un appareil n'est relié qu'à une élection à la fois : la page « Mes élections » appelle `rejoindre` pour chacune.

### Stockage et algorithmes (Adriana)

Toutes des classes à méthodes statiques, sauf `Comptage` et `VerificationRecu` qui se créent avec `new`.
Ordre de chargement : `stockage.js`, `securite.js`, `empreinte.js`, puis `qrcode.js`, `reprise.js`, `registre.js`, `comptage.js`, `verification.js`, `cle-organisateur.js`.

**Stockage** (`js/stockage.js`)

```
Stockage.ouvrir()                                  → Promise<IDBDatabase>
Stockage.ecrire(table, objet)                      → Promise<void>
Stockage.ajouterSiNouveau(table, objet)            → Promise<boolean> (false si la clé existait déjà)
Stockage.lire(table, cle)                          → Promise<objet | undefined>
Stockage.lireTout(table)                           → Promise<objet[]>
Stockage.lireParIndex(table, index, valeur)        → Promise<objet[]>
Stockage.compter(table, index?, valeur?)           → Promise<number>
Stockage.supprimer(table, cle)                     → Promise<void>
Stockage.remplacer(table, anciennesCles, objet)    → Promise<void>   (une seule transaction ; départage)
Stockage.effacerClesSensibles(idElection)          → Promise<void> (vide « cartes » et « cles »)
Stockage.oublierElection(idElection)               → Promise<void>
```

**Empreintes et reçus** (`js/empreinte.js`)

```
Empreinte.sha256(octets)                           → Uint8Array (32 octets)
Empreinte.canonique(valeur)                        → string (JSON aux clés triées)
Empreinte.calculer(valeur)                         → string (64 caractères hexadécimaux)
Empreinte.versCode(empreinte)                      → "K7F2-9QXM-3HTA-PW8C"
Empreinte.duRegistre(empreintes)                   → string (ordre sans importance)
Recu.creer(idElection, bulletin)                   → Promise<{ idElection, empreinte, code, creeLe }>
Recu.lire(idElection)                              → Promise<recu | undefined>
Recu.estCompte(idElection)                         → Promise<boolean>
```

- L'empreinte d'un bulletin (clé de la table `bulletins`, contenu de `INVENTAIRE`) = `Empreinte.calculer(bulletin)` sur le bulletin complet, signature comprise.

**QR codes** (`js/qrcode.js`)

```
QRCode.generer(texte, { niveau })                  → { version, taille, niveau, masque, modules }
QRCode.versElement(qr, { marge, titre })           → SVGSVGElement (noir sur blanc, construit avec le DOM)
```

**Reprise après rafraîchissement** (`js/reprise.js`)

```
Reprise.marquerActive(idElection)                  → Promise<void>
Reprise.electionCourante()                         → Promise<idElection | null>
Reprise.ecranPour(idElection)                      → Promise<page | null>
Reprise.reprendre()                                → Promise<page | null>
Reprise.garder(pageActuelle)                       → Promise<page | null> (redirige si besoin)
```

**Registre d'une élection** (`js/registre.js`, pour le réseau et les contrôles)

```
Registre.ecrireFiche(fiche) · Registre.lireFiche(idElection)
Registre.ajouterBulletin(idElection, bulletin)      → Promise<{ ajoute, empreinte }>
Registre.departager(idElection, bulletin)           → Promise<{ garde, empreinte }> (BF23) ; les appels passent un par un
Registre.lireBulletins(idElection)                  → Promise<Bulletin[]>
Registre.listerEmpreintes(idElection)               → Promise<string[]> (INVENTAIRE)
Registre.bulletinsManquants(idElection, empreintes) → Promise<Bulletin[]> (RATTRAPAGE)
Registre.compterBulletins(idElection)               → Promise<number> (PARTICIPATION)
Registre.empreinte(idElection)                      → Promise<{ empreinte, nombre }> (EMPREINTE_REGISTRE)
Registre.etatPourControle(idElection)               → Promise<{ tamponsUtilises, tamponsAnnules, clos }>
Registre.mettreEnAttente(idElection, bulletin)      → Promise<empreinte> (BF38)
Registre.lireEnvois(idElection) · Registre.retirerEnvoi(empreinte)
Registre.ecrireAnnulation(annulation)               → Promise<void> (BF36)
Registre.changerEtat(idElection, etat)              → Promise<void> ("attente", "ouvert", "clos", "depouille")
```

**Comptage, reçus et clé organisateur**

```
Comptage.depouiller(fiche, listeDeVotes, inscrits)        → Résultat
new Comptage(fiche, inscrits) · .ajouter(votes) → "valide" | "blanc" | "nul" · .resultat() → Résultat
VerificationRecu.etat(idElection, close)                  → Promise<{ etat, recu }>
new VerificationRecu(idElection, { surChangement, estClose, intervalle }) · .demarrer() · .arreter()
VerificationRecu.codeDansRegistre(code, empreintes)       → boolean
CleOrganisateur.creerSecret()                             → string (32 caractères)
CleOrganisateur.lienCarte(idElection, secret)             → "#v=1&org=<id>&k=<secret>"
CleOrganisateur.lireLien(adresse = location.hash)         → { id, secret } | null
CleOrganisateur.exporter(idElection, cles, secret, cachet, fiche?) → Promise<{ nom, texte }>
CleOrganisateur.telecharger(fichier)                      → void
CleOrganisateur.importer(texte, lien, fiche?)             → Promise<{ signature, scellement, cachet, fiche }>
CleOrganisateur.scellementCorrespond(clePrivee, fiche)    → Promise<boolean>
CleOrganisateur.ranger(idElection, cles)                  → Promise<void>
CleOrganisateur.estOrganisateur(fiche)                    → Promise<boolean>
CleOrganisateur.effacerApresProcesVerbal(idElection)      → Promise<boolean>
```

- `listeDeVotes` = ce que renvoie `Securite.ouvrirBulletins` (null = bulletin nul).
- Résultat = `{ inscrits, votants, abstentions, participation, blancs, nuls, exprimes, pctBlancs, options: [{ index, nom, voix, pctVotants, pctExprimes }], tete, egalite, gagnant }` ; pourcentages à une décimale.
- `etat` du reçu : `sans-recu`, `en-attente`, `compte`, `absent` (élection close sans le bulletin).
- Le secret de la carte organisateur se crée avec `CleOrganisateur.creerSecret()`. Fichier `evote-<id>.cle` = `{ v: 1, type: "evote-cle", election, sel, iv, chiffre }` (AES-GCM, clé tirée du secret par HKDF). Contenu chiffré : `{ signature, scellement, cachet, fiche }` ; la fiche y est rangée à la création, pour reprendre la main même sans témoin en ligne.
- `importer` vérifie, quand la fiche est donnée, le cachet **et** la clé de scellement (même module RSA que `fiche.scellement`).

```
Depouillement.ouvrir(idElection, ordre)     → Promise<résultat>  ouvre les bulletins avec la clé de l'ordre de clôture, compte, range
Depouillement.siNecessaire(idElection)      → Promise<boolean>   appelée par les écrans à chaque lecture : dépouille dès que
                                                                 « ordreCloture » est là, recompte si un bulletin arrive en retard
LiaisonReseau.rejoindre(idElection, mode)   → Promise<role|null> relie En direct, Résultats et Projection aux témoins
PriseEnMain.donneesATransmettre(idElection) → Promise<{ fiche, fichierCle, lienCarte }>  (appairage, ancien appareil)
PriseEnMain.installer(donnees)              → Promise<idElection>  (appairage ou import du fichier, nouvel appareil)
```

### Sécurité (Arnold, `js/securite.js`, classe `Securite`, méthodes statiques)

Disponibles :

```
Securite.genererScellement()                          → Promise<{ publique, privee }>
Securite.genererSignature()                           → Promise<{ publique, privee }>
Securite.sceller(clePublique, texte)                  → Promise<string>
Securite.ouvrir(clePrivee, scelle)                    → Promise<string>
Securite.signer(clePrivee, donnees)                   → Promise<string>
Securite.verifier(clePublique, donnees, signature)    → Promise<boolean>
Securite.exporterPublique(cle) / exporterPrivee(cle)  → Promise<string>
Securite.importerScellement(texte)                    → Promise<CryptoKey>
Securite.importerVerification(texte)                  → Promise<CryptoKey>
Securite.importerPrivee(texte, usage, exportable)     → Promise<CryptoKey>
Securite.empreinteCle(texte)                          → Promise<string>
Securite.canonique(objet)                             → string
Securite.aleatoire(alphabet, longueur)                → string
Securite.creerElection()                              → Promise<{ id, scellement, signature }>
Securite.signerFiche(champs, cleSignature)            → Promise<Fiche>
Securite.verifierFiche(fiche, lien)                   → Promise<boolean>
Securite.voteValide(votes, fiche)                     → boolean
Securite.scellerBulletin(votes, fiche, tampon)        → Promise<Bulletin>
Securite.controler(bulletin, fiche, etat)             → Promise<{ valide, raison }>
Securite.departager(empreinteA, empreinteB)           → string
Securite.signerCloture(idElection, cleSignature, ouverture) → Promise<Ordre>
Securite.verifierCloture(ordre, fiche)                → Promise<boolean>
Securite.ouvrirBulletins(bulletins, ordre, fiche)     → Promise<(number[] | null)[]>
```

- `lien` = `{ e, o }` renvoyé par `Cartes.lireLien`. `signerFiche` reçoit les champs du contrat 6 sans `signature` et renvoie la fiche signée.
- `votes` = un nombre par choix (contrat 7). `scellerBulletin` refuse des votes qui ne respectent pas la fiche. `tampon` = `{ publique, privee }` donné par `Cartes.importerTampons`, celui d'indice `fiche.rang - 1`.
- **Ordre de clôture** (BF28) : `{ v: 1, election, ouverture, signature }`. `ouverture` = clé privée de scellement en PKCS#8 base64url (`Securite.exporterPrivee`), signé avec la clé de l'organisateur. Attention : il faut donc garder la clé privée de scellement **exportable** (ou son texte, dans la carte organisateur) jusqu'à la clôture. `verifierCloture` contrôle la signature et que la clé ouvre bien les bulletins de cette fiche.
- `ouvrirBulletins` renvoie, pour chaque bulletin, ses votes, ou `null` pour un bulletin nul. Le comptage se fait ensuite (Adriana).

### Cartes (Arnold, `js/cartes.js`, classe `Cartes`, méthodes statiques, à charger après `securite.js`)

Disponibles :

```
Cartes.creerCartes(nombre)                            → Promise<Carte[]>
Cartes.tamponsPublics(cartes, rang)                   → string[]
Cartes.construireLien(base, idElection, cachet, carte) → string
Cartes.lireLien(adresse = location.hash)              → { e, o, c, s } | null
Cartes.effacerAdresse()                               → void
Cartes.importerTampons(c)                             → Promise<{ publique, privee }[]>
Cartes.codeRattachement()                             → string
Cartes.accorderRattachement(fiche, cartes, demande, cleSignature, rangsPris) → Promise<{ rattachement, rang, tampons } | null>
Cartes.annuler(cartes, code, idElection, cleSignature) → Promise<Annulation | null>
Cartes.verifierAnnulation(annulation, fiche)          → Promise<boolean>
```

- `Carte` = `{ code, tampons: [{ publique, privee } × 3] }` ; `code` = code de secours de 8 caractères (alphabet sans O, 0, I, 1), unique dans le lot.
- La réserve se prépare en demandant plus de cartes : `nombre` = électeurs + cartes de secours.
- `tamponsPublics(cartes, 1)` donne le champ `tampons` de la fiche de l'élection de rang 1 (2 et 3 pour les élections liées).
- `cachet` dans `construireLien` = `Securite.empreinteCle` de la clé de signature de l'organisateur (champ `o`).
- `lireLien` renvoie `null` si le lien est mal formé ; sinon `c` contient les 3 clés privées de tampon, à passer à `importerTampons`. Appeler `effacerAdresse()` juste après la lecture.
- `importerTampons` renvoie les 3 tampons : `publique` (texte) et `privee` (CryptoKey non exportable, à ranger dans la table `cartes`).
- **Rattachement** (BF35) : l'organisateur A affiche `codeRattachement()`. L'organisateur B crée son élection et envoie à A la demande `{ election, cachet }` (son identifiant et sa clé publique de signature). Si le code est bon, A appelle `accorderRattachement` avec sa fiche, ses cartes et les rangs déjà donnés ; il renvoie à B `{ rattachement, rang, tampons }`, que B met dans sa fiche (champs `rattachement`, `rang`, `tampons`). `null` si les rangs 2 et 3 sont déjà pris. Accord : `{ v: 1, origine, cachetOrigine, election, cachet, rang, signature }`.
- **Annulation** (BF36) : `{ v: 1, election, carte, tampons, signature }`. `election` = élection qui a créé les cartes, `carte` = code de secours, `tampons` = les 3 clés publiques de la carte, signé par l'organisateur qui a créé les cartes. `annuler` accepte le code tapé en minuscules ou avec un tiret, et renvoie `null` si aucune carte n'a ce code. `verifierAnnulation` marche aussi dans une élection rattachée (elle utilise `rattachement.cachetOrigine`). Une fois vérifiée, on la range dans la table `annulations` (clé `carte`) et ses `tampons` vont dans `etat.tamponsAnnules`.

## 9. Variables CSS et composants (Bryan, Erna)

Tout est défini dans `css/charte.css` et montré en direct dans **`pages/charte.html`** (thème clair et sombre).
Pour créer un écran : copier `pages/_modele-telephone.html` ou `pages/_modele-ordinateur.html`.

### Ordre de chargement dans chaque page

1. `js/interface/navigation.js` dans le `<head>`, **sans `defer`** (thème appliqué avant l'affichage) ;
2. polices Google (Bricolage Grotesque 600, Manrope 500 et 700) ;
3. Bootstrap 5.3.3 (CSS), puis `css/charte.css` ;
4. en bas de page : Bootstrap (JS), puis les modules nécessaires.

### Variables de couleur (changent automatiquement avec le thème)

`--ev-fond` · `--ev-surface` · `--ev-texte` · `--ev-texte-doux` · `--ev-sur-couleur` · `--ev-bordure` ·
`--ev-ocean` · `--ev-ocean-clair` · `--ev-mandarine` · `--ev-mandarine-clair` · `--ev-soleil` · `--ev-soleil-halo` ·
`--ev-emeraude` · `--ev-emeraude-clair` · `--ev-emeraude-halo` · `--ev-progression-vide` · `--ev-brique` · `--ev-brique-clair`

Autres variables : `--ev-police-titre`, `--ev-police-texte`, `--ev-rayon-s` (14 px), `--ev-rayon` (18 px), `--ev-rayon-l` (24 px), `--ev-rayon-pilule`.

### Classes

| Famille | Classes |
|---|---|
| Texte | `.ev-titre-xl` `.ev-titre-l` `.ev-titre-m` `.ev-chiffre` `.ev-corps` `.ev-gras` `.ev-petit` `.ev-surtitre` `.ev-doux` `.ev-succes` `.ev-erreur` |
| Mise en page | `.ev-ecran` (écran téléphone) `.ev-espace-flexible` `.ev-entete` `.ev-marque` `.ev-bouton-aide` `.ev-barre-superieure` `.ev-contexte` |
| Boutons | `.ev-bouton` + `.ev-bouton-voter` / `.ev-bouton-principal` / `.ev-bouton-contour` / `.ev-bouton-texte` ; `.ev-bouton-large` |
| Cartes | `.ev-carte` `.ev-carte-option` (`.ev-icone`, `.ev-textes`) `.ev-carte-candidat` (+ `.est-choisie` ou `aria-checked="true"`) `.ev-avatar` |
| États | `.ev-pastille` (+ `.est-a-voter` `.est-succes` `.est-attention` `.est-erreur`) · `.ev-bandeau` (+ `.est-attention` `.est-erreur` `.est-succes`) |
| Parcours | `.ev-progression` (3 `<span>`, `.est-fait` sur les étapes passées) · `.ev-garantie` (`.ev-coche`, `.est-en-cours`) |
| Formulaires | `.ev-champ` (`label`, `.form-control`, `.ev-aide`, `.est-en-erreur`) · `.ev-saisie` |
| Compteurs | `.ev-compte-a-rebours` > `.ev-compteur-case` (`.ev-chiffre`, `.ev-unite`) |
| Pictogrammes | `.ev-picto` > `span` (+ `.est-attention` `.est-erreur` `.est-succes` `.est-neutre`) |
| Accessibilité | `.ev-visuellement-cache` (texte lu par les lecteurs d'écran seulement) |

### Composants maison (Erna, `js/interface/composants.js`)

Écrits dans `js/interface/composants.js` (classe `Composants`, styles dans `css/electeur.css`) :

| Composant | Appel | Classes CSS |
|---|---|---|
| Bouton à maintenir | `Composants.boutonAMaintenir(bouton, { duree, surValide })` | `.ev-maintenir` (variable `--progression` de 0 à 1) |
| Fenêtre de confirmation | `Composants.confirmer({ titre, texte, oui, non })` → `Promise<boolean>` | `.ev-fenetre` |
| Bandeau réseau | `Composants.bandeauReseau(element, { idElection })` | `.ev-bandeau-reseau` (+ `.est-succes`, `.est-attention`, `.est-erreur`) |

Données de l'électeur (table `cartes`, contrat 5) : `{ idElection, lien: { e, o }, tampons: [{ publique, privee } × 3], code, luLe }`. Le réseau lit `lien` pour vérifier la fiche reçue.

### Navigation (`js/interface/navigation.js`)

`Navigation.url(page)` · `Navigation.aller(page, { garderAncre, remplacer })` · `Navigation.theme()` · `Navigation.changerTheme("light" | "dark")` · `Navigation.basculerTheme()` · `Navigation.langue()` · `Navigation.changerLangue("fr" | "en")` · `Navigation.ancreContientCarte()` · `Navigation.routeInitiale()`