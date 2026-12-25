# The Krypt: instructions for AI assistants

Read `HANDOFF.md` for the current state and `ROADMAP.md` for what comes next.

## What this is

An Astro site in TypeScript, no UI framework. The front page is built once; sign-in pages, the request board and the claims run on the server. Only the board, the claims and the wall use a database (Postgres). Hosted on Vercel; the Vercel adapter is used when `VERCEL` is set, and the Node adapter everywhere else, tests included. The owner's source of ideas is a whiteboard image that is not in this repository; `ROADMAP.md` holds what it says.

## Layout

- `src/data/krypt.ts`: all wording. Change text here, never in the page or the terminal.
- `src/pages/index.astro`: the page. `src/components/`: the old airlock, the gate drawing, the logo and `Art`, which shows a picture. `src/data/art.ts`: black and white or lilac pictures.
- `src/scripts/threshold.ts`: entrance, airlock, Morse light. `smoke.ts`: smoke title. `vent.ts`: steam and rust. `sound.ts`: generated airlock sound. `terminal.ts`: commands. `extras.ts`: toys in the terminal.
- `src/pages/enlist.astro`, `dossier.astro`, `auth/`: sign-in, the member's page, sign-out. `src/server/`: settings, Discord calls, session cookie.
- `src/pages/knox/`: the trail of puzzles that ends in the Discord invite. `src/server/trail.ts`: its settings, answer check and progress cookie; `TRAIL_EXTRAS` adds close answers and second hints to doors. `signal.ts`: turns a door's drawing into a sound. `src/pages/marked/`: pictures that carry a mark, made while the site is built. A change of `TRAIL` needs a new build. `src/pages/salvage/` and `src/server/salvage.ts`: an optional hunt for lost koffers, driven by `SALVAGE`, apart from the trail.
- `src/pages/board/`: the request board, and `tally.astro` its public count. `src/server/board.ts`: its rules, and who may see what. `src/server/db.ts`: connection and table. `src/server/backup.ts`: the Architekt's ledger copy, which never holds details or places; `scripts/restore.ts` puts it back. `src/server/spot.ts`: checks the optional place and coordinates; `src/data/places.ts`: named locations on each body.
- `src/server/bot/`: the board, claims and ranks inside Discord, through `src/pages/discord/interactions.ts`. `handle.ts` turns clicks and commands into the same calls the web pages make, `view.ts` draws the messages, `announce.ts` sends notices, which carry a number and nothing else. Member text goes into code spans only. `tools/register-commands.ts` sends Discord the command list after a live build.
- `src/server/ops.ts`, `bot/ops.ts`, `src/server/prices.ts`: operation sign-ups, crew splits, the availability list and UEX cargo prices, in Discord only.
- `src/server/money.ts`, `bot/money.ts`: the treasury's ledger, in Discord only. It writes down aUEC that moved by hand in the game. Only the Architekt writes; a member sees their own lines.
- `src/pages/ranks.astro`, `lore.astro`: the ladders and the stories. `src/server/rank.ts` counts a member's finished jobs and confirmed claims. `wall.astro` and `src/server/wall.ts`: members who finished the trail and asked to be listed. `claims.astro` and `src/server/claims.ts`: recruits and callouts, confirmed by the Architekt. One ladder for each working role: the names, order, lore and job counts are `ladders` in `krypt.ts`, and nowhere else.
- `src/styles/krypt.css`: all styles. Every color is a variable at the top, the drawings and the lilac picture tint included; only `public/favicon.svg` has its own. `tests/`: browser tests. `fake-discord.ts` stands in for Discord there, `local-db.ts` for the hosted database.

## Rules

- This repository is public. Commit no secrets and no personal information.
- Nothing may be sold for real money, sit behind a fee, or carry advertising. Star Citizen's terms forbid it for fansites and for in-game services. Keep the unofficial-fansite notice in the footer.
- The theme is fiction inside the game. Build nothing that collects or trades information about real people, or that helps attack real systems.
- Keep the Content-Security-Policy in `astro.config.mjs` strict: no inline `style` attributes, no third-party scripts. Write user input with `textContent`.
- Store as little about visitors as possible. If that changes, change `enlist.kept`, `enlist.keptByBoard` or `privacy` in `krypt.ts`, which tell them what is kept.
- A new table or column that holds a member's ID or name must be handled in `src/server/forget.ts`.
- Daily jobs go in the list in `src/pages/cron/daily.ts`; there is one scheduled run.
- A Discord answer that only one member may see is marked so (`later` and `now` in `handle.ts`). The one public message is `/panel`.
- Check a role on the server for every page or action that needs one. Roles are read at sign-in and last up to a day.
- On the board, send a page only what `show` in `board.ts` allows. Check status and member inside the same UPDATE that makes a change.
- Log no tokens, codes, response bodies or database error messages.
- The site must stay readable without JavaScript and respect reduced motion.
- Anything in the browser code can be read by visitors. Hidden commands are puzzles, not protection.

- The real puzzles, answers and invite live only in the private settings `TRAIL`, `TRAIL_EXTRAS`, `DISCORD_INVITE` and `SALVAGE` (the optional hunt at `/salvage/`, which opens nothing). Never write them, or a hint about them, in code, tests, documents, commits or pull requests here. Tests use a made-up trail.
- The owner's private trail guide lists wording on this site that the puzzles depend on. Check it before changing text in `krypt.ts`.
- Puzzles are solved by looking and decoding on this site, with facts from the game, or with a public map. A place on a map must be a public landmark, never a home or a private place. Add no real weakness, and send nobody to attack a system or look up a person.

## Checks before finishing

`npm run check` and `npm test`. The dev and preview servers may start in the background when an AI assistant runs them; stop them with `npx astro dev stop` or `npx astro preview stop`.
