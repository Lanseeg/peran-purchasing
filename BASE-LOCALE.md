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

## 07B.3 — commandes et réceptions

Cette migration ajoute trois tables vides. Les tables du catalogue 07B.2 doivent déjà exister. Vérifier 12 tables et 12 protections RLS avant déploiement, puis 15 et 15 après. Les trois tables restent en lecture seule pour les membres actifs de l’organisation. Le script de test local simule Supabase Auth et n’est pas à exécuter sur Supabase.

### Identité et mise à jour

- Définir une clé source stable par système ERP et mandant (exemple fictif ERP:100). ME2N et ME80FN ne constituent pas deux sources distinctes si les deux rapports viennent du même mandant. Préserver les zéros initiaux des numéros de commande et de document. Les postes numériques 00010 et 10 ont la même identité.
- Résoudre d’abord la commande dans son organisation et sa source. Un conflit sur le fournisseur ou la devise de l’en-tête doit être examiné avant toute mise à jour.
- Le serveur pourra appeler mergeLine dans une transaction autorisée après validation d’un poste complet. La date source_as_of est celle de l’extraction avec fuseau explicite, jamais celle du dépôt du fichier. Un export sans date fiable ou incomplet devra passer en revue manuelle. Valider notamment les décimales avant stockage (6 décimales pour les montants et quantités, 8 pour le prix).
- Même clé et même version identique : inchangé. Version plus ancienne : ignorée. Même version contradictoire ou changement de site, de référence source ou de désignation : revue requise. Une version récente compatible remplace les chiffres et conserve le rattachement interne. Un poste absent de l’export ne doit pas être supprimé. Seul un indicateur explicite le marque supprimé.
- L’import de fichiers n’est pas encore connecté à ce module. Le traitement par lots, les profils d’extraction, le contrôle des conflits, le journal et les droits d’écriture seront développés séparément.

### Exemples de contrôle

Pour 250 pièces à 40 EUR les 100 pièces, le montant théorique est de 100 EUR. Le montant net du poste fourni par l’ERP reste la référence. Vérifier les conversions si les unités diffèrent. Aucune conversion monétaire dans ce patch.

Pour le montant engagé, sommer une seule fois les postes actifs et séparer les devises. Ne jamais joindre directement chaque mouvement à un poste avant de sommer les montants. Pour les réceptions, agréger les mouvements signés par poste et par unité. Une contre-passation a son propre document. La clé des mouvements rejette les doublons. Le traitement d’un rejet dans le rapport d’import reste à implémenter.

Exemple à utiliser dans une session déjà autorisée, avec filtrage de l’organisation et de la période dans la future application :

```sql
select o.organization_id, o.currency, sum(l.net_amount) as committed
from peran.purchase_orders o
join peran.purchase_order_lines l
  on l.organization_id = o.organization_id and l.order_id = o.id
where not l.is_deleted
group by o.organization_id, o.currency;
```

## 07B.4 — exposition aux devises

Le patch ajoute trois tables vides. Contrôle avant migration 15 tables dont 15 avec RLS, après migration 18 sur 18. Aucun taux initial, aucune modification des commandes. L’interface de démonstration reste indépendante.

- fx_settings définit la devise de référence propre à l’organisation. L’administrateur l’initialise et peut la modifier. Aucun choix automatique selon la langue du navigateur.
- fx_delegations permet à un administrateur d’accorder ou révoquer la saisie des taux. Seuls les acheteurs actifs peuvent utiliser une délégation. Un lecteur ne peut pas publier de taux. Une suspension bloque l’accès mais ne supprime pas la délégation. La révoquer séparément pour un retrait définitif.
- fx_rates conserve les versions par organisation, paire de devises, période et type. Pour authenticated, pas de modification ni de suppression des taux. L’auteur et la date d’enregistrement sont imposés par la base. Les rôles privilégiés de maintenance restent à part. Les changements de paramètres et les révocations ne sont pas encore journalisés.
- Convention de cotation : 1 unité de base vaut N unités étrangères. Diviser le montant étranger par N. Exemple fictif : 3 300 USD divisés par 1,10 donnent 3 000 EUR. Le taux de la devise de base vaut implicitement 1. Les codes sont contrôlés sur trois lettres majuscules, sans validation du référentiel ISO.
- daily utilise la date de commande, monthly le premier du mois, budget le 1er janvier de l’année civile. Aucun report automatique d’une autre période. Un taux manquant laisse le total et les parts à null, avec les périodes à compléter. Aucun résultat signifie aucune ligne visible.
- exposure dans src/db/exposure.mts lit les postes actifs et les agrège par devise. Utiliser uniquement avec une transaction authentifiée, restreinte à l’organisation. Les montants restent décimaux. Arrondir à l’affichage. Le scénario remplace temporairement un taux sur toute la sélection et renvoie simulated_total sans écriture. Les parts percent restent celles du calcul de référence.
- Conserver base, kind et asOf (instant UTC avec précision microseconde) pour retrouver les versions de taux d’une analyse. La date de coupure concerne seulement les taux. Un changement des commandes peut modifier un rapport recalculé. L’archivage des rapports et des imports sera traité séparément.

