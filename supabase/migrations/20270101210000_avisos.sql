-- Avisos per correu quan s'obre la inscripció d'una cursa desada.
-- Els envia la funció supabase/functions/avisos, que el cron crida cada matí.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Qui vol avisos té una fila aquí. `baixa` és el codi de l'enllaç per deixar de rebre'ls.
create table public.avisos (
  usuari uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  des_de timestamptz not null default now(),
  baixa uuid not null unique default gen_random_uuid()
);
alter table public.avisos enable row level security;
revoke all on public.avisos from anon, authenticated;
grant select (usuari), insert (usuari), delete on public.avisos to authenticated;
create policy "veu el seu" on public.avisos for select to authenticated using (usuari = (select auth.uid()));
create policy "activa el seu" on public.avisos for insert to authenticated with check (usuari = (select auth.uid()));
create policy "treu el seu" on public.avisos for delete to authenticated using (usuari = (select auth.uid()));

-- Fora de l'esquema públic, l'API no hi arriba.
create schema intern;
revoke all on schema intern from public, anon, authenticated;
create table intern.inscripcions (
  cursa text primary key,
  vista timestamptz not null default now()
);
create table intern.avisos_enviats (
  usuari uuid not null references auth.users (id) on delete cascade,
  cursa text not null,
  enviat timestamptz not null default now(),
  primary key (usuari, cursa)
);

-- Rep les curses amb inscripció oberta, apunta les noves i diu a qui cal avisar.
-- Només s'avisa del que s'ha obert després de desar la cursa i d'activar els avisos.
create function public.avisos_pendents(obertes text[])
returns table (usuari uuid, correu text, baixa uuid, curses text[])
language plpgsql security definer set search_path = '' as $$
begin
  -- La primera vegada, les que ja hi són no són cap novetat.
  insert into intern.inscripcions (cursa, vista)
    select distinct o, case when exists (select 1 from intern.inscripcions) then now() else '-infinity'::timestamptz end
    from unnest(obertes) o
    on conflict do nothing;
  return query
    select a.usuari, u.email::text, a.baixa, array_agg(p.cursa order by p.cursa)
    from public.avisos a
    join auth.users u on u.id = a.usuari and u.email_confirmed_at is not null
    join public.preferits p on p.usuari = a.usuari and p.cursa = any (obertes)
    join intern.inscripcions i on i.cursa = p.cursa
    where i.vista > greatest(p.desada, a.des_de, now() - interval '7 days')
      and not exists (select 1 from intern.avisos_enviats e where e.usuari = a.usuari and e.cursa = p.cursa)
    group by a.usuari, u.email, a.baixa
    order by min(i.vista), a.usuari
    limit 100;
end $$;

create function public.avisos_fets(qui uuid, quines text[]) returns void
language sql security definer set search_path = '' as $$
  insert into intern.avisos_enviats (usuari, cursa) select qui, unnest(quines) on conflict do nothing;
$$;

revoke execute on function public.avisos_pendents(text[]), public.avisos_fets(uuid, text[]) from public, anon, authenticated;
grant execute on function public.avisos_pendents(text[]), public.avisos_fets(uuid, text[]) to service_role;
grant select, delete on public.avisos to service_role;

-- Tres passades de cent correus: si no queda res per enviar, no fan res.
-- El secret `avisos_clau` del Vault ha de ser el mateix que AVISOS_CLAU a la funció.
select cron.schedule('avisos', '0,10,20 7 * * *', $$
  select net.http_post(
    url := 'https://bnukslavwrwpbnxmxwsq.supabase.co/functions/v1/avisos',
    headers := jsonb_build_object('content-type', 'application/json', 'x-clau', (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_clau')),
    body := '{}'::jsonb,
    timeout_milliseconds := 140000
  )
$$);
