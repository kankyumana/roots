const test = require('node:test');
const assert = require('node:assert');
const R = require('../src/core.js');
const SAMPLE = require('../src/sample.js');
const fresh = () => JSON.parse(JSON.stringify(SAMPLE));

test('sample data passes every link check', () => {
  const r = R.importJSON(fresh());
  assert.strictEqual(r.skipped, 0);
  assert.strictEqual(Object.keys(r.data.links).length, Object.keys(SAMPLE.links).length);
});

test('kinship names from the youngest generation', () => {
  const d = fresh(), k = (t) => R.kinship(d, 'p_ekaette', t);
  assert.strictEqual(k('p_ekaette'), 'you');
  assert.strictEqual(k('p_effiong'), 'father');
  assert.strictEqual(k('p_grace'), 'mother');
  assert.strictEqual(k('p_mfon'), 'sister');
  assert.strictEqual(k('p_ubong'), 'brother');
  assert.strictEqual(k('p_bassey'), 'grandfather');
  assert.strictEqual(k('p_folake'), 'grandmother');
  assert.strictEqual(k('p_kemi'), 'aunt');
  assert.strictEqual(k('p_ada'), 'first cousin');
  assert.strictEqual(k('p_chidi'), 'your aunt’s husband');
  assert.strictEqual(k('p_sade'), 'sister-in-law');
  assert.strictEqual(k('p_ita'), 'nephew');
  assert.strictEqual(k('p_arit'), 'step-grandmother');
  assert.strictEqual(k('p_ima'), 'your grandfather’s stepdaughter');
});

test('step, raised and in-law names', () => {
  const d = fresh();
  assert.strictEqual(R.kinship(d, 'p_effiong', 'p_arit'), 'stepmother');
  assert.strictEqual(R.kinship(d, 'p_effiong', 'p_ima'), 'stepsister');
  assert.strictEqual(R.kinship(d, 'p_inyang', 'p_bassey'), 'father who raised you');
  assert.strictEqual(R.kinship(d, 'p_effiong', 'p_inyang'), 'sister (raised together)');
  assert.strictEqual(R.kinship(d, 'p_grace', 'p_nkoyo'), 'mother-in-law');
  assert.strictEqual(R.kinship(d, 'p_effiong', 'p_kemi'), 'sister-in-law');
  assert.strictEqual(R.kinship(d, 'p_tunde', 'p_effiong'), 'son-in-law');
  assert.strictEqual(R.kinship(d, 'p_ada', 'p_ita'), 'first cousin once removed');
});

test('cousin maths', () => {
  const d = R.emptyData();
  const add = (id, name, g) => R.applyOp(d, { op: 'addPerson', person: { id, name, gender: g || 'U' } });
  const par = (a, b) => R.applyOp(d, { op: 'addLink', link: { type: 'parent', from: a, to: b, kind: 'birth' } });
  ['g', 'a', 'b', 'a1', 'b1', 'a2', 'b2', 'b3'].forEach((x) => add(x, x));
  par('g', 'a'); par('g', 'b'); par('a', 'a1'); par('b', 'b1'); par('a1', 'a2'); par('b1', 'b2'); par('b2', 'b3');
  assert.strictEqual(R.kinship(d, 'a1', 'b1'), 'first cousin');
  assert.strictEqual(R.kinship(d, 'a2', 'b2'), 'second cousin');
  assert.strictEqual(R.kinship(d, 'a2', 'b3'), 'second cousin once removed');
  assert.strictEqual(R.kinship(d, 'a1', 'b3'), 'first cousin twice removed');
  assert.strictEqual(R.kinship(d, 'a2', 'g'), 'great-grandparent');
  assert.strictEqual(R.kinship(d, 'a2', 'b'), 'great-aunt or uncle');
});

test('half-siblings through one parent', () => {
  const d = fresh();
  // Bassey and Arit have a child together: half-sibling of Effiong
  R.applyOps(d, R.resolve(d, { a: { name: 'Edem Etim', gender: 'M' }, word: 'son', b: { id: 'p_arit' } }));
  const r = R.applyOps(d, R.resolve(d, { a: { name: 'Edem Etim', gender: 'M' }, word: 'son', b: { id: 'p_arit' } }));
  const id = Object.keys(r.data.people).find((k) => r.data.people[k].name === 'Edem Etim' && R.parents(r.data, k).length);
  R.applyOp(r.data, { op: 'addLink', link: { type: 'parent', from: 'p_bassey', to: id, kind: 'birth' } });
  assert.strictEqual(R.kinship(r.data, 'p_effiong', id), 'half-brother');
  assert.strictEqual(R.kinship(r.data, 'p_ima', id), 'half-brother');
});

