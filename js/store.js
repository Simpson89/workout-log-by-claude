// 저장소. Claude 안에서 열면 내 계정의 비공개 공간, 그 밖(깃허브 페이지)에서는
// 이 브라우저에 먼저 저장하고, 비밀번호로 연결했으면 저장 서버(server/worker.js)와 맞춘다.
// Claude 쪽은 하루 = 문서 하나({kind:'day', date, items}), 설정 = 문서 하나.
(function (root) {
  const OLD = 'workout.v1', KEY = 'workout.v2', PASS = 'workout.pass';
  const clone = (x) => JSON.parse(JSON.stringify(x));

  // recs: { id: {t: 고친 시각, v: 내용 또는 null(지움), d: 1이면 아직 서버에 안 보냄} }
  function local(cb) {
    let st = { since: 0, recs: {} }, busy = null, again = false, timer = 0, last = 0, state = 'off';
    const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
    const read = () => { try { st = JSON.parse(get(KEY)) || st; } catch { /* 깨진 값이면 지금 것을 쓴다 */ } };
    const save = () => localStorage.setItem(KEY, JSON.stringify(st));
    const pend = () => Object.values(st.recs).filter((r) => r.d).length;
    const tell = (s) => { state = s || state; cb.sync({ state, last, pending: pend() }); };
    const put = (id, v) => { const o = st.recs[id]; st.recs[id] = { t: Math.max(Date.now(), o ? o.t + 1 : 0), v, d: 1 }; };
    function push() {
      const days = {}; let settings = null;
      for (const [id, { v }] of Object.entries(st.recs)) {
        if (!v) continue;
        if (id === 'settings') settings = v;
        else { const { date, ...it } = v; (days[date] = days[date] || []).push({ ...it, id }); }
      }
      for (const d in days) days[d].sort((a, b) => (a.ts || 0) - (b.ts || 0) || (a.id < b.id ? -1 : 1));
      const c = Core.parseBackup(JSON.stringify({ app: 'workout', days, settings }));
      cb.data(c);
    }
    function migrate() {
      if (get(KEY) || !get(OLD)) return;
      try {
        const o = JSON.parse(get(OLD));
        for (const d in o.days) for (const { id, ...it } of o.days[d]) put(id, { date: d, ...it });
        if (o.settings) put('settings', o.settings);
        save();
      } catch { /* 옛 기록을 못 읽으면 그대로 둔다 */ }
    }

    async function call(pass, changes) {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
      try {
        const r = await fetch(root.SYNC_URL, { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + encodeURIComponent(pass) }, body: JSON.stringify({ since: st.since, changes }) });
        if (r.ok) return await r.json();
        throw Object.assign(new Error('http'), { state: { 401: 'auth', 429: 'wait', 503: 'setup' }[r.status] || 'error' });
      } finally { clearTimeout(t); }
    }
    async function run() {
      const pass = get(PASS);
      if (!pass) return tell(state === 'auth' ? 'auth' : 'off');
      tell('busy');
      try {
        for (let i = 0; i < 200; i++) {
          read();
          const send = Object.entries(st.recs).filter(([, r]) => r.d).slice(0, 200).map(([id, r]) => ({ id, t: r.t, v: r.v }));
          const res = await call(pass, send);
          read(); // 기다리는 동안 새로 적은 것이 있을 수 있다
          if (get(PASS) !== pass) return tell('off');
          if (st.since > res.max) { // 서버를 새로 만든 경우: 이 기기의 기록을 다시 올린다
            st.since = 0; for (const r of Object.values(st.recs)) r.d = 1; save(); continue;
          }
          for (const c of send) { const r = st.recs[c.id]; if (r && r.t === c.t) delete r.d; }
          let changed = false;
          for (const c of res.changes) {
            const r = st.recs[c.id];
            if (r && r.t >= c.t && (r.d || r.t === c.t)) continue;
            st.recs[c.id] = { t: c.t, v: c.v }; changed = true;
          }
          st.since = res.seq; save();
          if (changed) push();
          if (!res.more && !pend()) break;
        }
        last = Date.now(); tell('ok');
      } catch (e) { tell(e.state || (navigator.onLine === false ? 'offline' : 'error')); }
    }
    function sync() {
      if (busy) { again = true; return busy; }
      busy = run().finally(() => { busy = null; if (again) { again = false; sync(); } });
      return busy;
    }
    const soon = () => { clearTimeout(timer); tell(); timer = setTimeout(sync, 600); };

    migrate(); read(); push(); queueMicrotask(sync);
    addEventListener('storage', (e) => { if (e.key === KEY) { read(); push(); } });
    addEventListener('online', sync);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
    setInterval(() => { if (!document.hidden) sync(); }, 60000);
    return {
      mode: 'local',
      async putDay(date, items) {
        read();
        const keep = new Set(items.map((i) => i.id));
        for (const [id, r] of Object.entries(st.recs)) if (r.v && r.v.date === date && !keep.has(id)) put(id, null);
        for (const { id, ...it } of items) { const v = { date, ...it }, o = st.recs[id]; if (!o || JSON.stringify(o.v) !== JSON.stringify(v)) put(id, v); }
        save(); soon();
      },
      async putSettings(s) { read(); put('settings', s); save(); soon(); },
      async connect(pass) { localStorage.setItem(PASS, pass); if (busy) await busy; await sync(); if (state === 'auth') { localStorage.removeItem(PASS); } return state; },
      disconnect() { localStorage.removeItem(PASS); tell('off'); },
      sync,
    };
  }

  function cloud(cb) {
    let col = null, ready = false;
    const chain = {};
    const timer = setTimeout(() => cb.slow(), 10000);
    const fail = () => { clearTimeout(timer); ready = false; cb.lost(); };
    (async () => {
      const [db, user] = await Promise.all([root.claude.use('db'), root.claude.use('user')]);
      const id = db && user ? await user.id() : null;
      if (!id) return fail();
      col = db.collection('data/users/' + id);
      col.onSnapshot((snap) => {
        // 확인되지 않은 옛 사본 위에 덮어쓰지 않도록, 서버 답을 받은 뒤에만 기록을 연다.
        if (!ready && snap.metadata.fromCache) return;
        ready = true; clearTimeout(timer);
        const st = { days: {}, settings: null };
        for (const d of snap.docs) {
          const v = d.data();
          if (v.kind === 'day') st.days[v.date] = clone(v.items || []);
          else if (v.kind === 'settings') st.settings = { exercises: clone(v.exercises), goals: clone(v.goals) };
        }
        cb.data(st);
      }, fail);
    })().catch(fail);
    // 같은 문서에는 한 번에 하나씩만 쓴다.
    const write = (id, fn) => {
      if (!ready) return Promise.reject(new Error('not ready'));
      const p = (chain[id] || Promise.resolve()).catch(() => {}).then(() => fn(col.doc(id)));
      chain[id] = p;
      return p;
    };
    return {
      mode: 'cloud',
      putDay: (date, items) => write('d-' + date, (r) => (items.length ? r.set({ kind: 'day', date, items }) : r.delete())),
      putSettings: (s) => write('settings', (r) => r.set({ kind: 'settings', ...s })),
    };
  }

  root.Store = { open: (cb) => (root.claude && root.claude.use ? cloud(cb) : local(cb)) };
})(self);
