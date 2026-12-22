# Handoff

- **Objective:** first milestone, the entrance and the terminal-style page. Complete, waiting for the owner's review.
- **Branch:** `claude/project-thread-7nmfq9`, started from an empty repository.
- **Validation:** type check clean; browser tests pass in Chromium at desktop and phone size. Not checked: Safari, Firefox, a real phone, and how the door sound is heard through speakers.

## Decisions

- Astro, static output. It ships little code now and can add server routes later for accounts.
- The door sound is generated in the browser, so there is no audio file to license.
- No sign-up form until accounts exist. The Join section says that membership is not open.
- "Harvesterer" and "Harvestor" on the whiteboard are both written "Harvester".
- The job order (seeker, broker, harvester, runner) and the role descriptions were written from the whiteboard's short labels, not copied from it.

## Outstanding

- The artwork was cut out of the whiteboard image and is only 70 to 210 pixels wide. Replace it with the originals.
- `npm audit` reports moderate advisories in `css-what`, a build-time dependency of Astro. It is not shipped to visitors. Update when Astro does.
- Not deployed anywhere.

## Next

Accounts, once the owner chooses. See `ROADMAP.md`.
