# Brown Enterprises

Il sito di [Brown Enterprises](https://www.brownenterprises.it/), società di
comunicazione e divulgazione scientifica di Senigallia, e l'area riservata
del team, **Mario Project Manager**.

![Home su mobile](screenshots/mobile-home.jpg)

## Cosa c'è dentro

| Parte | Dove | Cosa fa |
|---|---|---|
| Sito pubblico | `index.html`, `en/`, `product/`, `software/` | Mirror statico del vecchio sito WordPress, in italiano e inglese, installabile come PWA |
| Area riservata | `login.html`, `app.html` | Progetti in categorie (più Personale, Preferiti e Archiviati) e schede, Archivio, Panoramica, scadenze e il calendario condiviso «Chi fa cosa» |
| Preventivi | `preventivi.html`, `img/preventivi/` | Preventivi sulla carta intestata Brown (dal design Canva «preventivo brown»), salvati per tutto il team, da stampare o mandare in PDF nella cartella Drive dei preventivi; serve il login di Mario |
| Strumenti | `strumenti/` | Pagine di lavoro raggiungibili solo col link e nascoste ai motori di ricerca, come il simulatore del budget dei laboratori STEM, il confronto delle graduatorie dei festival della Regione Marche e la ripartizione delle spese per millesimi |
| Funzioni | `api/` | Feed `.ics` per Apple Calendar, lettura dei calendari pubblici iCloud riepilogo email giornaliero dei task e invio dei preventivi a Drive |
| Database | `sql/` | Le modifiche allo schema Supabase, da eseguire a mano |
| Test | `tests/` | Test delle funzioni e del calendario |

Non c'è nessun bundler e nessuna dipendenza da installare: i file vengono
pubblicati così come sono.

## Dove gira

- **Sito e funzioni**: Vercel. Ogni merge su `main` va in produzione; gli
  altri branch hanno un'anteprima. `build.sh` lega la cache del service
  worker al commit.
- **Database**: Supabase self-hosted sul Mac mini dell'ufficio, raggiungibile
  su `https://api.fosforo.info` attraverso un Cloudflare Tunnel. Lo stack è
  `~/Software/supabase-local` sul Mac mini (database nel container
  `supabase-db`, Postgres 17).

## Lavorare in locale

Il sito si apre con un qualunque server statico:

```sh
python3 -m http.server 8080
```

L'area riservata in locale usa comunque il database vero: attenzione a
quello che si modifica.

Le funzioni in `api/` girano su Vercel (in locale con `vercel dev`).
`api/task-digest` parte ogni notte alle 00:01 ora italiana dal cron di
`vercel.json` (due orari UTC, uno per l'ora legale) e ha bisogno
di `CRON_SECRET`, `BE_SUPABASE_SERVICE_KEY`, `RESEND_API_KEY` e
`BE_DIGEST_FROM` nelle variabili d'ambiente di Vercel. `api/cal-notify`
(la mail a chi riceve un impegno in «Chi fa cosa») usa le stesse variabili:
la chiama il browser dopo il salvataggio e il cron ripassa ogni mattina.
`api/preventivo-drive` ha bisogno di `BE_DRIVE_SCRIPT_URL` e
`BE_DRIVE_SECRET`: come installare lo script di Google è scritto in cima a
`apps-script/preventivi-drive.gs`.

## Test

```sh
node --test tests/*.test.js
```

Servono solo Node 18 o più recente. I test SQL del calendario, degli Extra,
delle categorie e del coordinatore (`tests/calendario.test.sql`,
`tests/calendario_extra.test.sql`, `tests/calendario_email.test.sql`,
`tests/videochiamata.test.sql`,
`tests/categorie.test.sql`,
`tests/coordinatore.test.sql`) girano sul
database vero dentro una transazione annullata; il comando è
nell'intestazione dei file.

## Modificare il database

Ogni file in `sql/` si esegue una volta sola nell'editor SQL di Supabase
Studio. Per una modifica nuova si aggiunge un file, senza riscrivere quelli
già eseguiti. Le regole di accesso ai dati sono policy RLS di Postgres.

## Contribuire

1. Lavora su un branch (`test` o `claude/<argomento>`).
2. Fai girare i test.
3. Apri una pull request verso `main`.

Le regole per gli agenti di codice sono in [AGENTS.md](AGENTS.md)
(e [CLAUDE.md](CLAUDE.md) per Claude Code).
