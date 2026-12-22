# Handoff

- **Objective:** go live. The site is on Vercel at https://enter-the-krypt.vercel.app. Sign-in is on, and the owner reports that their first real sign-in worked.
- **Hosting:** Vercel project `the-krypt`. Every push to the default branch goes live by itself. Other branches get private previews.
- **Branch:** `claude/project-thread-7nmfq9`. It is the only branch, so GitHub uses it as the default.
- **Validation:** type check clean; 52 browser tests pass in Chromium at desktop and phone size. Sign-in is tested against `tests/fake-discord.ts` only, never against the real Discord. Not checked: Safari, Firefox, a real phone, and how the door sound is heard through speakers.
- **Trail to the Discord invite:** built on `claude/project-thread-7jwfib`, not live. The stair in Knox ends at a wall until `TRAIL` is set. 70 browser tests pass on that branch, and the real trail was solved from start to end on a local server.

## Decisions

- The owner chose Discord for sign-in. No passwords and no database: a signed cookie holds the display name and Krypt roles for one day.
- Discord's access token is revoked as soon as the name and roles are read.
- The owner's title is The Architekt, with the tagline "Omniscient". It comes from a Discord role, `architekt` in `DISCORD_ROLES`, and shows on their dossier only.
- Everyone starts as a seeker. Ambassadors give other roles in the Discord server.
- The owner chose Vercel's free plan. It is for non-commercial sites only.
- `package.json` overrides `tar` and `path-to-regexp`, because the Vercel adapter asks for versions with high-severity advisories. Remove the overrides once it no longer does.
- The door sound is generated in the browser, so there is no audio file to license.
- The original artwork is lost, so the pictures cut from the whiteboard stay. They are 70 to 210 pixels wide; do not show them larger.
- "Harvesterer" and "Harvestor" on the whiteboard are both written "Harvester".
- The job order and the role descriptions were written from the whiteboard's short labels, not copied from it.

- The owner wants visitors to earn the Discord invite by solving secrets on the site. The repository is public, so puzzles, answers and invite are Vercel settings. Progress is a signed cookie for 90 days; there is no limit on guesses, so answers are phrases rather than single common words.

## Outstanding

- The trail needs `TRAIL` and `DISCORD_INVITE` in Vercel for Production. The owner has the first value; the invite does not exist yet.

- The Discord server and the `architekt` role are connected in Vercel. Role IDs for runner, broker, harvester and ambassador are still to be added to `DISCORD_ROLES`.
- `npm audit` reports moderate advisories in `css-what`, a build-time dependency of Astro. It is not shipped to visitors. Update when Astro does.
- The free plan has a daily deploy limit, shared with the other projects in the same Vercel team. A push over the limit is not deployed later by itself: redeploy it by hand.

## Next

Connect the remaining Discord roles, then requests. See `ROADMAP.md`.
