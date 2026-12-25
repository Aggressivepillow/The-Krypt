# Handoff

- **Objective:** on 2026-12-24 the owner asked for the project to be improved on several fronts at once. Live since that day: PR checks, stuck jobs moving on, the ledger download, the price guide (PR 41), sign-in leading back to the page asked for and a broker handing a priced job back (PRs 35, 36). Open: the Discord side (PR 38, not merged). A whole job on the live board waits until the owner has time.
- **Client page and next night:** `/clients/` (what to expect and questions, wording in `clients` in `krypt.ts`) and the date of the monthly night on the front page (`nights`, `src/scripts/night.ts`). On a pull request, not merged. The answers on playing time, other organizations and the ship were written for the owner to check.
- **Sturdier site:** merged and live since 2026-12-24 (PR 54): `/health`, a daily ledger copy to a Discord webhook (`src/pages/cron/daily.ts`), "Forget me" on the dossier (`src/server/forget.ts`), `/privacy/` and a web app manifest. `CRON_SECRET` and `BACKUP_WEBHOOK` are set in Vercel, the first copy was sent, and the owner reports that an uptime monitor on `/health` shows Up. The branches stacked on PR 38 add tables with member data and daily jobs; they add them to `forget.ts` and the list in `daily.ts`. A ledger copy restored later brings back claims a forgotten member had deleted.
- **Still to do by hand:** turn on Dependabot alerts in the repository settings, and try installing on a real phone.
- **Test pass:** on 2026-12-24 the live public pages, and the signed-in pages and every door of the trail on a local copy, were looked over in Chromium at phone and computer sizes. The one change: on phones the picture over the dossier, sign-in, 404 and door pages is smaller, so the words start on the first screen. Vercel's bot check answered 403 to some files during the automated run.
- **Lost koffers:** live since 2026-12-24 with the owner's OK (PR 57): the `/salvage/` hunt and a few terminal commands. `SALVAGE` is set in Vercel (Production); the value and solver are kept with the owner's project files.
- **Phone fixes:** on 2026-12-24 (PR 51): a wrong answer in the vault scrolls to the reason, and wrapped lines in a side room are set in.
- **Easier entry:** on 2026-12-24 the owner said yes to `cat .knox` answering in the terminal and to a line at the first door that sends touch screens to the other way.
- **Pictures:** the squad leader, combat medic (holding the game's ParaMed med gun) and weapons specialist (the game's Arrowhead rifle) were approved on 2026-12-23. The med gun and rifle are Cloud Imperium's own, used knowing they may not be cleared for fansites, so replace them if Cloud Imperium asks. A change to a picture on `/`, `/ranks/`, `/lore/` or `/knox/` is followed by a check of the trail with the owner's private solver.
- **Site:** it is on Vercel at https://enter-the-krypt.vercel.app. Sign-in is on, and the owner reports that their first real sign-in worked.
- **Hosting:** Vercel project `the-krypt`. Every push to the default branch goes live by itself. Other branches get private previews.
- **Branch:** `claude/project-thread-7nmfq9` is the default branch and the live site. Work is done on other branches and merged into it.
- **Trail to the Discord invite:** live at `/knox/`. The owner approved the ship and station version on 2026-12-23. `TRAIL` is set in Vercel.
- **Seasons of the trail:** the owner approved them on 2026-12-23. The `TRAIL` setting names a season and the day it ends. It can also put text in the code of the front page, `/ranks/` and `/lore/`, and a mark on a site picture, both while the site is built. A trail can also have side routes with their own doors, taken by a button at the first door or by a word, and a footnote on main doors. A door can carry a `sound`: a drawing that `src/server/signal.ts` turns into a recording, visible in its spectrogram. To change seasons, replace `TRAIL` and `DISCORD_INVITE` in Vercel and redeploy; everybody then starts at the first door. `season` is required: without it the build stops and the old site stays up.
- **Request board:** live since 2026-12-22, on a free Neon database (`neon-champagne-lens`, Washington, Production only). The owner posted a test request there. A whole job has not been tried live. The owner approved optional coordinates on 2026-12-22; the first use after that deploy adds two columns to the live table. The board's forms ask for a star system, a planet or moon (a box with search built in, `board.spot.bodies`, game version 5.0) and a location there (`src/data/places.ts`, taken from api.star-citizen.wiki at game version 4.10.3; refresh it when 5.0 records are out). On a new request the text box is for additional info, and is needed only when no place is chosen. All of the place except that text is shown to the same members as coordinates.
- **Ranks and stories:** `/ranks/`, `/lore/` and the rank on the dossier. The owner chose to put them live as they are on 2026-12-22. All names, job counts and stories are in `src/data/krypt.ts`. Each role has its own six ranks, counted from the part the member did, with Voidwalker above them all. The owner chose the names on 2026-12-23, and renamed two of them on 2026-12-24.
- **Terminal toys:** `src/scripts/extras.ts`, for fun only and unconnected to the trail. The owner approved them on 2026-12-23.
- **Claims:** `/claims/`, put live with the owner's go-ahead on 2026-12-23. Ambassadors claim recruits, the hit squad claims callouts, and each one the Architekt confirms counts as a job. The first use after its deploy creates a `claims` table.
- **Validation:** type check clean; 198 browser tests pass in Chromium at desktop and phone size. Sign-in is tested against `tests/fake-discord.ts` only, never against the real Discord. The board is tested against PGlite and a local Postgres 16. Every page and the airlock were also looked over by script in Firefox 162 and WebKit 2.52 (Safari's engine, on Linux) on 2026-12-23, at computer, phone and tablet sizes. Not checked: real Safari, a real phone, sound in Firefox (the test machine gave it no audio), and how the door sound is heard through speakers. On 2026-12-24 every page, signed in and out, was screenshotted at 390 and 1280 pixels wide in Chromium, checked for sideways overflow at 320, 390, 768 and 1280, and checked with axe at 390 and 1280, with no findings.

## Decisions

- The owner chose Discord for sign-in. No passwords: a signed cookie holds the Discord ID, display name and Krypt roles for one day. Cookies from before the board have no ID, so their owners sign in once more.
- A board or claims page asks for sign-in and then leads back to itself. Only the addresses listed in `session.ts` can be led back to.
- Discord's access token is revoked as soon as the name and roles are read.
- The owner's title is The Architekt, with the tagline "Omniscient". It comes from a Discord role, `architekt` in `DISCORD_ROLES`, and shows on their dossier and at the top of `/ranks/`.
- Everyone starts as a seeker. Ambassadors give other roles in the Discord server.
- The owner chose Vercel's free plan. It is for non-commercial sites only.
- `package.json` overrides `tar` and `path-to-regexp`, because the Vercel adapter asks for versions with high-severity advisories. Remove the overrides once it no longer does.
- The owner wants the site black and lilac "for now" (2026-12-22). They then asked for the pictures in black and white, with small logos in purple. The picture files are black and white; the lilac look is a tint in `krypt.css`.
- The owner asked for "an old decayed sealed door that opens, airlock of some sort" (2026-12-23). Its pictures in `src/assets/airlock/` are drawn by a script kept with the owner's project files.
- The door sound is generated in the browser, so there is no audio file to license.
- The pictures come from the owner's art kit, kept outside the repository. To replace one, keep its file name in `src/assets/art/` and save it black and white, 640 pixels wide for squares. `ambassador.webp` is a full-size portrait made from the owner's paintings (2026-12-23).
- The logo is The Keeper, chosen by the owner on 2026-12-22. Source files for Discord and print are kept outside the repository.
- "Harvesterer" and "Harvestor" on the whiteboard are both written "Harvester".
- The job order and the role descriptions were written from the whiteboard's short labels, not copied from it.
- The owner wants visitors to earn the Discord invite by solving secrets on the site. The repository is public, so puzzles, answers and invite are Vercel settings. Progress is a signed cookie for 90 days; there is no limit on guesses, so answers are phrases rather than single common words.
- Request board, chosen while building it and not yet confirmed by the owner: the broker sets a price and the pay of the harvester and runner, and keeps the rest; the seeker must agree to the price; nobody works on their own request; a broker can hand a job back until a harvester takes it, which drops the price (asked for by the owner on 2026-12-24); five open requests per seeker and twenty posted in a day; a runner who puts a koffer down is named to the broker, and the harvester is not told the new place; the Architekt can do every job, see everything and delete requests; details and places are erased when a request ends.
- Stuck jobs: a delivered job closes after three days, a hunt is offered again after seven, and a koffer carried for seven days counts as lost and goes back to the harvesters. `tidy` in `board.ts` does it when the board or a rank is next looked at, so nothing is scheduled. The day counts are also written in the button texts in `krypt.ts`.
- Ledger copy: the Architekt downloads titles, names, prices and claims from the board page, without details or places. `scripts/restore.ts` puts it back; unfinished jobs return as called off. Neon's free plan only rewinds six hours.
- The price guide's figures in `krypt.ts` are starting guesses for the owner to change.
- Ranks: a rank is counted per role from finished jobs and confirmed claims each time the dossier opens. A job counts only when at least two different members were its broker, harvester and runner. Striking either one takes it off the count. The Architekt confirms every claim and cannot make one; the database counts a recruit once, whoever claims them. This way of counting was chosen while building. Voidwalker is given by hand through a Discord role, `voidwalker` in `DISCORD_ROLES`.
- The stories name nothing from the game, because its terms ask for written permission for that. The owner wants everything to make sense in Star Citizen's world, so write stations, airlocks and data, not candles, paper and stone.
- Text from outside, Discord names included, goes through `src/server/text.ts`, which drops characters that cannot be seen.
- The board creates its own table on first use, so there is no separate setup step.

## Outstanding

- Taking a rank away and keeping jobs for a rank are not built.
- Neon's own sign-in service is on for that database, and the site does not use it. Row-level security keeps the board's table closed to it; keep that on.
- The Discord server, all seven roles (architekt, ambassador, broker, harvester, runner, hit-squad, voidwalker) and the invite are set in Vercel. Only a member with each role signing in can confirm the roles.
- `npm audit` reports moderate advisories in `css-what`, a build-time dependency of Astro. It is not shipped to visitors. Update when Astro does.
- `npm audit` also reports a high advisory in `domutils` (through Astro's `svgo`), a build-time dependency with no compatible fix yet.
- The free plan has a daily deploy limit, shared with the other projects in the same Vercel team. A push over the limit is not deployed later by itself: redeploy it by hand.

## Next

Try the roles and the board on the live site, then a whole job on the board. See `ROADMAP.md`.
