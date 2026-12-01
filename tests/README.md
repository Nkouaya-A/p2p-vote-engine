# tests/

Tout ce qui sert à tester l'application. **Tout le monde** y contribue : chacun teste ce qu'il livre.

| Élément | Contenu | Responsable |
|---|---|---|
| `donnees/electeurs-10.csv`, `-50.csv`, `-200.csv` | Listes d'électeurs fictives pour l'assistant de l'organisateur | (fournies) |
| `telephones.md` | Téléphones et navigateurs disponibles dans le groupe | Tous |
| `liste-des-tests.md` | Un test par besoin (BF01 à BF38) : action, résultat attendu, résultat obtenu | Chaque membre pour ses besoins |
| `scenarios-fraude.md` | Double vote, faux QR code, carte d'une autre élection, carte annulée, vote après clôture, page rafraîchie, coupure du Wi-Fi | Backend |

## Le test croisé

À chaque démo d'équipe, chaque membre du frontend essaie de « casser » le travail d'un membre du backend, et inversement.
Chaque problème trouvé devient une **Issue** (modèle « Bug »), attribuée à la bonne personne.
