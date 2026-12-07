// Runs Code.gs against a fake Google Sheet to check reading, writing and the lock.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
const SAMPLE = require('../src/sample.js');

function fakeGoogle() {
  const sheets = {};
  const props = {};
  function sheet(name) {
    const rows = [];
    const sh = {
      name, rows,
      getLastRow: () => rows.length,
      setFrozenRows() {},
      appendRow(r) { rows.push(r.slice()); },
      deleteRow(i) { rows.splice(i - 1, 1); },
      getRange(r, c, nr = 1, nc = 1) {
        return {
          getValues() { const out = []; for (let i = 0; i < nr; i++) { const row = rows[r - 1 + i] || []; out.push(Array.from({ length: nc }, (_, j) => row[c - 1 + j] === undefined ? '' : row[c - 1 + j])); } return out; },
          setValues(v) { v.forEach((vr, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; vr.forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = x; }); }); return this; },
          setValue(x) { rows[r - 1] = rows[r - 1] || []; rows[r - 1][c - 1] = x; return this; },
          setFontWeight() { return this; }
        };
      }
    };
    return sh;
  }
  const ss = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = sheet(n)) };
  const mails = [];
  return {
    sheets, props, mails,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    HtmlService: { createTemplateFromFile: () => ({ evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }) }), XFrameOptionsMode: { DEFAULT: 1 } },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/x/exec' }), getProjectTriggers: () => [], newTrigger: () => ({ timeBased() { return this; }, everyDays() { return this; }, atHour() { return this; }, create() {} }) },
    MailApp: { sendEmail: (o) => mails.push(o) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) }
  };
}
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

test('subscribe and morning email', () => {
  const { g, ctx } = load();
  ctx.importBackup('', JSON.stringify(SAMPLE), 'T');
  assert.throws(() => ctx.subscribe('', 'A', 'not-an-email'), /look right/);
  ctx.subscribe('', 'A', 'a@example.com');
  assert.match(ctx.subscribe('', 'A', 'A@example.com'), /already/);
  assert.strictEqual(g.sheets.Emails.rows.length, 2);
  assert.strictEqual(ctx.sendSpotlight(), 1);
  assert.strictEqual(g.mails.length, 1);
  assert.match(g.mails[0].subject, /^Meet your roots: /);
  assert.strictEqual(g.mails[0].bcc, 'a@example.com');
});
