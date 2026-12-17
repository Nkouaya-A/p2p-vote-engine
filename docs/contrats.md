# Contrats entre les modules

Ce document fixe les formats que les modules s'échangent. Les six membres travaillent en parallèle : tant que chacun respecte ces formats, leurs parties s'emboîtent.

**À compléter et valider ensemble avant le jeudi 3 décembre.** Ensuite, toute modification passe par une Pull Request relue par les trois membres du backend, avec Bryan, Erna et Hélène prévenus.

| N° | Contrat | Écrit par | Statut |
|---|---|---|---|
| 1 | Lien de la carte | Arold | Proposé |
| 2 | Identifiants PeerJS | Titi | Proposé |
| 3 | Enveloppe des messages réseau | Titi | Proposé |
| 4 | Types de messages réseau | Titi | Proposé |
| 5 | Tables IndexedDB | Adriana | Proposé |
| 6 | Fiche de l'élection | Arold | À écrire |
| 7 | Bulletin scellé | Arold | À écrire |
| 8 | Fonctions publiques des modules backend | Titi, Arold, Adriana | À écrire |
| 9 | Variables CSS et composants | Bryan, Erna | Proposé (Bryan) |

---

## 1. Lien de la carte (Arold)

Le QR code de chaque carte contient un lien. Scanné avec l'appareil photo, il ouvre directement E-vote.

```
https://<compte>.github.io/<depot>/#v=1&e=<idElection>&o=<cachet>&c=<cle1>.<cle2>.<cle3>&s=<codeSecours>
```

| Paramètre | Contenu |
|---|---|
| `v` | Version du format (1) |
| `e` | Identifiant de l'élection qui a créé les cartes : 10 caractères `a-z0-9` |
| `o` | Cachet de l'organisateur : empreinte de sa clé publique de signature |
| `c` | Les 3 tampons secrets de la carte (clés privées ECDSA, base64url), séparés par des points |
| `s` | Code de secours (8 caractères, sans O, 0, I ni 1) |

- Tout est placé **après le `#`** : cette partie n'est jamais envoyée à GitHub Pages.
- Dès la lecture, la page range ces informations dans IndexedDB puis **efface le `#`** de la barre d'adresse (`history.replaceState`).
- Le lien ne contient **ni nom, ni choix**.

## 2. Identifiants PeerJS (Titi)

