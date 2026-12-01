# js/

Les modules du **backend**. Chaque module ne fait qu'une chose et expose ses fonctions aux autres.
Les écrans (frontend) sont dans `js/interface/`.

| Fichier à créer | Contenu | Responsable | Besoins |
|---|---|---|---|
| `reseau.js` | Réseau maillé PeerJS : connexion (5 à 8 voisins), diffusion, rattrapage, envoi différé, comparaison des registres, participation | Titi | BF09, BF10, BF20, BF21, BF25 à BF28, BF33, BF35, BF36, BF38 |
| `securite.js` | Clés, fiche signée, scellement, tampons, 5 contrôles, départage, ordre de clôture, ouverture des bulletins | Arnold | BF03, BF06, BF14, BF17, BF22, BF23, BF28 |
| `cartes.js` | Cartes de vote (3 tampons, code de secours, réserve), lien de la carte, rattachement, annulation signée | Arnold | BF05, BF13, BF35, BF36 |
| `stockage.js` | Base IndexedDB : tables, lecture, écriture, clés non exportables, reprise après rafraîchissement | Adriana | BF24 |
| `qrcode.js` | Générateur de QR codes écrit par l'équipe | Adriana | BF05 |
| `empreinte.js` | Algorithme d'empreinte et reçu de l'électeur | Adriana | BF18, BF19 |
| `comptage.js` | Comptage des voix, carte organisateur (fichier de clé), reconnaissance de l'organisateur | Adriana | BF07, BF08, BF29 |

## Règles

- Chaque fichier commence par un commentaire qui **liste ses fonctions publiques** : nom, ce qu'elle reçoit, ce qu'elle renvoie.
- Les modules ne s'échangent que les formats décrits dans `docs/contrats.md`.
- Toute fonction qui attend un résultat (réseau, chiffrement, IndexedDB) est `async` et renvoie une promesse.
