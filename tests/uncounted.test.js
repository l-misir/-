// 数えていない項目（2026-12）: 代打ちなどで数えていない欄が「0回」として推測に入り、設定1に大きく寄った（スター 3125G・ベル0回で設定1 91.67%）。
// 0 のままカウントロックした項目は推測に使わない（打ち始め・G・BIG・REG は対象外）。ベルは 0回・通常時500G以上なら自動で外す（差枚の補いと同じ決まり）。
// BIG筐体ランプは5色すべてロックしたときだけ。レトロは「発生」のロックで見る。
// シートには空欄で保存し（空欄＝記録なし）、実戦履歴・復元は空欄から判断する（今のロックは過去の行に効かせない）
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers');

const pcts = (app) => JSON.parse(app.ev('JSON.stringify(lastCalcResult.pcts)'));
function setup(m, cur, lamps = null) {
  const app = loadApp();
  app.selectMachine(m);
  app.ev(`const d = getData(); d.start = { g: 0, b: 0, r: 0 }; d.hits = [];
    Object.assign(d.cur, ${JSON.stringify(cur)}); ${lamps ? `d.lamps.big = ${JSON.stringify(lamps)};` : ''} calc();`);
  return app;
}
// その要素の要素調整を 0% にしたときの推測（＝その要素を使わない推測）
function withoutWeight(app, key) {
  return JSON.parse(app.ev(`(() => { const w = data.weights[data.machine], keep = w.${key}; w.${key} = 0; calc();
    const p = lastCalcResult.pcts; w.${key} = keep; calc(); return JSON.stringify(p); })()`));
}
const lock = (app, ...keys) => { keys.forEach((k) => app.window.toggleCountLock(k)); app.ev('calc()'); };

test('ベル: 0回・通常時500G以上は、ロックしていなくても推測に使わない（代打ちの記録）', () => {
  const app = setup('star', { g: 3125, b: 14, r: 4, bell: 0, suika: 3 });
  assert.deepEqual(pcts(app), withoutWeight(app, 'bell'));
  assert.ok(pcts(app)[0] < 0.6, `設定1に寄りすぎない: ${pcts(app)[0]}`);
  const short = setup('star', { g: 400, b: 2, r: 1, bell: 0 });
  assert.notDeepEqual(pcts(short), withoutWeight(short, 'bell'), '500G 未満は今までどおり 0回として使う');
});

test('ベル: 0回のままロックしたら、500G 未満でも使わない。1回以上ならロックしていても使う', () => {
  const app = setup('star', { g: 400, b: 2, r: 1, bell: 0 });
  lock(app, 'bell');
  assert.deepEqual(pcts(app), withoutWeight(app, 'bell'));
  const counted = setup('star', { g: 400, b: 2, r: 1, bell: 60 });
  lock(counted, 'bell'); // ショートカット送信でベルを入れる人はロックしている
  assert.notDeepEqual(pcts(counted), withoutWeight(counted, 'bell'));
});

test('BIGスイカ: 0回のままロックしたら使わない（詳細記録 ON は「取得」のロック）', () => {
  const cur = { g: 2000, b: 8, r: 5, bell: 320, suika: 0 };
  const off = setup('star', cur);
  assert.notDeepEqual(pcts(off), withoutWeight(off, 'sui'), 'ロックしていない 0回は使う');
  lock(off, 'suika');
  assert.deepEqual(pcts(off), withoutWeight(off, 'sui'));

  const det = setup('star', cur);
  det.window.setDetailMode(true);
  lock(det, 'suika'); // 詳細記録 ON の画面には無い項目のロック
  assert.notDeepEqual(pcts(det), withoutWeight(det, 'sui'), '画面に出ている「取得」のロックで見る');
  lock(det, 'take-suika');
  assert.deepEqual(pcts(det), withoutWeight(det, 'sui'));
});

