/** A stand-in member for the tests of the Discord side. */
import { expect, type APIRequestContext } from '@playwright/test';
import { signed } from './bot-keys';

export const FAKE = 'http://localhost:4330';
const ROLE = { broker: '90001', runner: '90002', architekt: '90003', harvester: '90004', ambassador: '90005' };
let count = 0;
export const unique = () => `${process.pid}${Date.now()}${++count}`;

export interface Sent {
  content: string;
  embeds?: { description: string }[];
  components: { components: { custom_id: string; label?: string; options?: { value: string; label: string }[] }[] }[];
}

/** A member of the stand-in server, who clicks and types as Discord would report it. */
export function member(request: APIRequestContext, name: string, roles: (keyof typeof ROLE)[] = []) {
  const id = unique();
  const send = async (type: number, data: object, extra: object = {}) => {
    const token = `tok-${unique()}`;
    const body = JSON.stringify({
      type, token, application_id: '10001', guild_id: '50005', data,
      member: { user: { id, username: name, global_name: name }, roles: roles.map((r) => ROLE[r]) }, ...extra,
    });
    const response = await request.post('/discord/interactions', { headers: signed(body), data: body });
    expect(response.status()).toBe(200);
    return { token, reply: await response.json() };
  };
  /** The private message that a deferred answer turns into. */
  const answer = async (sending: ReturnType<typeof send>): Promise<Sent> => {
    const { token, reply } = await sending;
    expect([5, 6]).toContain(reply.type);
    let sent: Sent | null = null;
    await expect.poll(async () => (sent = await (await request.get(`${FAKE}/answer?token=${token}`)).json())).not.toBeNull();
    return sent!;
  };
  return {
    id,
    send,
    command: (commandName: string, options: Record<string, string | number> = {}) =>
      answer(send(2, { name: commandName, options: Object.entries(options).map(([n, value]) => ({ name: n, value })) })),
    click: (custom_id: string) => answer(send(3, { custom_id })),
    opens: async (custom_id: string) => (await send(3, { custom_id })).reply,
    fill: (custom_id: string, values: Record<string, string>) =>
      answer(send(5, { custom_id, components: Object.entries(values).map(([k, value]) => ({ type: 18, component: { custom_id: k, value } })) })),
  };
}
