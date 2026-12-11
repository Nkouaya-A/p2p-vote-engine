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