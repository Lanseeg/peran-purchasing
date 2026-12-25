# PERAN 18 — Fiches et analyse des prix

## Fournisseurs

Le classement représente les achats nets passés auprès de chaque fournisseur, toutes années confondues, en EUR de l’export. Un clic sur une barre ouvre la fiche. Si la conversion est incomplète, consultez le nombre de commandes ou les devises dans Dépenses. La fiche donne accès aux favoris, aux établissements, aux contacts, aux qualifications et à leur historique. Le décompte des articles réunit sans doublon les liens du catalogue et les articles rattachés aux commandes non supprimées. Un achat observé ne vaut pas approbation de la source.

Les indicateurs annuels utilisent l’exercice sélectionné. Si l’année courante est vide, la fiche ouvre le dernier exercice commandé. Les achats sont valorisés en devise d’évaluation, avec priorité aux valeurs EUR de l’export pour les conversions puis aux taux budgétaires. La part dans les achats nécessite un total entreprise complet. Le poids chez le fournisseur nécessite son chiffre d’affaires positif pour la même année. Les réponses qualité ne permettent pas de déduire ce chiffre.

L’OTD est la part des postes entièrement réceptionnés dont la quantité nette reçue à l’échéance couvrait la commande. Les dates de comptabilisation des réceptions servent de dates de livraison. La jauge de retard mesure séparément les postes ouverts dont l’échéance est passée, rapportés aux postes ouverts datés. Les soldes et dates du carnet priment sur les champs des commandes. Les retours, les postes supprimés et les unités incohérentes sont exclus. Sans échéance ou mouvement exploitable, la mesure correspondante reste indisponible. Actualisez le carnet et les réceptions avant interprétation.

## Identité et sites

Dans le centre d’import, sélectionnez **Fournisseurs · SAP / ERP** et vérifiez la correspondance des colonnes. Utilisez une extraction du fichier maître avec une ligne par fournisseur et le bon périmètre de site. Conservez les codes sous forme de texte. Les champs présents et associés de ME80FN complètent la consultation par site et source à partir des futurs imports. Les données de la dernière ligne de commande et celles de la fiche maître sont présentées séparément. Le SIREN est extrait des neuf premiers chiffres du SIRET. La cohérence de format ne remplace pas un contrôle auprès du registre officiel.

La carte ECharts utilise des données [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) simplifiées et embarquées (frontières 1:110m et lieux habités 1:10m). La ville et le pays servent à situer approximativement un établissement. Renseignez la latitude et la longitude décimales pour les villes absentes, ambiguës ou les sites précis. Le compteur indique la couverture. Les adresses ne sont pas envoyées à un géocodeur. Un contact peut reprendre le code postal de son établissement.

## Articles et dépenses

Associez un document en vigueur à un article depuis sa fiche. Les liens restent attachés à l’indice choisi. Les documents archivés sont signalés pour réexamen. Dissocier un document conserve le référentiel.

Dans **Explorer les commandes**, ouvrez le bloc monétaire pour changer la valorisation. La flèche d’un poste rattaché ouvre la fenêtre Articles. **Contrôle des prix** compare le prix de commande avec la dernière condition connue en fin de journée UTC, approuvée et valide pour le fournisseur, le site, l’article, l’unité et la devise. Le compteur indique la couverture.

Dans **Dépenses → PPV**, sélectionnez une devise. Pour chaque article, fournisseur, site, unité et devise, le prix moyen pondéré est le montant net divisé par la quantité, sur les postes positifs hors retours et suppressions. Le PPV est la différence avec le dernier mois acheté multipliée par la quantité actuelle. Un premier achat sans référence reste sans écart. Sélectionnez une barre pour filtrer un mois, puis une ligne pour le prix unitaire ou la flèche pour la fiche article.

## Installation

Appliquez les migrations 20261225152900 puis 20261225153000 avant d’utiliser les nouveaux champs. Aucun réimport nécessaire pour recompter les articles et recalculer les indicateurs à partir des champs déjà enregistrés.

## Piste pour le prochain patch

Une application Approvisionnements pourrait réunir le carnet ERP, les confirmations manquantes, les relances, les notes et les retards par ancienneté. Prévoir un rôle approvisionneur, les accès acheteurs, les portefeuilles et les filtres par catégorie, fournisseur et site.
