# PERAN 14 — Navigation et gestion des accès

## Parcourir les achats

Dans **Articles** et **Fournisseurs**, faites défiler la liste pour charger 25 fiches supplémentaires. Vous pouvez également utiliser **Afficher la suite** au clavier. Une recherche, un filtre ou un changement d’entreprise relance la liste. Si vous consultez une fiche puis revenez à la liste sans modifier les données, vous retrouvez votre position. L’archivage groupé reste limité à 25 fournisseurs par opération.

Dans **Dépenses**, choisissez la base de valorisation puis une catégorie, les articles ou les fournisseurs. Passez de **Répartition** à **Pareto ABC** pour comparer le même périmètre en montant. Cliquez sur un secteur ou une barre pour explorer le détail. Les listes sous les graphiques offrent le même accès au clavier. Utilisez le curseur sous les séries longues pour modifier la plage visible. Le cumul du Pareto est calculé sur l’ensemble des montants positifs, y compris les rangs hors champ.

La répartition utilise des barres pour les séries de plus de 28 entrées ou les soldes négatifs. L’analyse par champ ERP affiche les barres en euros si tous les montants sélectionnés sont convertibles. Dans la matrice de Kraljic, cliquez sur la bande colorée pour filtrer les positions. Les animations respectent les préférences du compte et la réduction des animations du système.

## Administrer une entreprise

Dans les paramètres du compte, ouvrez **Entreprises et accès**. Cette section est réservée aux administrateurs de l’entreprise active, hors démonstration.

- **Créer une entreprise** ouvre un espace vide dont vous devenez administrateur. Vos autres organisations conservent leurs données. Utilisez le sélecteur d’entreprise pour changer d’espace.
- **Ajouter un utilisateur** exige un compte Supabase Auth déjà confirmé. En production, la liste des comptes admis à la bêta reste applicable. Aucun e-mail d’invitation n’est envoyé.
- **Lecteur** permet la consultation. **Acheteur** donne également accès aux imports, au catalogue et au classement. **Administrateur** permet en plus la gestion des accès et l’annulation du dernier import. Les délégations de taux restent distinctes.
- **Suspendre l’accès** désactive l’appartenance à cette entreprise. La suspension s’applique aux nouvelles requêtes. Les autres entreprises et le compte de connexion restent intacts. Vous ne pouvez pas modifier votre propre rôle.

## Vérification locale

Aucune migration supplémentaire pour une installation à jour du patch 13c. Le serveur doit pouvoir consulter les comptes Auth et gérer les organisations et les appartenances. Aucun droit SQL supplémentaire n’est accordé au navigateur.

Les essais de gestion des accès et de pagination sont intégrés à `tests/organizations-local.mts`. Ce scénario est réservé à une base de test locale jetable. Il utilise des comptes fictifs et une transaction annulée à la fin.
