# Patch 07A — contrôle de connexion

La démo démarre toujours sans base. La commande de contrôle effectue uniquement SELECT 1, sans créer de table ni transférer de données. Le schéma est réservé au patch 07B.

1. Depuis la racine du dépôt, utilise Node 24 et Yarn Classic. Lance `yarn install --frozen-lockfile`.
2. Vérifie que `git check-ignore .env.local` affiche bien `.env.local` avant de saisir un secret. Ne versionne jamais ce fichier.
3. Dans Supabase, utilise un projet de développement. Dans Connect, copie l’URI PostgreSQL du Session pooler (port 5432). Remplace le mot de passe par sa valeur encodée pour une URL. Conserve le nom d’utilisateur fourni, y compris le suffixe du projet. Utilise une URI sans paramètres. Si nécessaire pour TLS, utilise le certificat racine fourni par Supabase avec NODE_EXTRA_CA_CERTS dans ton terminal.
4. Ajoute la ligne suivante à la racine dans `.env.local`, en remplaçant son contenu par ton URI. Conserve les autres variables déjà présentes.

```dotenv
PERAN_DATABASE_URL="postgresql://UTILISATEUR:MOT_DE_PASSE_ENCODE@HOTE:5432/postgres"
```

5. Lance `yarn db:check`. Le résultat attendu est « PostgreSQL OK via Drizzle · SELECT 1 ». Ne partage ni URI ni capture contenant le mot de passe. Ne préfixe jamais cette variable par NEXT_PUBLIC_.

Le connecteur accepte aussi PostgreSQL en local sur 127.0.0.1 ou localhost sans TLS. Les connexions distantes vérifient le certificat. Le mode transaction sur 6543 utilise lui aussi prepare: false. Le test vérifie la connexion, pas les droits futurs des utilisateurs. Aucun déploiement ni changement de configuration Vercel à ce stade.
