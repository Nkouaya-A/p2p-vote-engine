# Liste des tests

Un test par besoin fonctionnel (BF01 à BF38). Chaque membre écrit les tests de ce qu'il livre.

- **Action** : ce qu'on fait, sur un vrai téléphone ou un vrai navigateur.
- **Résultat attendu** : ce qui doit se passer.
- **Résultat obtenu** : rempli pendant les démos d'équipe (✓, ou ✗ avec le numéro de l'Issue ouverte).

Les tests automatiques de chaque module sont dans `tests/*.html` : ouvrir la page, le titre de l'onglet indique ✓ ou ✗.

« ✓ PC auto » : vérifié le 25/12 par un parcours automatique dans Chromium (4 appareils simulés, PeerJS simulé). Il ne remplace pas l'essai sur de vrais téléphones.

---

## Adriana · Stockage et algorithmes

Tests automatiques : `stockage.html`, `empreinte.html`, `qrcode.html`, `reprise.html`, `registre.html`, `comptage.html`, `verification.html`, `cle-organisateur.html`, `chaine-complete.html`.

| BF | Action | Résultat attendu | Résultat obtenu |
|---|---|---|---|
| BF05 | Imprimer la planche de cartes et scanner 5 cartes avec 5 téléphones différents | Chaque téléphone ouvre le site sur la bonne élection | |
| BF07 | Sur « Votre élection est créée », cliquer « Télécharger le fichier de clé » | Le fichier `evote-<id>.cle` s'ouvre dans un éditeur sans montrer aucune clé lisible | ✓ PC auto |
| BF08 | Sur un 2e appareil : scanner la carte organisateur, puis choisir le fichier de clé | « Reprendre la main » s'ouvre, l'adresse ne garde pas le secret ; l'appareil est reconnu et le tableau de bord s'ouvre | ✓ PC auto |
| BF08 | Même essai avec un autre fichier, ou une autre carte | « Ce fichier n'est pas un fichier de clé E-vote. » ou « La carte organisateur n'ouvre pas ce fichier. » | ✓ PC auto (autre fichier) |
| BF08 | Rouvrir `index.html` sur l'appareil de l'organisateur | Le tableau de bord (ou les résultats) s'ouvre sans rien demander | ✓ PC auto |
| BF18 | Voter, puis noter le code du reçu | Un code de 16 caractères (XXXX-XXXX-XXXX-XXXX) s'affiche | |
| BF19 | Voter avec le Wi-Fi coupé, puis le rallumer | L'écran passe seul de « en attente » à « ✓ Votre vote a été compté » | |
| BF24 | Rafraîchir la page à chaque étape (carte scannée, vote envoyé, scrutin clos) | On revient sur le même écran, rien n'est perdu | |
| BF24 | Exporter le procès-verbal (JSON ou impression) | Message « les clés de l'élection et les tampons ont été effacés » ; les résultats restent consultables | ✓ PC auto |
| BF29 | Dépouiller une élection d'essai (votes connus à l'avance) | Totaux, pourcentages, blancs, nuls, abstentions et gagnant exacts | ✓ (`chaine-complete.html`) |
| BF29 | Clôturer : chaque appareil ouvert sur En direct ou Résultats dépouille seul | Le résultat apparaît en quelques secondes, le même partout ; un bulletin arrivé en retard est recompté | ✓ PC auto, ✓ `reseau-node` |
---

## Titi · Réseau de témoins

Test automatique, hors navigateur : `node tests/reseau-node/scenario.js`. Essai réel : `tests.html`.

« ✓ PC » : vérifié le 20/12 sur un seul ordinateur, avec le vrai PeerJS. Le résultat sur téléphones reste à remplir.