Ce calcul serveur n’est pas encore raccordé à l’interface. Les tests de droits utilisent une simulation locale de Supabase Auth. Ne jamais lancer le test de base jetable contre le projet hébergé.

## 07B.5 — profils et historique des imports

Migration attendue : 20261218000317_peran_imports.sql. Avant : 18 tables et 18 protections RLS. Après : 22 et 22. Les quatre tables sont vides à la création. Le rôle authenticated a un accès en lecture réservé aux acheteurs et administrateurs actifs de leur organisation. Aucune écriture depuis le navigateur.

1. import_profiles contient les versions des modèles par organisation, source ERP et mandant, rapport, variante et langue. Pour une modification, créer une nouvelle révision. header_row commence à 1. column_map relie les champs internes aux libellés validés. Exemple fictif : {"orderNumber":"Commande","lineNo":"Poste"}. Les profils précédents doivent être conservés.
2. import_runs lie chaque tentative à la bonne révision. Calculer côté serveur le SHA-256 du fichier complet. Un même contenu peut être prévisualisé plusieurs fois mais appliqué une seule fois par organisation et source, quel que soit le profil. Le classeur entier est considéré comme un seul lot. Un nouvel export peut être différent en octets et identique sur le plan métier.
3. import_issues identifie les erreurs et avertissements par code, champ et ligne Excel. Ne pas y copier le contenu brut des cellules.
4. import_changes conserve dans la transaction les états avant et après d’un poste modifié. Pour une création, l’état initial est NULL. Les états contiennent des données métier sensibles. Définir les règles de rétention avant toute utilisation réelle. La restauration devra vérifier les modifications ultérieures.

Le module src/imports/preview.mts reçoit des en-têtes déjà extraits. Il accepte les colonnes réordonnées et signale les correspondances absentes ou ambiguës. La signature fournie à classifyRows doit couvrir tous les champs métier normalisés, sans numéro de ligne physique. Utiliser uniquement pour un jeu de postes d’une même source. Ne pas confondre réceptions partielles et doublons.

Le module src/db/import-line.mts prépare le journal d’un poste. Le futur service serveur devra authentifier l’acheteur, vérifier son habilitation, contrôler l’empreinte, valider les lignes, verrouiller le lot, appeler auditLine et finaliser le lot dans une même transaction. En cas d’échec, annuler la transaction intégralement avant d’enregistrer le rejet. Ne jamais donner accès au rôle privilégié depuis le client. Le test local vérifie cette annulation en cas de doublon final.

Les profils ne sont pas encore raccordés à l’écran d’import. Reconnaissance automatique des rapports, sélection de la ligne d’en-tête, traitements de masse et annulation interactive restent à développer.

Tests additionnels sans base : node --experimental-strip-types --test tests/import-preview.test.mjs

## 07B.6 — Préférences personnelles et favoris

Chaque ligne appartient à un utilisateur dans une organisation. Sous le rôle authenticated, seuls les membres actifs voient et modifient leurs propres réglages et favoris, y compris les lecteurs. Un administrateur de l’organisation ne peut pas consulter les favoris des autres via ces politiques. Les tests locaux simulent auth.uid() dans PostgreSQL. La connexion privilégiée de diagnostic ne doit jamais servir telle quelle pour les requêtes des utilisateurs.

- user_preferences stocke le thème, la langue, les animations, le mode du graphique et le bureau. Une devise NULL signifie que l’application doit reprendre la devise de référence de l’organisation. Le choix de devise ne modifie aucun taux.
- layout version 1 associe un identifiant de module à left, top, width, height et state (open, minimized ou closed). À la restauration, ne traiter que les modules connus et recadrer les fenêtres selon l’écran disponible. Ne jamais placer de données d’achat dans le bureau.
- favorite_suppliers et favorite_items interdisent les doublons par membre et les références à une autre organisation. Supprimer une préférence réinitialise les réglages sans effacer les favoris. Retirer un favori conserve la fiche correspondante.

Cette migration ne transfère aucune donnée du navigateur. Le raccordement à Auth et à l’interface reste à faire.

## 07C.1 — Hermin Co., jeu de démonstration

La migration crée une organisation réservée à la démo, sans utilisateur, sans accès public et sans changement de structure. Elle ne modifie aucune organisation existante. Une réexécution conserve les données telles quelles, même en cas de modification ultérieure. Le script de contrôle sert à repérer les écarts sur les totaux.

