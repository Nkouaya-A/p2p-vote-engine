# Test du réseau hors navigateur (Titi)

Fait tourner le vrai `js/reseau.js` avec les vrais `securite.js`, `empreinte.js`, `cartes.js` et `registre.js`,
mais avec un **faux PeerJS en mémoire** et un faux IndexedDB. Aucun serveur, aucun navigateur.

```
node tests/reseau-node/scenario.js
```

Il vérifie : fiche, maillage, diffusion d'un bulletin, double vote, rattrapage, envoi différé, annulation de carte,
rattachements, spectateur, clôture, arrivée après la clôture, appareil incohérent écarté (ALERTE), appairage.
Durée : environ 40 secondes (la comparaison des registres attend 3 envois d'empreinte, toutes les 5 s).

Ce test ne remplace pas l'essai sur de vrais téléphones (`tests/telephones.md`) : le vrai PeerJS, le Wi-Fi
et les coupures réelles ne sont pas simulés.
