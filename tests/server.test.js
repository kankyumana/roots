// Runs Code.gs against a fake Google Sheet to check reading, writing and the lock.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
const SAMPLE = require('../src/sample.js');

const { fakeGoogle } = require('./fake-google.js');

function load() {
  const g = fakeGoogle();
  const ctx = vm.createContext(Object.assign({ console, Date, JSON, Math }, g));
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), ctx);
  return { g, ctx };
}

test('import, read back, change and remove through the sheet', () => {
  const { g, ctx } = load();
  ctx.doGet();
  assert.ok(g.sheets.People && g.sheets.Links && g.sheets.Activity && g.sheets.Emails);
  const after = JSON.parse(ctx.importBackup('', JSON.stringify(SAMPLE), 'Tester'));
  assert.strictEqual(Object.keys(after.people).length, Object.keys(SAMPLE.people).length);
  assert.strictEqual(g.sheets.People.rows.length - 1, Object.keys(SAMPLE.people).length);
  assert.strictEqual(g.sheets.Links.rows.length - 1, Object.keys(SAMPLE.links).length);
  // the readable sentence column
  assert.ok(g.sheets.Links.rows.some((r) => r[6] === 'Inyang Etim was raised by Bassey Etim'));

  const d = JSON.parse(ctx.getData(''));
  assert.deepStrictEqual(Object.keys(d.people).sort(), Object.keys(SAMPLE.people).sort());
  assert.strictEqual(d.people.p_bassey.memories.length, 1);
  assert.deepStrictEqual(d.people.p_bassey.facts, SAMPLE.people.p_bassey.facts);
  assert.strictEqual(d.people.p_bassey.living, false);

  const v1 = d.version;
  const r = JSON.parse(ctx.saveChanges('', JSON.stringify([{ op: 'updatePerson', id: 'p_ekaette', fields: { occupation: 'Nurse' } }, { op: 'addMemory', id: 'p_ekaette', text: 'Loves jollof.' }]), 'Aunty'));
  assert.strictEqual(r.people.p_ekaette.occupation, 'Nurse');
  assert.notStrictEqual(r.version, v1);
  assert.ok(g.sheets.Activity.rows.slice(1).some((row) => row[1] === 'Aunty' && /shared a memory of Ekaette Etim/.test(row[2])));

  const nLinks = g.sheets.Links.rows.length;
  ctx.saveChanges('', JSON.stringify([{ op: 'removePerson', id: 'p_ita' }]), 'Aunty');
  assert.strictEqual(g.sheets.Links.rows.length, nLinks - 2);
  assert.ok(!g.sheets.People.rows.some((row) => row[0] === 'p_ita'));
  const again = JSON.parse(ctx.getData(''));
  assert.ok(!again.people.p_ita);
  assert.strictEqual(Object.keys(again.links).length, Object.keys(SAMPLE.links).length - 2);
});

test('bad changes are refused in plain words and nothing is written', () => {
  const { g, ctx } = load();
  ctx.importBackup('', JSON.stringify(SAMPLE), 'T');
  const before = JSON.stringify(g.sheets.Links.rows);
  assert.throws(() => ctx.saveChanges('', JSON.stringify([{ op: 'addLink', link: { type: 'parent', from: 'p_ita', to: 'p_bassey', kind: 'birth' } }]), 'T'), /ancestor/);
  assert.strictEqual(JSON.stringify(g.sheets.Links.rows), before);
});

test('family code protects the data', () => {
  const { g, ctx } = load();
  g.props.FAMILY_CODE = 'Mango Tree';
  assert.throws(() => ctx.getData('wrong'), /CODE/);
  assert.doesNotThrow(() => ctx.getData(' mango tree '));
});

test('edits made by hand in the sheet are read', () => {
  const { g, ctx } = load();
  ctx.importBackup('', JSON.stringify(SAMPLE), 'T');
  const row = g.sheets.People.rows.find((r) => r[0] === 'p_mfon');
  row[7] = 'Calabar'; row[6] = 'no';
  const d = JSON.parse(ctx.getData(''));
  assert.strictEqual(d.people.p_mfon.place, 'Calabar');
  assert.strictEqual(d.people.p_mfon.living, false);
});