Les montants des cinq fournisseurs fictifs reprennent la démo du navigateur de 2023 à 2026. Deux sites, dix articles, quatre commandes par an et par fournisseur, deux postes par commande et une réception par poste. Les taux budgétaires simulés utilisent 1 EUR pour 1,10 USD ou 0,80 GBP. Le champ recorded_by des huit taux contient un identifiant technique fictif réservé au jeu de données. Le total additionne uniquement les postes commandés, sans ajouter les réceptions.

Les seize postes PP-121 ont une désignation d’opération et un code source absent. Le lien avec l’article est fourni par le jeu de test pour contrôler le futur rapprochement automatique.

Après application autorisée, exécuter `node --env-file=.env.local scripts/check-demo.mts`. Résultat attendu, 80 commandes, 160 postes, 16 codes source absents et 10 620 000,00 EUR. Ce contrôle en lecture seule utilise la connexion de diagnostic. Ne pas exposer cette connexion à une route publique. Le navigateur conserve sa démo locale pour cette étape.

## 07C.2 — Contrôle local des achats depuis Next.js

Lancer `yarn dev --hostname 127.0.0.1` puis ouvrir http://127.0.0.1:3000/demo-check (adapter le port si besoin). Garder le serveur de développement sur son ordinateur. La page est désactivée en production. Aucune migration à appliquer.

Le composant serveur lit uniquement les agrégats de la démo dans une transaction en lecture seule. La requête utilise la base configurée dans .env.local, éventuellement distante. Aucun identifiant d’organisation ne vient du navigateur. La connexion de diagnostic reste privilégiée et ne doit pas servir de modèle aux futures routes utilisateur.

Les postes non supprimés sont convertis en euros au taux budgétaire annuel puis regroupés par exercice, fournisseur, article et catégorie. Les montants sont comparés en centimes aux 40 groupes de la démo initiale. Un écart, un groupe absent, un doublon ou un taux manquant interrompt l’affichage. La page ne remplace jamais les résultats manquants par la démo locale. Ce test contrôle les agrégats et le nombre de postes par groupe, pas chaque poste individuel.

Le bureau principal reste inchangé. Pour vérifier séparément les nombres de commandes et de postes, utiliser `node --env-file=.env.local scripts/check-demo.mts`.

## 07C.3 — Bureau connecté en développement

Lancer `yarn dev --hostname 127.0.0.1` et ouvrir http://127.0.0.1:3000/demo-db ou suivre le lien depuis /demo-check. Le bouton de visite habituel sur / conserve le jeu local. Aucune migration à effectuer.

Le serveur lit les 40 groupes et leurs chemins de classement à l’ouverture de la page. Pour relire PostgreSQL, actualiser la page, ce qui efface aussi les imports temporaires. Une erreur de lecture ou un écart avec le jeu fictif bloque ce bureau. Le contrôle strict des cinq chemins est réservé à la démo v1, qui comporte une seule sous-catégorie par catégorie.

Vérifier 3 360 000 € en 2026 puis revenir à toutes les années. Dans Familles, suivre Achats indirects → Logistics → Transport. Dans Fournisseurs, ouvrir PP-100 depuis Splann Logistics. Le sélecteur de source permet de revenir à Hermin Co. après un import local.

Les deux démos partagent les mêmes favoris fictifs dans ce navigateur. Les classements manuels et les fichiers restent en mémoire. Aucun changement de l’interface n’est enregistré dans Supabase. Garder la connexion de diagnostic côté serveur et le serveur de développement sur la boucle locale.

## 07D.1 — Test de Supabase Auth en développement

Installer le SDK avec `yarn add --exact @supabase/supabase-js@2.120.1` et versionner package.json avec yarn.lock. Cette version nécessite Node 22 ou supérieur. Le paquet supabase déjà installé est la CLI.

Configurer NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY dans .env.local en conservant la configuration PostgreSQL. Seules l’URL publique du projet et sa clé publiable sb_publishable_ sont attendues. Aucune clé secrète dans les variables NEXT_PUBLIC_. Vérifier avec `git check-ignore .env.local` et ne jamais versionner ce fichier.

Redémarrer avec `yarn dev --hostname 127.0.0.1`. À la racine /, ouvrir Connexion. Utiliser uniquement un compte de test Supabase Auth existant et confirmé dans ce projet. Une connexion réelle ouvre une session sur Supabase et peut générer un événement dans le journal Auth. Le mot de passe PostgreSQL, le compte du tableau de bord Supabase et le compte de l’application sont distincts.

1. Tester une saisie incorrecte. Vérifier le message générique et l’effacement du mot de passe.
2. Tester une connexion valide. Vérifier l’adresse affichée et le bouton de vérification. La démo reste indépendante.
3. Fermer le dialogue, rouvrir Mon compte, puis choisir Se déconnecter. Le formulaire doit réapparaître. En cas d’erreur de déconnexion, réessayer avant de fermer l’onglet.
4. Le formulaire Auth est limité au développement. L’inscription et les droits d’organisation restent à développer.

