{
  const C = Core, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const copy = (x) => JSON.parse(JSON.stringify(x));
  let sy = { state: 'off', last: 0, pending: 0 }, store = null;
  let days = {}, settings = copy(C.DEFAULTS), ready = false, today = C.localToday();
  let sel = today, month = today.slice(0, 7), metric = 'days', pick = null, shown = null, log = null, exId = null, undo = null, toastT;
  const newId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ex = (id) => settings.exercises.find((e) => e.id === id) || { id, name: '지운 운동', unit: '회', amt: 10, sets: 1, kg: 0 };
  const active = () => settings.exercises.filter((e) => !e.hidden);
  const desc = (e, it) => `${C.num(it.amt)}${e.unit}${it.sets > 1 ? ` × ${it.sets}세트` : ''}${it.kg ? `, ${it.kg}kg` : ''}`;

  // ---- 저장 ----
  const failed = () => toast('저장하지 못했어요. 잠시 뒤 다시 눌러주세요.');
  async function saveDay(date, items) {
    if (!ready) { toast('아직 기록을 불러오는 중이에요.'); return false; }
    const old = days[date];
    if (items.length) days[date] = items; else delete days[date];
    render();
    try { await store.putDay(date, copy(items)); return true; }
    catch { if (days[date] === items || !items.length) { if (old) days[date] = old; else delete days[date]; } render(); failed(); return false; }
  }
  async function saveSettings(s) {
    if (!ready) { toast('아직 기록을 불러오는 중이에요.'); return false; }
    const old = settings; settings = s; render();
    try { await store.putSettings(copy(s)); return true; } catch { settings = old; render(); failed(); return false; }
  }
  function toast(t, back) {
    clearTimeout(toastT); undo = back || null;
    $('toastTx').textContent = t; $('undo').hidden = !back; $('toast').hidden = false;
    toastT = setTimeout(() => { $('toast').hidden = true; }, back ? 6000 : 4000);
  }
  async function add(date, it) {
    const e = ex(it.ex), first = !(days[date] || []).length;
    if (!(await saveDay(date, [...(days[date] || []), it]))) return;
    const w = C.week(days, settings, C.weekStart(date));
    const now = C.weekStart(date) === C.weekStart(today);
    toast(first && now && w.done.length === w.goal.days ? `${e.name} 기록, 이번 주 목표 달성!` : first && now ? `이번 주 ${w.done.length}일째 원판을 끼웠어요` : `${e.name} ${desc(e, it)} 기록했어요`,
      () => saveDay(date, (days[date] || []).filter((x) => x.id !== it.id)));
  }

  // ---- 그리기 ----
  function bar(w) {
    const n = Math.max(w.goal.days, w.done.length), pw = Math.min(24, 122 / n - 3), col = [['#e5303a', '#fff'], ['#ffc917', '#1b1700'], ['#17884a', '#fff'], ['#fff', '#15181f']];
    let s = '<rect x="0" y="82" width="360" height="7" fill="#c9d3e8"/><rect x="0" y="79" width="134" height="13" rx="2" fill="#e6ecf8"/><rect x="226" y="79" width="134" height="13" rx="2" fill="#e6ecf8"/><rect x="128" y="70" width="7" height="31" rx="2" fill="#fff"/><rect x="225" y="70" width="7" height="31" rx="2" fill="#fff"/>';
    for (let i = 0; i < n; i++) {
      const h = 126 - i * (56 / Math.max(n - 1, 4)), y = 85.5 - h / 2, off = i * (pw + 3), d = w.done[i], c = col[i % 4];
      for (const [x, fx] of [[126 - off - pw, -60], [234 + off, 60]]) {
        s += d
          ? `<g class="plate${shown !== null && i >= shown ? ' new' : ''}" style="--fx:${fx}px"><rect x="${x}" y="${y}" width="${pw}" height="${h}" rx="4" fill="${c[0]}"/><text x="${x + pw / 2}" y="91" text-anchor="middle" font-size="${Math.min(15, pw)}" font-weight="700" fill="${c[1]}">${C.WD[C.dow(d)]}</text></g>`
          : `<rect x="${x + 1}" y="${y}" width="${pw - 2}" height="${h}" rx="4" fill="#1450d2" fill-opacity=".35" stroke="#fff" stroke-opacity=".75" stroke-width="1.5" stroke-dasharray="4 4"/>`;
      }
    }
    s += `<text x="180" y="62" text-anchor="middle" fill="#fff" font-size="38" font-family="'Black Han Sans',sans-serif">${w.done.length}/${w.goal.days}일</text><text x="180" y="116" text-anchor="middle" fill="#fff" font-size="14">이번 주</text>`;
    $('bar').innerHTML = s;
    $('bar').setAttribute('aria-label', `이번 주 목표 ${w.goal.days}일 중 ${w.done.length}일 했어요`);
    shown = w.done.length;
  }
  const itemRows = (date) => (days[date] || []).map((it) => {
    const e = ex(it.ex);
    return `<li><button class="nm" data-edit="${esc(it.id)}" data-date="${date}"><b>${esc(e.name)}</b><small>${esc(desc(e, it))}</small></button><span class="txt" aria-hidden="true">고치기</span></li>`;
  }).join('');

  function drawToday() {
    const c = C.coach(days, settings, today);
    $('todayTx').textContent = `${C.md(today)} ${C.WD[C.dow(today)]}요일`;
    if (ready) { $('head').textContent = c.head; $('bodyTx').textContent = c.body; }
    bar(C.week(days, settings, C.weekStart(today)));
    const has = (days[today] || []).length > 0;
    $('doneBox').hidden = !has; $('doneList').innerHTML = itemRows(today);
    $('askTx').textContent = has ? '더 한 게 있어요?' : '오늘 뭐 했어요?';
    $('exList').innerHTML = active().map((e) => {
      const l = C.lastOf(days, e.id);
      return `<li><button class="nm" data-open="${esc(e.id)}"><b>${esc(e.name)}</b><small>${l ? '지난번' : '기본'} ${esc(desc(e, l || e))}</small></button><button class="btn" data-quick="${esc(e.id)}" aria-label="${esc(e.name)} ${esc(desc(e, l || e))} 바로 기록">했어요</button></li>`;
    }).join('') || '<li style="padding:14px 0">목록이 비어 있어요. 아래에서 운동을 추가해주세요.</li>';
  }

  function drawReview() {
    const ds = C.dates(days).filter((d) => d <= today), st = C.streak(days, settings, today);
    const m0 = today.slice(0, 8) + '01', prevEnd = C.addDays(m0, -1), p0 = prevEnd.slice(0, 8) + '01', pSame = [C.addDays(p0, +today.slice(8) - 1), prevEnd].sort()[0];
    const nowM = ds.filter((d) => d >= m0).length, wasM = ds.filter((d) => d >= p0 && d <= pSame).length;
    $('rvHead').textContent = !ds.length ? '아직 돌아볼 기록이 없어요' : st >= 2 ? `${st}주 연속으로 목표를 채웠어요` : `지금까지 ${C.num(ds.length)}일 운동했어요`;
    $('figs').innerHTML = [[`${C.num(ds.length)}일`, ds.length ? `${C.md(ds[0])}부터` : '모두 합쳐'], [`${st}주`, '연속 달성'], [`${nowM}일`, `이번 달. 지난달 이맘때 ${wasM}일`]].map(([a, b]) => `<div><div class="big">${a}</div><small>${b}</small></div>`).join('');
    const ins = C.insights(days, settings, today);
    $('ins').innerHTML = ins.map((i) => `<li class="${i.k}"><b>${esc(i.t)}</b><p>${esc(i.s)}</p></li>`).join('') +
      (ds.length && C.diffDays(ds[0], today) < 13 ? '<li><p>2주쯤 쌓이면 전보다 늘었는지 줄었는지도 비교해 드려요.</p></li>' : '') || '<li><p>한 가지만 기록해도 여기에 이야기가 생겨요.</p></li>';

    // 12주 그래프
    const opts = [['days', '운동한 날'], ...settings.exercises.filter((e) => !e.hidden || C.lastOf(days, e.id)).map((e) => [e.id, e.name])];
    if (!opts.some((o) => o[0] === metric)) metric = 'days';
    $('metric').innerHTML = opts.map(([v, t]) => `<option value="${esc(v)}"${v === metric ? ' selected' : ''}>${esc(t)}</option>`).join('');
    const cur = C.weekStart(today), unit = metric === 'days' ? '일' : ex(metric).unit;
    const ws = Array.from({ length: 12 }, (_, i) => C.week(days, settings, C.addDays(cur, (i - 11) * 7))).map((w) => ({ wk: w.wk, v: metric === 'days' ? w.done.length : w.totals[metric] || 0, g: metric === 'days' ? w.goal.days : w.goal.targets[metric] || 0 }));
    const max = metric === 'days' ? 7 : Math.max(1, ...ws.map((w) => Math.max(w.v, w.g))) * 1.08;
    const start = ds.length ? C.weekStart(ds[0]) : cur;
    if (!ws.some((w) => w.wk === pick)) pick = cur;
    $('chart').innerHTML = ws.map((w) => `<button data-wk="${w.wk}" class="${w.g && w.v < w.g ? '' : 'hit'}" aria-pressed="${w.wk === pick}" aria-label="${C.md(w.wk)} 주 ${C.num(w.v)}${unit}">${w.v ? `<i style="height:${(w.v / max) * 100}%"></i>` : ''}${w.g && w.wk >= start ? `<u style="bottom:${(w.g / max) * 100}%"></u>` : ''}</button>`).join('');
    const p = ws.find((w) => w.wk === pick);
    $('pick').textContent = `${p.wk === cur ? '이번 주' : `${C.md(p.wk)} 시작한 주`} ${C.num(p.v)}${unit}${p.g ? `, 목표 ${C.num(p.g)}${unit}(빨간 선)` : ''}`;
    $('x0').textContent = C.md(ws[0].wk); $('thv').textContent = opts.find((o) => o[0] === metric)[1];
    $('tb').innerHTML = [...ws].reverse().map((w) => `<tr><td>${C.md(w.wk)}</td><td>${C.num(w.v)}${unit}</td><td>${w.g ? C.num(w.g) + unit : '없음'}</td></tr>`).join('');

    // 달력
    const f = month + '-01', nx = C.addDays(f, 32).slice(0, 7), len = C.diffDays(f, nx + '-01');
    $('calT').textContent = `${+month.slice(0, 4)}년 ${+month.slice(5)}월`; $('nextM').disabled = month >= today.slice(0, 7);
    $('nextM').style.opacity = $('nextM').disabled ? .3 : 1;
    $('cal').innerHTML = C.WD.map((d) => `<span>${d}</span>`).join('') + '<span></span>'.repeat(C.dow(f)) + Array.from({ length: len }, (_, i) => {
      const d = C.addDays(f, i), on = (days[d] || []).length;
      return `<button data-day="${d}" ${d > today ? 'disabled' : ''} class="${on ? 'on' : ''} ${d === today ? 'td' : ''} ${d === sel ? 'sel' : ''}" aria-label="${C.md(d)}${on ? ' 운동함' : ''}">${i + 1}</button>`;
    }).join('');
    $('dayT').textContent = `${C.md(sel)} ${C.WD[C.dow(sel)]}요일`;
    $('dayList').innerHTML = itemRows(sel) || '<li style="padding:14px 0" class="sub">기록이 없는 날이에요.</li>';
  }

  function drawGoal() {
    const cur = C.weekStart(today), w = C.week(days, settings, cur), g = w.goal, s = C.suggest(days, settings, today);
    $('dpick').innerHTML = [1, 2, 3, 4, 5, 6, 7].map((n) => `<button data-days="${n}" aria-pressed="${n === g.days}" aria-label="일주일에 ${n}일">${n}</button>`).join('');
    $('sugTx').textContent = s.why; $('sugBtn').hidden = !s.change; $('sugBtn').textContent = `일주일 ${s.days}일로 ${s.change > 0 ? '올리기' : '낮추기'}`; $('sugBtn').dataset.n = s.days;
    $('tgs').innerHTML = settings.exercises.map((e) => {
      const t = g.targets[e.id], v = w.totals[e.id] || 0, step = e.unit === '회' ? 10 : 5;
      if (e.hidden) return `<li class="r"><b class="sub">${esc(e.name)} (숨김)</b><button class="txt" data-show="${esc(e.id)}">다시 보이기</button></li>`;
      return `<li><div class="r"><b>${esc(e.name)}</b><button class="txt" data-exedit="${esc(e.id)}" aria-label="${esc(e.name)} 고치기">고치기</button>${t ? '' : `<button class="btn2" data-tset="${esc(e.id)}" data-v="${C.suggestTarget(days, e, today)}">목표 정하기</button>`}</div>` +
        (t ? `<div class="r"><span style="flex:1">${C.num(v)} / ${C.num(t)}${e.unit}${v >= t ? ', 달성!' : ''}</span><span class="st"><button data-tset="${esc(e.id)}" data-v="${t - step}" aria-label="${esc(e.name)} 목표 줄이기">−</button><button data-tset="${esc(e.id)}" data-v="${t + step}" aria-label="${esc(e.name)} 목표 늘리기">＋</button></span><button class="txt" data-tset="${esc(e.id)}" data-v="0" aria-label="${esc(e.name)} 목표 없애기">없애기</button></div><div class="track"><i style="width:${Math.min(100, (v / t) * 100)}%"></i></div>` : '') + '</li>';
    }).join('');
    $('where').textContent = store.mode === 'cloud' ? '기록은 내 Claude 계정에 저장돼서 다른 기기에서 열어도 이어져요. 가끔 복사해서 메모장에 남겨두면 더 안전해요.' : sy.state === 'off' ? '지금은 이 브라우저에만 저장돼요. 브라우저 데이터를 지우면 사라지니 위에서 연결하거나, 복사해서 메모장에 남겨두세요.' : '기록은 이 기기와 저장 서버에 함께 있어요. 가끔 복사해서 메모장에 남겨두면 더 안전해요.';
  }
  // ---- 기기 연동 ----
  function drawSync() {
    if (!store || store.mode !== 'local') return;
    const on = sy.state !== 'off' && sy.state !== 'auth', wait = sy.pending ? ` 아직 못 보낸 기록 ${C.num(sy.pending)}건은 이 기기에 안전하게 있고, 연결되면 보내요.` : '';
    $('syncBox').hidden = false; $('syF').hidden = on; $('syOn').hidden = !on;
    $('syTx').textContent = {
      off: '연결하면 폰과 PC에서 같은 기록을 이어 써요. 기기마다 한 번만 비밀번호를 넣으면 돼요.',
      busy: '맞추는 중이에요.',
      ok: `연결됐어요. 마지막으로 맞춘 시각은 ${new Date(sy.last).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}이에요.`,
      auth: '비밀번호가 맞지 않아요. 저장 서버에 정한 비밀번호를 다시 넣어주세요.' + wait,
      wait: '비밀번호를 여러 번 틀려서 잠시 막혔어요. 한 시간 안에 풀려요.' + wait,
      setup: '저장 서버 설정이 덜 끝났어요. DB 바인딩과 PASS 비밀번호를 확인해주세요.' + wait,
      offline: '인터넷이 끊겨 있어요.' + wait,
      error: '저장 서버에 연결하지 못했어요. 잠시 뒤 저절로 다시 시도해요.' + wait,
    }[sy.state];
  }
  $('syF').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const p = $('syPw').value.trim();
    if (!p) return toast('비밀번호를 넣어주세요.');
    const b = ev.target.querySelector('.btn'); b.disabled = true;
    const s = await store.connect(p); b.disabled = false;
    if (s === 'ok') { $('syPw').value = ''; toast('연결됐어요. 이제 기록이 이어져요.'); }
  });
  $('syNow').addEventListener('click', () => store.sync());
  $('syOff').addEventListener('click', () => { store.disconnect(); toast('연결을 끊었어요. 기록은 이 기기에 남아 있어요.'); });
  const tabs = ['today', 'review', 'goal'];
  const tab = () => (tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today');
  function render() {
    const t = tab();
    for (const x of tabs) $('p-' + x).hidden = x !== t;
    for (const a of document.querySelectorAll('#tabs a')) a.hash === '#' + t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    ({ today: drawToday, review: drawReview, goal: drawGoal })[t]();
  }

  // ---- 입력창 ----
  const val = (id) => parseFloat($(id).value.replace(',', '.')) || 0;
  function fitUnit() { const e = ex($('f-ex').value); $('amtL').textContent = e.unit === '회' ? '한 세트 횟수' : `시간(${e.unit})`; }
  function fill(it) { $('f-amt').value = it.amt; $('f-sets').value = it.sets || 1; $('f-kg').value = it.kg || ''; fitUnit(); }
  function openLog(exercise, date, it) {
    const list = active();
    if (it && !list.some((e) => e.id === it.ex)) list.push(ex(it.ex));
    if (!list.length) return openEx(null);
    log = { id: it ? it.id : null, date };
    $('f-ex').innerHTML = list.map((e) => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
    const e = it ? ex(it.ex) : exercise || list[0];
    $('f-ex').value = e.id; $('f-date').value = date; $('f-date').max = today;
    fill(it || C.lastOf(days, e.id) || e);
    $('logT').textContent = it ? '기록 고치기' : '기록 남기기'; $('logSave').textContent = it ? '저장하기' : '기록하기';
    $('logDel').hidden = !it; $('logErr').hidden = true; if (!$('logDlg').open) $('logDlg').showModal();
  }
  function openEx(id) {
    exId = id; const e = id ? ex(id) : null;
    $('exT').textContent = e ? '운동 고치기' : '운동 추가'; $('e-name').value = e ? e.name : ''; $('e-unit').value = e ? e.unit : '회'; $('e-amt').value = e ? e.amt : 10;
    $('exHide').hidden = !e; $('exErr').hidden = true; if (!$('exDlg').open) $('exDlg').showModal();
  }
  const err = (id, t) => { $(id).textContent = t; $(id).hidden = false; };
  $('f-ex').addEventListener('change', () => { const e = ex($('f-ex').value); fill(C.lastOf(days, e.id) || e); });
  $('logF').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const date = $('f-date').value, amt = val('f-amt'), sets = Math.round(val('f-sets')), kg = val('f-kg');
    if (!date || date > today) return err('logErr', '날짜는 오늘까지만 고를 수 있어요.');
    if (!(amt > 0 && amt <= 100000)) return err('logErr', '얼마나 했는지 1 이상으로 적어주세요.');
    if (!(sets >= 1 && sets <= 100)) return err('logErr', '세트는 1에서 100 사이로 적어주세요.');
    if (kg < 0 || kg > 1000) return err('logErr', '무게를 다시 확인해주세요.');
    const { id, date: from } = log, it = { id: id || newId(), ex: $('f-ex').value, amt, sets, kg, ts: Date.now() };
    $('logDlg').close();
    if (!id) return add(date, it);
    if (from === date) { if (await saveDay(date, (days[date] || []).map((x) => (x.id === id ? it : x)))) toast('고쳤어요'); return; }
    // 새 날짜에 먼저 넣고 나서 옛 날짜에서 뺀다
    if (await saveDay(date, [...(days[date] || []), it]) && await saveDay(from, (days[from] || []).filter((x) => x.id !== id))) toast(`${C.md(date)}로 옮겼어요`);
  });
  $('logDel').addEventListener('click', async () => {
    const { id, date } = log, it = (days[date] || []).find((x) => x.id === id);
    $('logDlg').close();
    if (it && await saveDay(date, days[date].filter((x) => x.id !== id))) toast('기록을 지웠어요', () => saveDay(date, [...(days[date] || []), it]));
  });
  $('exF').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const name = $('e-name').value.trim(), amt = val('e-amt'), unit = $('e-unit').value;
    if (!name) return err('exErr', '운동 이름을 적어주세요.');
    if (settings.exercises.some((e) => e.name === name && e.id !== exId)) return err('exErr', '같은 이름의 운동이 이미 있어요.');
    if (!(amt > 0 && amt <= 100000)) return err('exErr', '한 번에 하는 양을 1 이상으로 적어주세요.');
    $('exDlg').close();
    const list = exId ? settings.exercises.map((e) => (e.id === exId ? { ...e, name, unit, amt } : e)) : [...settings.exercises, { id: newId(), name, unit, amt, sets: 1, kg: 0 }];
    saveSettings({ ...settings, exercises: list });
  });
  $('exHide').addEventListener('click', () => { $('exDlg').close(); setHidden(exId, true); });
  const setHidden = (id, h) => saveSettings({ ...settings, exercises: settings.exercises.map((e) => { const { hidden, ...r } = e; return e.id === id && !h ? r : e.id === id ? { ...r, hidden: true } : e; }) });
  const goal = (patch) => saveSettings(C.setGoal(settings, C.weekStart(today), patch));

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.quick) {
      const e = ex(d.quick), l = C.lastOf(days, e.id) || e;
      b.disabled = true;
      add(today, { id: newId(), ex: e.id, amt: l.amt, sets: l.sets || 1, kg: l.kg || 0, ts: Date.now() });
    } else if (d.open) openLog(ex(d.open), today);
    else if (d.edit) openLog(null, d.date, (days[d.date] || []).find((x) => x.id === d.edit));
    else if (d.day) { sel = d.day; render(); }
    else if (d.wk) { pick = d.wk; render(); }
    else if (d.days) goal({ days: +d.days });
    else if (d.tset) { const t = { ...C.goalAt(settings, C.weekStart(today)).targets }; if (+d.v > 0) t[d.tset] = +d.v; else delete t[d.tset]; goal({ targets: t }); }
    else if (d.exedit) openEx(d.exedit);
    else if (d.show) setHidden(d.show, false);
    else if (d.st) { const i = $(d.st), step = d.st === 'f-sets' ? 1 : ex($('f-ex').value).unit === '회' ? 1 : 5; i.value = Math.max(1, val(d.st) + step * d.d); }
    else if ('close' in d) b.closest('dialog').close();
  });
  $('undo').addEventListener('click', () => { const f = undo; $('toast').hidden = true; undo = null; if (f) f(); });
  $('addEx').addEventListener('click', () => openEx(null));
  $('dayAdd').addEventListener('click', () => openLog(null, sel));
  $('sugBtn').addEventListener('click', (e) => goal({ days: +e.currentTarget.dataset.n }));
  $('metric').addEventListener('change', (e) => { metric = e.target.value; render(); });
  $('prevM').addEventListener('click', () => { month = C.addDays(month + '-01', -1).slice(0, 7); render(); });
  $('nextM').addEventListener('click', () => { month = C.addDays(month + '-01', 32).slice(0, 7); render(); });
  $('bkCopy').addEventListener('click', async () => {
    if (!ready) return toast('아직 기록을 불러오는 중이에요.');
    const t = JSON.stringify({ app: 'workout', v: 1, days, settings });
    try { await navigator.clipboard.writeText(t); toast('복사했어요. 메모장에 붙여 넣어 두세요.'); }
    catch { $('bkBox').hidden = false; $('bkTx').value = t; $('bkTx').select(); toast('자동 복사가 막혀 있어요. 아래 글을 직접 복사해주세요.'); }
  });
  $('bkOpen').addEventListener('click', () => { $('bkBox').hidden = !$('bkBox').hidden; });
  $('bkGo').addEventListener('click', async (ev) => {
    const b = C.parseBackup($('bkTx').value), btn = ev.currentTarget;
    if (!b) return toast('백업 글을 읽지 못했어요. 처음부터 끝까지 복사했는지 확인해주세요.');
    if (!ready) return toast('아직 기록을 불러오는 중이에요.');
    btn.disabled = true;
    let n = 0, ok = !b.settings || (await saveSettings(b.settings));
    for (const d of Object.keys(b.days)) {
      if (!ok) break;
      const have = days[d] || [], plus = b.days[d].filter((i) => !have.some((h) => h.id === i.id));
      if (plus.length) { ok = await saveDay(d, [...have, ...plus]); if (ok) n += plus.length; }
    }
    btn.disabled = false;
    if (ok) { $('bkTx').value = ''; $('bkBox').hidden = true; toast(n ? `${C.num(n)}건을 불러왔어요` : '이미 모두 들어 있는 기록이에요'); }
  });
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
  // 앱을 켜 둔 채 자정이 지나면 오늘을 바꾼다
  const tick = () => { const t = C.localToday(); if (t !== today) { if (sel === today) sel = t; if (month === today.slice(0, 7)) month = t.slice(0, 7); today = t; shown = null; render(); } };
  setInterval(tick, 30000); document.addEventListener('visibilitychange', tick);

  // ---- 시작 ----
  const note = (t) => { $('msgTx').textContent = t; $('msg').hidden = !t; };
  store = Store.open({
    sync(s) {
      const was = sy.state; sy = s;
      if (s.state !== 'busy') note(s.state === 'auth' ? '저장 서버 비밀번호가 맞지 않아요. 목표 탭에서 다시 연결해주세요.' : s.pending && ['error', 'setup', 'wait', 'offline'].includes(s.state) ? `다른 기기로 못 보낸 기록이 ${C.num(s.pending)}건 있어요. 이 기기에는 저장됐어요.` : '');
      queueMicrotask(() => { drawSync(); if (ready && was !== s.state && s.state !== 'busy' && tab() === 'goal') drawGoal(); });
    },
    data(st) {
      if (!ready) shown = null;
      ready = true; days = st.days; settings = st.settings || copy(C.DEFAULTS); if (window.claude && window.claude.use) note('');
      queueMicrotask(render);
    },
    slow() { note('기록을 불러오는 데 오래 걸리고 있어요. 인터넷 연결을 확인해주세요.'); },
    lost() { ready = false; note('저장소에 연결하지 못했어요. Claude에 로그인한 상태로 다시 열어주세요. 지금은 기록해도 저장되지 않아요.'); $('head').textContent = '지금은 기록할 수 없어요'; },
  });
  queueMicrotask(render);

  // 앱이 새 버전으로 바뀌어도 쓰던 입력창을 이어준다
  const hot = window.claude && window.claude.hot, F = ['f-ex', 'f-amt', 'f-sets', 'f-kg', 'f-date', 'e-name', 'e-unit', 'e-amt', 'bkTx'];
  if (hot && hot.snapshot) {
    hot.snapshot(() => ({ log: $('logDlg').open ? log : null, ex: $('exDlg').open ? { id: exId } : null, bk: !$('bkBox').hidden, f: F.map((i) => $(i).value) }));
    if (hot.ready) hot.ready((s) => {
      if (!s || !s.f) return;
      const go = () => {
        if (!ready) return setTimeout(go, 200);
        if (s.log) { openLog(null, s.log.date, s.log.id ? (days[s.log.date] || []).find((x) => x.id === s.log.id) : null); log = s.log; }
        if (s.ex) openEx(s.ex.id);
        $('bkBox').hidden = !s.bk;
        F.forEach((i, k) => { if (s.f[k]) $(i).value = s.f[k]; });
        if (s.log) fitUnit();
      };
      go();
    });
  }
}
