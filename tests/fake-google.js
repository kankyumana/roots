// A tiny fake of the Google services Code.gs uses, for tests.
function fakeGoogle() {
  const sheets = {};
  const props = {};
  function sheet(name) {
    const rows = [];
    const sh = {
      name, rows,
      getLastRow: () => rows.length,
      getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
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
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) }
  };
}
module.exports = { fakeGoogle };