Le SDK appelle signInWithPassword puis getUser. Aucun jeton n’est déposé par ce module dans le stockage persistant. Une actualisation perd la session locale, sans la révoquer à distance. Utiliser la déconnexion explicite avant d’actualiser. Le bouton de sortie du bureau ferme seulement la démo. L’adresse affichée décrit la dernière vérification, jamais une autorisation côté serveur. Les futures routes devront valider la session et les appartenances indépendamment.

## 07D.2 — Premier administrateur de Peran Purchasing

La migration crée uniquement une organisation vide, distincte de la démo. Elle s’arrête en cas de collision de nom ou d’identifiant. Aucun identifiant personnel dans Git. Les 25 tables et leurs politiques restent inchangées.

Depuis Git Bash, lancer `node --env-file=.env.local scripts/check-admin.mts`. Copier le User UID du compte de test depuis Authentication → Users puis saisir son adresse localement. Aucun mot de passe demandé. Le script contrôle le projet et la correspondance avec un compte confirmé. La vérification utilise une transaction en lecture seule.

- WAITING_FOR_MIGRATION signifie que le compte correspond et que l’organisation reste à créer.
- READY signifie que l’organisation existe sans membre.
- ALREADY_ADMIN signifie que le compte est déjà le seul membre et administrateur actif.
- ACCOUNT_MISMATCH indique un compte non éligible ou une paire UID et e-mail incorrecte.
- WORKSPACE_NOT_EMPTY et WORKSPACE_MISMATCH bloquent les conflits. Ne pas supprimer de membre pour contourner ce contrôle.
- WRONG_PROJECT ou CHECK_FAILED demandent de vérifier la connexion, la cible et les droits. Ne jamais communiquer l’URI PostgreSQL.

Après simulation et accord, appliquer la migration via la CLI Supabase puis relancer le contrôle. Seulement après accord pour attribuer le rôle et statut READY, utiliser le même script avec --apply. Il redemande le compte et une confirmation locale ADMIN, vérifie les conditions dans la transaction et ajoute une seule ligne dans peran.memberships. Il prend brièvement un verrou sur les écritures des appartenances. ADMIN_CREATED confirme l’insertion. Le contrôle sans option doit ensuite renvoyer ALREADY_ADMIN.

Ce script ponctuel utilise la connexion privilégiée du poste de développement. Ne pas l’exposer à une route Web. Les droits concernent uniquement cette organisation. Aucun rôle Supabase, aucune appartenance à Hermin Co. et aucun accès depuis l’interface ne sont ajoutés.

## 07D.3 — Session et organisations en développement

Cette étape remplace la session en mémoire de 07D.1. Installer `yarn add --exact @supabase/ssr@0.12.7` en conservant @supabase/supabase-js 2.120.1. Versionner package.json et yarn.lock. Aucune migration à appliquer. Conserver les variables Auth et PostgreSQL dans .env.local et démarrer avec `yarn dev --hostname 127.0.0.1`.

Ouvrir http://127.0.0.1:3000/ et se connecter avec le compte existant. Vérifier le nom et le rôle dans Mon compte, fermer le dialogue, actualiser la page, puis vérifier à nouveau. Après déconnexion et actualisation, le bouton Connexion doit réapparaître. Toujours utiliser le même hôte. Les cookies sont partagés entre les ports d’un hôte, éviter les autres services locaux non fiables.

Le navigateur fait un POST sur /api/account. La route accepte uniquement les requêtes JSON de même origine sur localhost ou 127.0.0.1 en développement HTTP. Le serveur gère les cookies HttpOnly SameSite Strict avec une durée de huit heures par écriture. Une actualisation du jeton peut renouveler ce délai. Quitter la démo laisse la session ouverte. Utiliser Se déconnecter sur l’accueil pour terminer la session. Si la connexion échoue, vérifier les variables et la connexion de Node vers Supabase Auth et PostgreSQL sans désactiver TLS.

Le serveur vérifie l’identité via getUser et relit les appartenances actives sous le rôle authenticated dans une transaction PostgreSQL en lecture seule. La sélection dans Mon compte reste locale et revient à la première organisation par ordre alphabétique après rechargement. Ce choix ne donne aucun droit. Les futurs accès métier devront vérifier chaque organisation demandée côté serveur.

L’accueil indique l’organisation et le rôle, sans charger de commandes. Les deux démos restent séparées. Cette route locale est désactivée en production. Ne pas publier la connexion de diagnostic. Prévoir un rôle SQL dédié à privilèges minimaux et une configuration HTTPS avant de développer l’accès hébergé.

## 07D.4 — Préférences et favoris de l’organisation

Aucune nouvelle dépendance ni migration. Depuis le serveur de développement sur 127.0.0.1, ouvrir / puis Mon compte. Choisir l’organisation avant de modifier les réglages. La simple consultation ne sauvegarde aucune préférence.

