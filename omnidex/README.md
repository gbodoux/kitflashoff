# OMNIDEX

Jeu de cartes encyclopédique — base applicative Next.js + Supabase, conçue pour être déployée sur Vercel.

## Démarrage
1. `npm install`
2. Copier `.env.example` vers `.env.local` et renseigner les clés Supabase.
3. Appliquer les migrations dans `supabase/migrations/` dans l'ordre.
4. `npm run dev`

## Modules inclus
- Auth Supabase et profils avec rôles `founder`, `admin`, `developer`, `moderator`, `player`.
- Quêtes quotidiennes/hebdomadaires, génération hebdomadaire par cron Vercel, suivi de progression et récompenses via RPC transactionnelle.
- Catalogue de cartes, collections, boosters (simulation sans paiement), guildes et arène de démonstration.
- Console staff : ajout rapide d'une carte, import JSON en lot, attribution de cartes avec motif obligatoire et journal d'audit.
- RLS sur les tables publiques, permissions vérifiées côté serveur par RPC.

## Sécurité / mise en production
- Ne jamais exposer `SUPABASE_SERVICE_ROLE_KEY` dans le navigateur.
- Le premier compte fondateur doit être promu manuellement depuis SQL Editor après inscription, en remplaçant l'email dans la migration de bootstrap.
- Le cron exige `CRON_SECRET` configuré sur Vercel.
- Le catalogue livré est un jeu de données de démonstration, pas 200 000 fiches. Il faut alimenter le catalogue avec des contenus dont les droits d'utilisation sont établis.
- Paiements, enchères en euros et mise de cartes de valeur dans les combats restent désactivés tant qu'un audit juridique et antifraude n'a pas été effectué.

## Déploiement Vercel
Importer le dépôt GitHub et définir le Root Directory sur `omnidex`. Ajouter les variables d'environnement de `.env.example`. `vercel.json` planifie les quêtes chaque lundi à 05:00 UTC.
