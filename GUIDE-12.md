# Patch 12 · Matrice de Kraljic et démarrage de Spend

Le patch s’applique après le code du 11. Il ne contient aucune migration et n’écrit aucun classement en base. La migration du 11 reste distincte pour les évaluations et les données SAP enrichies.

## Parcours à essayer

1. Dans une organisation sans ligne de commande active, ouvrir Dépenses. Un acheteur ou administrateur peut ouvrir le gestionnaire d’import. Un lecteur voit qui peut alimenter le portefeuille. Une erreur de chargement permet de réessayer.
2. Essayer aussi la démo publique. Ouvrir Dépenses puis Matrice de Kraljic. Le filtre d’année de la démo s’applique à la matrice. Sur le bureau connecté, une liste d’années dédiée est disponible dans la matrice.
3. Choisir Articles ou Catégorie. Cliquer sur un quadrant pour afficher le conseil et filtrer la liste. Cliquer de nouveau pour tout afficher. La recherche filtre la liste sans recalculer les totaux.
4. Cliquer sur une catégorie pour recalculer les positions dans son périmètre, puis sur un article ou son premier fournisseur pour ouvrir sa fiche. Les montants des fiches peuvent porter sur une autre période.
5. Ouvrir les hypothèses pour tester les seuils. Sous un article ou une catégorie, simuler un autre classement selon les connaissances du terrain. Revenir sur Auto pour chaque axe ou réinitialiser toute la simulation.

## Interpréter le résultat

| Impact économique | Risque faible | Risque élevé |
| --- | --- | --- |
| Élevé | Leviers | Stratégiques |
| Faible | Non critiques | Goulots d’étranglement |

- L’impact est estimé par le montant commandé. Par défaut, les postes couvrant les premiers 80 % du montant net positif sont à impact élevé. Le poste franchissant le seuil et ses ex æquo sont inclus.
- Le risque est estimé à partir de la concentration des commandes. Le seuil initial est de 75 % pour le premier fournisseur, calculé sur les soldes fournisseurs positifs du poste. Un fournisseur avec plusieurs commandes ne compte qu’une fois. L’archivage conserve les achats historiques.
- Une seule source observée ne prouve pas une exclusivité. Vérifier la qualification de sources alternatives, les délais de remplacement, la criticité et l’impact d’un arrêt. La note fournisseur du patch 11 et l’attractivité restent des indicateurs distincts.
- Les lignes supprimées sont écartées. Les montants sans article ou sans catégorie sont signalés hors de la vue concernée. Les postes à solde non positif sont exclus. En cas de taux budgétaire absent, le calcul est suspendu pour le périmètre concerné.
- Les simulations restent temporaires. Fermer la matrice, changer de période ou de périmètre ou recharger les données rétablit les hypothèses initiales.

## Vérification locale

```bash
yarn check
node --experimental-strip-types --test tests/*.test.mjs
yarn dev
```

Le bouton d’import ouvre le gestionnaire existant. Confirmer un import écrit dans la base configurée, même avec yarn dev. Utiliser uniquement des données fictives dans une organisation de test.
