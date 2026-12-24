# PERAN · Comparaison des fournisseurs

Dans le bureau connecté, ouvrir **Dépenses → Comparer les fournisseurs**. Le graphique Apache ECharts se charge à l’ouverture de cet onglet. Il est en lecture seule et ne demande aucune migration supplémentaire après le 12e.

| Vue | Axe horizontal | Axe vertical |
| --- | --- | --- |
| Commandes et montants | Nombre de commandes distinctes | Montant net moyen par commande |
| Relation commerciale | Part de nos commandes dans le CA du fournisseur | Notre attractivité de 0 à 10 |
| Évaluation fournisseur | Nombre de commandes distinctes | Score global des douze critères en % |

La surface représente le montant net annuel. Un diamètre minimal de 9 pixels permet de sélectionner les petits montants. La recherche conserve la même échelle de taille. Le curseur sous le graphique ajuste le zoom horizontal. Les bulles superposées restent accessibles par le nom ou le code dans la liste. Une sélection affiche le détail sous le graphique. Le nom en orange ouvre la fiche du fournisseur.

## Règles de calcul

- L’année par défaut est la dernière ayant des lignes actives. Les retours réduisent le montant. Les lignes supprimées sont exclues. Une commande comportant plusieurs lignes compte une seule fois.
- La comparaison nécessite une devise commune. Utiliser les contre-valeurs EUR de l’ERP ou les taux budgétaires annuels. Une conversion manquante suspend le graphique pour éviter les montants partiels.
- Le ratio de CA utilise les taux budgétaires et la devise du CA, comme la fiche fournisseur, même lorsque la taille des bulles est en EUR ERP. Une valeur supérieure à 100 % invite à vérifier le périmètre et l’année.
- Les soldes nuls ou négatifs restent dans la liste. Une donnée absente exclut la bulle uniquement dans les vues qui l’exigent. Une note de zéro est valide. L’archivage conserve les commandes historiques.
- L’accès reprend la session, l’organisation et les droits de lecture du bureau. Les données restent dans l’application. Aucun service de graphiques distant n’est nécessaire.

## Vérification

Sur une installation fraîche, utiliser `yarn install --frozen-lockfile`, puis `yarn check` et `node --experimental-strip-types --test "*.test.mjs" "tests/*.test.mjs"`. Lancer `yarn dev` et vérifier la navigation dans les trois vues. Les tests de base de données de `tests/organizations-local.mts` utilisent un cluster jetable dédié.

Pour un fournisseur avec deux commandes de 100 et 125,60 EUR, le panier moyen est de 112,80 EUR. Avec un CA de 2 256 EUR la même année, le ratio vaut 10 %. Vérifier la concordance avec sa fiche et la présence dans la liste lorsque ses notes sont incomplètes.

## Point de reprise

Le patch 13 s’applique sur 12e. Le dernier fichier SQL attendu est `20261223234034_peran_spend_rules.sql`. Sa présence dans l’historique distant a été vérifiée le 24 décembre 2026. Vérifier l’état Git avant de réappliquer un patch ou de publier.

| Suite prévue | Périmètre |
| --- | --- |
| 14 | Entreprises, utilisateurs et permissions |
| 15 | Application d’évaluation fournisseurs, en tenant compte des notes annuelles existantes |
| 16 | Spécifications clients et référentiels techniques |
| 17 | Qualifications fournisseurs, matières et procédés spéciaux |