- Enregistrer mes préférences écrit le thème, la langue, l’animation des montants et le mode des graphiques dans peran.user_preferences. Les montants sont déjà en euros. Ce choix n’effectue aucune conversion et ne modifie aucun taux. Le formatage des graphiques concerne les légendes de Dépenses et Familles.
- Les commandes rapides du bureau sont temporaires pour un compte connecté. Le profil enregistré est relu à la connexion et après actualisation. La position des fenêtres reste gérée dans le navigateur.
- Sous Favoris, choisir le type et saisir le code exact, zéros compris. Chaque ajout ou retrait explicite modifie uniquement le lien personnel. Un retrait ne supprime pas la fiche. Une organisation sans catalogue ne peut pas encore avoir de favoris. Les étoiles des démos et des fichiers locaux restent indépendantes.
- La route locale vérifie le compte, l’appartenance active et le rôle SQL authenticated. Elle accepte uniquement les réglages prévus ou un seul ajout/retrait par requête. En cas de coupure pendant une écriture, actualiser pour contrôler le résultat.

En développement avec .env.local pointant vers le projet hébergé, les sauvegardes sont réelles. Tester uniquement après validation de ces écritures. Essai proposé : choisir le thème clair, la langue anglaise, les montants en euros et les animations désactivées. Enregistrer, recharger et contrôler les légendes du bureau de démo. Rétablir les réglages souhaités et enregistrer à nouveau.

## 07D.5 — Mon bureau

Aucune migration et aucune dépendance supplémentaire. En développement, depuis /, fermer Mon compte après connexion et ouvrir Mon bureau. Le bouton Accueil permet de revenir aux choix sans se déconnecter. Le rechargement complet revient aussi à l’accueil. Les démonstrations restent accessibles séparément.

- La route locale vérifie l’appartenance active à l’organisation. Le bureau charge ses indicateurs en lecture seule avec un instantané cohérent. Le bouton Actualiser relit les données. Un changement d’organisation ferme le bureau en cours.
- Dépenses indique le nombre de commandes ayant au moins un poste actif, le nombre de postes actifs et les montants nets par devise d’origine sur toutes les périodes. Aucune réception ni conversion implicite. Les compteurs des répertoires sont cliquables.
- Fournisseurs, Articles et Familles affichent les 50 premières fiches par répertoire et leur nombre total. Un répertoire vide propose un modèle CSV (UTF-8, séparateur point-virgule). Les en-têtes sont indicatifs pour préparer le catalogue. Le dépôt de fichiers et la création de fiches ne sont pas activés ici.
- Test : vérifier les zéros dans une organisation vide, ouvrir Articles et télécharger le modèle. Réduire puis restaurer la fenêtre. Revenir à l’accueil puis ouvrir la démo pour comparer les deux espaces.

La consultation ne modifie aucune donnée d’achat. Les réglages de Mon compte restent enregistrables comme dans le patch précédent.

## 08A — Première fiche fournisseur

Appliquer le patch après 07D.5. Aucune dépendance supplémentaire. Simuler la migration 20261218125828_peran_create_supplier.sql et attendre validation avant application. Elle autorise uniquement l’insertion du code, du nom et de l’organisation sous contrôle RLS. Elle ne crée aucune fiche. Les membres actifs admin et buyer peuvent créer, les lecteurs restent en consultation. La démo Hermin Co. est exclue.

Dans Mon bureau → Fournisseurs, ouvrir Nouveau fournisseur. Saisir un code texte de 1 à 80 caractères et un nom de 1 à 200 caractères. Les espaces de début et fin sont retirés. Vérifier la fiche et le nom de l’organisation puis corriger ou annuler sans écrire. Seule la confirmation déclenche l’insertion. Le code est unique par organisation, sensible à la casse et aux zéros initiaux. Plusieurs établissements peuvent porter le même nom. Ce premier code de catalogue ne remplace pas un futur rapprochement entre plusieurs ERP.

Après autorisation d’écrire, tester avec une référence fictive libre. Vérifier le compteur puis tenter le même code avec un autre nom. La fiche initiale doit rester intacte. Aucune modification ni suppression dans cette version. Après une coupure, actualiser avant de réessayer. Le répertoire affiche les 50 premières fiches triées par code. Le compteur et le message de confirmation couvrent aussi les ajouts hors de cette liste.

## 08B — Répertoire fournisseurs

Après le patch 08A, simuler la migration 20261218132200_peran_supplier_archive.sql. Attendre la validation avant application. Le bureau mis à jour dépend des colonnes archived et revision. Les fournisseurs existants commencent actifs en révision 1. La migration ajoute un déclencheur de révision et autorise la modification du nom et du statut par les administrateurs et acheteurs actifs, hors démo. Aucun droit de suppression ou de changement du code.

