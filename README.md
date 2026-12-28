# Peran Purchasing — démo 0.3

Ouvrir la racine dans VS Code. Utiliser Node.js 24 et Yarn Classic 1.22.22. Aucun secret ni compte requis.

~~~sh
yarn install --frozen-lockfile
yarn test
yarn check
yarn dev
~~~

Ouvrir http://localhost:3000 et choisir « Explorer la démo ». Pour vérifier la compilation de production, lancer `yarn build` puis `yarn start`. Le projet emploie TypeScript strict et SCSS. Le lint du modèle Next 15 reste à reconfigurer.

## Démo publique 2025–2027

Le fichier `src/app/demo-catalog.ts` produit en mémoire 756 lignes fictives pour 8 fournisseurs et 21 articles. Aucune connexion à la base ni lecture Excel n’est nécessaire. Dans Dépenses, ouvrez une catégorie pour voir ses articles. La courbe présente les exercices, puis les mois une fois une année sélectionnée. Les fiches affichent les coordonnées et certifications des fournisseurs ou les qualifications clients des articles. Ces informations sont réservées au jeu de démonstration intégré.

## Parcours de lecture dans src/app

1. layout.tsx charge les polices et style.scss définit les thèmes via les variables CSS.
2. page.tsx pilote le bureau, les fenêtres, les préférences et la liste des jeux de données. Le composant React ne communique avec aucune base.
3. import.ts lit le CSV UTF-8 ou la première feuille XLSX. spend.ts valide toutes les lignes avant ajout, stocke les centimes entiers et regroupe les montants. Les en-têtes sont reconnus en anglais ou en français, indépendamment de la langue de l’interface.
4. registry.ts associe chaque module à une icône et à une vue. analytics.tsx contient les panneaux et leur contrat View. Les tableaux et les lignes importés sont figés. Une vue peut changer le filtre d’année sans écrire dans les lignes.
5. i18n.ts charge fr.json et en.json. Pour une langue supplémentaire, copier un dictionnaire, le traduire, l’enregistrer et ajouter le format monétaire dans useMoney.
6. Pour ajouter un module, écrire un composant recevant View, ajouter son entrée dans modules, traduire sa clé et vérifier les tests. Les modules installés font partie du code de confiance. Ils ne sont pas isolés dans un bac à sable.

## Import

Dans Outils, télécharger le modèle. Déposer un fichier à la fois sur le bureau. Vérifier le total et confirmer. Choisir ensuite le jeu dans le bandeau. Les fichiers ne fusionnent jamais. Limites de démonstration par onglet de cinq imports, 2 Mo et 20 000 lignes par fichier. EUR uniquement, sans avoirs. Utiliser des données fictives et des classeurs fiables, sans formules, avec les codes articles au format texte. Les montants ne sont pas dédoublonnés. Quitter ou recharger détruit les imports. Seules la langue et l’apparence sont mémorisées.

## Déploiement

Vercel, projet Next.js à la racine, build yarn build, sortie automatique. Vérifier la prévisualisation de branche avant fusion. Conserver Render jusqu’à validation de la cible. Aucun lien public ajouté au portfolio.

## Avant des données réelles

Prévoir une authentification, des politiques d’accès par entreprise sur les lignes et fichiers, des migrations additives versionnées, des tests de non-régression entre entreprises, des sauvegardes et un essai de restauration. Isoler les traitements lourds dans un worker. Aucune garantie de conservation dans cette démo.
