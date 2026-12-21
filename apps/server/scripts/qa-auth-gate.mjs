// E2E check: Colyseus onAuth must reject invalid tokens at WS join time.
import { Client } from 'colyseus.js';

const url = process.argv[2] || 'http://127.0.0.1:3000';
const client = new Client(url);

async function main() {
  const attempts = [
    { label: 'empty token', opts: { worldId: 'qa-world', token: '' } },
    { label: 'forged token', opts: { worldId: 'qa-world', token: 'not.a.real.jwt' } },
  ];
  let rejected = 0;
  for (const a of attempts) {
    try {
      await client.joinOrCreate('world', a.opts);
      console.log(`UNEXPECTED_SUCCESS ${a.label}`);
    } catch (err) {
      rejected++;
      console.log(`REJECTED ${a.label}: ${(err?.message || err).toString().slice(0, 80)}`);
    }
  }
  console.log(rejected === attempts.length ? 'AUTH_GATE_OK' : 'AUTH_GATE_FAIL');
  process.exit(rejected === attempts.length ? 0 : 1);
}

main().catch((e) => {
  console.error('runner error', e);
  process.exit(1);
});