Le répertoire propose deux listes de 25 fiches par page. Rechercher un fragment de nom ou de code puis valider avec Entrée ou la loupe. Le filtre reste actif entre les listes. Ouvrir une ligne pour voir le code, le nom, les articles distincts liés au fournisseur et le nombre de commandes liées (tous en-têtes, indépendamment du statut des postes). Le compteur du bureau porte uniquement sur les fournisseurs actifs.

L’archivage conserve les liens de catalogue, les commandes, les favoris et le code réservé. Il ne bloque pas à lui seul un futur import ERP. Une fiche archivée doit être réactivée avant de la renommer dans l’interface. Une mise à jour concurrente entraîne une demande d’actualisation. La révision évite l’écrasement depuis cette interface et ne constitue pas un journal des anciennes valeurs.

Après autorisation, utiliser une fiche fictive pour tester le changement de nom, l’archivage, la réactivation et le retour au nom initial. Si une recherche ne retrouve plus la fiche après renommage, effacer le filtre.

## 08C — Établissements et contacts

Prérequis 08B appliqué. Simuler la migration 20261218133321_peran_supplier_locations.sql et attendre validation avant application. Le bureau connecté reste limité au développement. Une application lancée sur le PC peut écrire dans la base distante configurée.

La table supplier_locations décrit les établissements externes. Les tables sites et supplier_sites décrivent les sites de l’organisation acheteuse et leurs liens aux fournisseurs. La migration ajoute deux champs facultatifs à supplier_contacts pour la fonction et l’établissement. Les contacts existants restent au niveau du fournisseur. Les membres actifs peuvent consulter ces coordonnées. Seuls les acheteurs et administrateurs actifs peuvent ajouter des entrées hors démo, sur fournisseur actif. Aucune modification ni suppression de coordonnées dans ce patch.

Dans une fiche fournisseur, ouvrir Établissements ou Contacts pour charger les deux listes. Un nouvel établissement exige un code unique chez ce fournisseur (sensible à la casse) et un nom. Un contact exige un nom. Pour le même fournisseur et le même rattachement, l’application refuse de ressaisir le même nom et le même e-mail (sans tenir compte de la casse) avec le même téléphone. Elle ne normalise pas les formats de téléphone. En cas de coupure, rouvrir la fiche avant de réessayer.

Après validation de l’écriture de données fictives, créer un établissement 0007, puis un contact général et un contact affecté à 0007. Rouvrir la fiche et vérifier les deux rattachements. Vérifier le refus du doublon et la consultation en lecture seule après archivage. Réactiver ensuite le fournisseur.

## 08D — Modifier, archiver et réactiver les établissements et contacts

Après 08C, simuler uniquement 20261218135013_peran_directory_updates.sql. Attendre la validation avant application. Aucune nouvelle table. Les fiches existantes démarrent actives en révision 1. Les révisions permettent de détecter un formulaire périmé, sans conserver d’historique des anciennes valeurs.

Dans un fournisseur actif, les acheteurs et administrateurs hors démo peuvent modifier les coordonnées et déplacer un contact entre établissements du même fournisseur. Le code établissement reste réservé et non modifiable. Les compteurs de rubrique comprennent les archives. Le filtre Actifs est sélectionné à l’ouverture. Une fiche archivée reste consultable et doit être réactivée avant modification. Si un doublon est signalé, vérifier également les archives.

Sur des données fictives après autorisation, modifier la ville et la fonction. Tenter d’archiver un établissement avec un contact actif. Vérifier le refus, puis archiver le contact et ensuite l’établissement. Dans Archivés, réactiver l’établissement avant le contact. Vérifier que le rattachement est conservé après rechargement. Pour garder le contact actif pendant la fermeture d’un site, le rattacher d’abord à un autre établissement ou au fournisseur entier.

## 08E — Segmentation achats

Après 08D, simuler uniquement 20261219132425_peran_segmentation.sql. Attendre la validation avant application. Le bureau connecté attend la colonne revision dans families, categories et subcategories. La migration ajoute ces trois colonnes et des règles d’écriture sans créer de table ni renommer les données existantes.

Dans Familles, ouvrir une ligne pour descendre dans la branche et utiliser le chemin en haut pour remonter. Le filtre porte sur les noms au niveau affiché. Les compteurs portent sur toute la branche, même pendant le filtrage. À classer compte les articles sans sous-catégorie. La liste n’est plus limitée aux 50 premières familles. Le bureau charge tous les libellés de segmentation et leurs compteurs à chaque actualisation, sans charger l’ensemble des fiches articles.

Les acheteurs et administrateurs actifs hors démo peuvent créer et renommer. Aucun déplacement ni suppression. Un renommage conserve les identifiants, les liens des articles et les règles de classement. La révision évite d’écraser un renommage concurrent. L’application compare les noms dans une même branche sans tenir compte de la casse et des espaces ordinaires répétés. Les accents restent distinctifs.

