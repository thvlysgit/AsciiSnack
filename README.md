## Présentation

Application web du snack du BDE ASCII, qui permet de gérer l'inventaire des produits vendus.

Les opérateurs peuvent ajouter, modifier et supprimer des produits et des catégories et suivre le stock disponible. Chaque produit a un prix classique et un prix adhérent. Les achats des clients sont enregistrés avec leurs lignes d'achat.

La page d'accueil met en avant des produits sous forme de carrousel, et les opérateurs peuvent choisir lesquels y apparaissent.

## Stack technique

- Langage : JavaScript (frontend et backend)
- Framework : Express.js
- Frontend : HTML/CSS/JavaScript
- Base de données : SQLite
- Principales librairies :
    - `express` : serveur web et routage
    - `better-sqlite3` : accès à la base SQLite

## Prérequis

Ce qu'il faut installer sur la machine, avec les versions (ex : Node.js 22, Python 3.12, Docker…).

## Lancement

Les commandes exactes, dans l'ordre, à exécuter depuis un clone vierge du dépôt :

```bash
git clone <https://github.com/thvlysgit/AsciiSnack.git>
cd <dossier>
# installation des dépendances
# création de la base de données / migrations / seed
# démarrage
```

URL de l'application une fois lancée : http://localhost:XXXX

## Comptes de test

(Si votre application a une connexion) identifiants à utiliser pour tester.

## Correspondance avec le sujet

Pour chaque exigence (D1 à D4, F1 à F14, N1 à N4), la page, l'URL ou le fichier où on peut la vérifier.
Indiquez aussi quelles sont vos entités A et B, vos relations 1-N, votre relation N-N et ce que contient votre seed.