test('rules: no cycles, no third birth parent, no self links, no duplicates', () => {
  const d = fresh();
  assert.throws(() => R.applyOp(d, { op: 'addLink', link: { type: 'parent', from: 'p_ita', to: 'p_bassey', kind: 'birth' } }), /ancestor/);
  assert.throws(() => R.applyOp(d, { op: 'addLink', link: { type: 'parent', from: 'p_kayode', to: 'p_ekaette', kind: 'birth' } }), /two birth parents/);
  assert.doesNotThrow(() => R.applyOp(fresh(), { op: 'addLink', link: { type: 'parent', from: 'p_kayode', to: 'p_ekaette', kind: 'raised' } }));
  assert.throws(() => R.applyOp(d, { op: 'addLink', link: { type: 'partner', from: 'p_ita', to: 'p_ita', kind: 'married' } }), /themselves/);
  assert.throws(() => R.applyOp(d, { op: 'addLink', link: { type: 'partner', from: 'p_grace', to: 'p_effiong', kind: 'married' } }), /already linked/);
  assert.throws(() => R.applyOp(d, { op: 'addLink', link: { type: 'partner', from: 'p_effiong', to: 'p_ubong', kind: 'married' } }), /parent and child/);
});

test('applyOps is all-or-nothing', () => {
  const d = fresh();
  const before = JSON.stringify(d);
  assert.throws(() => R.applyOps(d, [
    { op: 'addPerson', person: { id: 'p_new', name: 'New Person' } },
    { op: 'addLink', link: { type: 'parent', from: 'p_new', to: 'p_ekaette', kind: 'birth' } }
  ]));
  assert.strictEqual(JSON.stringify(d), before);
});

test('relationship sentences create the right links', () => {
  let d = fresh();
  // a new grandmother on the father side of Ada (Chidi has no parents yet)
  let ops = R.resolve(d, { a: { name: 'Ngozi Obi' }, word: 'grandmother', b: { id: 'p_ada' }, via: 'p_chidi' });
  d = R.applyOps(d, ops).data;
  const ngozi = Object.keys(d.people).find((k) => d.people[k].name === 'Ngozi Obi');
  assert.strictEqual(d.people[ngozi].gender, 'F');
  assert.deepStrictEqual(R.parents(d, 'p_chidi'), [ngozi]);
  assert.strictEqual(R.kinship(d, 'p_ada', ngozi), 'grandmother');

  // an uncle through an unknown parent creates a placeholder parent
  ops = R.resolve(d, { a: { name: 'Uncle Sam', gender: 'M' }, word: 'uncle', b: { id: 'p_sade' }, via: 'unknown' });
  d = R.applyOps(d, ops).data;
  const sam = Object.keys(d.people).find((k) => d.people[k].name === 'Uncle Sam');
  assert.strictEqual(R.kinship(d, 'p_sade', sam), 'uncle');
  assert.ok(Object.values(d.people).some((p) => /^Unknown/.test(p.name)));

  // siblings with no parents get one shared unknown parent
  ops = R.resolve(d, { a: { name: 'X One' }, word: 'sister', b: { name: 'Y Two' } });
  d = R.applyOps(d, ops).data;
  const x = Object.keys(d.people).find((k) => d.people[k].name === 'X One');
  const y = Object.keys(d.people).find((k) => d.people[k].name === 'Y Two');
  assert.strictEqual(R.kinship(d, y, x), 'sister');

  // sibling of someone with parents inherits both
  ops = R.resolve(d, { a: { name: 'Eno Etim', gender: 'F' }, word: 'sister', b: { id: 'p_mfon' }, via: 'both' });
  d = R.applyOps(d, ops).data;
  const eno = Object.keys(d.people).find((k) => d.people[k].name === 'Eno Etim');
  assert.strictEqual(R.parents(d, eno).length, 2);
  assert.strictEqual(R.kinship(d, 'p_ekaette', eno), 'sister');
});

