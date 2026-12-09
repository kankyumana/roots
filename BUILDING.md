# Building Roots

How Roots is put together, for anyone who wants to change it. The README says what Roots does and how a family sets it up.

## The parts

Plain JavaScript, no framework. `npm run build` stitches `src/` into three files:

| Output | What it is |
| --- | --- |
| `docs/index.html` | The website (GitHub Pages serves `docs/`): the demo, a family's Sheet opened by link, and trees Roots keeps |
| `apps-script/Index.html` | The same page, served from inside a family's Apps Script |
| `apps-script/Code.gs` | The server a family pastes into their Sheet |

| Source | Job |
| --- | --- |
| `src/core.js` | The family rules, shared by page and server: people and links, `applyOps` (every change), kinship ("your grandmother"), `resolve` (turns "A is the mother of B" into changes), `layout` (where cards sit), dates and `upcoming` (birthdays, remembrance days), GEDCOM export |
| `src/server.gs` | The Apps Script server: reads and writes the Sheet's tabs (People, Links, Activity, Emails), hides private people's details (`redact_`), saves voice memories to Drive (`saveVoice`), the morning email |
| `src/app.js` | The page: tree map, close-up, people list, Help grow, More, person pages, the sentence builder, Grow from me, voice recording, first steps |
| `src/app.css`, `src/shell.html` | Look and page frame |
| `src/sample.js` | The made-up Etim family for the demo |
| `src/config.js` | Website settings: the hosted option's Supabase URL and publishable key, and the link to a template Sheet |
| `supabase/roots.sql` | The "Let Roots keep it" database |

## Three homes for a tree, one interface

`app.js` talks to an `api` object with `load`, `save(ops)`, `version`, `subscribe`, `importBackup` and `voice`. There are four versions of it:

- **demo**: the browser's own storage, with the sample family (bump `DEMO_KEY` when the sample changes);
- **inside Apps Script**: `google.script.run`;
- **a Sheet by link** (`?tree=`): POSTs to the family's web app;
- **hosted** (`?fam=<id>`): `rpc()` calls to Supabase. The page loads the newest tree, applies the change with `core.js`, and saves with the version it started from. If someone saved first, it tries again.

A change is always a list of operations (`addPerson`, `addLink`, `updatePerson`, `addMemory`, `removeMemory`, `merge`, `removePerson` and so on) checked by `core.js`, so every home follows the same rules.

## Rules worth keeping

- Private people (`private: true`) show only their name and place in the family. The server hides the rest; the page must never send blank fields that would overwrite what it could not see.
- No family's data goes in this repository, ever.
- Only publishable keys in `src/config.js`. Never a service_role or secret key.
- Simple language and British spelling in everything people read.

## Checking your work

```
npm run build
npm test                 # rules, layout, server (with a fake Google)
sh tests/run-hosted.sh   # supabase/roots.sql on a local Postgres, port 5433
```

Open `docs/index.html` in a browser for the demo. Check on a phone-sized screen too.

## Shipping

Commit and push to `main`; GitHub Pages updates the website in a minute or two. Families on their own Sheet update by pasting the new `apps-script/Code.gs` and deploying a new version. If `supabase/roots.sql` changed, run it again in the hosted project's SQL Editor.
