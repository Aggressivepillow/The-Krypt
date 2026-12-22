# The Krypt: instructions for AI assistants

Read `HANDOFF.md` for the current state and `ROADMAP.md` for what comes next.

## What this is

A static Astro site in TypeScript, one page, no backend, no UI framework. The owner's source of ideas is a whiteboard image that is not in this repository; `ROADMAP.md` holds what it says.

## Layout

- `src/data/krypt.ts`: all wording. Change text here, never in the page or the terminal.
- `src/pages/index.astro`: the page. `src/components/`: the stone doors and the gate drawing.
- `src/scripts/threshold.ts`: entrance, doors, Morse light. `smoke.ts`: smoke title. `sound.ts`: generated door sound. `terminal.ts`: commands.
- `src/styles/krypt.css`: all styles. `tests/site.spec.ts`: browser tests.

## Rules

- This repository is public. Commit no secrets and no personal information.
- Nothing may be sold for real money, sit behind a fee, or carry advertising. Star Citizen's terms forbid it for fansites and for in-game services. Keep the unofficial-fansite notice in the footer.
- The theme is fiction inside the game. Build nothing that collects or trades information about real people, or that helps attack real systems.
- Keep the Content-Security-Policy in `astro.config.mjs` strict: no inline `style` attributes, no third-party scripts. Write user input with `textContent`.
- The site must stay readable without JavaScript and respect reduced motion.
- Anything in the browser code can be read by visitors. Hidden commands are puzzles, not protection.

## Checks before finishing

`npm run check` and `npm test`. The dev and preview servers may start in the background when an AI assistant runs them; stop them with `npx astro dev stop` or `npx astro preview stop`.
