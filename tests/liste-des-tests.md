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
