/**
 * A stand-in for Discord, used only by the tests. It checks what the real one checks:
 * client, redirect address, PKCE and that a code is used once.
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

const PORT = 4330;
const REDIRECT = 'http://localhost:4321/auth/callback';
const BASIC = `Basic ${Buffer.from('10001:test-client-secret').toString('base64')}`;

const people: Record<string, { user: object; roles: string[] | null; nick?: string }> = {
  member: { user: { id: '1', username: 'vex', global_name: 'Vex <b>Marrow</b>' }, roles: ['90001', '90002', '99999'] },
  nicknamed: { user: { id: '3', username: 'plain', global_name: 'Plain Name' }, roles: [], nick: 'Vex_Marrow' },
  owner: { user: { id: '4', username: 'boss', global_name: 'Boss' }, roles: ['90003'], nick: 'Test Owner' },
  unseen: { user: { id: '5', username: 'faint', global_name: '\u3164\u200b' }, roles: null },
  stranger: { user: { id: '2', username: 'nobody', global_name: null }, roles: null },
};
const codes = new Map<string, { who: string; challenge: string }>();
const tokens = new Map<string, string>();
let count = 0;
const answers = new Map<string, unknown>();
const notices: object[] = [];
// What the site last posted through the webhook.
let posted = '';
/** The members that the daily shout-outs look up, as a test sets them. */
const members = new Map<string, unknown>();
const followups = new Map<string, unknown>();

createServer(async (req, res) => {
  const url = new URL(req.url!, `http://localhost:${PORT}`);
  let text = '';
  for await (const chunk of req) text += chunk;
  const json = (status: number, value: unknown) =>
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  // What the Krypt's bot sends, kept so that a test can read it.
  if (req.headers.authorization === 'Bot test-bot-token') {
    const sent = text ? JSON.parse(text) : undefined;
    const path = url.pathname.replace('/api/v10', '');
    const answer = /^\/webhooks\/10001\/([\w.-]+)\/messages\/@original$/.exec(path);
    const followup = /^\/webhooks\/10001\/([\w.-]+)$/.exec(path);
    if (answer && req.method === 'PATCH') answers.set(answer[1]!, sent);
    else if (followup && req.method === 'POST') followups.set(followup[1]!, sent);
    else if (path === '/guilds/50005/channels') return json(200, [{ id: '700', name: 'brokers-table', type: 0 }, { id: '701', name: 'jobs', type: 0 },
      { id: '702', name: 'seekers-hall', type: 0 },
      // Closed to everyone, as the real one must be.
      { id: '703', name: 'reports', type: 0, permission_overwrites: [{ id: '50005', deny: '1024' }] },
    ]);
    else if (path === '/users/@me/channels') return json(200, { id: `dm-${sent.recipient_id}` });
    else if (/^\/channels\/[\w-]+\/messages$/.test(path)) notices.push({ channel: path.split('/')[2]!, ...sent });
    else if (path.startsWith('/guilds/50005/members/')) {
      const found = members.get(path.split('/').pop()!);
      return found ? json(200, found) : json(404, {});
    } else if (path === '/guilds/50005') return json(200, { owner_id: '4' });
    else if (path === '/guilds/50005/scheduled-events') return json(200, []);
    else return json(404, {});
    return json(200, {});
  }
  if (url.pathname === '/answer') return json(200, answers.get(url.searchParams.get('token')!) ?? null);
  if (url.pathname === '/followup') return json(200, followups.get(url.searchParams.get('token')!) ?? null);
  // Stands in for the UEX price list.
  if (url.pathname === '/2.0/commodities') {
    return json(200, { status: 'ok', data: [
      { id: 1, name: 'Laranite', price_buy: 2700.4, price_sell: 3100, is_illegal: 0 },
      { id: 2, name: 'WiDoW', price_buy: 0, price_sell: 25000, is_illegal: 1 },
    ] });
  }
  if (url.pathname === '/posted') return json(200, notices);
  if (url.pathname === '/member' && req.method === 'POST') {
    const member = JSON.parse(text);
    members.set(member.user.id, member);
    return json(200, {});
  }

  const body = new URLSearchParams(text);
  const who = tokens.get((req.headers.authorization ?? '').replace('Bearer ', ''));

  if (url.pathname === '/ready') return json(200, { live: tokens.size });

  if (url.pathname === '/api/webhooks/1/test') {
    if (req.method === 'POST') posted = text;
    return res.writeHead(200, { 'content-type': 'text/plain' }).end(posted);
  }

  if (url.pathname === '/oauth2/authorize') {
    const q = url.searchParams;
    if (q.get('client_id') !== '10001' || q.get('redirect_uri') !== REDIRECT || q.get('code_challenge_method') !== 'S256') {
      return json(400, { error: 'invalid_request' });
    }
    const back = (extra: Record<string, string>) =>
      `${REDIRECT}?${new URLSearchParams({ ...extra, state: q.get('state')! })}`.replaceAll('&', '&amp;');
    const links = Object.keys(people).map((name) => {
      const code = `code-${name}-${++count}`;
      codes.set(code, { who: name, challenge: q.get('code_challenge')! });
      return `<a href="${back({ code })}">${name}</a>`;
    });
    links.push(`<a href="${back({ error: 'access_denied' })}">cancel</a>`, `<a href="${back({ code: 'wrong' })}">broken</a>`);
    return res.writeHead(200, { 'content-type': 'text/html' }).end(links.join(' '));
  }

  if (url.pathname === '/api/oauth2/token') {
    const found = codes.get(body.get('code') ?? '');
    codes.delete(body.get('code') ?? '');
    const challenge = createHash('sha256').update(body.get('code_verifier') ?? '').digest('base64url');
    if (req.headers.authorization !== BASIC || body.get('redirect_uri') !== REDIRECT || found?.challenge !== challenge) {
      return json(400, { error: 'invalid_grant' });
    }
    const token = `token-${++count}`;
    tokens.set(token, found.who);
    return json(200, { access_token: token, token_type: 'Bearer' });
  }
  if (url.pathname === '/api/oauth2/token/revoke') {
    tokens.delete(body.get('token') ?? '');
    return json(200, {});
  }
  if (!who) return json(401, {});
  if (url.pathname === '/api/v10/users/@me') return json(200, people[who]!.user);
  if (url.pathname === '/api/v10/users/@me/guilds/50005/member') {
    const { roles, nick = null } = people[who]!;
    return roles ? json(200, { nick, roles }) : json(404, {});
  }
  json(404, {});
}).listen(PORT);
