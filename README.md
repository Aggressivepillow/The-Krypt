# The Krypt

The website of The Krypt, a Star Citizen organization that trades in information, dead drops and deliveries. Live at https://enter-the-krypt.vercel.app. Unofficial fansite, not affiliated with the Cloud Imperium group of companies.

## Run it

Needs [Node.js](https://nodejs.org) 22.23.4 or newer. In PowerShell 7, from this folder:

```powershell
npm install
npm run dev
```

Then open http://localhost:4321.

| Command | Does |
| --- | --- |
| `npm run build` | Writes the finished site to `dist/` |
| `npm start` | Runs the built site, with the settings in `.env` |
| `npm run check` | Type checks |
| `npm test` | Builds the site and tests it in Chromium, desktop and phone. Run `npx playwright install chromium` once first |

## Turn on Discord sign-in

Sign-in stays closed until this is done. The rest of the site works without it.

1. Open the [Discord developer portal](https://discord.com/developers/applications), choose **New Application** and name it The Krypt.
2. On its **OAuth2** page, add the redirect `http://localhost:4321/auth/callback`. Add the same path on the real address once the site has one.
3. Copy the settings file: `Copy-Item .env.example .env`
4. Put the client ID and client secret from the OAuth2 page in `.env`, and make a `SESSION_SECRET` with the command shown there.
5. Run `npm run dev` and open http://localhost:4321/enlist/.

To show members under their nickname in your Discord server, fill in `DISCORD_SERVER_ID`. To give them Krypt roles from it as well, fill in `DISCORD_ROLES`. Turn on Developer Mode in Discord's Advanced settings, then right-click a server or role to copy its ID.

For the live site, add the redirect `https://enter-the-krypt.vercel.app/auth/callback` on the OAuth2 page. Then add `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and a new `SESSION_SECRET` to the Vercel project under Settings, Environment Variables, for Production, and redeploy.

Never commit `.env` or paste the client secret into a chat. If it leaks, reset it in the developer portal.

## Turn on the hunt for lost koffers

`/salvage/` is an optional hunt that opens nothing. The terminal command `salvage` leads there. Set `SALVAGE` to its clues, files and answers, as JSON (plain or in base64), and redeploy. The shape is in `src/server/salvage.ts`, and `tests/sample-salvage.ts` has a made-up example. Without it the page says nothing has been reported lost.

## Turn on the trail to the Discord invite

The page `/knox/` holds a chain of puzzles that ends in the Discord invite. It needs sign-in to be set up, and stays closed without a trail.

- `TRAIL` holds the puzzles and answers, as JSON in base64. The shape is in `src/server/trail.ts`, and `tests/sample-trail.ts` has a made-up example.
- `DISCORD_INVITE` is the link that solvers get. To replace a leaked one, make a new invite in Discord, change this value and redeploy.

For the live site, both go in the Vercel project for Production, followed by a redeploy. This repository is public, so never commit either.

## Turn on the request board

The board needs sign-in and a Postgres database. It stays closed without them.

To try it on your own computer, run `npm run db` in a second window and set `DATABASE_URL=postgres://postgres@localhost:4331/postgres` in `.env`. That database is kept in memory, so it is empty each time it starts.

For the live site, `DATABASE_URL` must be in the Vercel project for Production, followed by a redeploy. The board and the claims create their tables by themselves.

## Keep a copy of the ledger

Signed in as The Architekt, open the board and choose **Download a copy of the ledger**. Keep the file private. To put it back into a database, after the board has been opened once on it:

```powershell
$env:DATABASE_URL = 'the database address'
node scripts/restore.ts krypt-ledger-2027-01-01.json
```

## Daily copy, health check and "Forget me"

- Once a day, between 14:00 and 15:00 UTC, the site can post the ledger copy to a private Discord channel. In Discord, open that channel's settings, then **Integrations**, **Webhooks**, **New Webhook**, **Copy Webhook URL**. In Vercel, add it as `BACKUP_WEBHOOK` and add `CRON_SECRET` (32 random characters or more), both for Production, then redeploy.
- `/health` answers `ok` while the server side works. Point a free uptime monitor at it. It does not check the database; the daily copy does, and says so in the channel when it cannot read it.
- A member can remove their own name from the board and claims from their dossier. `/privacy/` says what is kept.

## Change the wording

Everything the organization says is in `src/data/krypt.ts`. The page and the terminal both read it. Pictures are in `src/assets/art/`; replace a file under the same name to update it.

## The Krypt inside Discord

The board, claims and ranks also work inside the Discord server. Discord sends each click to `/discord/interactions` on this site, so no bot has to stay running. It needs sign-in, `DISCORD_SERVER_ID`, `DISCORD_ROLES` and the database, all set up as above.

1. In the [developer portal](https://discord.com/developers/applications), open the site's application. Copy the **Public Key** (General Information) into `DISCORD_PUBLIC_KEY`, and make a token on the **Bot** page for `DISCORD_BOT_TOKEN`. Keep the token secret.
2. Add the bot to the server with `https://discord.com/oauth2/authorize?client_id=YOUR_CLIENT_ID&scope=bot+applications.commands&permissions=17592186178560`. It may view channels, send messages, ping a role and create events.
3. In the server, give the bot the Broker role, so that it can post in `#brokers-table` and `#jobs`. New work is announced there.
4. Deploy. A live build on Vercel then sends Discord the list of commands.
5. In the developer portal, set **Interactions Endpoint URL** to `<SITE_URL>/discord/interactions`.
6. In `#seekers-hall`, type `/panel` once to put the buttons there.
7. In the private channel `#reports`, add the bot with View Channel and Send Messages. Member reports and the payday reminder go there. Nothing is posted if the channel is open to everyone.

### Once a day

The daily run reminds people of jobs that have sat still, says in the hall what starts within a day, puts the next monthly night (the Saturday closest to the 15th, 7 pm US Eastern) into the server's events, reminds the Architekt on payday, and calls out new ranks for members who ran `/shoutouts on`. The tasks are in `src/server/bot/daily.ts`.

### Operations, availability and prices

- `/op` (Architekt) posts an operation with its start time in US Eastern. Members press a seat, up to 25 of them.
- `/split` (Architekt) shares the take of a group run. Give the total, and an operation to start from its crew. It writes the total as received and each share as owed; the treasury keeps 15% unless another percent is given.
- `/tonight` lets harvesters and runners list themselves for four hours. Brokers and the Architekt see the list.
- `/price` shows brokers what a cargo trades for, from the public [UEX API](https://uexcorp.space/api). It needs no setting.

### The treasury ledger

aUEC is moved by hand in the game; the ledger writes it down. Only the Architekt can use `/ledger`, and every member can use `/owed`.

- `/ledger received` when aUEC arrives. Give the request number if a client paid for that job.
- `/ledger settle` after delivery. The harvester and runner are owed their pay, the broker the rest, and the treasury keeps 15% (`TREASURY_PERCENT` in `src/server/money.ts`).
- `/ledger owe` for a bonus, bounty or refund.
- Payouts are Fridays at 5 pm US Eastern. `/ledger` and `/owed` show the next one in the reader's own time.
- `/ledger show` to pay out: choose a name, send the aUEC in the game, press the button.
