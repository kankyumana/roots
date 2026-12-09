/*
 * Roots on Google Apps Script.
 * The Google Sheet this script is attached to is the family's database:
 *   People   one row per person
 *   Links    one row per relationship ("Ada is the mother of Ben")
 *   Activity who changed what, and when
 *   Emails   relatives who get the morning spotlight email
 * Every change goes through Roots.applyOps, the same rules the page uses,
 * inside a lock so two relatives saving at once cannot overwrite each other.
 */

var SHEETS = {
  people: { name: 'People', cols: ['id', 'name', 'other_names', 'gender', 'born', 'died', 'living', 'place', 'occupation', 'bio', 'facts', 'memories', 'photo', 'other_parent', 'added_by', 'updated_at', 'private', 'maiden_name', 'birth_order', 'phone', 'email', 'met', 'born_place', 'not_same'] },
  links: { name: 'Links', cols: ['id', 'type', 'from_id', 'to_id', 'kind', 'note', 'in_words', 'added_by', 'added_at', 'year'] },
  activity: { name: 'Activity', cols: ['when', 'who', 'what'] },
  emails: { name: 'Emails', cols: ['name', 'email', 'active', 'joined'] }
};

// The page can be served two ways:
//  1. by this script (open the web app link), or
//  2. from any static host such as GitHub Pages, which then talks to this
//     script through the small JSON API below (?tree=<web app link>).
function doGet(e) {
  if (e && e.parameter && e.parameter.a) return json_(handle_(e.parameter));
  setup_();
  var t = HtmlService.createTemplateFromFile('Index');
  return t.evaluate()
    .setTitle(familyName_() + ' · Roots')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

// ---------- settings (Project Settings → Script properties) ----------
// FAMILY_NAME  shown at the top of the page, e.g. "The Etim family"
// FAMILY_CODE  optional. If set, relatives must type it once to see the tree.
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function familyName_() { return prop_('FAMILY_NAME') || 'Our family'; }
function checkCode_(code) {
  var want = prop_('FAMILY_CODE');
  if (want && String(code || '').trim().toLowerCase() !== want.trim().toLowerCase()) {
    throw new Error('CODE');
  }
}

// ---------- sheet helpers ----------
function sheet_(key) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var def = SHEETS[key];
  var sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.cols.length).setValues([def.cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function setup_() {
  Object.keys(SHEETS).forEach(function (k) {
    // older sheets gain any new columns at the end
    var sh = sheet_(k), cols = SHEETS[k].cols, have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
    cols.forEach(function (c, i) { if (have[i] !== c && !have[i]) sh.getRange(1, i + 1).setValue(c).setFontWeight('bold'); });
  });
}
function rows_(key) {
  var sh = sheet_(key), last = sh.getLastRow();
  if (last < 2) return [];
  var cols = SHEETS[key].cols;
  return sh.getRange(2, 1, last - 1, cols.length).getValues().map(function (r, i) {
    var o = { _row: i + 2 };
    cols.forEach(function (c, j) { o[c] = r[j]; });
    return o;
  });
}
function parseJSON_(v, fallback) { try { return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } }
function cell_(v) { return v instanceof Date ? v.toISOString() : String(v === null || v === undefined ? '' : v); }

function personFromRow_(r) {
  var living = String(r.living).toLowerCase();
  var p = Roots.cleanPerson({
    id: cell_(r.id), name: cell_(r.name), otherNames: cell_(r.other_names), gender: cell_(r.gender) || 'U',
    born: cell_(r.born), died: cell_(r.died),
    living: living === 'no' || living === 'false' ? false : living === 'yes' || living === 'true' ? true : null,
    place: cell_(r.place), occupation: cell_(r.occupation), bio: cell_(r.bio),
    facts: cell_(r.facts), memories: parseJSON_(cell_(r.memories), []), photo: cell_(r.photo), otherParentNote: cell_(r.other_parent),
    private: String(r.private).toLowerCase() === 'yes',
    maidenName: cell_(r.maiden_name), order: cell_(r.birth_order), phone: cell_(r.phone), email: cell_(r.email), met: parseJSON_(cell_(r.met), []), bornPlace: cell_(r.born_place), notSame: parseJSON_(cell_(r.not_same), [])
  });
  p.by = cell_(r.added_by);
  return p;
}
function personToRow_(p) {
  return [p.id, p.name, p.otherNames || '', p.gender || 'U', p.born || '', p.died || '',
    p.living === true ? 'yes' : p.living === false ? 'no' : '', p.place || '', p.occupation || '', p.bio || '',
    (p.facts || []).join('\n'), (p.memories || []).length ? JSON.stringify(p.memories) : '', p.photo || '', p.otherParentNote || '',
    p.by || '', new Date().toISOString(), p.private ? 'yes' : '',
    p.maidenName || '', p.order || '', p.phone || '', p.email || '', (p.met || []).length ? JSON.stringify(p.met) : '', p.bornPlace || '', (p.notSame || []).length ? JSON.stringify(p.notSame) : ''];
}
function linkFromRow_(r) {
  return Roots.cleanLink({ id: cell_(r.id), type: cell_(r.type), from: cell_(r.from_id), to: cell_(r.to_id), kind: cell_(r.kind), note: cell_(r.note), by: cell_(r.added_by), at: cell_(r.added_at), year: cell_(r.year) });
}
function linkToRow_(d, l) {
  return [l.id, l.type, l.from, l.to, l.kind, l.note || '', Roots.sentence(d, l), l.by || '', l.at || new Date().toISOString(), l.year || ''];
}

function load_() {
  var d = Roots.emptyData(), pRows = rows_('people'), lRows = rows_('links');
  pRows.forEach(function (r) { var p = personFromRow_(r); if (p.id && p.name) d.people[p.id] = p; });
  lRows.forEach(function (r) { var l = linkFromRow_(r); if (l.id && d.people[l.from] && d.people[l.to]) d.links[l.id] = l; });
  return { data: d, pRows: pRows, lRows: lRows };
}
function recentActivity_(n) {
  var sh = sheet_('activity'), last = sh.getLastRow();
  if (last < 2) return [];
  var start = Math.max(2, last - (n || 60) + 1);
  return sh.getRange(start, 1, last - start + 1, 3).getValues().reverse().map(function (r) { return { when: cell_(r[0]), who: cell_(r[1]), what: cell_(r[2]) }; });
}
// People who asked to keep their details private show only their name and place in the family.
function redact_(d) {
  var out = { people: {}, links: d.links };
  Object.keys(d.people).forEach(function (id) {
    var p = d.people[id];
    out.people[id] = p.private ? { id: p.id, name: p.name, gender: p.gender, living: p.living, order: p.order, private: true, facts: [], memories: [] } : p;
  });
  return out;
}
function payload_(d) {
  d = redact_(d);
  return { people: d.people, links: d.links, activity: recentActivity_(60), familyName: familyName_(), hasCode: !!prop_('FAMILY_CODE'), version: version_() };
}
function version_() { return prop_('VERSION') || '0'; }
function bump_() { PropertiesService.getScriptProperties().setProperty('VERSION', String(Date.now())); }

// ---------- what the page calls ----------
function getData(code) {
  checkCode_(code);
  return JSON.stringify(payload_(load_().data));
}
// Cheap check so pages can refresh when someone else saves.
function getVersion(code) { checkCode_(code); return version_(); }

function saveChanges(code, opsJSON, who) {
  checkCode_(code);
  var ops = JSON.parse(opsJSON);
  if (!Array.isArray(ops) || !ops.length || ops.length > 60) throw new Error('Nothing to save.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var st = load_();
    ops.forEach(function (o) {
      // a private person's details can only be opened up again, not overwritten from a page that cannot see them
      if (o && o.op === 'updatePerson' && st.data.people[o.id] && st.data.people[o.id].private) {
        var keys = Object.keys(o.fields || {});
        if (keys.some(function (k) { return k !== 'private'; })) throw new Error('These details are private. The person can show them again from their own page.');
      }
      if (o && o.op === 'addMemory' && /^data:/.test(String(o.audio || ''))) throw new Error('Upload the recording first.');
    });
    var res;
    try { res = Roots.applyOps(st.data, ops, who); }
    catch (e) { throw new Error(e.rootsMessage ? e.message : 'That change could not be saved.'); }
    var d = res.data, ch = res.changes;
    writeRows_('people', st.pRows, ch.people.map(function (id) { var p = d.people[id]; p.by = p.by || who; return { id: id, row: personToRow_(p) }; }), ch.removedPeople);
    writeRows_('links', st.lRows, ch.links.map(function (id) { return { id: id, row: linkToRow_(d, d.links[id]) }; }), ch.removedLinks);
    var act = sheet_('activity'), when = new Date().toISOString();
    var logRows = res.log.map(function (t) { return [when, String(who || 'Someone').slice(0, 80), t]; });
    if (logRows.length) act.getRange(act.getLastRow() + 1, 1, logRows.length, 3).setValues(logRows);
    bump_();
    return JSON.stringify(payload_(d));
  } finally {
    lock.releaseLock();
  }
}
// Upsert rows by id, then delete removed rows from the bottom up.
function writeRows_(key, existing, upserts, removedIds) {
  var sh = sheet_(key), width = SHEETS[key].cols.length, rowOf = {};
  existing.forEach(function (r) { rowOf[cell_(r.id)] = r._row; });
  var appends = [];
  upserts.forEach(function (u) {
    if (rowOf[u.id]) sh.getRange(rowOf[u.id], 1, 1, width).setValues([u.row]);
    else appends.push(u.row);
  });
  if (appends.length) sh.getRange(sh.getLastRow() + 1, 1, appends.length, width).setValues(appends);
  (removedIds || []).map(function (id) { return rowOf[id]; }).filter(Boolean).sort(function (a, b) { return b - a; })
    .forEach(function (r) { sh.deleteRow(r); });
}

function subscribe(code, name, email) {
  checkCode_(code);
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('That email address does not look right.');
  var existing = rows_('emails').filter(function (r) { return cell_(r.email).toLowerCase() === email; });
  if (existing.length) {
    sheet_('emails').getRange(existing[0]._row, 3).setValue('yes');
    return 'You are already on the list. Welcome back.';
  }
  sheet_('emails').appendRow([String(name || '').slice(0, 80), email, 'yes', new Date().toISOString()]);
  return 'Done. The morning spotlight will come to ' + email + '.';
}

// Import a JSON backup (from the page's "Download a backup"). Replaces nothing:
// people and links are added next to what is already there.
function importBackup(code, json, who) {
  checkCode_(code);
  var res = Roots.importJSON(JSON.parse(json));
  var ops = [];
  Object.keys(res.data.people).forEach(function (id) { ops.push({ op: 'addPerson', person: res.data.people[id] }); });
  Object.keys(res.data.links).forEach(function (id) { ops.push({ op: 'addLink', link: res.data.links[id] }); });
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var st = load_();
    var r = Roots.applyOps(st.data, ops, who);
    writeRows_('people', st.pRows, r.changes.people.map(function (id) { return { id: id, row: personToRow_(r.data.people[id]) }; }), []);
    writeRows_('links', st.lRows, r.changes.links.map(function (id) { return { id: id, row: linkToRow_(r.data, r.data.links[id]) }; }), []);
    sheet_('activity').appendRow([new Date().toISOString(), String(who || 'Someone'), 'imported ' + r.changes.people.length + ' people from a backup']);
    bump_();
    return JSON.stringify(payload_(r.data));
  } finally { lock.releaseLock(); }
}

// ---------- voice memories: saved to a Drive folder that anyone with the link can play ----------
function saveVoice(code, b64, mime) {
  checkCode_(code);
  mime = /^audio\/[\w.+-]+$/.test(String(mime || '').split(';')[0]) ? String(mime).split(';')[0] : 'audio/webm';
  b64 = String(b64 || '');
  if (!b64 || b64.length > 4000000) throw new Error('That recording is too long. Keep it under three minutes.');
  var name = 'Roots voice memories', it = DriveApp.getFoldersByName(name), folder = it.hasNext() ? it.next() : DriveApp.createFolder(name);
  var file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64), mime, 'memory-' + Date.now() + (mime.indexOf('mp4') >= 0 ? '.m4a' : '.webm')));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'drive:' + file.getId();
}

