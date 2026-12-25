# js/interface/

La logique des écrans (**frontend**) : elle relie les pages HTML aux modules du backend.

| Fichier à créer | Écrans | Responsable | Besoins |
|---|---|---|---|
| `navigation.js` | Passage d'un écran à l'autre, thème clair et sombre, langue | Bryan | BF34 |
| `en-direct.js` | Page En direct : compte à rebours, dépouillement animé, résultat | Bryan | BF19, BF30 |
| `resultats.js` | Graphiques Chart.js | Bryan | BF30 |
| `projection.js` | Vue grand écran de la salle | Bryan | BF32, BF33 |
| `proces-verbal.js` | Exports JSON, HTML et PDF | Bryan | BF31 |
| `composants.js` | Bouton à maintenir, fenêtres de confirmation, alertes, bandeau réseau | Erna | BF16 |
| `electeur.js` | Vérification, Mes élections, bulletin, confirmation, sceau, code de secours, cas particuliers | Erna | BF13 à BF16, BF37, BF38 |
| `organisateur.js` | Assistant, tableau de bord, gestion des cartes, carte organisateur, appairage, clôture | Hélène | BF01, BF02, BF04, BF07, BF09, BF10, BF12, BF35, BF36 |
| `appairage.js` | Piloter depuis un autre appareil (code temporaire, QR, symbole) | Hélène | BF09 |
| `reprendre.js` | Reprendre la main : carte organisateur + fichier de clé | Hélène | BF07, BF08 |
| `entree.js` | Point d'entrée de `index.html` (choix du premier écran) | Bryan | BF08, BF24 |
| `charte-demo.js` | Page de démonstration de la charte (`pages/charte.html`) | Bryan | — |

`composants.js` est utilisé par tout le frontend : Erna le livre en premier (sprint 2) et prévient Bryan et Hélène de chaque changement.
