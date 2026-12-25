# PERAN 16 — Référentiels

Depuis le bureau d’une entreprise, ouvrez **Référentiels**. Les lecteurs peuvent effectuer une recherche, consulter les exigences et ouvrir les liens. Les acheteurs et les administrateurs peuvent également publier et archiver les documents. La démonstration reste en lecture seule.

1. Sélectionnez **Ajouter un document**, puis **Spécification client** ou **Référentiel technique**.
2. Renseignez l’émetteur, la référence, l’indice et le titre. Vous pouvez préciser le périmètre, les exigences et l’adresse HTTPS du document dans votre gestion documentaire. PERAN conserve le lien. Les droits de consultation du fichier restent gérés par le service documentaire. Évitez les liens contenant des jetons d’accès.
3. Pour remplacer un document, ouvrez sa fiche et choisissez **Nouvel indice**. Vérifiez le contenu et ajoutez le lien du nouvel indice. L’opération archive la version précédente et publie la nouvelle en une seule transaction. Une référence ne peut avoir qu’un indice en vigueur par entreprise, type et émetteur. Les indices déjà publiés ne sont pas réutilisables.
4. **Archiver** retire un document de la liste courante après confirmation. Les archives restent consultables.

La migration `20261225090000_peran_technical_documents.sql` crée le registre. Elle ne modifie ni les commandes ni les données issues des imports. Vérifiez la liste des migrations en attente avant toute application à une base partagée.