test('ニューキング: REGスイカも 0回のままロックしたら使わない', () => {
  const app = setup('newking', { g: 2000, b: 8, r: 6, bell: 280, suika: 2, suikaR: 0 });
  assert.notDeepEqual(pcts(app), withoutWeight(app, 'suiR'));
  lock(app, 'suikaR');
  assert.deepEqual(pcts(app), withoutWeight(app, 'suiR'));
});

test('BIG筐体ランプ: 5色すべて 0回のままロックしたときだけ使わない', () => {
  const app = setup('star', { g: 3000, b: 14, r: 8, bell: 480 });
  assert.notDeepEqual(pcts(app), withoutWeight(app, 'bl'), '全部白として使う');
  lock(app, 'big0', 'big1', 'big2', 'big3');
  assert.notDeepEqual(pcts(app), withoutWeight(app, 'bl'), '4色だけのロックは誤タップよけとみなす');
  lock(app, 'big4');
  assert.deepEqual(pcts(app), withoutWeight(app, 'bl'));
  const lit = setup('star', { g: 3000, b: 14, r: 8, bell: 480 }, [0, 1, 0, 0, 0]);
  lock(lit, 'big0', 'big1', 'big2', 'big3', 'big4');
  assert.notDeepEqual(pcts(lit), withoutWeight(lit, 'bl'), '色が入っていれば使う');
});

test('レトロ: 「発生」を 0回のままロックしたら使わない（条件達成は当選履歴から自動で増えるので見ない）', () => {
  const app = setup('star', { g: 3000, b: 14, r: 8, bell: 480, retro_d: 6, retro: 0 });
  lock(app, 'retro_d');
  assert.notDeepEqual(pcts(app), withoutWeight(app, 'ret'));
  lock(app, 'retro');
  assert.deepEqual(pcts(app), withoutWeight(app, 'ret'));
});

test('推測の詳細データ: 使わない筐体ランプ・レトロの行は青い線（推測に使う印）を消す', () => {
  const app = setup('star', { g: 3000, b: 14, r: 8, bell: 480, retro_d: 6, retro: 0 });
  const est = (id) => app.document.getElementById(`row-${id}`).classList.contains('est');
  assert.ok(est('bl') && est('ret'));
  lock(app, 'big0', 'big1', 'big2', 'big3', 'big4', 'retro');
  assert.ok(!est('bl') && !est('ret'));
});

function captureSave(app) {
  let body = null;
  app.window.fetch = (url, opt) => {
    body = JSON.parse(opt.body);
    return Promise.resolve({ json: () => Promise.resolve({ success: true }) });
  };
  app.ev(`data.gasUrl = 'https://example.invalid/exec';`);
  app.window.saveToSheet();
  return body;
}
const valOf = (body) => (h) => body.rowData[body.headers.indexOf(h)];
const BIG_LAMPS = ['青', '黄', '緑', '赤', '虹'].map((c) => `BIG：筐体ランプ(${c})`);

test('シート保存: 使わない項目は空欄（空欄＝記録なし）。使う項目は 0 も数字のまま', () => {
  const app = setup('star', { g: 3125, b: 14, r: 4, bell: 0, suika: 0, retro_d: 6, retro: 0 });
  lock(app, 'suika', 'big0', 'big1', 'big2', 'big3', 'big4', 'retro');
  const val = valOf(captureSave(app));
  assert.equal(val('通常時：ベル'), '', 'ベル 0回・500G以上（自動）');
  assert.equal(val('BIG：スイカ'), '');
  BIG_LAMPS.forEach((h) => assert.equal(val(h), '', h));
  assert.equal(val('レトロ達成'), '', '発生と一緒に空欄（確率の分母に入れない）');
  assert.equal(val('レトロ発生'), '');
  assert.deepEqual([val('通常時回転数'), val('BIG'), val('REG')], [3125, 14, 4]);
  assert.equal(val('REG：サイド(青)'), 0, 'サイド・REG筐体ランプは今までどおり数字');
  assert.equal(val('REG：筐体ランプ(黄)'), 0);

  const normal = setup('star', { g: 3125, b: 14, r: 4, bell: 500, suika: 0, retro_d: 6, retro: 0 });
  const v2 = valOf(captureSave(normal));
  assert.deepEqual([v2('通常時：ベル'), v2('BIG：スイカ'), v2('BIG：筐体ランプ(青)'), v2('レトロ達成'), v2('レトロ発生')], [500, 0, 0, 6, 0]);

  const nk = setup('newking', { g: 2000, b: 8, r: 6, bell: 280, suika: 2, suikaR: 0 });
  lock(nk, 'suikaR');
  const v3 = valOf(captureSave(nk));
  assert.equal(v3('REG：スイカ'), '');
  assert.equal(v3('BIG前半：スイカ'), 2);
});

