# Peran Purchasing · 09G.3B à 10

Base attendue 09G.3 avec la bibliothèque de modèles. Aucun nouveau paquet.
Le serveur de développement peut se connecter à la base hébergée. Vérifier la cible avant tout essai. Utiliser une organisation de test vide et les CSV fictifs fournis. Hermin Co. reste en lecture seule.

## Avant la mise en service

Dans Git Bash à la racine du dépôt, après application du patch, lancer ces contrôles.

```bash
yarn check
node --experimental-strip-types --test *.test.mjs tests/import*.test.mjs tests/pareto-import.test.mjs
node ./node_modules/supabase/dist/supabase.js db push --remote --dry-run --skip-vault
```

La seule migration attendue après 09G.3 est 20261222121749_peran_import_journal.sql.
Elle ajoute trois tables avec RLS pour le journal, les liens ERP et les restes à livrer. Elle ne charge aucun fichier.
Faire valider la cible et la liste avant toute application distante. Le nouveau parcours connecté nécessite cette migration.
Après migration, lancer `yarn dev` et ouvrir le bureau de l’organisation avec le compte de test.

## Essai guidé

Dans Imports, déposer un fichier de examples/centre à la fois. Utiliser le site QA, la source SAP:100 et la portée commune pour fournisseurs et articles. Vérifier la ligne 1, le séparateur point-virgule, les décimales à virgule et les dates ISO. Choisir un modèle par type de document. Utiliser TEST1, TEST2, TEST3, TEST5, TEST6 et reprendre TEST3 pour 04 et 07.

La validation du modèle enregistre les titres et les règles. La simulation transmet les champs retenus au serveur et compare les lignes sans écrire de commandes. Vérifier le site à créer, les écarts par devise et les lignes avant de confirmer l’intégration. Revoir les colonnes permet de reprendre le même fichier. Fermer la fenêtre abandonne la revue en cours.

Pour ces essais uniquement, renseigner le 1er mars 2026 à midi pour 01, le 2 mars pour 02 et ainsi de suite. Pour un vrai fichier, employer la date d’extraction réelle.

| Fichier | Résultat dans une organisation vide |
| --- | --- |
| 01 | Deux fournisseurs |
| 02 | Trois articles |
| 03 | Deux commandes, trois postes, un doublon écarté, +1 000 EUR |
| 04 | Poste 20 de 450010 corrigé de 150 à 180 EUR, +30 EUR |
| 05 | Réception de 5 EA, achats inchangés |
| 06 | Solde de 3 EA sur le poste 10, achats inchangés |
| 07 | Deux montants incompatibles pour le même poste, lot bloqué |

Dans Dépenses, sélectionner Mon organisation, Pareto ABC puis Articles. Vérifier 1 030 EUR et 12 EA. Cliquer sur une barre ou une ligne pour explorer le détail. Les quantités sont commandées, sans déduction des réceptions. Les unités restent séparées. Les classes A, B et C dépendent du cumul avant le rang courant, avec des seuils à 80 % et 95 %. Le rang franchissant un seuil termine sa classe. Seules les valeurs positives participent au classement. Une classe peut être vide.

Dans Historique, un administrateur peut annuler le dernier lot actif si les données sont intactes et les dépendances le permettent. Annuler 06 puis 05 puis 04 pour retrouver 1 000 EUR. Le modèle et le journal sont conservés.

## Règles à connaître

- Choisir une source ERP stable et distincte par espace de numérotation. La clé de commande utilise organisation, source, numéro et poste. Le site seul ne distingue pas deux commandes de même numéro.
- Pour des codes propres à un site, choisir la portée locale. Dans le fichier articles ou fournisseurs, associer la colonne Code Peran au code interne existant pour établir un lien. Un nom différent ne remplace jamais silencieusement le catalogue.
- Pour une ligne sans article reconnu, vérifier les suggestions issues de la désignation et des règles mémorisées, ou accepter explicitement une ligne sans lien. Relancer la simulation après décision.
- Une correction exige une extraction plus récente. Un fichier rejoué ne doit pas servir à annuler une correction. Une ligne absente du carnet ne signifie pas une clôture. Transmettre explicitement un solde nul.
- La variation affichée est celle des lignes simulées, par devise. Tout contrôle bloquant empêche le lot entier. Après une coupure, consulter l’historique avant de réessayer.
- Un seul fichier en cours, 20 000 lignes de données au maximum, sous réserve des limites du lecteur et de la requête. Pas de file persistante. L’historique présente les 100 derniers lots. Le journal conserve les données avant et après modification. Prévoir une politique de conservation avant usage réel.

## Lecture du code

1. src/app/ProfileLibrary.tsx et BatchReview.tsx gèrent le parcours et la confirmation.
2. src/imports/batch.ts normalise les valeurs dans le navigateur puis sur le serveur.
3. src/db/batches.ts prépare et rejoue le plan en transaction. Il compare sa signature avant écriture.
4. src/db/purchasing.ts regroupe les montants ou les quantités. src/app/abc.ts calcule les classes et Pareto.tsx dessine le graphique.
5. tests/batches.mts est intégré au banc PostgreSQL isolé de tests/organizations-local.mts. Ne jamais utiliser la base hébergée pour ce banc.
