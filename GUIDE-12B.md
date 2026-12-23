# Peran Purchasing · 12B · Première reprise SAP

Ce correctif s’applique après le patch 12. Il vise le gestionnaire Imports du bureau connecté. L’ancien essai local de la démo conserve ses propres limites. Le classeur de test ne fait pas partie du code.

## Installation dans Git Bash

Après avoir appliqué le patch, arrête le serveur de développement et exécute ces commandes dans le dépôt.

```bash
yarn add fflate@0.8.4
yarn check
node --experimental-strip-types --test tests/me80fn.test.mjs
node ./node_modules/supabase/dist/supabase.js db push --remote --dry-run --skip-vault
```

Conserve les modifications de package.json et yarn.lock. La bibliothèque fflate sert à lire les grandes feuilles par blocs dans le navigateur. La simulation Supabase doit annoncer uniquement 20261223183553_peran_me80fn.sql si les migrations précédentes sont en place. Vérifie le projet cible et la liste avant toute application. La migration ajoute un indicateur d’archive aux quatre niveaux du catalogue et un champ JSON par poste de commande. Elle conserve les enregistrements existants. Lance yarn dev après application de la migration sur la base de test choisie.

## Premier essai

1. Vérifie l’organisation sélectionnée et le journal dans Imports → Historique. Utilise de préférence une organisation de test vide. Un serveur Next local peut écrire sur la base distante de ton fichier de configuration.
2. Dépose le XLSX dans Imports. Pour cet export, choisis les commandes, la première ligne et le site * pour lire les trois divisions. Donne à la source un identifiant stable du système et du mandant, par exemple SAP:100. Garde ME80FN comme variante. Un autre ERP avec sa propre numérotation doit avoir une autre source.
3. Vérifie les colonnes. Item correspond au poste de commande, Material au code article, Net Order Value au montant du poste en devise. Les indicateurs de retour et de suppression sont essentiels. Vérifie la portée des codes. Pour le jeu 2027, choisis Commune pour les articles et les fournisseurs. Choisis une portée locale si le même code désigne des entités différentes selon les sites.
4. Valide les correspondances. Enregistrer un modèle ne suffit pas à intégrer les commandes. Coche la création du catalogue pour créer les fiches manquantes. La famille ERP reprend la source, la catégorie reprend le groupe et son libellé, la sous-catégorie reprend le code du groupe. Les références existantes gardent leur classement. Les postes sans référence restent analysables par groupe ERP.
5. Renseigne la date et l’heure réelles d’extraction. Simule et compare les totaux ci-dessous avant de confirmer. L’aperçu montre au maximum 5 000 postes. Les contrôles portent sur le lot complet.
6. Dans Dépenses → Analyse par champ ERP, sélectionne l’année puis le regroupement. Vérifie ensuite le journal. Rejoue le même fichier avec le même modèle et la même source pour contrôler les doublons.

## Repères du fichier fictif 2027

| Contrôle | Attendu sur catalogue vide |
| --- | ---: |
| Colonnes reconnues | 39 sur 39 |
| Commandes | 4 021 |
| Postes | 7 324 |
| Postes actifs | 7 231 |
| Suppressions exclues | 93 |
| Retours à déduire une fois | 23 |
| Postes sans code article | 1 523 |
| Divisions / fournisseurs / articles / groupes | 3 / 295 / 2 681 / 24 |
| NB / ZIN / FO / ZCA, suppressions comprises | 5 035 / 1 966 / 291 / 32 |
| Achats hors retours et suppressions | 82 539 726,77 EUR |
| Retours | −218 045,83 EUR |
| Net de contrôle | 82 321 680,94 EUR |

Le montant de contrôle provient des contre-valeurs de l’export. Le rapport ERP conserve les montants d’origine. Les taux SAP restent informatifs. La devise principale dans Compte et paramètres est personnelle pour l’organisation sélectionnée. Dépenses utilise les taux budgétaires annuels de l’organisation. En cas de taux manquant, les montants restent séparés par devise. Un total budgétaire peut donc différer du contrôle SAP.

## Corrections et limites

- La clé de rapprochement est l’organisation, la source, le numéro de commande et le poste. Une modification nécessite une extraction plus récente. Les contradictions de site ou d’en-tête demandent une vérification. Un poste absent du nouveau fichier n’est pas automatiquement supprimé.
- Le marquage L ou X exclut la ligne. Le retour X donne un montant négatif même si le fichier le fournit positif. Vérifie les règles de ton ERP avant de réutiliser ce modèle ailleurs.
- Une simulation ne modifie pas les achats. Après confirmation, un administrateur peut annuler le dernier lot actif dans Historique si les données sont intactes et les dépendances le permettent. Si la connexion se coupe, vérifie le journal avant de relancer.
- Archiver une famille masque sa branche. Les articles s’archivent séparément. Utilise la vue des archives pour restaurer. Les commandes historiques restent dans les analyses.
- Limites du gestionnaire connecté par fichier CSV ou XLSX de 12 Mio maximum, 60 000 lignes de données et 150 colonnes. Pour les gros classeurs, privilégie un export plat à une feuille par fichier. Les gros fichiers multifeuilles avec une feuille XML de plus de 24 Mo sont refusés. La taille décompressée, la mémoire du poste et les limites de requête de l’hébergement peuvent imposer un découpage. Conserve une seule fois les en-têtes par fichier et garde les postes d’une même commande ensemble.
- Le modèle peut contenir des identifiants internes. Pour utiliser le prompt IA, demande l’autorisation de ton organisation et prépare un extrait anonymisé hors de l’application.
