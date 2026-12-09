# Building Roots

The builder's manual: how Roots is put together, where everything lives, and how to change it without breaking it. The README says what Roots does and how a family sets it up. Anyone picking Roots up again, person or Claude, should read both first.

Last updated: 9 December 2026.

## 1. Where things live

| What | Where |
| --- | --- |
| Website (demo, families' trees, trees Roots keeps) | https://kankyumana.github.io/roots/ (GitHub Pages serves `docs/`) |
| Source | this repository, `kankyumana/roots` (public, MIT) |
| "Let Roots keep it" database | Supabase project `afjnbzdrmmqbndeiytwo`, set up with `supabase/roots.sql` |
| Template Sheet for "Make a copy" | https://docs.google.com/spreadsheets/d/1B1bwxYsxh9l3XYnh7B1Y0OzWLZ5MfMZTF_lZXhRfAgE (empty, script inside, view-only link) |
| Website settings | `src/config.js`: `hostedUrl`, `hostedKey` (publishable), `sheetTemplate` |

Roots is made by Ikanke-Abasi (Kay) Umana. Its sister project, Camp, is private and lives elsewhere; nothing about Camp belongs here.

## 2. Rules for everything you write

- Simple, warm language. British spelling. No em dashes.
- Show, don't tell: no text that explains what other text is trying to do.
- Text in the app is lasting and general. One-off instructions go in the README or in chat, not in the app.
- **No family's data in this repository, ever.** The demo family (the Etims, in `src/sample.js`) is made up.
- Only publishable keys in `src/config.js`. Never a service_role or secret key.
- Keep Roots light and easy. It is a family tree relatives grow together, not a game.
- Check every visual change on a computer (1440×900) and a phone (390×844). Most relatives will use a phone.

## 3. How it is built

Plain JavaScript (ES5 style), no framework, no bundler. `npm run build` (`node build.js`) stitches `src/` into three files. Always edit `src/`, never the built files.

| Output | What it is |
| --- | --- |
| `docs/index.html` | The website: the demo, a family's Sheet opened by link (`?tree=`), and trees Roots keeps (`?fam=`) |
| `apps-script/Index.html` | The same page, served from inside a family's Apps Script (optional) |
| `apps-script/Code.gs` | The server a family's Sheet runs: `src/core.js` + `src/server.gs` |

| Source | Job |
| --- | --- |
| `src/core.js` | The family rules, shared by page and server. People and links (`cleanPerson`, `cleanLink`), every change (`applyOps`), kinship words ("your grandmother", `kinship`), turning a sentence into changes (`resolve`, `needsVia`), the tree layout (`layout`: generations, couples, folding), dates (`dayMonth`, `upcoming`), gaps (`gaps`), GEDCOM export, backups |
| `src/server.gs` | The Apps Script server. Tabs: People, Links, Activity, Emails. Adds missing columns to older Sheets (`setup_`). Hides private people (`redact_`). Saves voice memories to a "Roots voice memories" Drive folder (`saveVoice`). Morning email. Answers the website through `doGet`/`doPost` |
| `src/app.js` | The page: tree map, close-up, people list, Help grow, More, person pages, the sentence builder, Grow from me, voice recording, birthdays, first steps, start your own tree |
| `src/app.css`, `src/shell.html` | Look and page frame (Roots colours: forest green, crimson, tangerine, lime, gold on cream) |
| `src/sample.js` | The made-up Etim family. One birthday and one remembrance day always fall in the coming days so the demo shows them |
| `src/config.js` | Website settings (above) |
| `supabase/roots.sql` | The hosted database: `roots_trees` (one row per tree), `roots_media` (voice recordings), `roots_emails`, and functions `roots_create`, `roots_load`, `roots_save`, `roots_version`, `roots_add_media`, `roots_media`, `roots_subscribe` |
| `docs/manifest.webmanifest`, `docs/sw.js`, `docs/icon-*.png`, `docs/og.png` | Home screen install and the WhatsApp link picture |

## 4. Three homes for a tree, one interface

`app.js` talks to an `api` object with `load`, `save(ops)`, `version`, `subscribe`, `importBackup` and `voice`. Four versions of it:

- **Demo**: the browser's own storage, with the sample family. Bump `DEMO_KEY` when the sample changes.
- **Inside Apps Script**: `google.script.run`.
- **A family's Sheet by link** (`?tree=`): POSTs to the family's web app.
- **Hosted** (`?fam=<id>`): `rpc()` to Supabase. The page loads the newest tree, applies the change with `core.js`, and saves with the version it started from. If someone saved first, it tries again on the newest copy (up to three times).

A change is always a list of operations (`addPerson`, `addLink`, `updateLink`, `updatePerson`, `removePerson`, `merge`, `addMemory`, `removeMemory`, `meet` and others), checked by `core.js`, so every home follows the same rules.

The family word (`FAMILY_CODE` on a Sheet, the code on a hosted tree) is asked for once and kept in the browser.

## 5. The features, in short

- **Landing**: with no tree in the link, the site shows Open (the last tree used), Start our family tree, I have a link from family, and Look around an example family. `?demo=1` skips it. Starting a tree calls `roots_create`, keeps your name in `newme`, and the tree adds you and starts Grow from me on first load. Hosted is the default; the Sheet is tucked under "Keep it in your own Google Sheet instead".
- **Move into the app** (More, on a Sheet tree): makes a hosted tree, keeps the backup in that tree's `import` slot, and the new tree imports it on first load. The Sheet is left as it is.
- **More on people and couples**: `bornPlace`, `notSame` (ids marked as different people, op `notSame`), and `year` on partner links (orders wives in the layout: first left, second right, third further left). A married partner who has died shows as "until her death".
- **Fun**: `R.funFacts` (singles 25+ with known age, eldest, most children, birthday twins, same year, favourite name, home towns), `R.bornOn` (weekday), and `YEARS` in app.js, a short list of Nigerian and world events by year. Keep entries well known and certain.
- **Look**: `html.dark` swaps the colours; the vines glow with a drop-shadow on `.e-child` and `.e-partner` (not on the whole svg, which would blur the bands). `body.immersive` hides everything but the tree; `wander()` moves between people every 6.5 seconds.
- **Family name**: `roots_rename` (hosted). The parameter is `nm`, not `name`, because a column is called name.
- **News and the newsletter**: `src/newsletter.js` builds both emails (`newsletter`, `newsCall`) from the tree and the news. The same file runs in the page (Preview), in a family's Sheet (`sendNewsletter`, `sendNewsCall`, set up by `setupMonthlyEmail`, News tab, photos in Drive) and in the Roots mailer (`mailer/Code.gs`, built from core.js, newsletter.js and src/mailer.gs). Hosted trees keep news in `roots_news` with photos in `roots_media`; `pg_cron` calls `roots_send_monthly` on the 24th and the 1st, which posts each tree's payload to the mailer with `pg_net`. Photos are shrunk to 1280px JPEG in the browser. Only the person who shared news can take it down. The unsubscribe link needs no family word.
- **Compare**: duplicates open a side-by-side view before merging or marking as two people.
- **Hobbies**: `p.hobbies`, comma separated; `funFacts().hobbies` lists hobbies shared by more than one person.
- **Welcome back**: after three weeks away, a short note says how many changes happened.
- **Navigation**: every window or person's page adds a step to `history` (`pushLayer`), so the phone's Back button closes it. Closing with a button takes the step back out (`dropLayer`). Tapping the tree or anywhere outside closes the page; swiping down (phone) or right (computer) closes it. Each page has a sticky bar with Back and Edit. The tabs hide while a list scrolls down (`body.navhide`).
- **Tutorial**: six slides (`TOUR`), shown once per browser (`roots:toured`), and from More.
- **Views**: `R.viewSet(d, kind, id)` returns the slice for `line`, `ancestors`, `descendants` or `household`, with partners added so couples stay together. The pill at the top of the tree names the view.
- **Couples**: `PARTNER_KINDS` married, partner, separated, divorced, coparent (had a child together). Each couple on a page has its children under it and an **Add children of A and B** button (`addChildren`), which adds several with gender, year and birth order in one save.
- **Birth order**: `p.order` (optional). `R.inBirthOrder` puts people with an order in that place and fills the rest by year; `R.birthPlace` gives "second of five children of…". The layout uses it to order brothers and sisters.
- **Layout spacing**: brothers and sisters sit close (`GAPX + 6`); different families get more room (`CLUSTER_GAP + 24`).
- **Names and dates**: `maidenName`, `otherNames`; a surname change asks about marriage. Dates are typed as year, month and day and stored by `R.joinDate` ("1952", "May 1952", "3 May 1952").
- **Met**: `p.met` holds the names of relatives who ticked "I have met". Cards show a small tick for you.
- **Contacts**: `phone`, `email` on a person; WhatsApp (`wa.me`, Nigerian 0-numbers become 234), Call and Email buttons. Hidden for private people by both servers.

- **Tree map**: opens on you (if you said who you are) or on the eldest generation at a readable size. Generation bands named from where you stand ("Grandparents", "Your generation"), labels that stay at the screen edge. Tap a line to hear what it means. Fold buttons hide branches.
- **Close-up**: one person with parents, partners, brothers and sisters, and children around them; a trail of where you have been.
- **Grow from me**: after "Who are you?", easy questions one at a time (mother, father, their parents, partner, siblings, children). Skippable.
- **The sentence builder**: "A is the mother of B", with the right options for half-siblings, step-parents and adoption.
- **Help grow**: gaps (names, parents, dates, stories), **Ask the family** (sends the question on WhatsApp or the phone's share sheet), things to check (from **Something wrong?**), birthdays and remembrance days coming up, possible duplicates with one-tap merge.
- **Person pages**: a keepsake look (big photo, dates, a remembered line), facts, memories, voice memories, story prompts.
- **Voice memories**: recorded in the browser. Sheet: saved to the family's Drive. Hosted: saved in `roots_media`. Demo: kept in the browser (45 seconds at most).
- **Keep my details private**: only on your own page. The server hides dates, places, photo and stories from everyone; the family still sees the name and place in the tree. A private person cannot be edited except to show the details again.
- **Start your family's own tree** (More, on the website): "Let Roots keep it" (name and optional family word) or "Keep it in your own Google Sheet" (Make a copy, deploy, paste the link).
- **First steps**: a small checklist (find yourself, grow, share a memory, invite).
- **Morning email** (Sheets only): a short note about one relative, for people who asked for it.

## 6. Checking your work

```
npm run build
npm test                 # rules, layout, dates, privacy, server (with a fake Google in tests/fake-google.js)
sh tests/run-hosted.sh   # supabase/roots.sql on a local Postgres 16, port 5433, socket /tmp
```

Then open `docs/index.html` and click through on a computer and a phone-sized window. Playwright works well for this; the welcome window's "Just looking" button gets you to the tree.

## 7. Shipping

1. `npm run build`, checks pass, commit, push to `main`. GitHub Pages updates in a minute or two.
2. If `apps-script/Code.gs` changed:
   - paste it into the **template Sheet** (Extensions → Apps Script) so new copies start up to date;
   - tell families to paste it into theirs and choose Deploy → Manage deployments → Edit → New version (the link stays the same).
3. If `supabase/roots.sql` changed, run it again in the hosted project's SQL Editor. It is safe to run more than once.
4. Update the README if what families do has changed, and this file if how Roots works has changed.

## 8. Decisions

- Each family owns its tree. Roots has no central list of families. The hosted option exists because most families will not set up Apps Script; it keeps one row per tree and nothing else.
- Privacy is enforced by the server, never only hidden by the page.
- Living people are treated with care: the family word is recommended, and anyone can keep their own details private.
- Relationships are entered as plain sentences, so relatives who have never used a family tree can add what they know.
- Roots borrows polish from Camp (first steps, link previews, installable) but stays a calm, simple tool.

## 9. Security

- Trees Roots keeps have no accounts: the tree id in the link, and the family word if one is set, are the keys. A tree with no family word can be read and changed by anyone who has its link. The keeper can set or change the word from More.
- Family words are stored with bcrypt (cost 10) and must be at least six letters when set from More.
- `roots_save` refuses a save that removes more than three people at once, and keeps the tree as it was before each of the last 60 saves (`roots_history`). The keeper can put it back from More → Undo a big mistake (`roots_restore`).
- Limits: 60 new trees an hour across Roots; 600 recordings and photos per tree, 40 an hour.
- Private details are hidden by the server. Without accounts, the server cannot tell who is who, so it trusts the page that only a person marks themselves private or public again.
- The newsletter's stop link needs only the tree id and the address.

## 10. Lessons learned

- The landing screen must sit under the windows (`z-index` below `.scrim`), or its buttons open windows nobody can see.
- A straight apostrophe inside a single-quoted JS string breaks the whole page; use ’ in text.

- A click handler that re-renders the drawer leaves the clicked element detached, so "tap outside to close" must ignore targets no longer in the page.
- "May 1952" was read as 19 May by the day-month parser; a day must not be followed by another digit.

- A Google Sheet cell holds about 50,000 characters, so recordings go to Drive and only a `drive:<id>` reference goes in the Sheet.
- Adding a column to the server means older Sheets need it too: `setup_` writes missing headers.
- In the hosted database, the page never sees private details, so `roots_save` keeps the stored ones for private people instead of trusting what the page sends.
- In PL/pgSQL, a parameter with the same name as a column is ambiguous; name them differently.
- Apps Script redirects POST replies; the script has already run, so that is fine.
- Positioned overlays inside `#canvas` must not change `#canvas` itself to `position: relative` (it is absolutely positioned).

## 11. Open items and ideas

- GEDCOM import (export already works).
- Photo upload straight to Drive (photos are links for now).
- A printable poster of the tree.
- Translations (Ibibio, Yoruba, Igbo, Hausa, French).
- Ask the family by email from the Sheet, not only by sharing a message.
