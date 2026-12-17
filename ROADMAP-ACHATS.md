# Peran Purchasing — suivi des achats

- [x] 04 et 05 — fiches et favoris.
- [x] 06 — familles, catégories et sous-catégories. Classement par libellé exact dans la session et proposition à confirmer entre imports. Le classement reste distinct du libellé source.
- [ ] 07 — Supabase, Drizzle, identifiants stables, règles versionnées par organisation, isolation des données et permissions dès la création des tables.
- [ ] 08 — édition des fiches et des règles, historique des changements, responsables et exceptions par article.
- [ ] 09A — lire d’abord les en-têtes en première ligne. Si besoin, détecter un préambule, proposer la ligne et laisser la corriger. Ignorer les lignes seulement formatées.
- [ ] 09B — profils par organisation, système SAP, transaction, vue, langue et variante. Demander confirmation pour les champs ambigus ou manquants et les postes inconnus. Mémoriser les choix validés. Tester les variantes locales des dates et des nombres.
- [ ] 09C — ME2N, ME2L, ME80FN et autres profils. Pour la sous-traitance sans code, suggérer une référence depuis la désignation, conserver la valeur source et faire valider les ambiguïtés. Utiliser uniquement des exemples fictifs.
- [ ] 09D — prévisualisation, validation, historique et reprise des imports. Dédupliquer au bon niveau de détail. Distinguer engagements, réceptions et factures. Un second import identique ne doit modifier aucun total.
- [ ] 09E — conserver devise et montant d’origine, taux daté, convention de cotation et montant EUR. Bloquer les conversions sans taux. Administration et délégation explicite, journal des changements.
- [ ] 09F — module Currency Exposure. Répartition EUR, USD, GBP et autres devises sur une base commune, simulation à prix et quantités constants sans réécriture de l’historique.
- [ ] 10 à 14 — Pareto ABC, attractivité et dépendance, Kraljic, comparaison en bulles, gestion des comptes et des autorisations.
