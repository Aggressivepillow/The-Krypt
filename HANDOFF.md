# Handoff

- **Objective:** Discord sign-in. Code complete, waiting for the owner to create the Discord application and choose a host.
- **Branch:** `claude/project-thread-7nmfq9`. It is the only branch, so GitHub uses it as the default.
- **Validation:** type check clean; 46 browser tests pass in Chromium at desktop and phone size. Sign-in is tested against `tests/fake-discord.ts` only, never against the real Discord. Not checked: Safari, Firefox, a real phone, and how the door sound is heard through speakers.

## Decisions

- The owner chose Discord for sign-in. No passwords and no database: a signed cookie holds the display name and Krypt roles for one day.
- Discord's access token is revoked as soon as the name and roles are read.
- Everyone starts as a seeker. Ambassadors give other roles in the Discord server.
- The owner chose Vercel's free plan. It is for non-commercial sites only.
- `package.json` overrides `tar` and `path-to-regexp`, because the Vercel adapter asks for versions with high-severity advisories. Remove the overrides once it no longer does.
- The door sound is generated in the browser, so there is no audio file to license.
- The original artwork is lost, so the pictures cut from the whiteboard stay. They are 70 to 210 pixels wide; do not show them larger.
- "Harvesterer" and "Harvestor" on the whiteboard are both written "Harvester".
- The job order and the role descriptions were written from the whiteboard's short labels, not copied from it.

## Outstanding

- Not deployed anywhere. The host needs `SITE_URL` and the other values in `.env.example`.
- The front page is a static file, so the host should add `X-Frame-Options` and `X-Content-Type-Options` to it. The sign-in pages set their own.
- `npm audit` reports moderate advisories in `css-what`, a build-time dependency of Astro. It is not shipped to visitors. Update when Astro does.

## Next

Go live, then requests. See `ROADMAP.md`.
