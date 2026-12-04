create extension if not exists pgcrypto;
create type public.omnidex_role as enum ('founder','admin','developer','moderator','player');
create type public.quest_period as enum ('daily','weekly','seasonal','one_time');
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,username text unique,role public.omnidex_role not null default 'player',xp bigint not null default 0 check(xp>=0),created_at timestamptz not null default now());
create table public.cards(id uuid primary key default gen_random_uuid(),slug text unique,name text not null,category text not null default 'Découverte',description text not null default '',image_url text,rarity text not null default 'common' check(rarity in ('common','uncommon','rare','epic','legendary','exceptional','chromatic')),is_active boolean not null default true,is_chromatic_eligible boolean not null default false,created_by uuid references auth.users(id),created_at timestamptz not null default now());
create table public.user_cards(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,card_id uuid not null references public.cards(id),source text not null default 'discovery',granted_by uuid references auth.users(id),created_at timestamptz not null default now());
create index user_cards_owner_idx on public.user_cards(user_id);
create table public.quest_templates(id uuid primary key default gen_random_uuid(),title text not null,description text not null,period public.quest_period not null default 'weekly',target_count integer not null check(target_count>0),reward_type text not null default 'xp',reward_amount integer not null default 100,event_key text not null,active boolean not null default true,created_at timestamptz not null default now());
create table public.quests(id uuid primary key default gen_random_uuid(),template_id uuid references public.quest_templates(id),title text not null,description text not null,period public.quest_period not null,target_count integer not null,reward_type text not null,reward_amount integer not null,period_start date not null,period_end date not null,unique(template_id,period_start));
create table public.quest_progress(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,quest_id uuid not null references public.quests(id) on delete cascade,progress integer not null default 0 check(progress>=0),completed_at timestamptz,claimed_at timestamptz,unique(user_id,quest_id));
create table public.guilds(id uuid primary key default gen_random_uuid(),name text not null unique,description text not null default '',created_at timestamptz not null default now());
create table public.guild_members(guild_id uuid references public.guilds(id) on delete cascade,user_id uuid references auth.users(id) on delete cascade,role text not null default 'member',joined_at timestamptz not null default now(),primary key(guild_id,user_id));
create table public.staff_audit_log(id bigint generated always as identity primary key,actor_id uuid references auth.users(id),action text not null,target_user_id uuid references auth.users(id),card_id uuid references public.cards(id),reason text not null,metadata jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into public.profiles(id,username) values(new.id,coalesce(new.raw_user_meta_data->>'username',split_part(new.email,'@',1))); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
create or replace function public.current_staff_role() returns public.omnidex_role language sql stable security definer set search_path=public as $$ select role from public.profiles where id=(select auth.uid()) $$;
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path=public as $$ select coalesce(public.current_staff_role() in ('founder','admin','developer','moderator'),false) $$;
create or replace function public.staff_grant_card(p_user_id uuid,p_card_id uuid,p_reason text) returns uuid language plpgsql security definer set search_path=public as $$
declare v_role public.omnidex_role; v_id uuid;
begin
 select role into v_role from public.profiles where id=(select auth.uid());
 if v_role not in ('founder','admin','developer','moderator') then raise exception 'Permission refusée'; end if;
 if length(trim(coalesce(p_reason,'')))<5 then raise exception 'Un motif de 5 caractères minimum est obligatoire'; end if;
 if not exists(select 1 from public.cards where id=p_card_id and is_active) then raise exception 'Carte introuvable ou inactive'; end if;
 insert into public.user_cards(user_id,card_id,source,granted_by) values(p_user_id,p_card_id,'staff_grant',auth.uid()) returning id into v_id;
 insert into public.staff_audit_log(actor_id,action,target_user_id,card_id,reason) values(auth.uid(),'grant_card',p_user_id,p_card_id,trim(p_reason));
 return v_id;
end $$;
create or replace function public.generate_weekly_quests() returns integer language plpgsql security definer set search_path=public as $$
declare v_start date := date_trunc('week',now() at time zone 'UTC')::date; v_count integer:=0;
begin
 insert into public.quests(template_id,title,description,period,target_count,reward_type,reward_amount,period_start,period_end)
 select t.id,t.title,t.description,t.period,t.target_count,t.reward_type,t.reward_amount,v_start,v_start+6 from public.quest_templates t where t.active and t.period='weekly'
 on conflict(template_id,period_start) do nothing;
 get diagnostics v_count = row_count; return v_count;
end $$;
revoke all on function public.generate_weekly_quests() from public,anon,authenticated;
grant execute on function public.generate_weekly_quests() to service_role;
revoke all on function public.staff_grant_card(uuid,uuid,text) from public,anon;
grant execute on function public.staff_grant_card(uuid,uuid,text) to authenticated;
grant execute on function public.current_staff_role() to authenticated;
grant execute on function public.is_staff() to authenticated;
alter table public.profiles enable row level security; alter table public.cards enable row level security; alter table public.user_cards enable row level security; alter table public.quest_templates enable row level security; alter table public.quests enable row level security; alter table public.quest_progress enable row level security; alter table public.guilds enable row level security; alter table public.guild_members enable row level security; alter table public.staff_audit_log enable row level security;
create policy "profiles readable by signed in" on public.profiles for select to authenticated using(true);
create policy "players update own username" on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()) and role=(select role from public.profiles p where p.id=(select auth.uid())));
create policy "active cards readable" on public.cards for select to anon,authenticated using(is_active or public.is_staff());
create policy "staff add cards" on public.cards for insert to authenticated with check(public.is_staff() and created_by=(select auth.uid()));
create policy "staff edit cards" on public.cards for update to authenticated using(public.is_staff()) with check(public.is_staff());
create policy "own collection readable" on public.user_cards for select to authenticated using(user_id=(select auth.uid()) or public.is_staff());
create policy "quest templates readable" on public.quest_templates for select to authenticated using(active or public.is_staff());
create policy "quests readable" on public.quests for select to authenticated using(true);
create policy "own quest progress readable" on public.quest_progress for select to authenticated using(user_id=(select auth.uid()) or public.is_staff());
create policy "guilds readable" on public.guilds for select to authenticated using(true);
create policy "guild membership readable" on public.guild_members for select to authenticated using(true);
create policy "staff audit readable" on public.staff_audit_log for select to authenticated using(public.current_staff_role() in ('founder','admin','developer'));
grant select on public.profiles,public.cards,public.user_cards,public.quest_templates,public.quests,public.quest_progress,public.guilds,public.guild_members to authenticated;
grant select on public.cards,public.guilds to anon;
grant insert,update on public.cards to authenticated;
grant select on public.staff_audit_log to authenticated;
insert into public.quest_templates(title,description,period,target_count,reward_type,reward_amount,event_key) values
('Première découverte','Découvre 3 cartes','weekly',3,'xp',120,'card_discovered'),
('Curieux du monde','Consulte 10 fiches encyclopédiques','weekly',10,'xp',150,'entry_viewed'),
('Collectionneur','Ajoute 5 cartes à tes albums','weekly',5,'pack',1,'album_card_added'),
('Chasseur de rareté','Découvre une carte rare ou supérieure','weekly',1,'xp',200,'rare_card_found'),
('Explorateur','Ouvre 3 boosters gratuits','weekly',3,'tokens',80,'free_pack_opened'),
('Sociable','Visite une guilde','weekly',1,'xp',100,'guild_visited'),
('Défi du savoir','Termine 4 quêtes','weekly',4,'pack',1,'quest_completed'),
('Régularité','Connecte-toi 4 jours distincts','weekly',4,'xp',180,'daily_login'),
('Archiviste','Complète 2 pages d’album','weekly',2,'xp',220,'album_page_completed'),
('Stratège','Joue 3 duels amicaux','weekly',3,'tokens',100,'friendly_duel_played'),
('Découvreur','Découvre 8 cartes de catégories différentes','weekly',8,'xp',250,'category_discovered'),
('Collection complète','Récupère 12 cartes cette semaine','weekly',12,'pack',2,'card_collected')
on conflict do nothing;
insert into public.guilds(name,description) values('Les Archivistes','Les gardiens des savoirs et des collections.'),('Explorateurs du vivant','Animaux, plantes et biodiversité.'),('Chroniques & légendes','Histoire, civilisations et mythologies.') on conflict(name) do nothing;