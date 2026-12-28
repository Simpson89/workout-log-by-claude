const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');
const S = JSON.parse(JSON.stringify(C.DEFAULTS));
const it = (ex = 'pushup', amt = 10, sets = 2) => [{ id: 'x', ex, amt, sets, kg: 0, ts: 0 }];
const mk = (...ds) => Object.fromEntries(ds.map((d) => [d, it()]));
const T = '2026-12-29'; // 화요일

test('날짜: 주는 월요일에 시작하고 해를 넘겨도 맞다', () => {
  assert.equal(C.dow(T), 1);
  assert.equal(C.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(C.localToday(new Date(2026, 11, 29, 0, 5)), T);
});
test('목표를 바꿔도 지난주는 그때 목표로 본다', () => {
  const s = C.setGoal(S, '2026-12-28', { days: 5 });
  assert.equal(C.goalAt(s, '2026-12-21').days, 3);
  assert.equal(C.goalAt(s, '2027-01-04').days, 5);
  assert.equal(C.setGoal(s, '2026-12-28', { days: 2 }).goals.length, 2);
});
test('연속 주: 이번 주가 아직 안 끝났다고 끊기지 않는다', () => {
  const d = mk('2026-12-14', '2026-12-15', '2026-12-16', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28');
  assert.equal(C.streak(d, S, T), 2);
  assert.equal(C.streak({ ...d, ...mk('2026-12-29', '2026-12-30') }, S, '2026-12-30'), 3);
  assert.equal(C.streak(mk('2026-12-14', '2026-12-15', '2026-12-16'), S, T), 0);
});
test('한마디: 상황별', () => {
  const h = (d, t = T) => C.coach(d, S, t).head;
  assert.match(h({}), /첫 기록/);
  assert.match(h(mk('2026-12-10')), /다시 시작/);
  assert.match(h(mk('2026-12-28')), /2일 더/);
  assert.match(h(mk('2026-12-28', T)), /오늘 운동/);
  assert.match(h(mk('2026-12-28', T), '2027-01-01'), /하루만 더/);
  assert.match(h(mk('2026-12-28', T), '2027-01-03'), /오늘 하면/);
  assert.match(h(mk('2026-12-28', T, '2026-12-30')), /채웠|더 했/);
  assert.match(h(mk('2026-12-28'), '2027-01-03'), /할 수 있는 만큼/);
});
test('일요일에 이미 했고 목표가 안 될 때 다음 주를 말한다', () => {
  assert.match(C.coach(mk('2027-01-03'), S, '2027-01-03').body, /다음 주/);
});
test('목표 제안: 올리기, 낮추기, 유지', () => {
  const wk = (w, n) => Array.from({ length: n }, (_, i) => C.addDays(w, i));
  const ws = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'];
  assert.equal(C.suggest(mk(...ws.flatMap((w) => wk(w, 3))), S, T).days, 4);
  assert.equal(C.suggest(mk(...ws.flatMap((w) => wk(w, 1))), S, T).days, 1);
  assert.equal(C.suggest(mk(...ws.flatMap((w, i) => wk(w, i % 2 ? 3 : 2))), S, T).change, 0);
  assert.equal(C.suggest(mk('2026-12-28'), S, T).change, 0);
});
test('돌아보기: 줄어든 것도 말한다', () => {
  const d = mk('2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-28');
  assert.equal(C.insights(d, S, T)[0].k, 'down');
  assert.equal(C.insights({}, S, T).length, 0);
});
test('누적은 횟수 × 세트', () => {
  assert.equal(C.week(mk('2026-12-28', T), S, '2026-12-28').totals.pushup, 40);
});
test('백업: 되돌려 읽고, 이상한 글은 거른다', () => {
  const ok = C.parseBackup(JSON.stringify({ app: 'workout', days: { ...mk(T), '2026-13-40': it(), x: 1 }, settings: S }));
  assert.deepEqual(Object.keys(ok.days), [T]);
  assert.equal(ok.settings.exercises.length, 6);
  assert.equal(C.parseBackup('안녕'), null);
  assert.equal(C.parseBackup('{}'), null);
});
