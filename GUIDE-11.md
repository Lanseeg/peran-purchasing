# Patch 11 · Fournisseurs

Le patch vise le bureau connecté du 10D. La démo publique reste en lecture seule. La migration ajoute deux tables isolées par organisation avec RLS. Elle conserve les commandes, les fournisseurs, les contacts et les anciennes versions des modèles.

## Vérification avant déploiement

```bash
yarn check
node --experimental-strip-types --test tests/*.test.mjs
node ./node_modules/supabase/dist/supabase.js db push --remote --dry-run --skip-vault
```

Le dry run doit annoncer uniquement `20261222231639_peran_supplier_insights.sql`. Attendre la validation avant toute écriture distante. Le bureau connecté utilise les nouvelles tables pour les évaluations et les imports enrichis. Installer la migration avant d’y tester ces fonctions. Lancer ensuite `yarn dev`. Même sous localhost, les données sont réelles si la connexion pointe sur Supabase hébergé.

## Essai dans une organisation de test

1. Utiliser uniquement des données fictives. Glisser `examples/sap-fournisseurs-11.csv` dans Imports. Les douze colonnes de cet exemple sont aussi disponibles dans le modèle de démarrage. Garder les codes au format texte, notamment ceux qui commencent par zéro.
2. Choisir Fournisseurs, préciser le site et la source, définir le périmètre des codes, vérifier les colonnes, enregistrer le modèle, simuler puis confirmer. Les références F001 et F002 correspondent aux données fictives du dossier centre. Pour réutiliser ses commandes, choisir la même source, le même site et le même périmètre de codes. Ne pas importer deux listes initiales inutilement.
3. Ouvrir la fiche F001. Vérifier la rubrique ERP avec Brest. Modifier la ville dans une copie, vider la cellule pays, choisir une date d’extraction plus récente et simuler. La ville doit changer et le pays rester FR. Les champs renseignés sont conservés par source, site et code externe. Ils ne créent aucun contact ou site fournisseur manuel. Un conflit de nom doit être revu. Des lignes différentes pour le même code dans un fichier restent bloquées, notamment si les conditions dépendent de plusieurs organisations d’achat SAP. Séparer ces périmètres avant validation.
4. Si les commandes et leur correction du dossier centre sont chargées, sélectionner 2026 et saisir 9 800 EUR de CA pour F001. Avec 980 EUR de commandes sur 1 030 EUR dans cette organisation fictive, attendre 10 % du CA fournisseur et environ 95,146 % des achats. Une autre année conserve sa propre fiche. Les chiffres affichés correspondent à la dernière sauvegarde.
5. Renseigner l’attractivité et quelques notes, enregistrer, rouvrir. Une dimension reçoit une moyenne quand ses quatre critères sont notés. Le résultat global attend les douze notes. Les droits d’écriture sont ceux des acheteurs et administrateurs. Les trois axes sont évalués dans la fiche, sans circuit de validation par service.
6. Sélectionner deux fournisseurs actifs sur la même page, vérifier leurs codes, confirmer. Contrôler les archives, restaurer les fiches individuellement et vérifier la conservation des analyses. En cas de conflit, actualiser la liste avant de recommencer.

## Lecture des chiffres

Les achats sont les montants nets des lignes non supprimées, selon la date de commande et les taux budgétaires annuels. Ni réceptions ni carnet ouvert ne sont ajoutés. Le CA doit porter sur la même entreprise et la même année civile. Ce ratio estime l’exposition commerciale à partir des commandes. Des écarts avec le CA facturé restent possibles. Un taux absent masque les ratios concernés. Sans ligne pour le fournisseur, le tiret indique une absence de données.

L’attractivité est un jugement de l’acheteur sur 10, indépendant des ratios. Une concentration élevée peut refléter un client important ou un risque. Le score de maîtrise du risque suit un barème provisoire, sans impact sur les commandes. A vaut 100 %, B 75 %, C 50 % et D 0 %. Les douze critères ont le même poids. La moyenne arrondie donne A dès 90 %, B dès 75 %, C dès 50 % et D en dessous. Une note élevée traduit une meilleure maîtrise.