| Besoin | Action | Résultat attendu | Résultat obtenu |
|---|---|---|---|
| BF20 | L'organisateur héberge, 5 téléphones ouvrent leur lien | Chacun est relié à des témoins | |
| BF25 | Ouvrir le lien d'un électeur | La fiche arrive et est vérifiée | ✓ PC |
| BF21 | Un électeur vote | Le bulletin arrive partout, même empreinte de registre | ✓ PC |
| BF38 | Couper le réseau, voter, rejoindre à nouveau | Le vote attend puis part tout seul | ✓ PC (bouton « Couper ») |
| BF38 | Même essai en mode avion sur un téléphone | Le vote part au retour du réseau | |
| BF28 | L'organisateur clôture | Tous les appareils affichent « close » | ✓ PC |
| BF25 | Ouvrir un lien après la clôture | L'arrivant reçoit fiche, bulletins et clôture | ✓ PC |
| BF26 | Comparer les empreintes après la clôture | Elles sont identiques partout | ✓ PC |
| BF10, BF27 | Regarder le nombre de témoins et de bulletins | Les chiffres suivent les arrivées et les votes | |
| BF35, BF36 | Rattacher une élection, annuler une carte | Les électeurs le reçoivent ; la carte annulée est refusée | |
| BF09 | Appairer un second appareil de l'organisateur | Même symbole sur les deux écrans, puis transfert | ✓ `reseau-node`, ✓ PC auto |
| BF09 | L'hôte change d'appareil pendant le vote | Les électeurs se relient seuls au nouvel hôte (nouvel essai toutes les 5 s) et reçoivent la clôture | ✓ PC auto |
| BF33 | Rejoindre en spectateur | Il voit le registre et ne peut pas voter | |

---

## Erna · Parcours électeur

Tests automatiques : `electeur.html` (et `verification.html` pour le reçu). Les écrans se testent aussi avec `?langue=en` et en thème sombre.

| BF | Action | Résultat attendu | Résultat obtenu |
|---|---|---|---|
| BF13 | Scanner une carte avec l'appareil photo | L'écran de vérification s'ouvre ; la barre d'adresse ne montre plus les informations de la carte | |
| BF13 | Ouvrir E-vote sans carte, saisir le code de secours (8 caractères) | La carte est reconnue et on arrive sur la vérification | |
| BF13 | Saisir un code faux | Écran « Code non reconnu » avec un lien pour réessayer | |
| BF14 | Scanner une carte valide | Les trois étapes de la vérification se déroulent, puis le bulletin s'affiche | |
| BF14 | Scanner une carte dont le lien est coupé ou modifié | Écran « Carte illisible », aucun bulletin | |
| BF15 | Ouvrir le bulletin pour chaque type de scrutin de l'élection d'essai | Le bulletin correspond au type (choix unique, multiple, classement, etc.) et refuse une sélection invalide | |
| BF16 | Maintenir le bouton de vote, puis le relâcher trop tôt | Le vote ne part que si le bouton est maintenu jusqu'au bout | |
| BF16 | Ouvrir la fenêtre de confirmation, puis annuler | On revient au bulletin, rien n'est envoyé | |
| BF16 | Voter, puis regarder le sceau et les détails du reçu | Le sceau s'affiche ; le code du reçu (XXXX-XXXX-XXXX-XXXX) est lisible et copiable | |
| BF16 | Couper le Wi-Fi pendant l'écran | Le bandeau réseau apparaît, discret ; il disparaît au retour du réseau | |
| BF38 | Scanner une carte déjà utilisée | « Cette carte a déjà été utilisée », lien vers le suivi | |
| BF38 | Scanner une carte avant l'ouverture du vote | « Le vote n'est pas encore ouvert », bouton « Réessayer » | |
| BF38 | Scanner une carte après la clôture | « Le vote est terminé », lien vers le dépouillement | |
| BF38 | Scanner une carte annulée | « Cette carte a été annulée », renvoi vers l'organisateur | |
| BF38 | Ouvrir un lien sans joindre aucun appareil de l'élection | « Connexion interrompue » avec bouton pour réessayer | |
| BF38 | Voter en mode avion | « Vote en attente d'envoi » ; le vote part seul au retour du réseau | |
| BF37 | Scanner une carte rattachée à deux élections | « Mes élections » liste les deux, chacune avec son état | |
| BF37, BF19 | Voter dans l'une des deux | Elle affiche « ✓ Voté » ; l'autre reste votable | |
| BF19 | Depuis « Mes élections » ou la confirmation, ouvrir En direct | La page En direct s'ouvre sur la bonne élection | |
| — | Passer en anglais (`?langue=en`), puis en thème sombre | Tous les textes sont traduits, rien n'est illisible | |
| — | Rafraîchir la page à chaque écran du parcours | On revient au même écran, rien n'est perdu | |
| — | Parcours complet : scan, vérification, vote, reçu, chrono | Moins de 30 secondes, sans jamais être perdu | |
| — | Refaire le parcours sur chaque téléphone listé dans `telephones.md` | Affichage correct (pas de texte coupé, boutons atteignables au pouce) | |

