# css/

| Fichier à créer | Contenu | Responsable | Pour le |
|---|---|---|---|
| `charte.css` ✅ | Variables de la charte « Soleil » (couleurs, polices, arrondis), thème clair et thème sombre, boutons et composants communs | Bryan | 03/12 |
| `electeur.css` | Styles propres aux écrans de l'électeur, si Bootstrap et la charte ne suffisent pas | Erna | au besoin |
| `organisateur.css` | Styles propres aux écrans de l'organisateur | Hélène | au besoin |

## Règles

- **Aucun code couleur en dur** en dehors de `charte.css` : toujours les variables (`var(--ev-ocean)`, etc.).
- Mandarine `#F26B2A` : bouton Voter uniquement. Soleil `#FFBE0B` : sceau uniquement, jamais en fond. Brique `#C9503F` : vraies erreurs uniquement.
- Polices : Bricolage Grotesque SemiBold pour les titres, Manrope pour le texte.
- Référence : maquettes Figma, pages **1 · Charte** et **2 · Composants**.

**Voir toutes les classes en action :** ouvrir `pages/charte.html` avec Live Server.
