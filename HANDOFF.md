# Handoff

- **Objective:** go live. The site is on Vercel at https://enter-the-krypt.vercel.app. Sign-in is on, and the owner reports that their first real sign-in worked.
- **Hosting:** Vercel project `the-krypt`. Every push to the default branch goes live by itself. Other branches get private previews.
- **Branch:** `claude/project-thread-7nmfq9`. It is the only branch, so GitHub uses it as the default.
- **Validation:** type check clean; 52 browser tests pass in Chromium at desktop and phone size. Sign-in is tested against `tests/fake-discord.ts` only, never against the real Discord. Not checked: Safari, Firefox, a real phone, and how the door sound is heard through speakers.

## Decisions

- The owner chose Discord for sign-in. No passwords and no database: a signed cookie holds the display name and Krypt roles for one day.
- Discord's access token is revoked as soon as the name and roles are read.
- The owner's title is The Architekt, with the tagline "Omniscient. No questions asked." It comes from a Discord role, `architekt` in `DISCORD_ROLES`, and shows on their dossier only.
- Everyone starts as a seeker. Ambassadors give other roles in the Discord server.
- The owner chose Vercel's free plan. It is for non-commercial sites only.
- `package.json` overrides `tar` and `path-to-regexp`, because the Vercel adapter asks for versions with high-severity advisories. Remove the overrides once it no longer does.
- The door sound is generated in the browser, so there is no audio file to license.
- The original artwork is lost, so the pictures cut from the whiteboard stay. They are 70 to 210 pixels wide; do not show them larger.
- "Harvesterer" and "Harvestor" on the whiteboard are both written "Harvester".
- The job order and the role descriptions were written from the whiteboard's short labels, not copied from it.

## Outstanding

- The live site is commit `4537932`. Later commits wait for the daily deploy limit.
- `DISCORD_SERVER_ID` is not set yet. Until it is, the site shows Discord names, not server nicknames.
- `npm audit` reports moderate advisories in `css-what`, a build-time dependency of Astro. It is not shipped to visitors. Update when Astro does.
- The free plan has a daily deploy limit, shared with the other projects in the same Vercel team. A push over the limit is not deployed later by itself: redeploy it by hand.

## Next

Connect the Discord server, then requests. See `ROADMAP.md`.
