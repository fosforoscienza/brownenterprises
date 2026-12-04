-- =====================================================================
-- Brown Enterprises · area riservata
-- «Preventivi»: i preventivi salvati da preventivi.html, visibili a tutto
-- il team.
--
-- Prima la bozza stava solo nel localStorage del browser di chi la
-- scriveva. Qui ogni preventivo salvato e' una riga: tutto il team
-- (@brown.internal, be_is_team in sql/categorie.sql) lo vede, lo apre,
-- lo modifica e lo elimina. Chi non e' del team non vede niente.
--
-- - dati: il contenuto del modulo (cliente, voci, note…) com'e' in pagina;
--   cliente, titolo, data e imponibile sono copiati fuori per l'elenco.
-- - updated_at fa da versione: la pagina aggiorna solo se nessun altro ha
--   salvato nel frattempo (update … where updated_at = quello letto).
-- - drive_*: l'ultimo PDF mandato nella cartella Drive dei preventivi
--   (api/preventivo-drive), con il link per riaprirlo.
--
-- Eseguire una sola volta nell'editor SQL di Supabase, dopo categorie.sql.
-- =====================================================================

begin;

create table if not exists public.be_preventivi (
  id             uuid primary key default gen_random_uuid(),
  titolo         text not null default '',
  cliente        text not null default '',
  data           date,
  imponibile     numeric not null default 0,
  dati           jsonb not null,
  created_by     uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by     uuid references auth.users(id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  drive_file_id  text,
  drive_url      text,
  drive_at       timestamptz,
  drive_by       uuid references auth.users(id) on delete set null,
  constraint be_preventivi_dati_check
    check (jsonb_typeof(dati) = 'object' and pg_column_size(dati) <= 200000),
  constraint be_preventivi_titolo_check check (char_length(titolo) <= 300),
  constraint be_preventivi_cliente_check check (char_length(cliente) <= 200)
);

create index if not exists be_preventivi_updated_idx
  on public.be_preventivi (updated_at desc);

comment on table public.be_preventivi is
  'Preventivi su carta intestata salvati da preventivi.html, condivisi con tutto il team.';

-- Chi modifica e quando: lo scrive il database, non il browser.
-- L'invio a Drive (solo le colonne drive_*) non conta come modifica.
create or replace function public.be_preventivi_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
    new.updated_by := auth.uid();
    new.updated_at := clock_timestamp();
    if new.drive_file_id is not null then
      new.drive_by := auth.uid();
      new.drive_at := now();
    end if;
    return new;
  end if;

  new.created_by := old.created_by;
  new.created_at := old.created_at;
  if (new.dati, new.titolo, new.cliente, new.data, new.imponibile)
     is not distinct from (old.dati, old.titolo, old.cliente, old.data, old.imponibile) then
    new.updated_by := old.updated_by;
    new.updated_at := old.updated_at;
  else
    new.updated_by := auth.uid();
    new.updated_at := clock_timestamp();
  end if;
  if new.drive_file_id is distinct from old.drive_file_id then
    new.drive_by := auth.uid();
    new.drive_at := now();
  else
    new.drive_by := old.drive_by;
    new.drive_at := old.drive_at;
  end if;
  return new;
end;
$$;

drop trigger if exists be_preventivi_touch on public.be_preventivi;
create trigger be_preventivi_touch
  before insert or update on public.be_preventivi
  for each row execute function public.be_preventivi_touch();

alter table public.be_preventivi enable row level security;

revoke all on table public.be_preventivi from anon, authenticated;
grant select, insert, update, delete on table public.be_preventivi to authenticated;

drop policy if exists be_preventivi_select on public.be_preventivi;
create policy be_preventivi_select on public.be_preventivi
  for select to authenticated
  using (public.be_is_team(auth.uid()));

drop policy if exists be_preventivi_insert on public.be_preventivi;
create policy be_preventivi_insert on public.be_preventivi
  for insert to authenticated
  with check (public.be_is_team(auth.uid()));

drop policy if exists be_preventivi_update on public.be_preventivi;
create policy be_preventivi_update on public.be_preventivi
  for update to authenticated
  using (public.be_is_team(auth.uid()))
  with check (public.be_is_team(auth.uid()));

drop policy if exists be_preventivi_delete on public.be_preventivi;
create policy be_preventivi_delete on public.be_preventivi
  for delete to authenticated
  using (public.be_is_team(auth.uid()));

commit;
