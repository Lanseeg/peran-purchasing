# PERAN 17 — Qualifications

Dans **Référentiels**, ouvrez une fiche puis **Qualifications associées** pour limiter la liste à son indice. L’onglet **Qualifications** donne accès à l’ensemble de l’entreprise. Les compteurs filtrent les dossiers par échéance. Le menu des statuts donne accès à tous les autres cas.

1. Sélectionnez **Nouvelle qualification**, recherchez un fournisseur actif puis sélectionnez-le dans la liste.
2. Choisissez un document en vigueur et précisez le périmètre. Par exemple, pour une spécification de traitement de surface, choisissez **Procédé spécial** et indiquez « Anodisation sur alliages, ligne 2 ». Pour une matière, précisez la nuance et si nécessaire le site. Le périmètre est un texte libre.
3. Choisissez une décision. L’approbation exige un justificatif et une date de début. La fin est facultative et incluse. Une date future donne le statut **À venir**. L’indicateur à 30 jours et les statuts sont calculés à l’ouverture ou à l’actualisation, selon la date de la base. Aucun courriel automatique.
4. Utilisez **Nouvelle décision** pour renouveler ou bloquer la qualification. La dernière décision enregistrée remplace immédiatement la précédente dans la liste, même si sa validité débute plus tard. L’historique conserve les dates, les références des justificatifs et les restrictions.
5. Le statut **À revoir** indique que le fournisseur ou l’indice est archivé. Le dossier reste consultable. Pour un nouvel indice, enregistrez une nouvelle qualification après examen. Une décision technique ne change pas les conditions d’achat, les commandes ou la note du fournisseur.

Les acheteurs et les administrateurs peuvent enregistrer des décisions. Les lecteurs peuvent consulter les dossiers. La migration `20261225091000_peran_technical_qualifications.sql` vient après la migration du patch 16. Les deux sont nécessaires pour ouvrir le module complet. Les scénarios SQL sont inclus dans `tests/organizations-local.mts` pour une base de test jetable.
