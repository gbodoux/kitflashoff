1. Crée ton compte OMNIDEX depuis la page web après avoir configuré Supabase.
2. Dans Supabase → SQL Editor, remplace TON_UUID par l'identifiant de ton compte visible dans Authentication → Users, puis exécute :

```sql
update public.profiles set role = 'founder' where id = 'TON_UUID';
```

Rôles : founder = propriétaire et gouvernance ; admin = gestion globale ; developer = outils techniques et catalogue ; moderator = modération et cartes de compensation ; player = joueur standard.

La première version du schéma autorise les quatre rôles staff à ajouter des cartes et à attribuer une carte. Les permissions fines restent à renforcer côté SQL avant ouverture publique. Ne donne jamais le rôle founder à un tiers.

Après création du projet Supabase : applique les migrations dans l'ordre, configure les variables d'environnement sur Vercel, puis lance select public.generate_weekly_quests(); une première fois dans SQL Editor.