test('実戦履歴: 行の空欄を見て外す。今のカウントロックは過去の行に効かせない', async () => {
  const src = setup('star', { g: 3125, b: 14, r: 4, bell: 0, suika: 0, retro_d: 6, retro: 0 });
  lock(src, 'suika', 'big0', 'big1', 'big2', 'big3', 'big4', 'retro');
  const body = captureSave(src);
  const blankRow = body.rowData.map((x, i) => (i === 1 ? '2026/12/04 00:00' : x));
  const targets = ['通常時：ベル', 'BIG：スイカ', ...BIG_LAMPS, 'レトロ達成', 'レトロ発生'];
  const numRow = blankRow.map((x, i) => (targets.includes(body.headers[i]) ? (body.headers[i] === 'レトロ達成' ? 6 : 0) : x)); // 同じ日を 0 で保存した行

  const app = loadApp();
  app.selectMachine('star');
  const rows = [{ sheet: 'スターハナハナ', row: 3, values: blankRow }, { sheet: 'スターハナハナ', row: 4, values: numRow }];
  app.window._historyRowsRaw = rows;
  await app.window.calculateAllHistoryRows();
  const [b1, n1] = app.window._historyRowsCalculated;
  assert.notEqual(b1.highSettingProb, n1.highSettingProb, '空欄の行は 0回の行と違う推測');

  lock(app, 'suika', 'big0', 'big1', 'big2', 'big3', 'big4', 'retro', 'bell');
  await app.window.calculateAllHistoryRows();
  const [b2, n2] = app.window._historyRowsCalculated;
  assert.equal(b2.highSettingProb, b1.highSettingProb);
  assert.equal(n2.highSettingProb, n1.highSettingProb, '0 の行は今ロックしていても 0回として使う');

  const flags = JSON.parse(app.ev(`JSON.stringify(machineDataFromRow('star', ${JSON.stringify(blankRow)}).uncounted)`));
  assert.deepEqual(flags, { bell: true, suika: true, bigLamp: true, retro: true });
  assert.equal(app.ev(`machineDataFromRow('star', ${JSON.stringify(numRow)}).uncounted`), undefined, '空欄の無い行（今までの行）は何も外さない');
});

test('ベルの自動（0回・通常時500G以上）: 通常時は打ち始めからの差分で数え、実戦履歴の 0 の行にも効く（差枚のベルの補いと同じ）', async () => {
  const at = (g) => {
    const app = setup('star', { bell: 0 });
    app.ev(`const d = getData(); d.start = { g: 1000, b: 3, r: 1 }; Object.assign(d.cur, { g: ${g}, b: 5, r: 2 }); calc();`);
    return app;
  };
  const a499 = at(1499), a500 = at(1500);
  assert.notDeepEqual(pcts(a499), withoutWeight(a499, 'bell'), '499G は使う');
  assert.deepEqual(pcts(a500), withoutWeight(a500, 'bell'), '500G は使わない');

  // 実戦履歴: シートに 0 で入っている行（この変更より前に保存した代打ちの日）も、ベルは同じ決まりで外す
  const src = setup('star', { g: 3125, b: 14, r: 4, bell: 0, suika: 3 });
  const body = captureSave(src);
  const rowOf = (bell) => body.rowData.map((x, i) => (i === 1 ? '2026/12/04 00:00' : body.headers[i] === '通常時：ベル' ? bell : x));
  const app = loadApp();
  app.selectMachine('star');
  app.window._historyRowsRaw = [0, '', 400].map((bell, i) => ({ sheet: 'スターハナハナ', row: 3 + i, values: rowOf(bell) }));
  await app.window.calculateAllHistoryRows();
  const [zero, blank, counted] = app.window._historyRowsCalculated.map((r) => r.highSettingProb);
  assert.equal(zero, blank, '0 の行も空欄の行と同じ（ベルを使わない）');
  assert.notEqual(zero, counted);
});