test('family news and the monthly newsletter', () => {
  const { g, ctx } = load();
  ctx.doGet();
  ctx.importBackup('', JSON.stringify(SAMPLE), 'T');
  assert.throws(() => ctx.subscribe('', 'A', 'not-an-email'), /look right/);
  ctx.subscribe('', 'A', 'a@example.com');
  assert.match(ctx.subscribe('', 'A', 'A@example.com'), /already/);
  assert.strictEqual(g.sheets.Emails.rows.length, 2);
  const list = JSON.parse(ctx.addNews('', 'Ada', 'Ifiok passed her exams!', 'p_ekaette', ['AAAA']));
  assert.strictEqual(list.length, 1);
  assert.match(list[0].images[0], /drv1/);
  assert.throws(() => ctx.removeNews('', list[0].id, 'Someone else'), /Only the person/);
  assert.strictEqual(ctx.sendNewsCall(), 1);
  assert.match(g.mails[0].subject, /^Any news for the /);
  assert.match(g.mails[0].htmlBody, /1 relative has shared news/);
  assert.strictEqual(ctx.sendNewsletter(), 1);
  assert.match(g.mails[1].subject, /newsletter$/);
  ctx.doGet({ parameter: { unsub: 'a@example.com' } });
  assert.strictEqual(ctx.sendNewsletter(), 0);
});

test('JSON API answers pages hosted elsewhere', () => {
  const { g, ctx } = load();
  const call = (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).s);
  assert.deepStrictEqual(call({ a: 'ping' }).data.app, 'roots');
  assert.strictEqual(call({ a: 'import', json: JSON.stringify(SAMPLE), who: 'T' }).ok, true);
  const d = call({ a: 'data' });
  assert.strictEqual(Object.keys(d.data.people).length, Object.keys(SAMPLE.people).length);
  const bad = call({ a: 'save', ops: [{ op: 'addLink', link: { type: 'parent', from: 'p_ita', to: 'p_bassey', kind: 'birth' } }], who: 'T' });
  assert.strictEqual(bad.ok, false);
  assert.match(bad.error, /ancestor/);
  g.props.FAMILY_CODE = 'mango';
  assert.strictEqual(call({ a: 'data', code: 'x' }).error, 'CODE');
  assert.strictEqual(call({ a: 'version', code: 'Mango' }).ok, true);
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { a: 'ping' } }).s).ok, true);
  assert.strictEqual(call({ a: 'nope' }).ok, false);
});

test('private people show only their name, and their details cannot be overwritten', () => {
  const { ctx } = load();
  ctx.doGet();
  ctx.importBackup('', JSON.stringify(SAMPLE), 'Tester');
  ctx.saveChanges('', JSON.stringify([{ op: 'updatePerson', id: 'p_grace', fields: { private: true } }]), 'Grace');
  const d = JSON.parse(ctx.getData(''));
  assert.strictEqual(d.people.p_grace.private, true);
  assert.strictEqual(d.people.p_grace.born, undefined);
  assert.strictEqual(d.people.p_grace.place, undefined);
  assert.throws(() => ctx.saveChanges('', JSON.stringify([{ op: 'updatePerson', id: 'p_grace', fields: { place: '' } }]), 'Someone'), /private/);
  const back = JSON.parse(ctx.saveChanges('', JSON.stringify([{ op: 'updatePerson', id: 'p_grace', fields: { private: false } }]), 'Grace'));
  assert.ok(back.people.p_grace.born);
  assert.strictEqual(back.people.p_grace.place, 'Uyo');
  assert.throws(() => ctx.saveChanges('', JSON.stringify([{ op: 'addMemory', id: 'p_grace', text: '', audio: 'data:audio/webm;base64,AAAA' }]), 'x'), /Upload/);
});