Après autorisation, créer une famille fictive Hors production, une catégorie Maintenance et une sous-catégorie Entretien. Renommer Entretien en Espaces verts. Vérifier le refus de ESPACES  VERTS dans la même catégorie, puis recharger le bureau et contrôler le chemin. Les saisies réalisées depuis localhost utilisent la base configurée, potentiellement distante.

## 08F — Catalogue des articles

Après 08E, simuler uniquement 20261219140456_peran_items.sql et attendre validation avant application. Le bureau connecté dépend des deux nouvelles colonnes de peran.items. Les fiches existantes commencent en révision 1, sans note. Les notes sont partagées avec les membres actifs de l’organisation, lecteurs compris. Ne pas y inscrire de secrets. Seuls les acheteurs et administrateurs hors démo peuvent créer et modifier.

Le code est obligatoire, unique par organisation, sensible à la casse et conservé en texte avec ses zéros initiaux. Les espaces aux extrémités sont retirés. Le code est verrouillé après la création. La désignation est obligatoire. Sélectionner un chemin complet dans la liste des sous-catégories ou laisser À classer. Une modification change le catalogue et ses compteurs sans réécrire les commandes. La révision évite d’écraser une modification concurrente et ne constitue pas un historique.

La recherche porte sur les codes et désignations, avec 25 résultats par page. Les filtres restent actifs après une écriture. Si une fiche disparaît après reclassement, effacer la recherche ou choisir Tous les articles. L’archivage et les associations fournisseurs ne sont pas inclus.

Après autorisation, utiliser une référence fictive libre telle que 000042. Ouvrir Familles et Articles, puis créer une fiche avec une note et un chemin existant. Vérifier le compteur, rouvrir la fiche, modifier la désignation et choisir À classer. Tester le filtre, la persistance et le refus du doublon. Une saisie depuis localhost écrit dans la base configurée, potentiellement distante.

## 08G — Multisourcing et historique des conditions

Après 08F, simuler uniquement 20261219141643_peran_sourcing.sql. Attendre la validation avant application. La migration crée peran.sourcing_terms avec RLS et autorise des insertions ciblées dans sites, supplier_sites et supplier_items. Aucun site ni tarif n’est créé pendant la migration. Les liens existants sans conditions restent consultables.

Ouvrir une fiche Article enregistrée, puis Sources et tarifs. S’il manque un site acheteur, un administrateur peut en créer un pour son organisation. Ce site interne est distinct des établissements du fournisseur. Les acheteurs et administrateurs hors démo peuvent associer un fournisseur actif à cet article pour un site acheteur et enregistrer les premières conditions en une transaction. La liste propose 25 fournisseurs à la fois. Rechercher par code exact ou nom pour affiner. Chaque couple article et site accepte plusieurs fournisseurs. La référence fournisseur facultative reste fixe pour ce lien. La fiche fournisseur permet la consultation inverse avec Articles et tarifs. Les membres actifs, lecteurs compris, voient les tarifs de leur organisation.

Le prix est par unité, en EUR, USD ou GBP, sans conversion. Saisir un nombre positif avec un point ou une virgule, sans séparateur de milliers, avec six décimales au maximum. MOQ et multiple sont facultatifs, dans la même unité. Le statut préférentiel exige une qualification approuvée et peut concerner plusieurs sources. Les choix sont informatifs et ne pilotent pas les commandes.

Nouvelles conditions ajoute une version complète, applicable dès l’enregistrement. La fin de validité facultative est inclusive en UTC. Une version expirée reste signalée et ne réactive pas la précédente. Ni programmation à une date future ni modification des anciennes versions. L’historique est chargé à la demande en ouvrant la rubrique. Cliquer à nouveau sur son titre pour actualiser après une modification dans une autre fenêtre. Les commandes et les montants passés ne sont pas recalculés.

Après validation des écritures de test, utiliser des fiches fictives, créer un site si nécessaire et saisir 12,50 EUR par KG puis 13,25 via Nouvelles conditions. Vérifier les deux versions depuis les deux fiches. Ajouter un autre fournisseur sur le même site et vérifier que chaque source conserve ses propres tarifs. Le bureau local utilise la base configurée, potentiellement distante.

## 09A — Explorer les commandes

Appliquer après 08G. Aucune migration, aucune nouvelle dépendance. Depuis le bureau connecté en développement, ouvrir Dépenses puis Explorer les commandes. Choisir Mon organisation pour consulter les postes visibles dans l’organisation active, ou Hermin Co. pour tester les données fictives. Les deux lectures sont distinctes. Les filtres ne permettent pas de choisir librement une autre organisation. La démo est limitée côté serveur à Hermin Co. et DEMO:100. Le module ne modifie aucune donnée.

