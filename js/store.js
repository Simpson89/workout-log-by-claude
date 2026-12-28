// 저장소. Claude 안에서 열면 내 계정의 비공개 공간, 그 밖(깃허브 페이지·로컬 파일)에서는 이 브라우저에 저장한다.
// 하루 = 문서 하나({kind:'day', date, items}), 설정 = 문서 하나.
(function (root) {
  const KEY = 'workout.v1';
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function local(cb) {
    let st = { days: {}, settings: null };
    const read = () => { try { st = JSON.parse(localStorage.getItem(KEY)) || st; } catch { /* 첫 사용이거나 막힌 브라우저 */ } };
    const push = () => cb.data(clone(st));
    const save = () => { localStorage.setItem(KEY, JSON.stringify(st)); };
    read(); push();
    addEventListener('storage', (e) => { if (e.key === KEY) { read(); push(); } });
    return {
      mode: 'local',
      async putDay(date, items) { read(); if (items.length) st.days[date] = items; else delete st.days[date]; save(); },
      async putSettings(s) { read(); st.settings = s; save(); },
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
