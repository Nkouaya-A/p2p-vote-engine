# Liste des tests

Un test par besoin fonctionnel (BF01 à BF38). Chaque membre écrit les tests de ce qu'il livre.

- **Action** : ce qu'on fait, sur un vrai téléphone ou un vrai navigateur.
- **Résultat attendu** : ce qui doit se passer.
- **Résultat obtenu** : rempli pendant les démos d'équipe (✓, ou ✗ avec le numéro de l'Issue ouverte).

Les tests automatiques de chaque module sont dans `tests/*.html` : ouvrir la page, le titre de l'onglet indique ✓ ou ✗.

---

## Adriana · Stockage et algorithmes

Tests automatiques : `stockage.html`, `empreinte.html`, `qrcode.html`, `reprise.html`, `registre.html`, `comptage.html`, `verification.html`, `cle-organisateur.html`, `chaine-complete.html`.

| BF | Action | Résultat attendu | Résultat obtenu |
|---|---|---|---|
| BF05 | Imprimer la planche de cartes et scanner 5 cartes avec 5 téléphones différents | Chaque téléphone ouvre le site sur la bonne élection | |
| BF07 | L'organisateur télécharge le fichier `evote-<id>.cle` | Le fichier s'ouvre dans un éditeur sans montrer aucune clé lisible | |
| BF08 | Sur un 2e appareil : charger le fichier de clé, puis scanner la carte organisateur | L'appareil est reconnu comme organisateur ; avec une autre carte : « La carte organisateur n'ouvre pas ce fichier. » | |
| BF18 | Voter, puis noter le code du reçu | Un code de 16 caractères (XXXX-XXXX-XXXX-XXXX) s'affiche | |
| BF19 | Voter avec le Wi-Fi coupé, puis le rallumer | L'écran passe seul de « en attente » à « ✓ Votre vote a été compté » | |
| BF24 | Rafraîchir la page à chaque étape (carte scannée, vote envoyé, scrutin clos) | On revient sur le même écran, rien n'est perdu | |
| BF24 | Exporter le procès-verbal | Les clés et les tampons sont effacés ; les résultats restent consultables | |
| BF29 | Dépouiller une élection d'essai (votes connus à l'avance) | Totaux, pourcentages, blancs, nuls, abstentions et gagnant exacts | |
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
| BF09 | Appairer un second appareil de l'organisateur | Même symbole sur les deux écrans, puis transfert | |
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
