import { defineConfig, devices } from '@playwright/test';
import { BOT_TOKEN, PUBLIC_KEY } from './tests/bot-keys';
import { SALVAGE, sample as plainSalvage } from './tests/sample-salvage';
import { NEXT_TRAIL, TRAIL, TRAIL_EXTRAS } from './tests/sample-trail';

// Made-up values for the stand-in in tests/fake-discord.ts. None of them is a real credential.
const signIn = {
  SITE_URL: 'http://localhost:4321',
  DISCORD_CLIENT_ID: '10001',
  DISCORD_CLIENT_SECRET: 'test-client-secret',
  SESSION_SECRET: 'only-for-tests-only-for-tests-only-for-tests',
  DISCORD_SERVER_ID: '50005',
  DISCORD_ROLES: 'broker:90001, runner:90002, architekt:90003, harvester:90004, ambassador:90005',
  DISCORD_PUBLIC_KEY: PUBLIC_KEY,
  DISCORD_BOT_TOKEN: BOT_TOKEN,
  DISCORD_URL: 'http://localhost:4330',
  UEX_URL: 'http://localhost:4330',
  TRAIL,
  TRAIL_EXTRAS,
  SALVAGE,
  DISCORD_INVITE: 'https://discord.gg/not-a-real-invite',
  DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:4331/postgres',
  CRON_SECRET: 'only-for-tests-cron',
  BACKUP_WEBHOOK: 'http://localhost:4330/api/webhooks/1/test',
};
const site = (port: number, env: Record<string, string>) => ({
  command: 'node dist/server/entry.mjs',
  url: `http://localhost:${port}`,
  env: { HOST: 'localhost', PORT: String(port), ...env },
  reuseExistingServer: false,
});

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  workers: 4,
  use: { baseURL: 'http://localhost:4321' },
  webServer: [
    { command: 'node tests/fake-discord.ts', url: 'http://localhost:4330/ready', reuseExistingServer: false },
    { command: 'node tests/local-db.ts', port: 4331, reuseExistingServer: false },
    site(4321, signIn),
    // The trail before there is an invite.
    site(4325, { ...signIn, SITE_URL: 'http://localhost:4325', DISCORD_INVITE: '', SALVAGE: JSON.stringify(plainSalvage) }),
    site(4326, { ...signIn, SITE_URL: 'http://localhost:4326', TRAIL: NEXT_TRAIL }),
    // Sign-in without a database, and with one that does not answer.
    site(4323, { ...signIn, DATABASE_URL: '' }),
    site(4324, { ...signIn, DATABASE_URL: 'postgres://postgres@localhost:1/postgres' }),
    // Every value emptied, so that a developer's own settings cannot open it.
    site(4322, Object.fromEntries(Object.keys(signIn).map((key) => [key, '']))),
  ],
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // The ledger test talks to the server only, and its totals are shared, so it runs once.
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: 'money.spec.ts' },
  ],
});