// ---------- morning spotlight email ----------
// Run setupMorningEmail once from the editor to send it every day at about 8am.
function setupMorningEmail() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sendSpotlight') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendSpotlight').timeBased().everyDays(1).atHour(8).create();
}
function sendSpotlight() {
  var d = load_().data;
  var ids = Object.keys(d.people).filter(function (id) { return !Roots.isPlaceholder(d.people[id]) && !d.people[id].private; });
  if (!ids.length) return 0;
  var day = Math.floor(Date.now() / 86400000);
  var p = d.people[ids[day % ids.length]];
  var to = rows_('emails').filter(function (r) { return String(r.active).toLowerCase() !== 'no' && cell_(r.email); }).map(function (r) { return cell_(r.email); });
  if (!to.length) return 0;
  var esc = function (s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var memory = (p.memories || [])[Math.floor(Math.random() * Math.max(1, (p.memories || []).length))];
  var url = ScriptApp.getService().getUrl();
  var html = '<div style="font-family:Georgia,serif;max-width:560px;margin:auto;background:#FBF3E8;border-radius:22px;padding:28px;color:#1E3A24">' +
    '<div style="font:600 11px Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#C0233F">' + esc(familyName_()) + ' · meet your roots</div>' +
    '<h1 style="font-size:30px;margin:10px 0 4px">' + esc(p.name) + '</h1>' +
    '<div style="font:14px Arial,sans-serif;color:#4A5A45">' + esc([Roots.years(p), p.occupation, p.place].filter(Boolean).join(' · ')) + (Roots.isLate(p) ? ' · remembered with love' : '') + '</div>' +
    (p.bio ? '<p style="font:15px/1.6 Arial,sans-serif">' + esc(p.bio) + '</p>' : '') +
    ((p.facts || []).length ? '<ul style="font:15px/1.6 Arial,sans-serif;padding-left:18px">' + p.facts.slice(0, 5).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
    (memory ? '<blockquote style="margin:16px 0;padding:14px 18px;background:#fff;border-radius:16px;font:italic 16px/1.6 Georgia,serif">“' + esc(memory.text) + '”<br><span style="font:12px Arial,sans-serif;color:#6B7A66">shared by ' + esc(memory.by) + '</span></blockquote>' : '') +
    (url ? '<a href="' + url + '" style="display:inline-block;margin-top:10px;background:#1E4A2A;color:#fff;text-decoration:none;font:600 14px Arial,sans-serif;padding:12px 20px;border-radius:999px">Open the tree and add a memory</a>' : '') +
    '</div>';
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), bcc: to.join(','), subject: 'Meet your roots: ' + p.name, htmlBody: html });
  return to.length;
}

// ---------- JSON API for pages hosted elsewhere ----------
// Browsers send these as text/plain POSTs, which Apps Script allows from any site.
function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, error: 'Bad request.' }); }
  return json_(handle_(body));
}
function handle_(b) {
  try {
    switch (b.a) {
      case 'ping': return { ok: true, data: { app: 'roots', familyName: familyName_(), hasCode: !!prop_('FAMILY_CODE') } };
      case 'data': return { ok: true, data: JSON.parse(getData(b.code)) };
      case 'version': return { ok: true, data: getVersion(b.code) };
      case 'save': return { ok: true, data: JSON.parse(saveChanges(b.code, JSON.stringify(b.ops || []), b.who)) };
      case 'subscribe': return { ok: true, data: subscribe(b.code, b.name, b.email) };
      case 'voice': return { ok: true, data: saveVoice(b.code, b.data, b.mime) };
      case 'import': return { ok: true, data: JSON.parse(importBackup(b.code, b.json, b.who)) };
      default: return { ok: false, error: 'Unknown request.' };
    }
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
