import test from 'node:test';
import assert from 'node:assert';
import { worker, makeEnv } from './server.mjs';
const P = 'long-pass-1';
const post = async (env, body, pass = P) => { const r = await worker.fetch(new Request('https://x/', { method: 'POST', headers: { Authorization: 'Bearer ' + pass, Origin: 'https://evil.example' }, body: JSON.stringify(body) }), env); return { s: r.status, h: r.headers, b: await r.json() }; };
test('나중에 고친 쪽이 남고, 지운 것도 전해진다', async () => {
  const e = makeEnv(P);
  let r = await post(e, { since: 0, changes: [{ id: 'a', t: 10, v: { n: 1 } }, { id: 'b', t: 10, v: { n: 2 } }] });
  assert.equal(r.b.seq, 2);
  r = await post(e, { since: 2, changes: [{ id: 'a', t: 5, v: { n: 9 } }, { id: 'b', t: 11, v: null }] });
  assert.deepEqual(r.b.changes, [{ id: 'b', t: 11, v: null }]);
  r = await post(e, { since: 0 });
  assert.deepEqual(r.b.changes[0], { id: 'a', t: 10, v: { n: 1 } });
});
test('비밀번호: 틀리면 막고 20번 넘으면 잠근다', async () => {
  const e = makeEnv(P);
  for (let i = 0; i < 20; i++) assert.equal((await post(e, {}, 'x')).s, 401);
  assert.equal((await post(e, {})).s, 429);
  const r = await post(makeEnv(P), {});
  assert.equal(r.h.get('Access-Control-Allow-Origin'), null);
});
test('설정이 덜 됐으면 무엇이 빠졌는지 알려준다', async () => {
  const r = await worker.fetch(new Request('https://x/'), { PASS: 'short' });
  assert.equal((await r.json()).missing.length, 2);
});
test('1000건이 넘어도 나눠서 다 받는다', async () => {
  const e = makeEnv(P);
  for (let k = 0; k < 3; k++) await post(e, { since: 0, changes: Array.from({ length: 500 }, (_, i) => ({ id: `r${k}-${i}`, t: 1, v: {} })) });
  const a = await post(e, { since: 0 }), b = await post(e, { since: a.b.seq });
  assert.equal(a.b.more, true); assert.equal(a.b.changes.length + b.b.changes.length, 1500);
});
