# Peran Purchasing · bêta privée 10D

Ce correctif ne lance aucune migration. Un compte admis conserve ses droits habituels, y compris les écritures. Utiliser uniquement des données fictives et une organisation de test pour la recette. La liste des UID filtre l’API du bureau, elle ne désactive pas les inscriptions dans Supabase Auth.

## 1. Tester sans déployer

Depuis la racine du dépôt en local, avec les dépendances Yarn du 10C installées, exécuter les commandes suivantes.

```bash
yarn check
node --experimental-strip-types --test tests/workspace-access.test.mjs
yarn dev
```

Ouvrir http://localhost:3000. Vérifier la démo, la connexion, la restauration du bureau après rechargement et la déconnexion. Le mode développement sur localhost ou 127.0.0.1 conserve la configuration locale. Si elle pointe sur Supabase hébergé, les écritures sont réelles même sous yarn dev.

## 2. Préparer Vercel après validation

Dans le projet Vercel peran-purchasing, ouvrir Settings → Environment Variables. Choisir **Production uniquement** pour les six valeurs. Ne jamais joindre le fichier .env.local, les mots de passe ou les cookies à un ticket. Ne jamais ajouter NEXT_PUBLIC_ aux quatre variables PERAN_.

| Nom | Valeur |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | https://prvjiechntepgfiyljzh.supabase.co |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Clé publique sb_publishable_ du même projet, jamais la clé secrète |
| PERAN_DATABASE_URL | URI PostgreSQL privée du Transaction pooler Supabase, port 6543, base postgres, sans paramètres ni fragment. Encoder les caractères spéciaux du mot de passe dans l’URI. Marquer la variable sensible. |
| PERAN_DB_CA_PEM | Contenu du certificat CA public déjà testé dans certs/supabase.crt avec BEGIN CERTIFICATE et END CERTIFICATE, sur plusieurs lignes ou avec des séparateurs littéraux `\n`. Aucune clé privée. |
| PERAN_BETA_USERS | User UID du compte de test dans Authentication → Users. Pour plusieurs comptes, séparer les UUID par des virgules. Une entrée vide ou invalide ferme la bêta. |
| PERAN_APP_ORIGIN | https://peran-purchasing.vercel.app sans barre finale. Ajouter en dernier. |

Garder les variables système Vercel automatiques activées. Ne pas définir manuellement VERCEL_ENV ni NODE_ENV. Confirmer le domaine et la branche de production avant de publier le commit validé. Un nouveau déploiement est nécessaire après modification des variables.

## 3. Recette sur le domaine officiel

- En navigation privée, ouvrir la démo sans identifiants. Sur une Preview, vérifier que le bureau connecté reste inaccessible.
- Sur le domaine officiel, vérifier qu'un compte hors liste est refusé puis ouvrir le bureau avec le compte autorisé. Vérifier les organisations, recharger, se déconnecter et recharger à nouveau.
- Si la connexion reste indisponible, contrôler le domaine, la portée des variables, les UID et le déploiement actif. Si les données sont indisponibles, contrôler le pooler et le certificat sans désactiver TLS.
- L’API limite les requêtes à 4 000 000 octets en ligne et 32 000 000 en développement. La limite porte sur le JSON transmis, qui peut dépasser la taille du CSV. Fractionner les gros imports.
- Pour fermer la bêta, retirer PERAN_APP_ORIGIN puis redéployer. Pour une révocation urgente, couper aussi les droits du compte dans le projet et révoquer ses sessions. Éviter de restaurer un ancien déploiement contenant une liste périmée.

Avant une ouverture plus large, contrôler les droits du rôle PostgreSQL, les limites de connexion et la protection contre les tentatives de connexion répétées. Les contrôles applicatifs ne remplacent pas un audit des accès.

[Variables Vercel](https://vercel.com/docs/environment-variables) · [Connexion PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres)
