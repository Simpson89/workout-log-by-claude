// 날짜·통계·격려·목표 제안 계산. 화면이나 저장소를 전혀 모르는 순수 함수만 둔다.
(function (root) {
  const WD = ['월', '화', '수', '목', '금', '토', '일'];
  const DAY = 86400000;
  const toMs = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);
  const addDays = (s, n) => fromMs(toMs(s) + n * DAY);
  const diffDays = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);
  const dow = (s) => (new Date(toMs(s)).getUTCDay() + 6) % 7; // 월=0
  const weekStart = (s) => addDays(s, -dow(s));
  const localToday = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const md = (s) => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일`;
  const num = (n) => Math.round(n).toLocaleString('ko-KR');

  const DEFAULTS = {
    exercises: [
      { id: 'pushup', name: '푸쉬업', unit: '회', amt: 10, sets: 2, kg: 0 },
      { id: 'squat', name: '스쿼트', unit: '회', amt: 15, sets: 2, kg: 0 },
      { id: 'walk', name: '걷기', unit: '분', amt: 30, sets: 1, kg: 0 },
      { id: 'curl', name: '덤벨 컬', unit: '회', amt: 12, sets: 2, kg: 5 },
      { id: 'triceps', name: '트라이셉스 익스텐션', unit: '회', amt: 12, sets: 2, kg: 5 },
      { id: 'press', name: '숄더 프레스', unit: '회', amt: 10, sets: 2, kg: 5 },
    ],
    goals: [{ from: '2000-01-03', days: 3, targets: {} }],
  };

  // days: { 'YYYY-MM-DD': [{id, ex, amt, sets, kg, ts}] }
  const total = (it) => it.amt * (it.sets || 1);
  const dates = (days) => Object.keys(days).filter((d) => days[d] && days[d].length).sort();

  function goalAt(settings, week) {
    const gs = [...settings.goals].sort((a, b) => (a.from < b.from ? -1 : 1));
    let g = gs[0];
    for (const x of gs) if (x.from <= week) g = x;
    return g;
  }
  function setGoal(settings, week, patch) {
    const g = { ...goalAt(settings, week), ...patch, from: week };
    return { ...settings, goals: [...settings.goals.filter((x) => x.from !== week), g] };
  }

  function week(days, settings, wk) {
    const done = [], totals = {};
    for (let i = 0; i < 7; i++) {
      const d = addDays(wk, i), items = days[d] || [];
      if (items.length) done.push(d);
      for (const it of items) totals[it.ex] = (totals[it.ex] || 0) + total(it);
    }
    const goal = goalAt(settings, wk);
    return { wk, done, totals, goal, hit: done.length >= goal.days };
  }

  function streak(days, settings, today) {
    const ds = dates(days);
    if (!ds.length) return 0;
    const cur = weekStart(today), first = weekStart(ds[0]);
    let n = week(days, settings, cur).hit ? 1 : 0;
    for (let w = addDays(cur, -7); w >= first && week(days, settings, w).hit; w = addDays(w, -7)) n++;
    return n;
  }

  const countIn = (ds, a, b) => ds.filter((d) => d >= a && d <= b).length;
  const sumIn = (days, ds, ex, a, b) =>
    ds.reduce((s, d) => (d < a || d > b ? s : s + days[d].reduce((t, it) => t + (it.ex === ex ? total(it) : 0), 0)), 0);

  // 첫 화면 한마디. 기록에서 확인되는 사실만 말한다.
  function coach(days, settings, today) {
    const ds = dates(days).filter((d) => d <= today);
    if (!ds.length) return { head: '첫 기록을 남겨볼까요?', body: '푸쉬업 한 개만 해도 하루로 쳐요. 하나 하고 아래에서 눌러주세요.' };
    const w = week(days, settings, weekStart(today));
    const n = w.done.length, goal = w.goal.days, need = goal - n;
    const doneToday = (days[today] || []).length > 0;
    const left = 6 - dow(today) + (doneToday ? 0 : 1); // 이번 주에 더 채울 수 있는 날
    const gap = diffDays(ds[ds.length - 1], today);
    const st = streak(days, settings, today);
    if (gap >= 8) return {
      head: '다시 시작하기 좋은 날이에요',
      body: `${gap}일 쉬었지만 그동안 해둔 ${num(ds.length)}일은 그대로 남아 있어요. 오늘은 제일 쉬운 것 하나만 해요.`,
    };
    if (need <= 0) return {
      head: need < 0 ? '목표보다 더 했어요' : '이번 주 목표를 채웠어요',
      body: st >= 2 ? `${st}주 연속이에요. 남은 날은 쉬어도 되고, 가볍게 더 해도 좋아요.` : '남은 날은 쉬어도 되고, 가볍게 더 해도 좋아요.',
    };
    if (need > left) {
      const prev = week(days, settings, addDays(w.wk, -7)).done.length;
      return {
        head: '이번 주는 할 수 있는 만큼만',
        body: `목표 ${goal}일은 어려워졌지만 ${n ? `${n}일은 했어요` : '아직 끝난 건 아니에요'}. ` +
          (left > 0 && n + left >= prev && prev > 0 ? `남은 날을 채우면 지난주 ${prev}일만큼은 가요.` : left > 0 ? '하루만 더 해도 흐름이 이어져요.' : '다음 주 월요일에 새로 시작해요.'),
      };
    }
    if (doneToday) return {
      head: '오늘 운동, 했어요',
      body: `이번 주 ${n}일째예요. ${need}일만 더 하면 목표예요.`,
    };
    if (need === left) return {
      head: need === 1 ? '오늘 하면 목표 달성이에요' : '오늘은 꼭 하는 날이에요',
      body: need === 1 ? '이번 주 마지막 기회예요. 짧게라도 하나만 해요.' : `남은 ${left}일을 모두 하면 이번 주 목표 ${goal}일을 채워요.`,
    };
    return {
      head: need === 1 ? '하루만 더 하면 목표예요' : n ? `${need}일 더 하면 목표예요` : '이번 주를 시작해볼까요?',
      body: n
        ? (st >= 1 ? `지난주까지 ${st}주 연속으로 채웠어요. 이번 주는 ${left}일 남았어요.` : `이번 주에 ${n}일 했고, 아직 ${left}일 남았어요.`)
        : `${left}일 중 ${goal}일만 하면 돼요.${st >= 1 ? ` 지금 ${st}주 연속으로 채우고 있어요.` : ''}`,
    };
  }

  // 돌아보기: 좋아진 것뿐 아니라 줄어든 것도 그대로 알려준다.
  function insights(days, settings, today) {
    const ds = dates(days).filter((d) => d <= today), out = [];
    if (!ds.length) return out;
    const hist = diffDays(ds[0], today) + 1;
    const span = hist >= 56 ? 28 : hist >= 28 ? 14 : hist >= 14 ? 7 : 0;
    const label = { 28: '4주', 14: '2주', 7: '1주' }[span];
    if (span) {
      const a1 = addDays(today, -span + 1), b0 = addDays(a1, -span), b1 = addDays(a1, -1);
      const now = countIn(ds, a1, today), was = countIn(ds, b0, b1);
      out.push(now > was
        ? { k: 'up', t: `최근 ${label}에 ${now}일 했어요`, s: `그 전 ${label}보다 ${now - was}일 늘었어요. 습관이 붙고 있어요.` }
        : now === was
          ? { k: 'same', t: `최근 ${label}에 ${now}일 했어요`, s: now ? `그 전 ${label}과 똑같아요. 꾸준함이 유지되고 있어요.` : '잠깐 쉬어가는 중이에요. 한 가지만 가볍게 다시 해봐요.' }
          : { k: 'down', t: `최근 ${label}에 ${now}일 했어요`, s: `그 전 ${label}의 ${was}일보다 줄었어요. 버겁다면 목표를 낮춰서 다시 붙여봐요.` });
      let best = null;
      for (const ex of settings.exercises) {
        const x = sumIn(days, ds, ex.id, a1, today), y = sumIn(days, ds, ex.id, b0, b1);
        if (y > 0 && x / y >= 1.1 && (!best || x / y > best.r)) best = { ex, x, y, r: x / y };
      }
      if (best) out.push({ k: 'up', t: `${best.ex.name} ${Math.round((best.r - 1) * 100)}% 늘었어요`, s: `최근 ${label} ${num(best.x)}${best.ex.unit}, 그 전에는 ${num(best.y)}${best.ex.unit}였어요.` });
    }
    // 최근 2주 안에 새로 쓴 하루 최고 기록
    let pb = null;
    for (const ex of settings.exercises) {
      const per = ds.map((d) => [d, days[d].reduce((t, it) => t + (it.ex === ex.id ? total(it) : 0), 0)]).filter((p) => p[1]);
      if (per.length < 3) continue;
      const top = Math.max(...per.map((p) => p[1])), at = per.find((p) => p[1] === top)[0];
      if (at === per[0][0] || diffDays(at, today) > 13) continue;
      if (!pb || at > pb.at) pb = { ex, top, at };
    }
    if (pb) out.push({ k: 'star', t: `${pb.ex.name} 하루 최고 ${num(pb.top)}${pb.ex.unit}`, s: `${md(pb.at)}에 새로 쓴 기록이에요.` });
    if (ds.length >= 8) {
      const c = Array(7).fill(0);
      ds.forEach((d) => c[dow(d)]++);
      const m = Math.max(...c), tops = c.map((v, i) => [v, i]).filter((p) => p[0] === m);
      if (tops.length === 1) out.push({ k: 'same', t: `${WD[tops[0][1]]}요일에 제일 잘해요`, s: `운동한 ${ds.length}일 중 ${m}일이 ${WD[tops[0][1]]}요일이었어요. 이 요일을 고정으로 잡아봐요.` });
    }
    // 가장 많이 한 '회' 운동의 누적과 다음 고비
    let cum = null;
    for (const ex of settings.exercises) {
      const v = sumIn(days, ds, ex.id, ds[0], today);
      if (v > 0 && (!cum || v > cum.v) && ex.unit === '회') cum = { ex, v };
    }
    if (cum) {
      const step = cum.v < 500 ? 100 : cum.v < 5000 ? 500 : 1000, next = (Math.floor(cum.v / step) + 1) * step;
      out.push({ k: 'star', t: `${cum.ex.name} 지금까지 ${num(cum.v)}회`, s: `${num(next - cum.v)}회만 더 하면 ${num(next)}회예요.` });
    }
    return out;
  }

  // 다 지난 주만 보고 목표를 올릴지 내릴지 제안한다.
  function suggest(days, settings, today) {
    const ds = dates(days), cur = weekStart(today), goal = goalAt(settings, cur).days;
    if (!ds.length) return { days: goal, change: 0, why: '일주일에 3일이면 시작하기 좋아요. 2주쯤 기록하면 맞는 목표를 제안할게요.' };
    let first = weekStart(ds[0]);
    if (first !== ds[0]) first = addDays(first, 7); // 중간에 시작한 첫 주는 뺀다
    const ws = [];
    for (let w = addDays(cur, -7); w >= first && ws.length < 4; w = addDays(w, -7)) ws.push(week(days, settings, w));
    if (ws.length < 2) return { days: goal, change: 0, why: '2주를 온전히 채우면 기록을 보고 맞는 목표를 제안할게요.' };
    const avg = ws.reduce((s, w) => s + w.done.length, 0) / ws.length;
    const okNow = ws.filter((w) => w.done.length >= goal).length;
    const a = avg.toFixed(1).replace('.0', '');
    if (okNow === ws.length && goal < 6) return { days: goal + 1, change: 1, why: `최근 ${ws.length}주 모두 ${goal}일을 채웠어요. 평균 ${a}일이라 하루 올려도 괜찮아 보여요.` };
    const low = Math.max(1, Math.round(avg));
    if (okNow <= ws.length / 4 && low < goal) return { days: low, change: -1, why: `최근 ${ws.length}주 평균이 ${a}일이에요. ${low}일로 낮춰 매주 채우는 게 오래가요.` };
    return { days: goal, change: 0, why: `최근 ${ws.length}주 중 ${okNow}주를 채웠고 평균 ${a}일이에요. 지금 목표가 알맞아요.` };
  }

  function suggestTarget(days, ex, today) {
    const cur = weekStart(today), v = [];
    for (let i = 1; i <= 4; i++) {
      let t = 0;
      for (let j = 0; j < 7; j++) for (const it of days[addDays(cur, -7 * i + j)] || []) if (it.ex === ex.id) t += total(it);
      if (t) v.push(t);
    }
    const base = v.length ? (v.reduce((a, b) => a + b, 0) / v.length) * 1.1 : ex.amt * ex.sets * 3;
    const r = base >= 50 ? 10 : 5;
    return Math.max(r, Math.round(base / r) * r);
  }

  const lastOf = (days, exId) => {
    for (const d of dates(days).reverse()) {
      const it = [...days[d]].reverse().find((x) => x.ex === exId);
      if (it) return it;
    }
    return null;
  };

  const okDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(toMs(d)) && fromMs(toMs(d)) === d;
  // 백업 글을 검사해서 쓸 수 있는 것만 남긴다.
  function parseBackup(text) {
    let o;
    try { o = JSON.parse(text); } catch { return null; }
    if (!o || o.app !== 'workout' || !o.days || typeof o.days !== 'object') return null;
    const days = {};
    for (const d of Object.keys(o.days)) {
      if (!okDate(d) || !Array.isArray(o.days[d])) continue;
      const items = o.days[d].filter((i) => i && typeof i.id === 'string' && typeof i.ex === 'string' && i.amt > 0)
        .map((i) => ({ id: i.id, ex: i.ex, amt: +i.amt, sets: +i.sets || 1, kg: +i.kg || 0, ts: +i.ts || 0 }));
      if (items.length) days[d] = items;
    }
    const s = o.settings || {};
    const exercises = (Array.isArray(s.exercises) ? s.exercises : []).filter((e) => e && typeof e.id === 'string' && e.name)
      .map((e) => ({ id: e.id, name: String(e.name).slice(0, 20), unit: ['회', '분', '초'].includes(e.unit) ? e.unit : '회', amt: +e.amt || 10, sets: +e.sets || 1, kg: +e.kg || 0, ...(e.hidden ? { hidden: true } : {}) }));
    const goals = (Array.isArray(s.goals) ? s.goals : []).filter((g) => g && okDate(g.from) && g.days >= 1 && g.days <= 7)
      .map((g) => ({ from: g.from, days: +g.days, targets: Object.fromEntries(Object.entries(g.targets || {}).filter(([, v]) => +v > 0).map(([k, v]) => [k, +v])) }));
    return { days, settings: exercises.length && goals.length ? { exercises, goals } : null };
  }

  const api = { WD, DEFAULTS, addDays, diffDays, dow, weekStart, localToday, md, num, total, dates, goalAt, setGoal, week, streak, coach, insights, suggest, suggestTarget, lastOf, parseBackup };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
