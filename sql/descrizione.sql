-- =====================================================================
-- Brown Enterprises · area riservata
-- Descrizione delle carte: un testo con grassetto, corsivo ed elenco
-- puntato, che si scrive creando la carta e si modifica aprendola.
-- Sulla scheda nella colonna non si vede il testo, solo un piccolo segno
-- che la descrizione c'e'.
--
-- Il testo e' salvato come HTML ridotto a pochi tag (b, i, ul, li, div,
-- br) senza attributi: app.html lo ripulisce prima di salvarlo e di nuovo
-- prima di mostrarlo, quindi un valore scritto da un altro client non
-- porta script o attributi in pagina.
--
-- Nessuna policy nuova: la colonna sta in be_cards e vale quello che gia'
-- vale per la riga (chi vede o modifica la carta vede o modifica anche la
-- descrizione).
--
-- Eseguire una sola volta nell'editor SQL di Supabase.
-- =====================================================================

alter table public.be_cards
  add column if not exists description text;

-- Un tetto generoso, solo per non salvare per sbaglio un incolla enorme.
alter table public.be_cards
  drop constraint if exists be_cards_description_len;
alter table public.be_cards
  add constraint be_cards_description_len
  check (description is null or char_length(description) <= 20000);

comment on column public.be_cards.description is
  'Descrizione della card in HTML ridotto (b, i, ul, li, div, br, senza attributi), ripulito da app.html.';
