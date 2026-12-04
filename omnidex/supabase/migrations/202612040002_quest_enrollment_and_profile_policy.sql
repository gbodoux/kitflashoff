drop policy if exists "players update own username" on public.profiles;
create or replace function public.generate_weekly_quests() returns integer
language plpgsql security definer set search_path=public as $$
declare v_start date := date_trunc('week',now() at time zone 'UTC')::date; v_count integer:=0;
begin
 insert into public.quests(template_id,title,description,period,target_count,reward_type,reward_amount,period_start,period_end)
 select t.id,t.title,t.description,t.period,t.target_count,t.reward_type,t.reward_amount,v_start,v_start+6
 from public.quest_templates t where t.active and t.period='weekly'
 on conflict(template_id,period_start) do nothing;
 get diagnostics v_count = row_count;
 insert into public.quest_progress(user_id,quest_id)
 select p.id,q.id from public.profiles p cross join public.quests q
 where q.period_start=v_start on conflict(user_id,quest_id) do nothing;
 return v_count;
end $$;
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
declare v_start date := date_trunc('week',now() at time zone 'UTC')::date;
begin
 insert into public.profiles(id,username) values(new.id,coalesce(new.raw_user_meta_data->>'username',split_part(new.email,'@',1)));
 insert into public.quest_progress(user_id,quest_id)
 select new.id,q.id from public.quests q where q.period_start=v_start on conflict(user_id,quest_id) do nothing;
 return new;
end $$;
