-- Curses desades per cada usuari. Cadascú només veu i toca les seves.
create table public.preferits (
  usuari uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cursa text not null check (cursa ~ '^[a-z0-9-]{1,100}$'),
  desada timestamptz not null default now(),
  primary key (usuari, cursa)
);

alter table public.preferits enable row level security;

revoke all on public.preferits from anon, authenticated;
grant select, delete on public.preferits to authenticated;
grant insert (cursa) on public.preferits to authenticated;

create policy "veu les seves" on public.preferits for select to authenticated using (usuari = (select auth.uid()));
create policy "desa les seves" on public.preferits for insert to authenticated with check (usuari = (select auth.uid()));
create policy "treu les seves" on public.preferits for delete to authenticated using (usuari = (select auth.uid()));

-- Límit perquè ningú no ompli la base de dades: n'hi ha prou per desar-les totes.
create function public.limit_preferits() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.preferits where usuari = new.usuari) >= 1000 then
    raise exception 'massa curses desades';
  end if;
  return new;
end $$;
revoke execute on function public.limit_preferits() from public, anon, authenticated;
create trigger limit_preferits before insert on public.preferits for each row execute function public.limit_preferits();

-- Esborra el compte de qui la crida i, en cascada, tot el que ha desat.
create function public.esborra_compte() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke execute on function public.esborra_compte() from public, anon;
grant execute on function public.esborra_compte() to authenticated;