Les filtres portent sur les postes actifs uniquement. La recherche accepte numéro de commande, fournisseur, site, code ou désignation. Les montants nets signés sont calculés sur toutes les pages et séparés par devise, sans conversion aux taux de la page /demo-check. Les quantités réceptionnées incluent les annulations et restent séparées par unité. Plusieurs mouvements ne multiplient pas le montant commandé. Un tiret indique une donnée absente.

Vérifier sur Hermin Co. les 80 commandes et 160 postes répartis sur 8 pages. Sans code source sélectionne 16 postes avec la désignation OP tournage bague PP-121, déjà associés à PP-121. Sans article associé ne sélectionne aucun poste. En combinant 2026 et tournage, attendre 4 postes. Déplier un poste puis afficher sa commande entière pour retrouver les deux postes actifs du même numéro et de la même source ERP. Revenir aux résultats. Le choix de la source ou la réinitialisation relance la lecture. Une organisation sans commandes reste vide.

Aucun nouvel import, rapprochement automatique ou service utilisateur dans cette étape. Les données de démonstration sont celles déjà chargées par 07.

## 09B — Navigation, favoris et analyse des achats

Appliquer sur 09A. Aucune migration ni dépendance à ajouter. Dans le bureau connecté, Dépenses sélectionne Hermin Co. si l’organisation n’a aucun poste actif lors de l’ouverture. Le bandeau indique la démo. Le catalogue et les favoris du bureau connecté restent ceux de l’organisation. Le bouton Mon organisation permet de revenir à ses propres chiffres. Utiliser le bureau de démo pour le catalogue fictif.

Cliquer sur un libellé pour descendre de la catégorie vers la sous-catégorie, les articles puis les fournisseurs. Les montants correspondent au net commandé hors postes supprimés, toutes années confondues. Cliquer sur un chiffre de la répartition pour basculer entre montants et parts de la branche. Les parts ne sont pas définies quand le total est nul. Le graphique circulaire est masqué pour les montants négatifs. Le fil permet de remonter. Les fiches donnent accès aux commandes du code exact et aux partenaires associés, même sans commande. La commande entière reste consultable depuis chaque poste. Les tarifs négociés et les réceptions ne sont pas ajoutés aux dépenses.

Dans Mon compte, choisir EUR, USD ou GBP. Les analyses du bureau utilisent le dernier taux budgétaire de chaque exercice via EUR. Si un taux manque, le périmètre affiché est ventilé en devises d’origine, sans addition de devises différentes. Les postes de commande restent dans leur devise. Les montants des fichiers locaux sont en euros.

Dans Familles, le dernier niveau ouvre Articles avec le filtre de sous-catégorie. Les étoiles des listes enregistrent les favoris du compte dans l’organisation. Favoris permet de rouvrir une fiche. Les favoris de démonstration sont locaux. Les imports CSV ou XLSX depuis le bureau restent temporaires dans cet onglet. Le format est celui du modèle local (2 Mo, 5 jeux maximum). Après validation de l’aperçu, le bureau local remplace la vue connectée. Le bouton maison recharge l’organisation et efface les jeux locaux. Ne pas importer de données confidentielles. Aucun chargement de fichier vers PostgreSQL.

Contrôler la démo avec 80 commandes et 160 postes, 10 620 000 EUR ou 11 682 000 USD. Explorer Logistics, Transport, PP-100, puis les 16 postes associés. Tester les deux étoiles sur des fiches fictives de son organisation. Pour la suite, prévoir une analyse Pareto ABC cumulée par famille et catégorie, distincte du classement par montant fourni ici.

## 09C — Quantités et réceptions

Patch indépendant de 09B.1, applicable après 09B. Aucun changement de schéma ni écriture. Dans Dépenses, ouvrir Explorer les commandes et choisir le filtre des réceptions. Le détail affiche les mouvements nets par unité. Le résumé porte sur toutes les pages du périmètre filtré. L’ouverture d’une commande entière reprend tous ses postes actifs.

Le reste est calculé par poste avec le maximum entre zéro et la quantité commandée moins les réceptions nettes. Les annulations réduisent le reçu. Les excédents sont isolés et ne compensent pas d’autres postes. Les unités différentes ne sont jamais additionnées. Si la quantité commandée est nulle, si une réception utilise une unité différente ou si le reçu net est négatif, le poste est signalé à vérifier. Les soldes agrégés de l’unité concernée sont alors masqués pour éviter un total incomplet.

Ce solde théorique suppose des mouvements à jour et ne tient pas compte des clôtures manuelles de livraison dans l’ERP. Sans réception enregistrée, tout le poste positif est considéré restant. Il ne s’agit pas d’une mesure des retards. Dans la démo Hermin Co., les 160 postes sont entièrement réceptionnés. Les tests PostgreSQL locaux couvrent également les cas partiels, les annulations, les excédents et les unités incohérentes.
