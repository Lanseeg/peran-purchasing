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

## 07B.1 — vérification avant migration

Depuis la racine, le connecteur charge automatiquement le certificat PEM officiel dans `certs/supabase.crt` si présent. La vérification TLS reste active pour Supabase. Ce fichier est propre à l’environnement et ne fait pas partie du patch. Si le certificat change, récupère sa nouvelle version dans le tableau de bord.

- Lance `yarn db:check`, puis `node --env-file=.env.local scripts/inspect-db.mts`. Le second contrôle renvoie seulement des compteurs et des booléens. Certaines extensions peuvent être comptées. Un inventaire des tables ne décrit pas tout le schéma.
- La migration SQL sous supabase/migrations est la référence pour les contraintes et politiques. Ne pas appliquer une seconde migration depuis Drizzle Kit. Le fichier schema.ts décrit les types pour les requêtes.
- Organisation = espace client. Un utilisateur Auth peut appartenir à plusieurs organisations. Un établissement appartient à une seule organisation. Son code est unique dans cette organisation. Tous les établissements sont visibles par les membres actifs de leur organisation. Les trois rôles ont pour le moment les mêmes droits de lecture. Aucune inscription automatique ni écriture utilisateur.
- Les politiques s’appliquent au rôle authenticated avec identité vérifiée. Le compte PostgreSQL privilégié du diagnostic peut contourner la RLS. Ne pas l’utiliser pour servir des données utilisateur. La connexion Auth et la propagation sécurisée de l’identité aux requêtes restent à implémenter.
- Le test tests/organizations-local.mts suppose une instance locale jetable sans Supabase, port 57127, base postgres, utilisateur localuser. Il simule Auth dans une transaction annulée. Ne jamais le lancer sur le projet hébergé.
- Avant tout envoi, comparer les migrations distantes et locales. En présence de tables existantes, examiner leur origine avant de préparer une migration de référence. Attendre la validation explicite avant db pull, db push ou toute modification hébergée.

## 07B.2 — référentiel achats

Les fournisseurs et les articles sont uniques par code et par organisation, indépendamment du site. Les codes sont du texte sensible à la casse. Garder les zéros initiaux. Pour plusieurs ERP dont les codes se recouvrent, créer une correspondance vers le code interne avant import.

- Un fournisseur peut avoir plusieurs contacts et desservir plusieurs sites via supplier_sites.
- supplier_items décrit un référencement par site. Il exige un lien supplier_sites préalable. Aucun montant de commande ne doit être calculé à partir du nombre de référencements.
- Un article peut rester à classer. Une fois sa sous-catégorie définie, on retrouve la catégorie puis la famille par les clés étrangères. Conserver les lignes de commande sans article dans le futur modèle de commandes.
- classification_rules associe un libellé exact à une sous-catégorie pour un profil source donné. L’historique, la validation humaine et le raccordement des imports sont prévus ultérieurement.
- Les membres actifs de l’organisation peuvent lire le référentiel, contacts compris, sur tous les sites. Pas d’écriture via le rôle authenticated. Les comptes privilégiés ne doivent pas servir les requêtes des utilisateurs.

Le script inspect-db compte les tables et celles avec RLS activée. Attendu avant migration 3/3 puis après 12/12. Ces compteurs ne testent pas les politiques. La démo fonctionne toujours sur des données en mémoire.
