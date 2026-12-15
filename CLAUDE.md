# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Krijtje is a Manifest V3 browser extension (Chrome/Edge) that adds features for teachers to Smartschool (`https://*.smartschool.be/*`). Plain JavaScript, no build step, no dependencies, no bundler: the repo folder *is* the unpacked extension. Everything (code comments, UI text, commit messages, README, identifiers) is in **Dutch**; keep it that way.

The extension only talks to the user's own Smartschool, using the same endpoints the Smartschool page itself calls, with the user's session. Nothing goes to any other server (see `PRIVACY.md`); don't add external requests.

## Commands

Unit tests (plain Node, `assert`, no framework; each file is one script that throws on failure):

```
node test/gesprekken.test.cjs
node test/aanwezigheid.test.mjs
node test/documenten.test.cjs
node test/reserveren.test.cjs
node test/samenvoegen.test.cjs
node test/herinnering.test.cjs
node test/afdrukdienst.test.cjs
node test/verbeteren.test.cjs
node test/wordpdf.test.cjs
node test/skore.test.cjs
```

End-to-end tests (Python + Playwright, real Chrome via `channel="chrome"`, against a local fake server with made-up data):

```
python test/documenten-e2e/verkenner_test.py [--zichtbaar] [--prent docs/verkenner.png]
python test/gesprekken-e2e/gesprekken_test.py   # made-up mailbox; planned replies (map Gepland), nothing is sent
python test/reserveren-e2e/reserveren_test.py [--prent docs/reserveren.png]
python test/samenvoegen-e2e/samenvoegen_test.py [--prent docs/samenvoegen.png]
python test/herinnering-e2e/herinnering_test.py [--prent docs/herinnering.png]   # sends nothing; "sent" messages land in nepserver.U["berichten"]
python test/afdrukdienst-e2e/afdrukdienst_test.py [--prent docs/afdrukdienst.png]   # orders nothing; "placed" jobs land in nepserver.BESTELD
python test/verbeteren-e2e/verbeteren_test.py [--prent docs/verbeteren.png]     # uploads nothing; corrections land in nepserver.U["verbeteringen"]
python test/nieuw-e2e/nieuw_test.py [--prent docs/nieuw.png]   # own test page, no fake Smartschool; --toon only serves it
python test/skore-e2e/skore_test.py   # Vakcommentaar: saves by itself while typing; asks before overwriting a comment changed meanwhile
python test/wordpdf-e2e/wordpdf_test.py [--prent docs/wordpdf.png]
python test/skore-e2e/nepserver.py   # then open http://127.0.0.1:8766/SkoreGradebook
```

`--prent` regenerates the README screenshot in `docs/`. The documenten/samenvoegen fake servers load `test/smartschool-stijl.css`, an excerpt of Smartschool's own tokens and `btn`/`smsc-title` rules, so screenshots look like the real thing; keep it in step with the real CSS. The verkenner test loads the real extension via CDP (`Extensions.loadUnpacked`, because `--load-extension` no longer works in regular Chrome) and routes `*.smartschool.be` to the fake server. The reserveren, afdrukdienst and skore fake servers instead inject the scripts into their own page and stub `chrome.storage` and `KrijtjeAan` inline.

Manual testing: load the folder via `chrome://extensions` → "Uitgepakte extensie laden", then reload the extension after changes.

## Releasing

Pushing a tag `vX.Y.Z` runs `.github/workflows/release.yml`: it checks that the tag matches `version` in `manifest.json`, runs the Node tests, and publishes `krijtje.zip` (with a `krijtje/` prefix, for users) and `krijtje-winkel.zip` (`manifest.json` at the root, for the web stores). A version bump is its own commit (`0.10.1: …` or `Versie 0.9.7`) that changes `manifest.json`. `winkel/LEESMIJ.md` contains the store listing text.

## Architecture

**One folder per feature**, each wired up separately in `manifest.json` `content_scripts` with its own `matches`/`include_globs` (Gesprekken, Afdrukken and Aanwezigheid on all Smartschool pages; `skore/` only on `SkoreGradebook*`; `documenten/` only on `Documents/*`; `reserveren/` only on `module=Reservation`; `samenvoegen/` on Documents and `module=Uploadzone`; `herinnering/` and `verbeteren/` only on `module=Uploadzone`; `afdrukdienst/` only on `printing-center*`; `wordpdf/` on Documents and the Uploadzone, using the pdf-lib that the `samenvoegen/` entry already loads). A new feature means a new folder plus a new manifest entry.

**On/off switches.** `instellingen/aan.js` is loaded first in each content-script group and defines `globalThis.KrijtjeAan(naam)` → Promise<boolean> (a `chrome.storage.local` key, default on). Every feature starts with `if (!(await KrijtjeAan("<sleutel>"))) return;`. The popup/options page `instellingen/instellingen.html` has one checkbox per feature with `data-sleutel="<sleutel>"`; `instellingen.js` picks them up generically. Adding a feature = add the checkbox there and call `KrijtjeAan` with the same key. Changes apply after a page reload.

