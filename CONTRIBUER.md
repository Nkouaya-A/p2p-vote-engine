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
git clone https://github.com/Nkouaya-A/p2p-vote-engine.git
cd p2p-vote-engine
code .
```

## 3. Chacun sa branche

Chaque membre travaille **uniquement sur sa propre branche**. Ainsi, en cas de problème, on sait tout de suite d'où il vient.

| Membre | Sa branche | Son relecteur |
|---|---|---|
| Titi | `titi` | Arnold |
| Arnold | `arnold` | Adriana |
| Adriana | `adriana` | Titi |
| Bryan | `bryan` | Erna |
| Erna | `erna` | Hélène |
| Hélène | `helene` | Bryan |

**Les trois règles :**
1. On ne travaille **jamais** sur `main`, ni sur la branche d'un autre membre.
2. **Chaque matin**, on récupère le travail des autres dans sa branche (étape b).
3. **Dès qu'une tâche est finie**, on l'envoie dans `main` par une Pull Request (étape d). On n'attend pas d'avoir fini tout le sprint.

### a) La première fois : se placer sur sa branche

```bash
git fetch
git checkout titi        # remplacer titi par son prénom
```

### b) Chaque jour, avant de commencer : se mettre à jour

```bash
git checkout titi
git pull                 # récupère sa propre branche (si on a travaillé depuis un autre ordinateur)
git fetch
git merge origin/main    # ajoute le travail des autres, déjà validé
```

S'il y a un conflit, voir la partie 4.

### c) Travailler et enregistrer souvent

Avant de commencer une tâche, la déplacer dans **En cours** dans l'onglet **Projects**, et noter son numéro (par exemple #12).

```bash
git add .
git commit -m "reseau : diffuse les bulletins aux voisins (#12)"
git push                 # la toute première fois : git push -u origin titi
```

Message de commit : `domaine : ce que ça fait (#numéro de la tâche)`, au présent, en français.

| Membre | Domaine dans les messages |
|---|---|
| Titi | `reseau` |
| Arnold | `securite` |
| Adriana | `stockage` |
| Bryan | `resultats` |
| Erna | `electeur` |
| Hélène | `organisateur` |

### d) Une tâche est finie : l'envoyer dans main

1. Faire d'abord l'étape b, pour être à jour, puis `git push`.
2. Sur GitHub : **Pull requests → New pull request**, base : `main`, compare : `titi`.
3. Remplir le modèle (il s'affiche tout seul). Écrire `Ferme #12` pour que la tâche se ferme automatiquement.
4. Choisir son relecteur (tableau ci-dessus) et déplacer la tâche dans **À relire**.
5. Le relecteur teste, commente ou approuve.
6. Une fois approuvée : **Create a merge commit** (et non « Squash and merge »). **Ne pas supprimer la branche** : on continue à travailler dessus.

### e) Retrouver l'origine d'un problème

- Sur GitHub, ouvrir le fichier, puis **Blame** : chaque ligne indique qui l'a écrite et dans quelle Pull Request.
- Dans le terminal : `git log --first-parent main --oneline` liste toutes les Pull Requests fusionnées, avec le nom de la branche d'origine.
- Pour annuler une Pull Request fautive : sur GitHub, ouvrir la Pull Request, puis **Revert**.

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

- Jamais de travail sur `main` ni sur la branche d'un autre ; jamais de `git push --force`.
- Chacun modifie **ses** fichiers.
- Aucune bibliothèque en dehors de la liste autorisée.
- Aucun mot de passe, clé ou donnée personnelle dans le dépôt.
- Bloqué plus de 24 heures ? On le dit dans le groupe.
