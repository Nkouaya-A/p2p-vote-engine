# E-vote · P2P-VoteEngine

Application de vote électronique **décentralisée**, **sécurisée** et **en temps réel**, ouverte dans le navigateur du téléphone.
Projet de l'EC ISI3195 « Technologies et Programmation Web 1 » · Saint Jean Ingénieur · 2026-2027 · Enseignant : M. Arthur PESSA.

> **Échéance : application terminée au plus tard le 1er janvier 2027.**

## Par où commencer (à faire le premier jour)

1. Accepter l'invitation au dépôt (e-mail ou notifications GitHub).
2. Suivre **[CONTRIBUER.md](CONTRIBUER.md)** : installer les outils, cloner, envoyer son travail.
3. Lire **[docs/repartition-du-travail.pdf](docs/repartition-du-travail.pdf)** : ta feuille de route et tes dates.
4. Lire **[docs/cahier-des-charges.pdf](docs/cahier-des-charges.pdf)** : ce que l'application doit faire (besoins BF01 à BF38).
5. Ouvrir le dossier qui te concerne : son README liste les fichiers à créer.
6. **Backend** : lire et compléter **[docs/contrats.md](docs/contrats.md)** avant d'écrire du code.

Maquettes Figma (lecture seule) : https://www.figma.com/design/w3AaFZwTikepbgymPSq0Eg
Les tâches de chacun : onglet **Projects** du dépôt.

## Équipe

| Pôle | Membre | Domaine |
|---|---|---|
| Backend | **Titi** | Réseau de témoins (PeerJS) |
| Backend | **Arnold** | Sécurité et cartes (Web Crypto) |
| Backend | **Adriana** | Stockage (IndexedDB) et algorithmes (QR code, empreinte, comptage) |
| Frontend | **Bryan** | Socle et charte, page En direct, résultats, projection |
| Frontend | **Erna** | Parcours électeur |
| Frontend | **Hélène** | Parcours organisateur et documents à imprimer |

## Organisation du dépôt

```
e-vote/
├── index.html            Point d'entrée de l'application ............ Bryan
├── css/                  charte.css (Bryan) · electeur.css (Erna) · organisateur.css (Hélène)
├── js/                   Modules backend ............................ Titi · Arnold · Adriana
│   ├── reseau.js            Titi
│   ├── securite.js          Arnold
│   ├── cartes.js            Arnold
│   ├── stockage.js          Adriana
│   ├── qrcode.js            Adriana
│   ├── empreinte.js         Adriana
│   ├── comptage.js          Adriana
│   └── interface/        Logique des écrans ......................... Bryan · Erna · Hélène
├── pages/                Pages HTML reprises des maquettes .......... Bryan · Erna · Hélène
├── imprimables/          Cartes de vote, carte organisateur, procès-verbal ... Hélène
├── assets/               Logo et icônes (exportés de Figma)
├── tests/                Données de test et tests manuels ............ Tous
├── docs/                 Contrats, cahier des charges, répartition du travail
└── .github/              Modèles de tâches, de bugs et de Pull Request
```

Chaque dossier contient un README avec la liste des fichiers à créer, leur responsable et leur date.
**Règle d'or : chacun ne modifie que ses fichiers.** Pour toucher au fichier d'un autre, on le prévient d'abord.

## Outils autorisés (liste fermée imposée par l'enseignant)

| Outil | Rôle | Chargement |
|---|---|---|
| Bootstrap 5.3 | Mise en page, composants, thèmes | CDN jsDelivr |
| PeerJS | Connexion directe entre les téléphones | CDN unpkg |
| Chart.js | Graphiques des résultats | CDN jsDelivr |
| pdf.js | PDF du procès-verbal | CDN jsDelivr |
| IndexedDB | Stockage sur l'appareil (validé par l'enseignant) | Natif |

Fonctions natives du navigateur : Web Crypto, Web Animations, appareil photo.
**Aucune autre bibliothèque**, ni framework JavaScript, ni bibliothèque de stockage (pas de Dexie).
Le générateur de QR codes, l'algorithme d'empreinte, les fenêtres de confirmation et les animations sont écrits par l'équipe.

## Lancer le projet sur son ordinateur

Le projet est fait de fichiers statiques : il n'y a rien à installer.

1. Ouvrir le dossier dans VS Code. Accepter les extensions recommandées (Live Server, Prettier).
2. Clic droit sur `index.html` → **Open with Live Server**.

Web Crypto et IndexedDB exigent HTTPS ou `localhost` : ne jamais ouvrir les fichiers en double-cliquant dessus.
**Tester sur un téléphone** : utiliser la version en ligne (GitHub Pages), mise à jour automatiquement à chaque fusion dans `main`.

## Planning

| Sprint | Dates | Démo d'équipe |
|---|---|---|
| 0 · Mise en place | 01/12 → 03/12 | jeu 03/12 |
| 1 · Créer et rejoindre | 04/12 → 11/12 | ven 11/12 |
| 2 · Voter | 12/12 → 20/12 | dim 20/12 |
| 3 · Résultats | 21/12 → 28/12 | lun 28/12 |
| 4 · Finition | 29/12 → 31/12 | jeu 31/12 |

**Points d'équipe :** mercredi 20 h (15 min, par message) et dimanche 20 h (30 min, avec démo).
