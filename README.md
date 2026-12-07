# Roots

A family tree that relatives grow together, one remembered relationship at a time.

Most of a family's history lives in different people's heads. One aunt knows who the great-grandfather's second wife was. A cousin knows which children were raised in the compound but born to someone else. Roots gives everyone one shared link. Anyone can say what they remember, in a plain sentence like **"Grace is the mother of Ekene"**, and it joins the tree.

**Try the demo:** open `docs/index.html`, or the GitHub Pages site for this repo. The demo uses a made-up family and keeps changes in your browser.

## What it does

- **Add a memory as a sentence.** Pick a person (or type a new name), pick a word (mother, uncle, grandson, wife…), pick who they are related to. Roots works out the links. If a grandparent or aunt connects through a parent nobody remembers, Roots adds an "Unknown" placeholder so the tree stays correct and someone can fill it in later.
- **Real family shapes.** More than one wife or husband, children who come through their mother only (with a note for the other parent), children raised by an uncle or guardian, adoption, divorce, half-siblings and step-family.
- **"How are we related?"** Tell Roots who you are and every card shows your relationship: grandmother, half-brother, second cousin once removed, sister-in-law, step-grandmother, "your aunt’s husband".
- **Remembered with love.** People who have passed on get a gold halo. Their names are never changed.
- **Story catcher.** Each person has gentle questions ("What did they always say?") so relatives can add memories and short facts.
- **Help grow.** A list of what is missing (names, parents, dates, stories) and records that might be the same person, with one-tap merge.
- **History.** Every change is signed with the name of the person who made it.
- **Morning email.** Optional. Each day, one relative’s story goes to everyone who signed up.
- **Your data stays yours.** It lives in a Google Sheet you own. Download a backup any time, or a GEDCOM file that FamilySearch, Ancestry, MyHeritage, Gramps and most family tree apps can open.
- **Easy to use.** Large buttons, plain words, a "Bigger text" switch, and it works on phones.

## Where the tree is stored

Each family's tree lives in **their own Google Sheet**, in their own Google account. Roots has no central server and no database of anyone's family. GitHub only hosts the page.

There are two ways to open a tree, and both use the same Sheet:

- **From the Roots website** (GitHub Pages): open `https://<user>.github.io/roots/?tree=<your web app link>`. This is the link you share with relatives.
- **From the web app link itself**: Apps Script can also serve the page directly.

## Set it up for your family (about 5 minutes, free)

1. Create a new Google Sheet. Name it after your family.
2. In the sheet, choose **Extensions → Apps Script**.
3. Replace everything in `Code.gs` with the contents of [`apps-script/Code.gs`](apps-script/Code.gs).
4. Optional, only if you also want the page served from Google: click **+** next to Files, choose **HTML**, name it `Index`, and paste in [`apps-script/Index.html`](apps-script/Index.html).
5. Optional: open **Project Settings → Script properties** and add:
   - `FAMILY_NAME`: what shows at the top, for example `The Etim family`.
   - `FAMILY_CODE`: a word relatives must type once before they can see the tree. Recommended, because the tree holds details about living people.
6. Click **Deploy → New deployment → Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy**, allow access, and copy the web app link (it ends in `/exec`).
7. Open the Roots website, go to **More → Open your family’s tree**, and paste the link. Then use **More → Invite relatives** to copy the link for your family.

To send the morning email, choose `setupMorningEmail` in the Apps Script toolbar and click **Run** once.

You can read and edit the tree directly in the Sheet as well. The `Links` tab has a column that spells out each relationship in words.

When you update to a newer `Code.gs`, use **Deploy → Manage deployments → Edit → New version** so the link stays the same.

## How it works

| Part | File | What it does |
|---|---|---|
| Rules and maths | `src/core.js` | The data model, every change ("op"), the checks that keep the tree sound, relationship sentences, kinship names, tree layout and GEDCOM export. No dependencies. The same file runs in the browser, in Apps Script and in Node. |
| Server | `src/server.gs` | Reads and writes the Sheet. Every save runs the same rules inside a lock, so two relatives saving at once cannot overwrite each other. A small JSON API (`doPost`) lets the GitHub-hosted page talk to it. |
| Page | `src/app.js`, `src/app.css`, `src/shell.html` | The tree, the person drawer, the relationship builder and the lists. |
| Demo family | `src/sample.js` | A made-up family. Used only when the page is not running inside Apps Script. |

The tree is stored as **people** and **links**. A link is either `parent` (by birth, adopted, or raised) or `partner` (married, partners, divorced). Siblings, cousins and in-laws are worked out from those, so they can never disagree with each other.

The rules Roots enforces:

- No one can be their own ancestor.
- No more than two birth parents. Anyone else who brought a child up is added as "raised" or "adopted".
- No duplicate links, and a parent cannot also be a partner of their child.
- Changes are all-or-nothing. If one part of a sentence cannot be saved, none of it is.

## Working on Roots

```
npm test        # builds, then runs the tests (core rules, layout, kinship, and Code.gs against a fake Sheet)
node tests/fake-remote.js 8790   # a local stand-in for a family's web app; open docs/index.html?tree=http://localhost:8790/exec
npm run build   # writes apps-script/Code.gs, apps-script/Index.html and docs/index.html
```

Edit the files in `src/`, then build. Do not edit the built files by hand.

Ideas for next steps: GEDCOM import, photo upload straight to Google Drive, a printable poster view, and translations.

## Licence

MIT. Free to use, change and share.
