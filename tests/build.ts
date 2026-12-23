/** Builds the site with the made-up trail, whose riddles and marks go into pages that are built once. */
import { spawnSync } from 'node:child_process';
import { TRAIL } from './sample-trail.ts';

const { status } = spawnSync('npx', ['astro', 'build'], { stdio: 'inherit', shell: true, env: { ...process.env, TRAIL } });
process.exit(status ?? 1);
