// 시험용: D1을 node:sqlite로 흉내 내 worker.js를 로컬에서 돌린다.
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../server/worker.js', import.meta.url), 'utf8').replace("['https://simpson89.github.io']", "['https://simpson89.github.io', 'http://127.0.0.1:8099']");
const worker = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default;
export function makeEnv(PASS) {
  const db = new DatabaseSync(':memory:');
  const st = (sql, a = []) => ({ bind: (...x) => st(sql, x), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) ?? null, run: async () => db.prepare(sql).run(...a) });
  return { PASS, DB: { prepare: (q) => st(q), batch: async (l) => { const o = []; for (const s of l) o.push(await s.all()); return o; } } };
}
export { worker };
if (process.argv[2]) {
  const env = makeEnv('비밀번호1234');
  http.createServer(async (q, s) => {
    const c = []; for await (const x of q) c.push(x);
    const r = await worker.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined }), env);
    s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text());
  }).listen(+process.argv[2]);
}