test('詳細記録 ON: 取得0・欠損1 は「スイカが出た」記録なので、取得をロックしていても使い、0 で保存する', () => {
  const app = setup('star', { g: 2000, b: 8, r: 5, bell: 320, suika: 1 });
  app.ev('getData().detail.lbSui = 1;');
  app.window.setDetailMode(true);
  lock(app, 'take-suika');
  assert.notDeepEqual(pcts(app), withoutWeight(app, 'sui'));
  const val = valOf(captureSave(app));
  assert.deepEqual([val('BIG：スイカ'), val('BIG：スイカ(欠損)')], [0, 1]);
});

test('シートの空欄の見分け: 空文字・null は空欄、数値の 0 と文字列の "0" は記録', () => {
  const app = setup('star', { g: 3125, b: 14, r: 4, bell: 300, suika: 2, retro_d: 6, retro: 1 });
  const body = captureSave(app);
  const col = body.headers.indexOf('BIG：スイカ');
  const flagsOf = (x) => JSON.parse(app.ev(`JSON.stringify(machineDataFromRow('star', ${JSON.stringify(body.rowData.map((v, i) => (i === col ? x : v)))}).uncounted || null)`));
  assert.deepEqual(flagsOf(''), { suika: true });
  assert.deepEqual(flagsOf(null), { suika: true });
  assert.equal(flagsOf(0), null);
  assert.equal(flagsOf('0'), null);
});

test('復元: 空欄だった項目は、0回の間は推測に使わず、保存も空欄のまま。数えたら使う', async () => {
  const src = setup('star', { g: 3125, b: 14, r: 4, bell: 0, suika: 0, retro_d: 6, retro: 0 });
  lock(src, 'suika', 'big0', 'big1', 'big2', 'big3', 'big4', 'retro');
  const row = captureSave(src).rowData.map((x, i) => (i === 1 ? '2026/12/04 00:00' : x));

  const app = loadApp();
  app.selectMachine('star');
  app.window._historyRowsRaw = [{ sheet: 'スターハナハナ', row: 3, values: row }];
  await app.window.calculateAllHistoryRows();
  app.window.restoreHistory(0);
  app.ev('calc()');
  assert.deepEqual(JSON.parse(app.ev('JSON.stringify(getData().uncounted)')), { bell: true, suika: true, bigLamp: true, retro: true });
  assert.deepEqual(pcts(app), withoutWeight(app, 'sui'), 'ロックしていなくても外す');
  assert.equal(valOf(captureSave(app))('BIG：スイカ'), '');

  app.ev('getData().cur.suika = 2; calc();');
  assert.notDeepEqual(pcts(app), withoutWeight(app, 'sui'), '数えたら使う');
  assert.equal(valOf(captureSave(app))('BIG：スイカ'), 2);
  assert.equal(app.ev('JSON.parse(localStorage.getItem("hana_v20_data")).star.uncounted.suika'), true, '保存データにも残る');

  // 再起動しても印は残る。リセットで消える（新しい日は 0回も記録として使う）
  const again = loadApp({ storage: JSON.parse(app.window.localStorage.getItem('hana_v20_data')) });
  assert.deepEqual(JSON.parse(again.ev('JSON.stringify(data.star.uncounted)')), { bell: true, suika: true, bigLamp: true, retro: true });
  again.window.resetAll();
  assert.equal(again.ev('data.star.uncounted'), undefined);
});
