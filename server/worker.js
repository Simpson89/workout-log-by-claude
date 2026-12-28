// 운동 기록 저장 서버 (Cloudflare Worker + D1). 이 파일 전체를 Worker 편집창에 붙여 넣는다.
// 필요한 설정: D1 바인딩 이름 DB, 비밀(Secret) 이름 PASS (8자 이상)
const ORIGINS = ['https://simpson89.github.io'];
let made = null;

const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function same(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    const head = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (ORIGINS.includes(origin)) Object.assign(head, {
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400',
    });
    const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: head });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });

    // 주소를 브라우저로 열면 설정이 다 됐는지만 알려준다.
    const missing = [!env.DB && 'DB 바인딩', !(env.PASS && env.PASS.length >= 8) && 'PASS 비밀번호(8자 이상)'].filter(Boolean);
    if (missing.length) return out({ ok: false, error: 'setup', missing }, req.method === 'GET' ? 200 : 503);
    if (req.method === 'GET') return out({ ok: true, message: '저장 서버가 준비됐어요' });
    if (req.method !== 'POST') return out({ error: 'method' }, 405);

    try {
      if (made !== env.DB) {
        await env.DB.batch([
          env.DB.prepare('CREATE TABLE IF NOT EXISTS rec (id TEXT PRIMARY KEY, t INTEGER NOT NULL, v TEXT, seq INTEGER NOT NULL)'),
          env.DB.prepare('CREATE INDEX IF NOT EXISTS rec_seq ON rec (seq)'),
          env.DB.prepare('CREATE TABLE IF NOT EXISTS bad (k TEXT PRIMARY KEY, n INTEGER NOT NULL)'),
        ]);
        made = env.DB;
      }
      // 비밀번호를 한 시간에 20번 넘게 틀린 곳은 잠시 막는다.
      const hour = Math.floor(Date.now() / 3600000);
      const k = `${hour}|${req.headers.get('CF-Connecting-IP') || ''}`;
      const bad = await env.DB.prepare('SELECT n FROM bad WHERE k = ?').bind(k).first();
      if (bad && bad.n >= 20) return out({ error: 'wait' }, 429);
      let pass = '';
      try { pass = decodeURIComponent((req.headers.get('Authorization') || '').replace(/^Bearer /, '')); } catch { /* 틀린 것으로 본다 */ }
      if (!(await same(pass, env.PASS))) {
        await env.DB.batch([
          env.DB.prepare('DELETE FROM bad WHERE k NOT LIKE ?').bind(`${hour}|%`),
          env.DB.prepare('INSERT INTO bad VALUES (?, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1').bind(k),
        ]);
        return out({ error: 'password' }, 401);
      }

      const text = await req.text();
      if (text.length > 500000) return out({ error: 'too big' }, 413);
      let b;
      try { b = JSON.parse(text); } catch { return out({ error: 'bad request' }, 400); }
      const since = Number.isInteger(b.since) && b.since >= 0 ? b.since : 0;
      const limit = Date.now() + 60000; // 시계가 앞선 기기가 늘 이기지 않게
      const list = (Array.isArray(b.changes) ? b.changes : []).slice(0, 500)
        .filter((c) => c && typeof c.id === 'string' && c.id.length <= 60 && Number.isInteger(c.t) && c.t > 0)
        .map((c) => ({ id: c.id, t: Math.min(c.t, limit), v: c.v == null ? null : JSON.stringify(c.v) }));
      // 항목마다 나중에 고친 쪽이 남는다.
      if (list.length) await env.DB.prepare(`
        INSERT INTO rec (id, t, v, seq)
        SELECT j.value ->> 'id', j.value ->> 't', j.value ->> 'v', (SELECT COALESCE(MAX(seq), 0) FROM rec) + j.key + 1 FROM json_each(?) AS j WHERE true
        ON CONFLICT(id) DO UPDATE SET t = excluded.t, v = excluded.v, seq = excluded.seq WHERE excluded.t > rec.t`).bind(JSON.stringify(list)).run();
      const [rows, top] = await env.DB.batch([
        env.DB.prepare('SELECT id, t, v, seq FROM rec WHERE seq > ? ORDER BY seq LIMIT 1000').bind(since),
        env.DB.prepare('SELECT COALESCE(MAX(seq), 0) AS m FROM rec'),
      ]);
      const r = rows.results;
      return out({
        changes: r.map((x) => ({ id: x.id, t: x.t, v: x.v === null ? null : JSON.parse(x.v) })),
        seq: r.length ? r[r.length - 1].seq : since, max: top.results[0].m, more: r.length === 1000,
      });
    } catch (e) {
      console.error(e);
      return out({ error: 'server' }, 500);
    }
  },
};
