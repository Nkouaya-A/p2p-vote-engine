# Relecture du travail d'Adriana (stockage et algorithmes)

Relecteur : Titi · 20/12/2026 · code relu : branche `titi` (tous les commits de `origin/adriana` y sont).

Fichiers relus : `stockage.js`, `registre.js`, `empreinte.js`, `comptage.js`, `verification.js`, `reprise.js`, `cle-organisateur.js`, `qrcode.js`.

## Avis

Bon travail, clair et bien commenté. Ses pages de test passent toutes (118 vérifications sur 118, dans le navigateur intégré, sur PC). SHA-256 donne le même résultat que celui de Node sur 300 messages, et `Empreinte.canonique` concorde avec `Securite.canonique` sur l'exemple essayé.

**Deux points à corriger avant de dire « terminé »**, tous deux sur le reçu (BF19).

## À corriger

### 1. « Votre vote a été compté » s'affiche hors connexion

- **Essai :** bulletin envoyé sans aucun témoin → `atteint: false`, 1 bulletin en attente dans `envois`, mais `VerificationRecu.etat` répond `compte`.
- **Cause :** le réseau range le bulletin dans le registre local avant de l'envoyer, et `Recu.estCompte` ne regarde que ce registre.
- **Responsabilité partagée** avec `reseau.js` (Titi).
- **Proposition :** dans `VerificationRecu.etat`, répondre `en-attente` tant que l'empreinte est dans `envois`. Côté réseau, ranger le bulletin dans `envois` **avant** l'envoi (l'`ACCUSE` le retire déjà), pour couvrir aussi les 5 secondes d'attente.

### 2. L'état « absent » est définitif

- **Essai :** élection close, bulletin pas encore là → `absent`, et le suivi s'arrête. Le bulletin arrive ensuite (rattrapage) : l'écran reste sur `absent` alors que l'état réel est `compte`.
- **Pourquoi c'est probable :** les registres continuent de se compléter pendant environ 30 secondes après la clôture.
- **Proposition :** dans `verifier()`, ne s'arrêter que sur `compte`.

**Suite (21/12, branche `erna`) :** les points 1 et 2 sont corrigés (`empreinte.js`, `verification.js`, `reseau.js`, `test-verification.js`). Le point 1 est traité dans `Recu.estCompte`, ce qui couvre aussi la page En direct. Pages de test concernées et banc réseau (34 sur 34) au vert sur PC. Les points 3 à 6 restent ouverts.

## Mineur

3. **`Registre.departager` en parallèle** : deux appels simultanés avec le même tampon gardent **2 bulletins** (vérifié). Cas rare (le réseau traite les messages un par un ; seul l'envoi de son propre bulletin passe à côté). La suppression puis l'écriture se font aussi en deux transactions.
4. **`Comptage`** : si `regle.max` ou `regle.points` manque, tous les bulletins sont comptés nuls sans erreur. Le constructeur pourrait le refuser.
5. **`CleOrganisateur.estOrganisateur`** : écrire `return await Securite.verifier(…)`, sinon une erreur échappe au `try`.
6. **`CleOrganisateur.importer`** : la clé de scellement n'est pas comparée à `fiche.scellement`.

## À décider ensemble

- **Appairage (BF09)** : après `ranger`, la clé de signature n'est plus exportable. On ne peut donc ni refaire le fichier `.cle` ni envoyer cette clé par `Reseau.ouvrirAppairage`. Que transmet-on ? (Adriana, Hélène, Titi)
- **`Reprise.garder` (Erna, Bryan)** : pour un électeur, une élection close ou dépouillée renvoie toujours vers `en-direct`. Si la page `resultats` appelle `garder`, l'électeur en sera renvoyé.
- **Noms de pages** : les écrans n'existent pas encore ; ils devront porter les noms attendus par `Reprise` (`organisateur-assistant`, `organisateur-tableau-de-bord`, `electeur-bulletin`, `electeur-mes-elections`, `en-direct`, `resultats`, `projection`).
- **Contrat 5** : la ligne `elections` a deux champs ajoutés par le réseau, `ordreCloture` et `rattachements`.

## Non vérifié

- Aucun essai sur téléphone.
- Le QR code d'une carte est dense : lien d'environ 650 caractères, version 20 (97 × 97 modules). Il reste à l'imprimer et à le scanner.

## Suite (25/12, branche `adriana`)

Les points 3 à 6 sont corrigés, avec un test pour chacun :

3. `Registre.departager` : les appels passent un par un (file d'attente), et le remplacement se fait en une seule transaction (`Stockage.remplacer`). Deux départages lancés en même temps ne gardent qu'un bulletin (`registre.html`).
4. `Comptage` : un vote à plusieurs choix sans `regle.max`, ou pondéré sans `regle.points`, est refusé dès le constructeur (`comptage.html`).
5. `CleOrganisateur.estOrganisateur` : `return await Securite.verifier(…)`.
6. `CleOrganisateur.importer` : la clé de scellement est comparée à `fiche.scellement` (même module RSA), en plus du cachet (`cle-organisateur.html`).

Décisions :

- **Appairage (BF09)** : le fichier `.cle` est fait **à la création** (`FabriqueElection.creer`), tant que la clé de signature est encore exportable, et rangé dans `cles.fichierCle`. L'appairage transmet ce fichier chiffré, la fiche et le lien de la carte organisateur, seulement après confirmation du symbole des deux côtés. La fiche est aussi rangée dans le fichier : la reprise par import marche même si aucun témoin n'est en ligne.
- **`Reprise.garder`** : non appelé par la page `resultats` ; `index.html` utilise `Reprise.reprendre()` (via `Navigation.routeInitiale`) quand on ouvre le site sans venir d'une de ses pages.
- **Contrat 5** : les champs ajoutés (`ordreCloture`, `rattachements`, `votesOuverts`, `resultat`, `depouilleLe`, `fichierCle`) sont écrits dans `docs/contrats.md`.