---

## Arnold · Sécurité, cartes et fiche

Tests automatiques : `securite.html` (sécurité et cartes), `chaine-complete.html`.

| BF | Action | Résultat attendu | Résultat obtenu |
|---|---|---|---|
| BF03 | Créer une élection | Identifiant de 10 caractères, deux paires de clés | ✓ (`securite.html`) |
| BF05 | Imprimer la planche, scanner une carte | Le lien ouvre la bonne élection ; les 3 tampons sont lus | |
| BF06 | Modifier un caractère de la fiche reçue | La fiche est refusée (« carte illisible ») | ✓ (`securite.html`) |
| BF17 | Voter | Le bulletin est scellé (RSA-OAEP) et tamponné (ECDSA) | ✓ (`securite.html`) |
| BF22 | Envoyer un bulletin modifié, d'une carte annulée, en double ou après la clôture | Refusé, avec la bonne raison | ✓ (`securite.html`, `registre.html`) |
| BF23 | Deux bulletins de la même carte en même temps | Tous les appareils gardent le même | ✓ (`registre.html`, `reseau-node`) |
| BF28 | Clôturer | L'ordre de clôture est signé ; un ordre signé par un autre est ignoré | ✓ (`securite.html`, `reseau-node`) |
| BF35, BF36 | Rattacher une élection ; annuler une carte perdue | Le code de rattachement marche ; la carte annulée est refusée partout | ✓ (`securite.html`, `reseau-node`) |

---

## Hélène · Parcours organisateur

Écrans : `organisateur-assistant`, `organisateur-carte-organisateur`, `organisateur-cartes`, `organisateur-tableau-de-bord`, `organisateur-gerer-cartes`, `organisateur-appairage`, `organisateur-reprendre`. Démo du tableau de bord : `?demo=1`.

| BF | Action | Résultat attendu | Résultat obtenu |
|---|---|---|---|
| BF01, BF02 | Créer une élection de chaque type (unique, plusieurs, pondéré) avec l'assistant | L'aperçu suit la saisie ; la fiche a le bon type et la bonne règle | |
| BF04 | Importer une liste d'électeurs (CSV avec doublons) | Le nombre d'électeurs est juste, les doublons sont signalés | |
| BF05 | Imprimer les cartes de vote | Planches A4 à découper, 8 cartes par page, réserve à la fin | |
| BF07 | Télécharger la carte organisateur et le fichier de clé | PDF de la carte ; fichier `evote-<id>.cle` | ✓ PC auto (fichier) |
| BF09 | Tableau de bord → « Piloter depuis un autre appareil » | Un code de 6 caractères et son QR, valables 2 minutes ; scanné, le même symbole s'affiche sur les deux écrans | ✓ PC auto |
| BF10 | Ouvrir le vote, voter avec un téléphone | La participation et le graphique suivent les votes | ✓ PC auto |
| BF12 | Maintenir « Clôturer », puis confirmer | Le vote est clos partout ; le bouton mène au dépouillement | ✓ PC auto |
| BF35 | Gérer les cartes → partager le code de rattachement | L'autre organisateur rattache son élection | |
| BF36 | Gérer les cartes → annuler une carte perdue | La carte est refusée partout | |

---

## Bryan · En direct, projection, résultats et procès-verbal

Tests automatiques : `resultats.html`. Démo de chaque écran : `?demo=avant`, `ouvert`, `depouillement`, `resultats`, `film`.

| BF | Action | Résultat attendu | Résultat obtenu |
|---|---|---|---|
| BF19 | Après le vote, rester sur En direct | Participation, témoins et « ✓ Votre vote a été compté » | ✓ PC auto |
| BF30 | Clôturer pendant qu'un électeur est sur En direct | Le dépouillement s'anime bulletin par bulletin, puis le gagnant s'affiche | ✓ PC auto |
| BF30 | Ouvrir Résultats (organisateur) | Graphique Chart.js, détail par candidat, égalité signalée | |
| BF31 | Exporter le procès-verbal en JSON, puis l'imprimer en PDF | Chiffres identiques à l'écran ; annexe des empreintes | ✓ PC auto (JSON) |
| BF32 | Lancer la projection sur un grand écran | QR pour suivre, compte à rebours, puis dépouillement et résultat | |
| BF34 | Ajouter `?langue=en` | Tous les textes sont en anglais | |