| Appareil | Identifiant PeerJS |
|---|---|
| Organisateur (hôte de l'élection) | `evote-<idElection>` |
| Électeur ou spectateur | `evote-<idElection>-<6 caractères aléatoires>` |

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
| `BONJOUR` | Tout nouvel arrivant | `{ role }` : organisateur, electeur ou spectateur | Répondre par `PAIRS` et `FICHE` |
| `PAIRS` | Tout témoin | `{ pairs: [...] }` | Se relier à des voisins jusqu'à en avoir 5 à 8 |
| `FICHE` | Organisateur, puis tout témoin | `{ fiche }` (contrat 6) | Vérifier la signature (Arold), puis la garder |
| `RATTACHEMENTS` | Hôte de l'élection qui a créé les cartes | `{ elections: [{ id, tampon }] }` | Le téléphone de l'électeur rejoint aussi ces élections (page Mes élections) |
| `BULLETIN` | Électeur, puis chaque témoin | `{ bulletin }` (contrat 7) | 5 contrôles (Arold). S'il est valide et nouveau : l'enregistrer et le retransmettre aux voisins, sauf l'expéditeur |
| `INVENTAIRE` | Nouvel arrivant ou appareil revenu | `{ empreintes: [...] }` | Répondre par `RATTRAPAGE` |
| `RATTRAPAGE` | Tout témoin | `{ bulletins: [...] }` | Contrôler chaque bulletin comme un `BULLETIN` |
| `ANNULATION` | Organisateur | `{ carte, signature }` | Vérifier la signature, enregistrer : la carte est refusée dans toutes les élections rattachées |
| `PARTICIPATION` | Tout témoin, toutes les 5 secondes | `{ votes, temoins }` | Mettre à jour le tableau de bord et la projection |
| `CLOTURE` | Organisateur | `{ ordre }` : ordre signé et clé d'ouverture | Vérifier, refuser les bulletins suivants, envoyer `EMPREINTE_REGISTRE` |
| `EMPREINTE_REGISTRE` | Tout témoin, après la clôture | `{ empreinte, nombre }` | Comparer ; en cas d'écart, envoyer `INVENTAIRE` |
| `APPAIRAGE` | Appareils de l'organisateur | `{ etape, donnees }` | Transfert du pilotage |

Règles communes : un message déjà vu est ignoré ; on ne retransmet que les messages valides ; aucun message ne contient un choix en clair avant la clôture.

## 5. Tables IndexedDB (Adriana)

Base `evote`, version 1.

| Table | Clé | Contenu | Index |
|---|---|---|---|
| `elections` | `id` | `{ id, titre, role, etat, creeLe }` ; `etat` : attente, ouvert, clos, depouille | `role` |
| `fiches` | `idElection` | Fiche vérifiée (contrat 6) | — |
| `bulletins` | `empreinte` | `{ empreinte, idElection, bulletin, recuLe }` | `idElection` |
| `envois` | `empreinte` | Bulletins préparés hors connexion, en attente d'envoi | — |
| `cartes` | `idElection` | Carte lue par cet appareil : tampons (CryptoKey **non exportables**), code de secours | — |
| `recus` | `idElection` | Reçu de l'électeur | — |
| `cles` | `idElection` | Clés de l'organisateur (CryptoKey non exportables) | — |
| `annulations` | `carte` | Cartes annulées, avec la signature de l'organisateur | — |

- Le LocalStorage ne garde que les préférences : `evote:theme`, `evote:langue`.
- Après l'export du procès-verbal, les tables `cartes` et `cles` de l'élection sont vidées.

## 6. Fiche de l'élection (Arold)

À écrire : champs (titre, question, type de scrutin, choix, heure de fin, élections rattachées), encodage des clés publiques, champ de signature.

## 7. Bulletin scellé (Arold)

À écrire : champs (élection, numéro de tampon, clé publique de la carte, choix scellé, signature), calcul de l'empreinte (avec Adriana).

## 8. Fonctions publiques des modules backend

À écrire par chaque membre du backend : nom de chaque fonction, ce qu'elle reçoit, ce qu'elle renvoie. Exemple :

```
Reseau.rejoindre(idElection, role)       → Promise<void>
Reseau.diffuser(type, contenu)           → void
Reseau.surMessage(type, fonction)        → void
Securite.scellerBulletin(choix, fiche)   → Promise<Bulletin>
Stockage.lireBulletins(idElection)       → Promise<Bulletin[]>
```
### Comptage, reçus et clé organisateur (Adriana)

```
Comptage.depouiller(fiche, listeDeVotes, inscrits)        → Résultat
new Comptage(fiche, inscrits) · .ajouter(votes) → "valide" | "blanc" | "nul" · .resultat() → Résultat
VerificationRecu.etat(idElection, close)                  → Promise<{ etat, recu }>
new VerificationRecu(idElection, { surChangement, estClose, intervalle }) · .demarrer() · .arreter()
VerificationRecu.codeDansRegistre(code, empreintes)       → boolean
CleOrganisateur.creerSecret()                             → string (32 caractères)
CleOrganisateur.lienCarte(idElection, secret)             → "#v=1&org=<id>&k=<secret>"
CleOrganisateur.lireLien(adresse = location.hash)         → { id, secret } | null
CleOrganisateur.exporter(idElection, cles, secret, cachet) → Promise<{ nom, texte }>
CleOrganisateur.telecharger(fichier)                      → void
CleOrganisateur.importer(texte, lien, fiche)              → Promise<{ signature, scellement }>
CleOrganisateur.ranger(idElection, cles)                  → Promise<void>
CleOrganisateur.estOrganisateur(fiche)                    → Promise<boolean>
CleOrganisateur.effacerApresProcesVerbal(idElection)      → Promise<boolean>
```

- `listeDeVotes` = ce que renvoie `Securite.ouvrirBulletins` (null = bulletin nul).
- Résultat = `{ inscrits, votants, abstentions, participation, blancs, nuls, exprimes, pctBlancs, options: [{ index, nom, voix, pctVotants, pctExprimes }], tete, egalite, gagnant }` ; pourcentages à une décimale.
- `etat` du reçu : `sans-recu`, `en-attente`, `compte`, `absent` (élection close sans le bulletin).
- Le secret de la carte organisateur se crée avec `CleOrganisateur.creerSecret()`. Fichier `evote-<id>.cle` = `{ v: 1, type: "evote-cle", election, sel, iv, chiffre }` (AES-GCM, clé tirée du secret par HKDF).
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

À écrire au sprint 2 : bouton à maintenir, fenêtre de confirmation, bandeau réseau. Leurs classes seront ajoutées ici.

### Navigation (`js/interface/navigation.js`)

`Navigation.url(page)` · `Navigation.aller(page, { garderAncre, remplacer })` · `Navigation.theme()` · `Navigation.changerTheme("light" | "dark")` · `Navigation.basculerTheme()` · `Navigation.langue()` · `Navigation.changerLangue("fr" | "en")` · `Navigation.ancreContientCarte()` · `Navigation.routeInitiale()`
