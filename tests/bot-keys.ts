/** A made-up key pair for the stand-in Discord, worked out from a fixed text so that every test sees the same one. */
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';

const seed = createHash('sha256').update('the-krypt test key').digest();
const privateKey = createPrivateKey({
  key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8',
});
export const PUBLIC_KEY = Buffer.from(createPublicKey(privateKey).export({ format: 'jwk' }).x!, 'base64url').toString('hex');
export const BOT_TOKEN = 'test-bot-token';

export function signed(body: string, time = Math.floor(Date.now() / 1000)): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-signature-timestamp': String(time),
    'x-signature-ed25519': sign(null, Buffer.from(time + body), privateKey).toString('hex'),
  };
}
