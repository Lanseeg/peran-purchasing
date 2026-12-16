# Peran Purchasing · Atelier 01 — Les fenêtres

Base GitHub main, commit 825c1c2. Ouvre ce guide avec Ctrl+Maj+V dans VS Code. Compte une séance par correctif si tu veux avancer progressivement. Aucun nouveau paquet à installer.

## Préparer ton projet

Décompresse les fichiers de cette archive directement dans un dossier **correctifs** à la racine du dépôt, au même niveau que package.json. Utilise Git Bash dans VS Code, depuis cette racine.

```bash
git status --short
git branch --show-current
git log -1 --oneline
```

Tu dois être sur main, au commit indiqué. Si tu as déjà des modifications, conserve-les dans leur propre commit ou travaille dans un clone propre. Le dossier correctifs peut apparaître avec ?? et restera hors des commits. Crée une branche locale.

```bash
git switch -c atelier/fenetres
```

Si tu pars d’un clone neuf, utilise Node 24 et Yarn Classic puis lance `yarn install --frozen-lockfile`. Dans VS Code, Ctrl+Maj+G ouvre le contrôle de code source. Après chaque application, clique sur un fichier sous « Modifications indexées » pour comparer avant et après. Le contrôle --check ne touche à aucun fichier. --index prépare aussi les nouveaux fichiers pour le prochain commit. Arrête-toi si une commande échoue.

## 1 · Calculer avant d’afficher

```bash
git apply --check --index correctifs/01-geometrie.patch && git apply --index correctifs/01-geometrie.patch
yarn test
git diff --cached --stat
```

Lis geometry.test.mjs puis src/app/geometry.ts. Le rectangle est décrit par left, top, width et height. fit le maintient à l’intérieur du bureau. change ajoute une distance à sa position ou à sa taille. Dans une zone de 900 px, une fenêtre de 380 px peut commencer au maximum à 520 px. Retrouve ce calcul dans le premier test. Les sept tests doivent passer. L'affichage reste identique à cette étape.

```bash
git commit -m "Constrain desktop window geometry and test bounds"
```

## 2 · Relier React à la souris, au clavier et au tactile

```bash
git apply --check --index correctifs/02-fenetres.patch && git apply --index correctifs/02-fenetres.patch
yarn check
yarn dev
```

Ouvre http://localhost:3000 puis « Explorer la démo ». Fais glisser un titre, essaie la poignée en bas à droite, double-clique sur la barre et clique sur une fenêtre partiellement masquée. Avec Tab, cible le titre ou la poignée puis utilise les flèches. Maj + flèche ajuste d’un pixel. Réduis la largeur du navigateur. Sous 680 px de largeur ou 330 px de hauteur disponibles dans le bureau, la grille reprend la main.

Dans page.tsx repère desk.frame(k). Dans useDesktop.ts, compare useRef, qui retient le point de départ du geste, et useState, qui déclenche le rendu. Le calcul part toujours du rectangle initial. Essaie de prédire le défaut si chaque déplacement s’ajoutait au précédent. Dans desktop.scss cherche position: absolute et overflow: auto. Les graphiques défilent à l’intérieur du panneau. Les traductions sont dans fr.json et en.json.

Arrête le serveur avec Ctrl+C puis valide ce lot.

```bash
git commit -m "Move, resize and maximize desktop panels"
```

## 3 · Retrouver la disposition

```bash
git apply --check --index correctifs/03-memoire.patch && git apply --index correctifs/03-memoire.patch
yarn test && yarn check && yarn build
yarn dev
```

Après déplacement, recharge et rouvre la démo. Dans les outils développeur du navigateur, Application > Local Storage, examine pp.desktop.v1. Les dimensions et positions normales des fenêtres manipulées sont mémorisées dans ce navigateur pour cette origine. Les états fermé, réduit ou agrandi, les fichiers et les filtres ne sont pas enregistrés. La démo locale et Vercel ont chacun leurs préférences. Préférences > Réinitialiser le bureau rétablit les deux fenêtres initiales en conservant le jeu de données actif.

Observe readPositions et le nettoyage du useEffect. Chaque mouvement annule la minuterie précédente pour éviter une écriture à chaque pixel. Si le stockage local est bloqué, les gestes continuent à fonctionner pendant la session.

```bash
git commit -m "Persist panel bounds locally"
git log -3 --oneline
```

## Revenir en arrière

Avant de valider un lot, si tu n’as rien retouché depuis son application, inverse uniquement ce lot. Exemple pour le troisième.

```bash
git apply -R --check --index correctifs/03-memoire.patch && git apply -R --index correctifs/03-memoire.patch
```

Après validation, tu peux simplement arrêter le serveur et revenir sur main avec `git switch main`. Retrouve tes commits avec `git switch atelier/fenetres`. Aucune de ces étapes ne publie sur GitHub ou Vercel.