**Logic vs. UI split.** Features with non-trivial logic have a pure, DOM-free `logica.js` (`gesprekken/`, `documenten/`, `reserveren/`) that works both as a browser global and as a Node module:

```js
if (typeof module !== "undefined") module.exports = X;
if (typeof globalThis !== "undefined") globalThis.X = X;   // DradenLogica, DocLogica, KrijtjeReserveren
```

The manifest loads `logica.js` before the UI script (`inhoud.js`, `verkenner.js`, `reserveren.js`), which reads it from `globalThis`. The unit tests `require` only `logica.js`, so put testable logic (parsing Smartschool responses, building requests, computing state) there, not in the UI file.

**Talking to Smartschool.** The UI scripts call Smartschool's own endpoints with `fetch` and the page's cookies: mostly the XML dispatcher (`/?module=…&file=dispatcher`, a `<request><command><subsystem>…` body with CDATA-escaped params), plus JSON endpoints where the page uses those. The UI reuses Smartschool's own CSS classes and DOM so it looks native, and replaces/extends the page in place rather than drawing an overlay. Smartschool changes its pages now and then, so be defensive about missing elements.

**Isolated vs. main world.** Content scripts run in the isolated world. `gesprekken/brug.js` runs in `world: "MAIN"` to call Smartschool's own JS globals (`SMSC.LVS`, `oTriggers`) for actions that open a Smartschool dialog; `inhoud.js` talks to it via a `CustomEvent("krijtje:brug")` carrying a JSON string, and errors come back on `krijtje:brug-fout`.

**Background.** `achtergrond.js` is the module service worker; it only starts features that must run without an open page. Right now that's `aanwezigheid/achtergrond.js`: every minute (`chrome.alarms`) it asks the Presence module which lesson hour is running and which class you teach, then shows a notification; "Ja" writes the attendance register. The service worker has no page, so `aanwezigheid/school.js` (a content script) stores `location.origin` as `school` in `chrome.storage.local`. The popup's "Melding nu controleren" sends `{soort: "aanwezigheid-nu"}` to the background.

## Conventions

- **Always the Smartschool look.** Everything Krijtje draws must look like Smartschool drew it. Use Smartschool's own CSS classes and design tokens, which the page already loads: buttons `btn btn--primary` (the one main action) and `btn btn--neutral` (the rest), titles `smsc-title--1` / `smsc-title--3`, and for anything you must style yourself the `var(--bp-…)` tokens (`--bp-text-primary`, `--bp-border-default`, `--bp-radius-200`, `--bp-shadow-raised`, …) instead of hex colours. No colours of your own, and no coloured bars, stripes or borders beside a box (the typical "accent" left border or tinted callout): Smartschool doesn't do that. Read the live page's CSS when in doubt. A fake test server must load the same classes and tokens (copied from the real page) so screenshots look right.
- **Messages and corrections reach real pupils.** Any feature that sends a Smartschool message or puts something pupils see (like a correction in the Uploadzone) first shows who gets what, editable, and only acts after an explicit click. While developing, never send a real message or upload a real correction unless the user says yes in chat for that one action; test against a fake server with made-up names.
- **The switch is always top left.** On every Smartschool page where Krijtje adds something, its switch (or, if there is nothing to switch, its button) sits at the top left of the page, in the same style (icon, label, blue slider), and it stays visible in both states so the user can always go back. Today: Gesprekken (top of the folder column), Verkenner (top of Documenten), Reserveren (top of the page), Vakcommentaar (top of the class tree in Skore), Alles als één PDF (buttons top left in Documenten), Afdrukcentrum (the switch "Krijtje" top left of the list; on, the + opens Krijtje's one-screen order, off, Smartschool's own three steps), Uploadzone (the switch "Krijtje", `instellingen/uploadzone.js`, top left; it shows/hides Krijtje's icons there). Exception the user asked for: in the Uploadzone the actions of Alles als één PDF, Herinnering and Verbeteren are icons in Smartschool's own toolbar `#toolbarButtons` (after Downloaden, only when an uploadmap is chosen), not buttons top left; the switch top left still shows that Krijtje is at work. A new feature follows this; never bottom right, never only in the toolbar.
- **"Nieuw in Krijtje".** Every screen Krijtje changes calls `globalThis.KrijtjeNieuw?.("<sleutel>")` once its UI is drawn; `nieuw/nieuw.js` then shows, once per `editie`, a short animated walkthrough from `nieuw/uitleg.js` (steps with a mini-mockup and a timed "film" of mouse moves, clicks, class toggles and typing). A new feature gets an entry there; when a feature's behaviour changes, update its steps and **bump its `editie`** so users see it once more. `test/nieuw-e2e/nieuw_test.py` checks every film selector exists in its mockup.
- Test data and screenshots use **made-up names** only. Test files note which real Smartschool response shape they mirror (and when it was observed); keep fixtures faithful to the real shapes, quirks included (e.g. PHP sends an empty dict as `[]`).
- Each feature is documented in the README (with a screenshot in `docs/`, made from fake data); update it when behaviour changes.
- Commit messages: `<Feature>: <what changed, in Dutch>`, e.g. `Reserveren: favoriete items vooraan`.