test('merge keeps links and fills gaps', () => {
  let d = fresh();
  d = R.applyOps(d, [{ op: 'addPerson', person: { id: 'p_dup', name: 'Ekaette Etim', gender: 'F', occupation: 'x', place: 'Somewhere' } }]).data;
  d.people.p_ekaette.place = '';
  R.applyOp(d, { op: 'addLink', link: { type: 'parent', from: 'p_dup', to: 'p_ita', kind: 'raised' } });
  assert.deepStrictEqual(R.possibleDuplicates(d), [['p_ekaette', 'p_dup']]);
  R.applyOp(d, { op: 'merge', keep: 'p_ekaette', drop: 'p_dup' });
  assert.ok(!d.people.p_dup);
  assert.strictEqual(d.people.p_ekaette.place, 'Somewhere');
  assert.ok(Object.values(d.links).some((l) => l.from === 'p_ekaette' && l.to === 'p_ita' && l.kind === 'raised'));
});

test('layout: partners share a row, children sit below parents, no overlaps', () => {
  const d = fresh();
  const L = R.layout(d);
  const pos = Object.fromEntries(L.nodes.map((n) => [n.id, n]));
  for (const l of Object.values(d.links)) {
    if (l.type === 'partner') assert.strictEqual(pos[l.from].y, pos[l.to].y, 'partners on one row ' + l.id);
    else assert.ok(pos[l.to].y > pos[l.from].y, 'child below parent ' + l.id);
  }
  const rows = {};
  L.nodes.forEach((n) => (rows[n.y] = rows[n.y] || []).push(n));
  Object.values(rows).forEach((r) => {
    r.sort((a, b) => a.x - b.x);
    for (let i = 1; i < r.length; i++) assert.ok(r[i].x - r[i - 1].x >= L.W, 'no overlap');
  });
  // the man with two wives sits between them
  const b = pos.p_bassey.x, w1 = pos.p_nkoyo.x, w2 = pos.p_arit.x;
  assert.ok((w1 < b && b < w2) || (w2 < b && b < w1));
});

test('layout: collapsing hides descendants', () => {
  const d = fresh();
  const L = R.layout(d, { collapsed: { p_effiong: true } });
  const ids = L.nodes.map((n) => n.id);
  assert.ok(!ids.includes('p_ubong') && !ids.includes('p_ita') && !ids.includes('p_sade'));
  assert.ok(ids.includes('p_grace'));
});

test('GEDCOM export is well formed', () => {
  const g = R.gedcom(fresh(), 'Demo');
  assert.match(g, /^0 HEAD/);
  assert.match(g, /0 TRLR\n$/);
  assert.match(g, /2 PEDI foster/);
  const lines = g.trim().split('\n');
  lines.forEach((ln) => assert.match(ln, /^\d+ \S+/));
  const fams = g.match(/^0 @F\d+@ FAM$/gm).length;
  assert.ok(fams >= 8);
});

test('search finds by part of a name and other names', () => {
  const d = fresh();
  assert.ok(R.search(d, 'adeyemi').includes('p_grace'));
  assert.strictEqual(R.search(d, 'ekae')[0], 'p_ekaette');
  assert.deepStrictEqual(R.search(d, ''), []);
});

test('gaps ask good questions', () => {
  const g = R.gaps(fresh());
  assert.strictEqual(g[0].kind, 'name');
  assert.ok(g.some((x) => x.kind === 'parents' && x.id === 'p_bassey'));
});

test('cleanPerson rejects unsafe photo links', () => {
  const p = R.cleanPerson({ name: 'A', photo: 'javascript:alert(1)' });
  assert.strictEqual(p.photo, '');
});

test('dates: birthdays and remembrance days', () => {
  assert.deepStrictEqual(R.dayMonth('3 May 1952'), { d: 3, m: 5, y: 1952 });
  assert.deepStrictEqual(R.dayMonth('1952-05-03'), { d: 3, m: 5, y: 1952 });
  assert.deepStrictEqual(R.dayMonth('May 3rd, 1952'), { d: 3, m: 5, y: 1952 });
  assert.strictEqual(R.dayMonth('1952'), null);
  const d = { people: { a: R.cleanPerson({ id: 'a', name: 'Ada', born: '10 June 1990' }), b: R.cleanPerson({ id: 'b', name: 'Ben', died: '12 June 2001', living: false }), c: R.cleanPerson({ id: 'c', name: 'Cy', born: '10 June 1990', private: true }) }, links: {} };
  const u = R.upcoming(d, new Date(2026, 5, 9), 3);
  assert.deepStrictEqual(u.map((x) => [x.id, x.kind, x.inDays, x.years]), [['a', 'birthday', 1, 36], ['b', 'remembrance', 3, 25]]);
});

