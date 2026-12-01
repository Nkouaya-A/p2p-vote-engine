# Guide de contribution

Ce guide explique, pas à pas, comment travailler sur le dépôt sans gêner les autres. Il est écrit pour tout le monde, y compris ceux qui n'ont jamais utilisé Git.

## 1. Installer les outils (une seule fois)

1. **Git** : https://git-scm.com/downloads (options par défaut).
2. **VS Code** : https://code.visualstudio.com
3. Ouvrir le dossier du projet dans VS Code et **accepter les extensions recommandées** (Live Server, Prettier, EditorConfig). Elles mettent tout le monde sur les mêmes réglages de mise en forme, ce qui évite les faux conflits.
4. Se présenter à Git (dans le terminal de VS Code : *Terminal → Nouveau terminal*) :

```bash
git config --global user.name "Prénom Nom"
git config --global user.email "adresse-du-compte-github@exemple.com"
git config --global pull.rebase false
```

## 2. Récupérer le projet (une seule fois)

```bash
git clone https://github.com/<compte>/<depot>.git
cd <depot>
code .
```

## 3. Le cycle de travail d'une tâche

### a) Prendre la tâche
Dans l'onglet **Projects**, ouvrir sa tâche et la déplacer dans **En cours**. Noter son numéro (par exemple #12).

### b) Créer sa branche
Toujours partir d'un `main` à jour :

```bash
git checkout main
git pull
git checkout -b reseau/12-diffusion-bulletins
```

Nom de la branche : `domaine/numéro-description`.

| Membre | Préfixe | Exemple |
|---|---|---|
| Titi | `reseau/` | `reseau/8-connexion-voisins` |
| Arnold | `securite/` | `securite/15-cinq-controles` |
| Adriana | `stockage/` | `stockage/5-tables-indexeddb` |
| Bryan | `resultats/` | `resultats/30-depouillement-anime` |
| Erna | `electeur/` | `electeur/14-ecran-verification` |
| Hélène | `organisateur/` | `organisateur/1-assistant` |

### c) Travailler et enregistrer souvent

```bash
git add .
git commit -m "reseau : diffuse les bulletins aux voisins (#12)"
git push -u origin reseau/12-diffusion-bulletins   # la première fois
git push                                           # ensuite
```

Message de commit : `domaine : ce que ça fait (#numéro)`, au présent, en français.

### d) Rester à jour pendant la tâche
Si la tâche dure plusieurs jours, récupérer le travail des autres au moins une fois par jour :

```bash
git checkout main && git pull
git checkout reseau/12-diffusion-bulletins
git merge main
```

### e) Proposer son travail (Pull Request)
1. Sur GitHub : **Compare & pull request**.
2. Remplir le modèle (il s'affiche tout seul). Écrire `Ferme #12` pour que la tâche se ferme automatiquement à la fusion.
3. Choisir le relecteur dans son pôle :

| Auteur | Relecteur |
|---|---|
| Titi | Arnold |
| Arnold | Adriana |
| Adriana | Titi |
| Bryan | Erna |
| Erna | Hélène |
| Hélène | Bryan |

4. Déplacer la tâche dans **À relire**.
5. Le relecteur teste, commente ou approuve. Une fois approuvée : **Squash and merge**, puis supprimer la branche.

## 4. Si Git affiche un conflit

Un conflit arrive quand deux personnes ont modifié le même passage. Comme chacun travaille dans ses fichiers, c'est rare.

1. Ne rien supprimer au hasard.
2. Dans VS Code, ouvrir le fichier signalé et choisir la bonne version avec les boutons proposés (*Accept Current*, *Accept Incoming*, *Accept Both*).
3. `git add .` puis `git commit`.
4. En cas de doute, demander au propriétaire du fichier.

## 5. Signaler un problème

Onglet **Issues → New issue → Bug**. Le modèle demande : ce que tu as fait, ce que tu attendais, ce qui s'est passé, le téléphone et le navigateur.

## 6. Une tâche est « Terminée » seulement si

1. elle marche sur deux vrais téléphones ;
2. un membre de son pôle a relu le code ;
3. elle a passé le test croisé de la démo d'équipe.

## 7. Les règles d'or

- Jamais de travail directement sur `main` ; jamais de `git push --force`.
- Chacun modifie **ses** fichiers.
- Aucune bibliothèque en dehors de la liste autorisée.
- Aucun mot de passe, clé ou donnée personnelle dans le dépôt.
- Bloqué plus de 24 heures ? On le dit dans le groupe.