test('voice memories, notes to check, and private people', () => {
  let d = fresh();
  d = R.applyOps(d, [{ op: 'addMemory', id: 'p_grace', text: '', audio: 'drive:abcdefghij12' }], 'Kay').data;
  assert.strictEqual(d.people.p_grace.memories.slice(-1)[0].audio, 'drive:abcdefghij12');
  assert.throws(() => R.applyOps(d, [{ op: 'addMemory', id: 'p_grace', text: '', audio: 'javascript:alert(1)' }], 'Kay'), /empty/);
  d = R.applyOps(d, [{ op: 'addMemory', id: 'p_grace', text: 'Her surname was Okon', correction: true }], 'Kay').data;
  const fix = d.people.p_grace.memories.slice(-1)[0];
  assert.strictEqual(fix.correction, true);
  d = R.applyOps(d, [{ op: 'removeMemory', id: 'p_grace', mid: fix.id }], 'Kay').data;
  assert.ok(!d.people.p_grace.memories.some((m) => m.correction));
  d = R.applyOps(d, [{ op: 'updatePerson', id: 'p_grace', fields: { private: true } }], 'Grace').data;
  assert.strictEqual(d.people.p_grace.private, true);
});

test('birth order, couples of every kind, met ticks and family views', () => {
  let d = R.emptyData();
  const A = (ops, who) => { d = R.applyOps(d, ops, who || 'Ada').data; };
  const P = (id, name, g, born, order) => A([{ op: 'addPerson', person: { id, name, gender: g, born: born || '', order } }]);
  P('m', 'Mma Etim', 'F'); P('f', 'Effiong Etim', 'M'); P('x', 'Bassey Okon', 'M');
  P('a', 'Ada', 'F', '1980'); P('b', 'Bola', 'M', '', 2); P('c', 'Chi', 'F', '1985'); P('z', 'Zara', 'F', '1990');
  const link = (type, from, to, kind) => A([{ op: 'addLink', link: { type, from, to, kind } }]);
  link('partner', 'm', 'f', 'married'); link('partner', 'm', 'x', 'coparent');
  ['a', 'b', 'c'].forEach(k => { link('parent', 'm', k, 'birth'); link('parent', 'f', k, 'birth'); });
  link('parent', 'm', 'z', 'birth'); link('parent', 'x', 'z', 'birth');
  const bp = R.birthPlace(d, 'c');
  assert.equal(bp.of, 3); assert.equal(bp.word, 'third');
  assert.deepEqual(R.inBirthOrder(d, ['c', 'b', 'a']), ['a', 'b', 'c']);
  const co = Object.values(d.links).find(l => l.kind === 'coparent');
  assert.equal(R.sentence(d, co), 'Mma Etim had a child with Bassey Okon');
  A([{ op: 'meet', id: 'a', on: true }], 'Kay');
  assert.deepEqual(d.people.a.met, ['Kay']);
  A([{ op: 'meet', id: 'a', on: false }], 'Kay');
  assert.deepEqual(d.people.a.met, []);
  const anc = R.viewSet(d, 'ancestors', 'z');
  assert.ok(anc.people.m && anc.people.x && anc.people.f && !anc.people.a);
  const desc = R.viewSet(d, 'descendants', 'x');
  assert.ok(desc.people.z && desc.people.m && !desc.people.a);
  assert.equal(R.joinDate('1952', '5', '3'), '3 May 1952');
  assert.equal(R.joinDate('1952', '5', ''), 'May 1952');
  assert.equal(R.niceDate('1952-05-03'), '3 May 1952');
  assert.deepEqual(R.dateParts('May 1952'), { y: 1952, m: 5, d: null });
});

test('two people with one name can be marked as different, and family fun', () => {
  let d = R.emptyData();
  const A = (ops) => { d = R.applyOps(d, ops, 'Kay').data; };
  A([{ op: 'addPerson', person: { id: 'a', name: 'Ekpo Etim', born: '1990' } }, { op: 'addPerson', person: { id: 'b', name: 'Ekpo Etim', born: '1990-03-04' } }]);
  assert.equal(R.possibleDuplicates(d).length, 1);
  A([{ op: 'notSame', a: 'a', b: 'b' }]);
  assert.equal(R.possibleDuplicates(d).length, 0);
  A([{ op: 'updatePerson', id: 'a', fields: { hobbies: 'Football, cooking' } }, { op: 'updatePerson', id: 'b', fields: { hobbies: 'cooking and singing' } }]);
  const f = R.funFacts(d, new Date('2026-12-09'));
  assert.deepEqual(f.hobbies[0], { hobby: 'cooking', ids: ['a', 'b'] });
  assert.equal(R.bornOn('1990-03-04'), 'Sunday');
});
