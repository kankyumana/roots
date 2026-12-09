/* Roots page. Talks to Apps Script when it runs there, otherwise runs as a demo in the browser. */
(function () {
  'use strict';
  var R = window.Roots;
  var GAS = typeof google !== 'undefined' && google.script && google.script.run;
  // A family's tree lives in their own Google Sheet. A page hosted anywhere
  // (for example GitHub Pages) connects to it with ?tree=<Apps Script web app link or id>.
  function treeUrl(t) {
    t = String(t || '').trim();
    if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(t)) return t;
    var m = t.match(/^https:\/\/script\.google\.com\/macros\/s\/([\w-]+)\//);
    if (m) return 'https://script.google.com/macros/s/' + m[1] + '/exec';
    if (/^[\w-]{30,}$/.test(t)) return 'https://script.google.com/macros/s/' + t + '/exec';
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(t)) return t;
    return '';
  }
  function treeId(url) { var m = url.match(/\/macros\/s\/([\w-]+)\/exec/); return m ? m[1] : url; }
  var QS = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; } })();
  var REMOTE = GAS ? '' : treeUrl(QS.get('tree'));
  // Or a tree hosted by Roots itself (?fam=<id>), for families who would rather not set up a Sheet.
  var CFG = window.ROOTS_CONFIG || {}, HOSTED = CFG.hostedUrl && CFG.hostedKey ? CFG : null;
  var FAM = !GAS && !REMOTE && HOSTED && /^[0-9a-f-]{36}$/i.test(QS.get('fam') || '') ? QS.get('fam') : '';
  var NS = 'roots:' + (GAS ? 'here' : REMOTE ? 'tree-' + treeId(REMOTE).slice(-16) : FAM ? 'fam-' + FAM.slice(0, 13) : 'demo') + ':';
  function rpc(fn, args) {
    return fetch(HOSTED.hostedUrl.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: HOSTED.hostedKey, Authorization: 'Bearer ' + HOSTED.hostedKey, 'Content-Type': 'application/json' }, body: JSON.stringify(args) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j && j.message) || 'The family tree did not answer (' + r.status + ').'); return j; }); });
  }

  // ---------- tiny helpers ----------
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(NS + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    del: function (k) { try { localStorage.removeItem(NS + k); } catch (e) { /* ignore */ } }
  };
  function call(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    return new Promise(function (res, rej) {
      var r = google.script.run.withSuccessHandler(res).withFailureHandler(function (e) { rej(e); });
      r[fn].apply(r, args);
    });
  }
  function errText(e) {
    var m = (e && (e.message || e)) + '';
    return m.replace(/^Error:\s*/, '').replace(/^Exception:\s*/, '') || 'Something went wrong. Please try again.';
  }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function initials(p) {
    if (!p || R.isPlaceholder(p)) return '?';
    var parts = String(p.name).trim().split(/\s+/);
    return ((parts[0] || '')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
  function photoUrl(u) {
    if (!u) return '';
    var m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([\w-]{20,})/);
    var out = m ? 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w400' : u;
    if (!/^https:\/\//i.test(out)) return '';
    return out.replace(/['"()\\\s<>]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); });
  }
  function avatar(p, extra) {
    var ph = p && photoUrl(p.photo);
    var cls = 'av c' + (hash((p && p.id) || 'x') % 4) + (ph ? ' photo' : '') + (extra ? ' ' + extra : '');
    return '<span class="' + cls + '"' + (ph ? ' style="background-image:url(\'' + esc(ph) + '\')"' : '') + ' aria-hidden="true">' +
      (p && R.isLate(p) ? '<span class="halo"></span>' : '') + esc(initials(p)) + '</span>';
  }
  function ago(iso) {
    var t = Date.parse(iso); if (!t) return '';
    var s = (Date.now() - t) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' days ago';
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  var ICON = {
    full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    pen: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.4-.3z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    tree: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M12 7.5v4M6 15.5V12h12v3.5"/></svg>',
    people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.4"/><path d="M3 20c.6-3.4 3-5.4 6-5.4s5.4 2 6 5.4"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.2c2.6.2 4.2 2 4.6 4.8"/></svg>',
    grow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V11"/><path d="M12 11c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5zM12 14c0-3.2-2.4-5.2-6-5.2 0 3.2 2.4 5.2 6 5.2z"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>'
  };
  var LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#1F4A2B"/><path d="M24 36V22" stroke="#C9DB48" stroke-width="3.4" stroke-linecap="round"/><path d="M24 23c0-6.2 4.4-10 10.6-10 0 6.2-4.4 10-10.6 10z" fill="#C9DB48"/><path d="M24 27c0-5-3.6-8.2-8.6-8.2 0 5 3.6 8.2 8.6 8.2z" fill="#F2913A"/><path d="M15 36.5c3-2 6-2.6 9-2.6s6 .6 9 2.6" stroke="#C0233F" stroke-width="3" stroke-linecap="round" fill="none"/></svg>';

  // ---------- state ----------
  var S = {
    data: R.emptyData(), activity: [], familyName: 'Our family', hasCode: false, version: '',
    me: store.get('me', null), who: store.get('who', ''), code: store.get('code', ''),
    collapsed: store.get('collapsed', {}), view: 'tree', sel: null, cam: { x: 40, y: 40, k: 1 }, L: null, busy: false, fitted: false
  };

  // ---------- backend ----------
  var DEMO_KEY = 'demo-v2';
  function post(body) {
    return fetch(REMOTE, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error('The family tree did not answer (' + r.status + ').'); return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'Something went wrong.'); return j.data; });
  }
  // hosted: the page applies the change with the same rules, then saves the whole tree if nobody else saved first
  function hostedSave(ops, tries) {
    return rpc('roots_load', { t: FAM, code: S.code }).then(function (p) {
      var res = R.applyOps({ people: p.people || {}, links: p.links || {} }, ops, S.who);
      return rpc('roots_save', { t: FAM, code: S.code, base: +p.version, d: res.data, log: res.log, who: S.who || 'Someone' });
    }).catch(function (e) {
      if (/CONFLICT/.test(errText(e)) && (tries || 0) < 3) return hostedSave(ops, (tries || 0) + 1);
      throw e;
    });
  }
  function b64Of(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = no; r.readAsDataURL(blob); }); }
  var api = FAM ? {
    load: function () { return rpc('roots_load', { t: FAM, code: S.code }); },
    save: function (ops) { return hostedSave(ops, 0); },
    version: function () { return rpc('roots_version', { t: FAM, code: S.code }); },
    subscribe: function (name, email) { return rpc('roots_subscribe', { t: FAM, code: S.code, name: name, email: email }); },
    importBackup: function (json) {
      var res = R.importJSON(JSON.parse(json));
      return api.save(Object.keys(res.data.people).map(function (id) { return { op: 'addPerson', person: res.data.people[id] }; })
        .concat(Object.keys(res.data.links).map(function (id) { return { op: 'addLink', link: res.data.links[id] }; })));
    },
    voice: function (blob) { return b64Of(blob).then(function (b) { return rpc('roots_add_media', { t: FAM, code: S.code, mime: (blob.type || 'audio/webm').split(';')[0], b64: b }); }); },
    news: function () { return rpc('roots_news_list', { t: FAM, code: S.code }); },
    addNews: function (text, person, photos) {
      return Promise.all(photos.map(function (b) { return rpc('roots_add_media', { t: FAM, code: S.code, mime: 'image/jpeg', b64: b }); }))
        .then(function (refs) { return rpc('roots_add_news', { t: FAM, code: S.code, who: S.who, txt: text, person: person || '', images: refs }); });
    },
    removeNews: function (id) { return rpc('roots_remove_news', { t: FAM, code: S.code, n: id, who: S.who }); }
  } : REMOTE ? {
    load: function () { return post({ a: 'data', code: S.code }); },
    save: function (ops) { return post({ a: 'save', code: S.code, ops: ops, who: S.who }); },
    version: function () { return post({ a: 'version', code: S.code }); },
    subscribe: function (name, email) { return post({ a: 'subscribe', code: S.code, name: name, email: email }); },
    importBackup: function (json) { return post({ a: 'import', code: S.code, json: json, who: S.who }); },
    voice: function (blob) { return b64Of(blob).then(function (b) { return post({ a: 'voice', code: S.code, data: b, mime: blob.type }); }); },
    news: function () { return post({ a: 'news', code: S.code }); },
    addNews: function (text, person, photos) { return post({ a: 'addNews', code: S.code, who: S.who, text: text, person: person, photos: photos }); },
    removeNews: function (id) { return post({ a: 'removeNews', code: S.code, id: id, who: S.who }); }
  } : GAS ? {
    load: function () { return call('getData', S.code).then(JSON.parse); },
    save: function (ops) { return call('saveChanges', S.code, JSON.stringify(ops), S.who).then(JSON.parse); },
    version: function () { return call('getVersion', S.code); },
    subscribe: function (name, email) { return call('subscribe', S.code, name, email); },
    importBackup: function (json) { return call('importBackup', S.code, json, S.who).then(JSON.parse); },
    voice: function (blob) { return b64Of(blob).then(function (b) { return call('saveVoice', S.code, b, blob.type); }); },
    news: function () { return call('listNews', S.code).then(JSON.parse); },
    addNews: function (text, person, photos) { return call('addNews', S.code, S.who, text, person, photos).then(JSON.parse); },
    removeNews: function (id) { return call('removeNews', S.code, id, S.who).then(JSON.parse); }
  } : {
    load: function () {
      var st = store.get(DEMO_KEY, null);
      if (!st) { st = { data: JSON.parse(JSON.stringify(window.ROOTS_SAMPLE)), activity: [{ when: new Date().toISOString(), who: 'Roots', what: 'planted a sample family so you can look around' }] }; store.set(DEMO_KEY, st); }
      return Promise.resolve({ people: st.data.people, links: st.data.links, activity: st.activity, familyName: 'The Etim family (demo)', hasCode: false, version: 'demo', demo: true });
    },
    save: function (ops) {
      var st = store.get(DEMO_KEY, { data: R.emptyData(), activity: [] });
      var res = R.applyOps(st.data, ops, S.who);
      var when = new Date().toISOString();
      st.data = res.data;
      st.activity = res.log.map(function (t) { return { when: when, who: S.who || 'Someone', what: t }; }).reverse().concat(st.activity).slice(0, 200);
      store.set(DEMO_KEY, st);
      return api.load();
    },
    version: function () { return Promise.resolve('demo'); },
    // the demo keeps a short recording in the browser itself
    voice: function (blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).replace(/;codecs=[^;,]+/, '')); }; r.onerror = no; r.readAsDataURL(blob); }); },
    subscribe: function () { return Promise.resolve('In the example nothing is sent. In your family’s tree this adds you to the monthly newsletter.'); },
    // the example keeps news in this browser, with small photos
    news: function () { return Promise.resolve(store.get('news', [])); },
    addNews: function (text, person, photos) {
      var list = store.get('news', []);
      list.unshift({ id: R.uid('n'), at: new Date().toISOString(), who: S.who || 'Someone', text: text, person: person || '', images: photos.map(function (b) { return 'data:image/jpeg;base64,' + b; }) });
      try { store.set('news', list.slice(0, 12)); } catch (e) { /* full */ }
      return Promise.resolve(store.get('news', []));
    },
    removeNews: function (id) { store.set('news', store.get('news', []).filter(function (n) { return n.id !== id; })); return Promise.resolve(store.get('news', [])); },
    importBackup: function (json) {
      var res = R.importJSON(JSON.parse(json));
      var ops = Object.keys(res.data.people).map(function (id) { return { op: 'addPerson', person: res.data.people[id] }; })
        .concat(Object.keys(res.data.links).map(function (id) { return { op: 'addLink', link: res.data.links[id] }; }));
      return api.save(ops);
    }
  };
  function takePayload(p) {
    S.data = { people: p.people || {}, links: p.links || {} };
    S.activity = p.activity || [];
    S.familyName = p.familyName || 'Our family';
    S.hasCode = !!p.hasCode; S.version = p.version; S.demo = !!p.demo;
    if (S.demo && store.get('famName', '')) S.familyName = store.get('famName', '');
    if (S.me && !S.data.people[S.me]) S.me = null;
  }
  function commit(ops, okMsg) {
    if (!ops || !ops.length) return Promise.resolve(false);
    if (!S.who) return askName().then(function () { return commit(ops, okMsg); });
    var res;
    try { res = R.applyOps(S.data, ops, S.who); } catch (e) { toast(errText(e), true); return Promise.resolve(false); }
    var before = S.data;
    S.data = res.data; renderAll();
    sync(true);
    return api.save(ops).then(function (p) {
      takePayload(p); renderAll(); if (okMsg) toast(okMsg); return true;
    }).catch(function (e) {
      S.data = before; renderAll(); toast(errText(e), true); return false;
    }).finally(function () { sync(false); });
  }
  function reload(quiet) {
    return api.load().then(function (p) { takePayload(p); renderAll(); return true; }).catch(function (e) {
      if (errText(e).indexOf('CODE') >= 0) { showCodeGate(); return false; }
      if (!quiet) toast('Could not load the tree. ' + errText(e), true);
      return false;
    });
  }

  // ---------- shell ----------
  function shell() {
    document.body.innerHTML =
      '<header class="top">' +
        '<a class="brand" href="#" data-act="home">' + LOGO + '<span class="brand-word">roots<i>.</i></span></a>' +
        '<span class="fam" id="famName"></span>' +
        '<nav class="tabs" role="tablist" aria-label="Sections">' +
          tab('tree', 'Tree', ICON.tree) + tab('people', 'People', ICON.people) + tab('grow', 'Help grow', ICON.grow) + tab('more', 'More', ICON.more) +
        '</nav>' +
        '<div class="top-actions"><span class="sync" id="sync"><i></i><span class="sr">Saved</span></span>' +
        '<button class="btn btn-primary" data-act="add">' + ICON.plus.replace('<svg', '<svg width="18" height="18"') + 'Add someone</button></div>' +
      '</header>' +
      '<main>' +
        '<section class="view" id="v-tree" aria-label="Family tree">' +
          '<div id="canvas"><div id="stage"><svg id="edges"></svg><div id="cards"></div></div><div id="genlabels" aria-hidden="true"></div></div>' +
          '<div class="tree-top"><div class="tree-search picker" id="treeSearch"></div><div class="viewrow"><div class="viewsw" role="group" aria-label="How to see the family"><button data-act="mapview" aria-pressed="true">Map</button><button data-act="walkview" aria-pressed="false">Close-up</button></div><button class="viewpick" data-act="views" id="viewpick"></button></div></div>' +
          '<div class="tree-side"><div id="today"></div><div id="steps"></div></div>' +
          '<details class="legend" id="legend"><summary>What the lines mean</summary>' +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#1F4A2B" stroke-width="2.4"/>', 'Child by birth') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#1F4A2B" stroke-width="2.4" stroke-dasharray="9 6"/>', 'Adopted') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#F2913A" stroke-width="2.8" stroke-dasharray="1 7" stroke-linecap="round"/>', 'Raised them') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#C0233F" stroke-width="2.4" stroke-dasharray="10 6"/>', 'Through the mother only') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#C9DB48" stroke-width="6" stroke-linecap="round"/>', 'Married or partners') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#B9B29E" stroke-width="3" stroke-dasharray="6 6"/>', 'Divorced or separated') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#F296BD" stroke-width="3" stroke-dasharray="2 6" stroke-linecap="round"/>', 'Had a child together') +
            lg('<ellipse cx="22" cy="5" rx="12" ry="3.5" fill="none" stroke="#E8B931" stroke-width="2.4"/>', 'Remembered with love') +
          '</details>' +
          '<div class="zoom"><button class="icon-btn" data-act="zin" aria-label="Zoom in">' + ICON.plus + '</button><button class="icon-btn" data-act="zout" aria-label="Zoom out">' + ICON.minus + '</button><button class="icon-btn" data-act="fit" aria-label="See the whole tree">' + ICON.fit + '</button><button class="icon-btn" data-act="findme" aria-label="Find me">' + ICON.me + '</button><button class="icon-btn" data-act="immerse" aria-label="Just look around">' + ICON.full + '</button></div>' +
          '<div class="imm-bar"><button class="btn btn-soft btn-sm" data-act="wander" id="wanderBtn">Wander through the family</button><button class="btn btn-line btn-sm" data-act="unimmerse">Done</button></div><div class="imm-cap" id="immCap"></div>' +
          '<div id="empty"></div>' +
        '</section>' +
        '<section class="view scroll" id="v-walk" aria-label="Close-up"><div class="walk-top"><div class="viewsw" role="group"><button data-act="mapview" aria-pressed="false">Map</button><button data-act="walkview" aria-pressed="true">Close-up</button></div></div><div id="walkbody"></div></section>' +
        '<section class="view scroll" id="v-people" aria-label="Everyone"></section>' +
        '<section class="view scroll" id="v-grow" aria-label="Help grow the tree"></section>' +
        '<section class="view scroll" id="v-more" aria-label="More"></section>' +
      '</main>' +
      '<button class="btn btn-primary fab" data-act="add" aria-label="Add someone">' + ICON.plus + '</button>' +
      '<aside class="drawer" id="drawer" aria-label="Person"></aside>' +
      '<div class="scrim" id="scrim"></div>' +
      '<div class="modal" id="modal" role="dialog" aria-modal="true"></div>' +
      '<div class="toast" id="toast" role="status"></div>';
    function tab(id, label, icon) { return '<button class="tab" role="tab" data-tab="' + id + '" aria-selected="false">' + icon + '<span>' + label + '</span>' + (id === 'grow' ? '<span class="count" id="growCount" hidden></span>' : '') + '</button>'; }
    function lg(svg, t) { return '<div class="lg"><svg viewBox="0 0 44 10">' + svg + '</svg>' + t + '</div>'; }
    if (store.get('big', false)) document.body.classList.add('big');
    wireGlobal();
    wireCanvas();
    picker($('#treeSearch'), { placeholder: 'Find someone in the tree', allowNew: false, onPick: function (id) { focusOn(id, true); openPerson(id); this.clear(); } });
  }
  function sync(on) { var s = $('#sync'); if (s) s.classList.toggle('busy', !!on); S.busy = !!on; }
  var toastT;
  function toast(msg, bad) {
    var t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (bad ? ' bad' : '');
    clearTimeout(toastT); toastT = setTimeout(function () { t.className = 'toast' + (bad ? ' bad' : ''); }, bad ? 5200 : 2600);
  }

  // ---------- views ----------
  function setView(v) {
    S.view = v; document.body.classList.remove('navhide');
    if (v !== 'tree' && v !== 'walk' && S.layers === 0) pushLayer();
    $$('.tab').forEach(function (t) { t.setAttribute('aria-selected', t.dataset.tab === (v === 'walk' ? 'tree' : v) ? 'true' : 'false'); });
    $$('.view').forEach(function (el) { el.classList.toggle('on', el.id === 'v-' + v); });
    if (v === 'people') renderPeople();
    if (v === 'grow') renderGrow();
    if (v === 'more') renderMore();
    if (v === 'tree') { renderTree(); }
    if (v === 'walk') renderWalk();
  }
  function renderAll() {
    $('#famName').textContent = S.familyName;
    document.title = $('#landing') ? 'Roots · a family tree everyone can grow' : S.familyName + ' · Roots';
    var g = R.gaps(S.data).filter(function (x) { return x.kind === 'name' || x.kind === 'parents'; }).length + R.possibleDuplicates(S.data).length;
    var gc = $('#growCount'); gc.hidden = !g; gc.textContent = g > 99 ? '99+' : g;
    renderTree();
    if (S.view === 'people') renderPeople();
    if (S.view === 'grow') renderGrow();
    if (S.view === 'more') renderMore();
    if (S.view === 'walk') renderWalk();
    todayBanner(); firstSteps();
    var gb = $('.growbtn'); if (gb) gb.hidden = !S.me;
    if (S.sel && $('#drawer').classList.contains('on')) { if (S.data.people[S.sel]) renderPerson(S.sel); else closeDrawer(); }
  }

  // ---------- tree ----------
  function renderTree() {
    var d = S.data, ids = Object.keys(d.people);
    var empty = $('#empty');
    if (!ids.length) {
      $('#cards').innerHTML = ''; $('#edges').innerHTML = '';
      empty.innerHTML = '<div class="empty"><div class="empty-card">' + LOGO.replace('<svg', '<svg width="72" height="72"') +
        '<h2>Every tree starts with one person</h2><p>Add yourself first. Then add the people you remember, one relationship at a time. Relatives can add what they know too.</p>' +
        '<button class="btn btn-primary" data-act="startme">Start with me</button></div></div>';
      return;
    }
    empty.innerHTML = '';
    viewLabel();
    if (S.vw && S.vw.kind !== 'all') { var sub = R.viewSet(d, S.vw.kind, S.vw.id); if (sub && Object.keys(sub.people).length) d = sub; else S.vw = { kind: 'all' }; }
    var L = S.L = R.layout(d, { collapsed: S.collapsed });
    var W = L.W, H = L.H;
    var stage = $('#stage');
    stage.style.width = (L.width + 200) + 'px'; stage.style.height = (L.height + 200) + 'px';
    var svg = $('#edges');
    svg.setAttribute('width', L.width + 200); svg.setAttribute('height', L.height + 200);
    var paths = genBands(L), hits = '';
    L.edges.forEach(function (e) {
      if (e.type === 'partner') {
        if (e.adjacent) {
          var xa = Math.min(e.x1, e.x2) + W / 2 - 4, xb = Math.max(e.x1, e.x2) - W / 2 + 4;
          paths += '<path class="e-partner e-' + e.kind + '" d="M' + xa + ' ' + e.y1 + 'H' + xb + '"/>';
          hits += '<path class="e-hit" data-edge="' + esc(e.id) + '" d="M' + xa + ' ' + e.y1 + 'H' + xb + '"/>';
        } else {
          var top = e.y1 - H / 2 - 6, peak = top - 34;
          paths += '<path class="e-partner e-far e-' + e.kind + '" d="M' + e.x1 + ' ' + top + 'C' + e.x1 + ' ' + peak + ',' + e.x2 + ' ' + peak + ',' + e.x2 + ' ' + top + '"/>';
          hits += '<path class="e-hit" data-edge="' + esc(e.id) + '" d="M' + e.x1 + ' ' + top + 'C' + e.x1 + ' ' + peak + ',' + e.x2 + ' ' + peak + ',' + e.x2 + ' ' + top + '"/>';
        }
        return;
      }
      var child = d.people[e.child];
      var cls = 'e-child';
      if (e.kind === 'adopted') cls += ' e-adopted';
      if (e.kind === 'raised') cls += ' e-raised';
      if (e.single && e.kind === 'birth' && child && child.otherParentNote) cls += ' e-mother-only';
      var y1 = e.y1, x1 = e.x1, start = '';
      if (e.fromCouple) { start = 'M' + x1 + ' ' + y1 + 'V' + (y1 + H / 2 + 12); y1 = y1 + H / 2 + 12; }
      else start = 'M' + x1 + ' ' + y1;
      var ym = (y1 + e.y2) / 2;
      paths += '<path class="' + cls + '" d="' + start + 'C' + x1 + ' ' + ym + ',' + e.x2 + ' ' + ym + ',' + e.x2 + ' ' + e.y2 + '"/>';
      hits += '<path class="e-hit" data-edge="' + esc(e.id) + '" d="' + start + 'C' + x1 + ' ' + ym + ',' + e.x2 + ' ' + ym + ',' + e.x2 + ' ' + e.y2 + '"/>';
    });
    svg.innerHTML = paths + hits;
    var html = '';
    L.nodes.forEach(function (n) {
      var p = d.people[n.id];
      var kin = S.me ? R.kinship(S.data, S.me, n.id) : '';
      var met = S.who && !store.get('hideMet', false) && n.id !== S.me && (p.met || []).map(R.norm).indexOf(R.norm(S.who)) >= 0;
      var kids = R.children(d, n.id, R.PARENT_KINDS).length;
      var cls = 'card' + (R.isLate(p) ? ' late' : '') + (R.isPlaceholder(p) ? ' ghost' : '') + (n.id === S.me ? ' me' : '') + (n.id === S.sel ? ' sel' : '');
      var sub = [R.years(p), p.place].filter(Boolean).join(' · ');
      html += '<div class="' + cls + '" data-id="' + esc(n.id) + '" role="button" tabindex="0" style="left:' + n.x + 'px;top:' + n.y + 'px" aria-label="' + esc(p.name + (kin ? ', your ' + kin.replace(/^your /, '') : '')) + '">' +
        avatar(p) + (met ? '<span class="c-met" title="You have met">✓</span>' : '') + '<span class="c-txt"><span class="c-name">' + esc(p.name) + '</span>' +
        (sub ? '<span class="c-sub" style="display:block">' + esc(sub) + '</span>' : '') +
        (kin && kin !== 'you' ? '<span class="c-kin">' + esc(kin.replace(/^your /, '')) + '</span>' : kin === 'you' ? '<span class="c-kin">you</span>' : '') + '</span>' +
        (p.otherParentNote && R.parents(d, n.id).length === 1 ? '<span class="c-badge" title="Other birth parent">' + esc(otherParentLabel(p)) + '</span>' : '') +
        (kids ? '<button class="fold" data-fold="' + esc(n.id) + '" aria-label="' + (S.collapsed[n.id] ? 'Show' : 'Hide') + ' ' + kids + ' children">' + (S.collapsed[n.id] ? '+' + kids : '–') + '</button>' : '') +
        '</div>';
    });
    $('#cards').innerHTML = html;
    if (!S.fitted && S.view === 'tree') { S.fitted = true; requestAnimationFrame(startView); }
    else applyCam();
  }
  function otherParentLabel(p) {
    var parent = S.data.people[R.parents(S.data, p.id)[0]];
    var w = parent && parent.gender === 'F' ? 'Father: ' : parent && parent.gender === 'M' ? 'Mother: ' : 'Other parent: ';
    return w + p.otherParentNote.replace(/\s*\(not in the tree\)\s*$/i, '');
  }
  function applyCam() {
    $('#stage').style.transform = 'translate(' + S.cam.x + 'px,' + S.cam.y + 'px) scale(' + S.cam.k + ')';
    var gl = $('#genlabels'); if (!gl) return;
    gl.classList.toggle('faint', S.cam.k < (phone() ? 0.62 : 0.45));
    gl.innerHTML = (S.genLabels || []).map(function (g) { return '<span class="' + (g.mine ? 'mine' : '') + '" style="top:' + Math.round(S.cam.y + (g.y - 24) * S.cam.k) + 'px">' + esc(g.label) + '</span>'; }).join('');
  }
  function canvasRect() { return $('#canvas').getBoundingClientRect(); }
  function fit() {
    if (!S.L) return;
    var r = canvasRect(), pad = 60;
    var k = Math.min((r.width - pad * 2) / Math.max(S.L.width, 1), (r.height - pad * 2 - 60) / Math.max(S.L.height, 1));
    k = Math.max(0.25, Math.min(1.05, k));
    S.cam = { k: k, x: (r.width - S.L.width * k) / 2, y: Math.max(pad + 40, (r.height - S.L.height * k) / 2) };
    animateCam();
  }
  function focusOn(id, animate, k) {
    if (!S.L) return;
    if (S.L.hidden[id]) { expandTo(id); }
    var n = S.L.nodes.filter(function (x) { return x.id === id; })[0];
    if (!n) return;
    var r = canvasRect(); k = k || Math.max(S.cam.k, 0.9);
    S.cam = { k: k, x: r.width / 2 - (n.x + S.L.W / 2) * k, y: r.height / 2 - (n.y + S.L.H / 2) * k };
    if (animate === false) applyCam(); else animateCam();
  }
  function expandTo(id) {
    var changed = false;
    Object.keys(S.collapsed).forEach(function (c) { if (S.collapsed[c]) { delete S.collapsed[c]; changed = true; } });
    if (changed) { store.set('collapsed', S.collapsed); renderTree(); }
  }
  function animateCam() {
    var st = $('#stage'); st.style.transition = 'transform .45s cubic-bezier(.2,.8,.2,1)'; applyCam();
    setTimeout(function () { st.style.transition = ''; }, 480);
  }
  function zoomAt(f, cx, cy) {
    var r = canvasRect(); if (cx === undefined) { cx = r.width / 2; cy = r.height / 2; }
    var k = Math.max(0.2, Math.min(2.2, S.cam.k * f)); f = k / S.cam.k;
    S.cam.x = cx - (cx - S.cam.x) * f; S.cam.y = cy - (cy - S.cam.y) * f; S.cam.k = k; applyCam();
  }
  function wireCanvas() {
    var cv = $('#canvas'), pts = {}, last = null, moved = 0, pinch = null;
    cv.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button > 0) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      moved = 0; last = { x: e.clientX, y: e.clientY };
      var ks = Object.keys(pts);
      if (ks.length === 2) { var a = pts[ks[0]], b = pts[ks[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: S.cam.k }; }
    });
    window.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ks = Object.keys(pts);
      if (ks.length >= 2 && pinch) {
        var a = pts[ks[0]], b = pts[ks[1]], r = canvasRect();
        var dist = Math.hypot(a.x - b.x, a.y - b.y);
        zoomAt((pinch.k * dist / pinch.d) / S.cam.k, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        moved = 99; return;
      }
      var dx = e.clientX - last.x, dy = e.clientY - last.y;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { cv.classList.add('dragging'); S.cam.x += dx; S.cam.y += dy; applyCam(); }
      last = { x: e.clientX, y: e.clientY };
    });
    function up(e) {
      delete pts[e.pointerId];
      if (Object.keys(pts).length < 2) pinch = null;
      if (!Object.keys(pts).length) { cv.classList.remove('dragging'); S.dragged = moved > 6; setTimeout(function () { S.dragged = false; }, 30); }
      last = Object.keys(pts).length ? pts[Object.keys(pts)[0]] : null;
    }
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = canvasRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      else { S.cam.x -= e.deltaX; S.cam.y -= e.deltaY; applyCam(); }
    }, { passive: false });
    cv.addEventListener('click', function (e) {
      if (S.dragged) return;
      var he = e.target.closest('[data-edge]');
      if (he) { var rc = $('#v-tree').getBoundingClientRect(); var say = edgeSay(he.dataset.edge); if (say) showBubble(say, e.clientX - rc.left, e.clientY - rc.top); return; }
      var f = e.target.closest('[data-fold]');
      if (f) { var id = f.dataset.fold; S.collapsed[id] = !S.collapsed[id]; if (!S.collapsed[id]) delete S.collapsed[id]; store.set('collapsed', S.collapsed); renderTree(); return; }
      var c = e.target.closest('.card');
      if (c) openPerson(c.dataset.id);
      else if ($('#drawer').classList.contains('on')) closeDrawer();
    });
    cv.addEventListener('keydown', function (e) {
      var c = e.target.closest && e.target.closest('.card');
      if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPerson(c.dataset.id); }
    });
    window.addEventListener('resize', function () { if (S.view === 'tree') applyCam(); });
  }

  // ---------- global clicks ----------
  function wireGlobal() {
    // swipe the person's page away: down on a phone, right on a computer
    (function () {
      var dr = $('#drawer'), sx = 0, sy = 0, st0 = 0, live = false;
      dr.addEventListener('touchstart', function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; var sc = $('.d-scroll', dr); st0 = sc ? sc.scrollTop : 0; live = true; }, { passive: true });
      dr.addEventListener('touchmove', function (e) {
        if (!live) return; var t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
        if (phone() && dy > 0 && st0 <= 0 && Math.abs(dy) > Math.abs(dx)) dr.style.transform = 'translateY(' + dy + 'px)';
        else if (!phone() && dx > 0 && Math.abs(dx) > Math.abs(dy)) dr.style.transform = 'translateX(' + dx + 'px)';
      }, { passive: true });
      dr.addEventListener('touchend', function (e) {
        if (!live) return; live = false; var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
        dr.style.transform = '';
        if ((phone() && dy > 110 && st0 <= 0 && Math.abs(dy) > Math.abs(dx)) || (dx > 110 && Math.abs(dx) > Math.abs(dy) * 1.5)) closeDrawer();
      });
    })();
    // the bar of tabs slips away while you scroll down a list, and comes back when you scroll up
    (function () {
      var lastY = {};
      document.addEventListener('scroll', function (e) {
        var el = e.target; if (!el || !el.classList || !el.classList.contains('scroll') || $('#drawer').classList.contains('on')) return;
        var y = el.scrollTop, prev = lastY[el.id || 'd'] || 0; lastY[el.id || 'd'] = y;
        if (y > prev + 6 && y > 80) document.body.classList.add('navhide'); else if (y < prev - 6 || y < 40) document.body.classList.remove('navhide');
      }, true);
    })();
    document.addEventListener('click', function (e) {
      // a tap outside the person's page (and not on something else to open) closes it
      if ($('#drawer').classList.contains('on') && document.contains(e.target) && !e.target.closest('#drawer, #modal, #canvas, [data-act], [data-walk], [data-tab], [data-addrel], .prow, .card, .gap, input, textarea, select, label, a')) closeDrawer();
      var t = e.target.closest('[data-tab]');
      if (t) { closeDrawer(); setView(t.dataset.tab === 'tree' && store.get('closeup', false) ? 'walk' : t.dataset.tab); return; }
      var wk = e.target.closest('[data-walk]');
      if (wk) { if (S.view !== 'walk') { S.walk = wk.dataset.walk; store.set('closeup', true); closeDrawer(); setView('walk'); } else walkTo(wk.dataset.walk); return; }
      var ar = e.target.closest('[data-addrel][data-id]');
      if (ar && !e.target.closest('#drawer')) { openBuilder({ b: { id: ar.dataset.id }, word: ar.dataset.addrel }); return; }
      var md = e.target.closest('[data-media]');
      if (md) { playMedia(md); return; }
      var a = e.target.closest('[data-act]');
      if (!a) return;
      var act = a.dataset.act;
      if (act === 'home') { e.preventDefault(); setView('tree'); fit(); }
      else if (act === 'add') openBuilder({});
      else if (act === 'zin') zoomAt(1.25);
      else if (act === 'immerse') immerse(true);
      else if (act === 'unimmerse') immerse(false);
      else if (act === 'wander') wander(!S.wandering);
      else if (act === 'theme') setTheme(a.dataset.v);
      else if (act === 'hidemet') { store.set('hideMet', !store.get('hideMet', false)); renderAll(); }
      else if (act === 'metmode') { S.metMode = !S.metMode; S.metPick = {}; renderPeople(); }
      else if (act === 'metsave') saveMet();
      else if (act === 'renamefam') renameFamily();
      else if (act === 'setcode') setCode();
      else if (act === 'history') showHistory();
      else if (act === 'sharenews') shareNews();
      else if (act === 'newsaskx') { store.set('newsAsk:' + monthName(1), true); todayBanner(); }
      else if (act === 'previewnews') previewNews();
      else if (act === 'zout') zoomAt(0.8);
      else if (act === 'fit') fit();
      else if (act === 'findme') { if (S.me) { setView('tree'); focusOn(S.me, true); } else whoAreYou(); }
      else if (act === 'startme') startWithMe();
      else if (act === 'walkview') { store.set('closeup', true); setView('walk'); }
      else if (act === 'mapview') { store.set('closeup', false); setView('tree'); if (S.walk) setTimeout(function () { focusOn(S.walk, true); }, 60); }
      else if (act === 'grow') { store.set('did:grow', true); growFlow(S.me); }
      else if (act === 'views') pickView(a.dataset.vid);
      else if (act === 'tour') tutorial();
      else if (act === 'newtree') newTree();
      else if (act === 'moveapp') moveToApp();
      else if (act === 'join') joinTree();
      else if (act === 'demo') { try { sessionStorage.setItem('roots:demo', '1'); } catch (e) {} var ld = $('#landing'); if (ld) { ld.remove(); if (S.data) { renderAll(); intro(); } } }
      else if (act === 'invite') invite();
      else if (act === 'viewall') { S.vw = { kind: 'all' }; S.fitted = false; renderTree(); requestAnimationFrame(startView); }
      else if (act === 'invite') invite();
      else if (act === 'todayx') { store.set('todaySeen', new Date().toDateString()); todayBanner(); }
      else if (act === 'stepstoggle') { store.set('stepsOpen', !store.get('stepsOpen', false)); firstSteps(); }
      else if (act === 'stepsx') { store.set('stepsDone', true); firstSteps(); }
      else if (act === 'step') { var sv = a.dataset.v; if (sv === 'findme') whoAreYou(); else if (sv === 'grow') { store.set('did:grow', true); growFlow(S.me); } else if (sv === 'memory') { if (S.me) openPerson(S.me); toast('Pick anyone and share what you remember about them.'); } else invite(); }
      else if (act === 'open') { openPerson(a.dataset.id); }
      else if (act === 'show') { store.set('closeup', false); setView('tree'); closeDrawer(); setTimeout(function () { focusOn(a.dataset.id, true); }, 60); }
    });
    $('#scrim').addEventListener('click', function () { closeModal(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if ($('#modal').classList.contains('on')) closeModal(); else if ($('#drawer').classList.contains('on')) closeDrawer(); else if (document.body.classList.contains('immersive')) immerse(false); return; }
      // arrow keys move the map, + and - zoom, 0 fits everyone
      var tg = e.target, typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
      if (typing || S.view !== 'tree' || $('#modal').classList.contains('on') || e.metaKey || e.ctrlKey || e.altKey) return;
      var step = e.shiftKey ? 240 : 90, mv = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (mv) { e.preventDefault(); S.cam.x += mv[0]; S.cam.y += mv[1]; animateCam(); return; }
      if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomAt(1.2); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomAt(1 / 1.2); }
      else if (e.key === '0') { e.preventDefault(); fit(); }
    });
  }

  // ---------- person picker ----------
  // A search box that suggests people already in the tree and can offer to add a new name.
  function picker(host, opt) {
    var state = { value: null };
    var api = {
      clear: function () { state.value = null; draw(); },
      set: function (v) { state.value = v; draw(); },
      get: function () { return state.value; }
    };
    function draw() {
      var v = state.value;
      if (v && v.id && S.data.people[v.id]) {
        var p = S.data.people[v.id];
        host.innerHTML = '<div class="chosen">' + avatar(p) + '<span class="ch-name">' + esc(p.name) + '<br><span class="ch-sub">' + esc(describe(v.id)) + '</span></span><button type="button" class="x" aria-label="Choose someone else">' + ICON.x.replace('<svg', '<svg width="16" height="16"') + '</button></div>';
      } else if (v && v.name) {
        host.innerHTML = '<div class="chosen">' + avatar({ id: 'new', name: v.name }) + '<span class="ch-name">' + esc(v.name) + '<br><span class="ch-sub">New to the tree</span></span><button type="button" class="x" aria-label="Choose someone else">' + ICON.x.replace('<svg', '<svg width="16" height="16"') + '</button></div>';
      } else {
        host.innerHTML = '<input class="input" type="search" autocomplete="off" placeholder="' + esc(opt.placeholder || 'Type a name') + '" aria-label="' + esc(opt.placeholder || 'Type a name') + '"><div class="sugg" hidden></div>';
        wireInput();
      }
      var x = $('.x', host);
      if (x) x.onclick = function () { state.value = null; draw(); var i = $('input', host); if (i) i.focus(); if (opt.onChange) opt.onChange.call(api, null); };
    }
    function wireInput() {
      var input = $('input', host), box = $('.sugg', host), hl = -1, items = [];
      function show() {
        var q = input.value.trim();
        var ids = q ? R.search(S.data, q, 7) : (opt.suggest ? opt.suggest() : []);
        items = ids.map(function (id) { return { id: id }; });
        if (opt.allowNew !== false && q) items.push({ name: q, isNew: true });
        if (!items.length) { box.hidden = true; return; }
        box.innerHTML = items.map(function (it, i) {
          if (it.isNew) return '<button type="button" class="new' + (i === hl ? ' hl' : '') + '" data-i="' + i + '">' + ICON.plus.replace('<svg', '<svg width="20" height="20"') + 'Add “' + esc(it.name) + '” as someone new</button>';
          var p = S.data.people[it.id];
          return '<button type="button" data-i="' + i + '"' + (i === hl ? ' class="hl"' : '') + '>' + avatar(p) + '<span><span class="s-name">' + esc(p.name) + '</span><br><span class="s-sub">' + esc(describe(it.id)) + '</span></span></button>';
        }).join('');
        box.hidden = false;
      }
      function choose(i) {
        var it = items[i]; if (!it) return;
        state.value = it.isNew ? { name: it.name } : { id: it.id };
        box.hidden = true;
        if (opt.onPick && !it.isNew) { opt.onPick.call(api, it.id); if (!state.value) return; }
        draw();
        if (opt.onChange) opt.onChange.call(api, state.value);
      }
      input.addEventListener('input', function () { hl = -1; show(); });
      input.addEventListener('focus', show);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { hl = Math.min(items.length - 1, hl + 1); show(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { hl = Math.max(0, hl - 1); show(); e.preventDefault(); }
        else if (e.key === 'Enter') { e.preventDefault(); choose(hl >= 0 ? hl : 0); }
        else if (e.key === 'Escape') { box.hidden = true; }
      });
      box.addEventListener('pointerdown', function (e) { e.preventDefault(); });
      box.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) choose(+b.dataset.i); });
      input.addEventListener('blur', function () { setTimeout(function () { box.hidden = true; }, 150); });
    }
    draw();
    return api;
  }
  function describe(id) {
    var p = S.data.people[id]; if (!p) return '';
    var kin = S.me ? R.kinship(S.data, S.me, id) : '';
    var bits = [];
    if (kin) bits.push(kin === 'you' ? 'you' : 'your ' + kin.replace(/^your /, ''));
    if (R.years(p)) bits.push(R.years(p));
    if (!kin) {
      var ps = R.parents(S.data, id).map(function (x) { return S.data.people[x].name.split(' ')[0]; });
      if (ps.length) bits.push('child of ' + ps.join(' & '));
    }
    return bits.join(' · ') || (p.place || '');
  }

  // ---------- modal ----------
  // every layer (a window or a person's page) adds a step to the browser's history,
  // so the phone's back button closes it instead of leaving Roots
  S.layers = 0; S.skipPop = 0;
  function pushLayer() { try { history.pushState({ roots: ++S.layers }, ''); } catch (e) { /* fine */ } }
  function dropLayer() {
    // closed by a button: take our step back out of the history, unless something new opened straight away
    setTimeout(function () {
      if (S.layers > 0 && !$('#modal').classList.contains('on') && !$('#drawer').classList.contains('on')) { S.layers--; S.skipPop++; history.back(); }
    }, 30);
  }
  window.addEventListener('popstate', function () {
    if (S.skipPop > 0) { S.skipPop--; return; }
    if (S.layers > 0) S.layers--;
    if ($('#modal').classList.contains('on')) { closeModal(true); if ($('#drawer').classList.contains('on')) pushLayer(); }
    else if ($('#drawer').classList.contains('on')) closeDrawer(true);
    else if (S.view !== 'tree') setView('tree');
  });
  function openModal(html, onReady) {
    var m = $('#modal'), was = m.classList.contains('on'); m.innerHTML = html; m.classList.add('on'); $('#scrim').classList.add('on');
    if (!was && S.layers === 0) pushLayer();
    var x = $('[data-close]', m); if (x) x.onclick = closeModal;
    $$('[data-cancel]', m).forEach(function (b) { b.onclick = closeModal; });
    if (onReady) onReady(m);
    var f = $('input:not([type=hidden]),textarea', m); if (f && window.innerWidth > 820) setTimeout(function () { f.focus(); }, 60);
  }
  function closeModal(fromBack) {
    if (!$('#modal').classList.contains('on')) return;
    $('#modal').classList.remove('on'); $('#scrim').classList.remove('on');
    if (S.modalClose) { var f = S.modalClose; S.modalClose = null; f(); }
    if (fromBack !== true && !$('#drawer').classList.contains('on')) dropLayer();
  }
  function head(title) { return '<div class="m-head"><h2>' + title + '</h2><button class="icon-btn" data-close aria-label="Close">' + ICON.x + '</button></div>'; }
  function confirmBox(title, body, yes, danger) {
    return new Promise(function (resolve) {
      var done = false;
      S.modalClose = function () { if (!done) resolve(false); };
      openModal(head(esc(title)) + '<div class="m-body"><p style="margin:0;line-height:1.55">' + body + '</p></div><div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn ' + (danger ? 'btn-primary' : 'btn-green') + '" id="yes">' + esc(yes) + '</button></div>', function (m) {
        $('#yes', m).onclick = function () { done = true; closeModal(); resolve(true); };
      });
    });
  }
  function askName() {
    return new Promise(function (resolve, reject) {
      var ok = false;
      S.modalClose = function () { if (!ok) reject(new Error('cancel')); };
      openModal(head('What should we call you?') + '<div class="m-body"><p style="margin:0 0 14px;color:var(--muted);line-height:1.5">Your name goes next to what you add, so the family knows who remembered it.</p><label class="field"><span>Your name</span><input class="input" id="nm" maxlength="60" placeholder="For example, Aunty Grace"></label></div><div class="m-foot"><button class="btn btn-green" id="nmok">Continue</button></div>', function (m) {
        function go() { var v = $('#nm', m).value.trim(); if (!v) { $('#nm', m).focus(); return; } S.who = v; store.set('who', v); ok = true; closeModal(); resolve(v); }
        $('#nmok', m).onclick = go; $('#nm', m).onkeydown = function (e) { if (e.key === 'Enter') go(); };
      });
    }).catch(function () { return Promise.reject(new Error('Saving needs your name.')); });
  }

  // ---------- the relationship builder ----------
  var WORD_GROUPS = [
    ['Parent', ['mother', 'father', 'parent']], ['Child', ['daughter', 'son', 'child']], ['Partner', ['wife', 'husband', 'partner']],
    ['Sibling', ['sister', 'brother', 'sibling']], ['Grandparent', ['grandmother', 'grandfather']], ['Grandchild', ['granddaughter', 'grandson']],
    ['Aunt or uncle', ['aunt', 'uncle']], ['Niece or nephew', ['niece', 'nephew']]
  ];
  function openBuilder(pre) {
    var B = { a: pre.a || null, word: pre.word || null, b: pre.b || (S.me ? { id: S.me } : null), kind: null, via: null, born: '', living: null, otherParent: '', gender: '' };
    if (pre.b === null) B.b = null;
    var pa, pb;
    openModal(head('Add someone you remember') + '<div class="m-body"><div class="say" id="say"></div>' +
      '<div class="step-t">Who do you remember?</div><div class="picker" id="pa"></div><div id="aMore"></div><div id="dupHint"></div>' +
      '<div class="step-t">How are they related?</div><div id="words"></div>' +
      '<div class="step-t" id="ofT">…to whom?</div><div class="picker" id="pb"></div><div id="meChip"></div>' +
      '<div id="extra"></div><div id="berr"></div></div>' +
      '<div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-primary" id="bsave">Add to the tree</button></div>', function (m) {
      pa = picker($('#pa', m), { placeholder: 'Type their name', onChange: function (v) { B.a = v; draw(); } });
      pb = picker($('#pb', m), { placeholder: 'Type a name', onChange: function (v) { B.b = v; draw(); } });
      if (B.a) pa.set(B.a); if (B.b) pb.set(B.b);
      $('#words', m).innerHTML = '<div class="chips">' + WORD_GROUPS.map(function (g) { return g[1].map(function (w) { return '<button type="button" class="chip" data-w="' + w + '" aria-pressed="false">' + cap(w) + '</button>'; }).join(''); }).join('') + '</div>';
      $('#words', m).onclick = function (e) { var b = e.target.closest('[data-w]'); if (!b) return; B.word = b.dataset.w; B.kind = null; B.via = null; draw(); };
      $('#bsave', m).onclick = save;
      draw();
    });
    function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
    function nm(ref) { return ref ? (ref.id ? S.data.people[ref.id].name : ref.name) : ''; }
    function draw() {
      var m = $('#modal');
      $$('[data-w]', m).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.w === B.word ? 'true' : 'false'); });
      var wrd = B.word ? R.WORDS[B.word] : null;
      var verb = B.word ? (wrd.rel === 'partner' && B.kind === 'divorced' ? 'was the ' + B.word + ' of' : wrd.rel === 'partner' && B.kind === 'coparent' ? 'had a child with' : wrd.rel === 'partner' && B.kind === 'separated' ? 'is separated from' : 'is the ' + B.word + ' of') : 'is the ____ of';
      if (B.kind === 'raised' && wrd && wrd.rel === 'parent') verb = 'raised';
      if (B.kind === 'raised' && wrd && wrd.rel === 'child') verb = 'was raised by';
      $('#say', m).innerHTML = (B.a ? '<b>' + esc(nm(B.a)) + '</b>' : '<span class="blank">Someone</span>') + ' ' + esc(verb).replace('____', '<span class="blank">____</span>') + ' ' + (B.b ? '<b>' + esc(nm(B.b)) + '</b>' : '<span class="blank">someone</span>') + '.';
      // extra details for someone new
      var aMore = $('#aMore', m);
      if (B.a && !B.a.id) {
        if (!aMore.dataset.on) {
          aMore.dataset.on = '1';
          aMore.innerHTML = '<div class="field" style="margin-top:12px"><span class="lbl">They are</span><div class="seg" id="aGen">' + genderChips('') + '</div></div><div class="row2"><label class="field"><span>Born (a year is fine)</span><input class="input" id="aBorn" inputmode="numeric" maxlength="20" placeholder="e.g. 1952"></label>' +
            '<div class="field"><span class="lbl">Are they still with us?</span><div class="seg" id="aLive"><button type="button" class="chip" data-l="yes" aria-pressed="false">Living</button><button type="button" class="chip" data-l="no" aria-pressed="false">Passed on</button><button type="button" class="chip" data-l="" aria-pressed="true">Not sure</button></div></div></div>';
          $('#aBorn', m).oninput = function () { B.born = this.value; };
          wireGender($('#aGen', m), function (g2) { B.gender = g2; });
          $('#aLive', m).onclick = function (e) { var b = e.target.closest('[data-l]'); if (!b) return; B.living = b.dataset.l === 'yes' ? true : b.dataset.l === 'no' ? false : null; $$('[data-l]', m).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); };
        }
        var dup = R.search(S.data, B.a.name, 3).filter(function (id) { return R.norm(S.data.people[id].name) === R.norm(B.a.name); });
        $('#dupHint', m).innerHTML = dup.length ? '<div class="banner" style="margin:12px 0 0">There is already a ' + esc(S.data.people[dup[0]].name) + ' in the tree. <button class="btn btn-soft btn-sm" id="useDup" type="button">Use them</button></div>' : '';
        var ud = $('#useDup', m); if (ud) ud.onclick = function () { B.a = { id: dup[0] }; pa.set(B.a); aMore.innerHTML = ''; delete aMore.dataset.on; draw(); };
      } else { aMore.innerHTML = ''; delete aMore.dataset.on; $('#dupHint', m).innerHTML = ''; }
      // me shortcut
      $('#meChip', m).innerHTML = S.me && !(B.b && B.b.id === S.me) && !(B.a && B.a.id === S.me) ? '<button type="button" class="chip" id="useMe" style="margin-top:10px">Me (' + esc(S.data.people[S.me].name) + ')</button>' : '';
      var um = $('#useMe', m); if (um) um.onclick = function () { B.b = { id: S.me }; pb.set(B.b); draw(); };
      // extra questions
      var ex = '', rel = wrd && wrd.rel;
      if (rel === 'parent' || rel === 'child' || rel === 'grandparent' || rel === 'grandchild') {
        ex += '<div class="step-t">How?</div><div class="seg" data-q="kind">' + opt('birth', 'By birth') + opt('adopted', 'Adopted') + opt('raised', rel === 'child' || rel === 'grandchild' ? 'They raised them' : 'Raised them (guardian or foster)') + '</div>';
        if (rel === 'grandparent' || rel === 'grandchild') ex = ex.replace(opt('raised', 'They raised them'), '').replace(opt('raised', 'Raised them (guardian or foster)'), '');
      }
      if (rel === 'partner') ex += '<div class="step-t">What were they to each other?</div><div class="seg wrap" data-q="kind">' + R.PARTNER_KINDS.map(function (k) { return opt(k, R.PARTNER_LABEL[k]); }).join('') + '</div>';
      var nv = B.word && B.a && B.b ? R.needsVia(S.data, { word: B.word, a: B.a, b: B.b }) : null;
      if (nv && nv.options.length > 1) {
        if (!B.via || !nv.options.some(function (o) { return o.value === B.via; })) B.via = nv.options[0].value;
        ex += '<div class="step-t">' + esc(nv.question) + '</div><div class="seg" data-q="via">' + nv.options.map(function (o) { return '<button type="button" class="chip" data-v="' + esc(o.value) + '" aria-pressed="' + (B.via === o.value) + '">' + esc(o.label) + '</button>'; }).join('') + '</div>';
      } else if (nv) B.via = nv.options[0] ? nv.options[0].value : null;
      if ((rel === 'parent' || rel === 'child') && (B.kind || 'birth') === 'birth') {
        var childRef = rel === 'parent' ? B.b : B.a;
        var childHasOne = childRef && childRef.id ? R.parents(S.data, childRef.id).length === 0 : true;
        if (childHasOne) ex += '<label class="field" style="margin-top:16px"><span>Is the other birth parent outside the family tree? (optional)</span><input class="input" id="otherP" maxlength="120" placeholder="For example, a father from an earlier marriage" value="' + esc(B.otherParent) + '"></label>';
      }
      var exEl = $('#extra', m), focusId = document.activeElement && document.activeElement.id;
      exEl.innerHTML = ex;
      $$('[data-q=kind] .chip', exEl).forEach(function (b) { b.onclick = function () { B.kind = b.dataset.v; draw(); }; });
      $$('[data-q=via] .chip', exEl).forEach(function (b) { b.onclick = function () { B.via = b.dataset.v; draw(); }; });
      var op = $('#otherP', exEl); if (op) { op.oninput = function () { B.otherParent = this.value; }; if (focusId === 'otherP') { op.focus(); op.setSelectionRange(op.value.length, op.value.length); } }
      function opt(v, label) { var on = (B.kind || (rel === 'partner' ? 'married' : 'birth')) === v; return '<button type="button" class="chip" data-v="' + v + '" aria-pressed="' + on + '">' + label + '</button>'; }
      $('#berr', m).innerHTML = '';
    }
    function save() {
      var m = $('#modal'), err = $('#berr', m);
      if (!B.a) { err.innerHTML = '<div class="err">Type the name of the person you remember.</div>'; return; }
      if (!B.word) { err.innerHTML = '<div class="err">Choose how they are related.</div>'; return; }
      if (!B.b) { err.innerHTML = '<div class="err">Choose who they are related to.</div>'; return; }
      var a = B.a.id ? { id: B.a.id } : { name: B.a.name, born: B.born, living: B.living, gender: B.gender || (R.WORDS[B.word].gender) || 'U' };
      var rel = R.WORDS[B.word].rel;
      var b = B.b.id ? { id: B.b.id } : { name: B.b.name };
      var note = (B.otherParent || '').trim();
      if (note) { if (rel === 'parent') { if (!b.id) b.otherParentNote = note; } else if (rel === 'child' && !a.id) a.otherParentNote = note; }
      var ops;
      try { ops = R.resolve(S.data, { a: a, word: B.word, b: b, kind: B.kind, via: B.via }); }
      catch (e) { err.innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; return; }
      if (note) {
        var childId = rel === 'parent' ? b.id : rel === 'child' ? a.id : null;
        if (childId) ops.push({ op: 'updatePerson', id: childId, fields: { otherParentNote: note } });
      }
      try { R.applyOps(S.data, ops, S.who || 'x'); } catch (e2) { err.innerHTML = '<div class="err">' + esc(errText(e2)) + '</div>'; return; }
      var newA = ops.filter(function (o) { return o.op === 'addPerson'; })[0];
      var focusId = B.a.id || (newA && newA.person.id);
      closeModal();
      commit(ops, 'Added. Thank you for remembering.').then(function (ok) {
        if (ok && focusId && S.data.people[focusId]) { if (S.view !== 'tree') setView('tree'); setTimeout(function () { focusOn(focusId, true); flash(focusId); }, 80); }
      });
    }
  }
  function flash(id) {
    var c = $('.card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (!c) return;
    c.classList.add('sel'); setTimeout(function () { if (S.sel !== id) c.classList.remove('sel'); }, 1800);
  }

  // ---------- person drawer ----------
  var PROMPTS = [
    'What did they do for a living?', 'Where did they grow up?', 'What is something they always used to say?', 'What food do you remember them making or loving?',
    'What made them laugh?', 'Describe their home or compound.', 'What songs or hymns did they love?', 'What lesson did they teach the family?',
    'Who were their closest friends?', 'What did they do on Sundays or holidays?', 'How did they meet their partner?', 'What is a story the family still tells about them?',
    'What were they known for in their town?', 'What did they wear on special days?'
  ];
  function openPerson(id) {
    if (!S.data.people[id]) return;
    S.sel = id; S.editing = false;
    renderPerson(id);
    if (!$('#drawer').classList.contains('on') && S.layers === 0) pushLayer();
    $('#drawer').classList.add('on'); document.body.classList.add('drawer-on');
    $$('.card.sel').forEach(function (c) { if (c.dataset.id !== id) c.classList.remove('sel'); });
    var c = $('.card[data-id="' + id + '"]'); if (c) c.classList.add('sel');
  }
  function closeDrawer(fromBack) {
    var was = $('#drawer').classList.contains('on');
    $('#drawer').classList.remove('on'); document.body.classList.remove('drawer-on', 'navhide'); S.sel = null; S.editing = false;
    $$('.card.sel').forEach(function (c) { c.classList.remove('sel'); });
    if (was && fromBack !== true) dropLayer();
  }
  function relRow(id, sub, linkId, extra) {
    var p = S.data.people[id];
    return '<div class="rel">' + avatar(p) + '<button class="r-main" data-act="open" data-id="' + esc(id) + '"><span class="r-name">' + esc(p.name) + '</span><br><span class="r-sub">' + esc(sub) + '</span></button>' + (extra || '') +
      (linkId ? '<button class="r-x" data-unlink="' + esc(linkId) + '" aria-label="Remove this link">' + ICON.x.replace('<svg', '<svg width="16" height="16"') + '</button>' : '') + '</div>';
  }
  function renderPerson(id) {
    var d = S.data, p = d.people[id], dr = $('#drawer');
    if (S.editing) return renderEdit(id);
    var late = R.isLate(p), kin = S.me ? R.kinship(d, S.me, id) : '';
    var by = R.yearOf(p.born), dy = R.yearOf(p.died);
    var age = by ? (dy ? dy - by : (!late ? new Date().getFullYear() - by : null)) : null;
    var cell = function (k, v) { return '<div class="cell"><div class="k">' + k + '</div><div class="v' + (v ? '' : ' none') + '">' + (v ? esc(v) : 'Not known yet') + '</div></div>'; };
    var pl = R.parentLinks(d, id), ch = R.childLinks(d, id), pt = R.partnerLinks(d, id), sib = R.siblings(d, id);
    var kindTxt = { birth: 'by birth', adopted: 'adopted', raised: 'raised them' };
    var fam = '';
    var bp = R.birthPlace(d, id);
    if (bp && !(p.private && S.me !== id)) fam += '<p class="border">' + esc(cap(bp.word)) + ' of ' + (['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][bp.of] || bp.of) + ' children of ' + bp.parents.map(function (x) { return esc(d.people[x].name.split(' ')[0]); }).join(' and ') + '</p>';
    if (pl.length) fam += '<div class="fam-g"><span class="lbl">Parents</span>' + pl.map(function (l) { return relRow(l.from, R.word('parent', d.people[l.from].gender) + ' · ' + (l.kind === 'raised' ? 'raised ' + (p.gender === 'M' ? 'him' : p.gender === 'F' ? 'her' : 'them') : kindTxt[l.kind]), l.id); }).join('') + '</div>';
    if (p.otherParentNote) fam += '<div class="fam-g"><span class="lbl">Other birth parent</span><div class="rel"><span class="av c2" aria-hidden="true">?</span><span class="r-main"><span class="r-name">' + esc(p.otherParentNote) + '</span><br><span class="r-sub">not in the tree</span></span></div></div>';
    // each couple, with their children under them in birth order
    var shown = {};
    var kidRow = function (l, n) { shown[l.to] = 1; return relRow(l.to, (n ? n + '. ' : '') + R.word('child', d.people[l.to].gender) + (l.kind !== 'birth' ? ' · ' + (l.kind === 'raised' ? 'raised by ' + (p.gender === 'M' ? 'him' : p.gender === 'F' ? 'her' : 'them') : 'adopted') : '') + (R.years(d.people[l.to]) ? ' · ' + R.years(d.people[l.to]) : ''), l.id); };
    var byChild = {}; ch.forEach(function (l) { byChild[l.to] = l; });
    pt = pt.slice().sort(function (a, b) { return (a.year || 9999) - (b.year || 9999); });
    var nth = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
    pt.forEach(function (l, pi) {
      var o = R.other(l, id), op2 = d.people[o];
      var widowed = (l.kind === 'married' || l.kind === 'partner') && R.isLate(op2) && !R.isLate(p);
      var lab = (pt.length > 1 ? nth[pi] + ' · ' : '') + (widowed ? (l.kind === 'married' ? 'Married until ' + (op2.gender === 'F' ? 'her' : op2.gender === 'M' ? 'his' : 'their') + ' death' : 'Together until ' + (op2.gender === 'F' ? 'her' : op2.gender === 'M' ? 'his' : 'their') + ' death') + (R.yearOf(op2.died) ? ' in ' + R.yearOf(op2.died) : '') : (R.PARTNER_LABEL[l.kind] || 'Partner')) + (l.year ? (widowed ? ' · from ' : ' · since ') + l.year : '');
      var theirs = R.inBirthOrder(d, ch.map(function (x) { return x.to; }).filter(function (c) { return R.parents(d, c, R.PARENT_KINDS).indexOf(o) >= 0; }));
      fam += '<div class="fam-g couple"><span class="lbl">' + esc(lab) + '</span>' +
        relRow(o, R.word('partner', d.people[o].gender), l.id, '<button class="kindbtn" data-kind="' + esc(l.id) + '">Change</button>') +
        (theirs.length ? '<div class="kids">' + theirs.map(function (c, i) { return kidRow(byChild[c], theirs.length > 1 ? i + 1 : 0); }).join('') + '</div>' : '') +
        '<button class="btn btn-soft btn-sm addkids" data-kids="' + esc(o) + '">' + ICON.plus.replace('<svg', '<svg width="14" height="14"') + ' Add children of ' + esc(d.people[id].name.split(' ')[0]) + ' and ' + esc(d.people[o].name.split(' ')[0]) + '</button></div>';
    });
    var rest = R.inBirthOrder(d, ch.map(function (x) { return x.to; }).filter(function (c) { return !shown[c]; }));
    if (rest.length) fam += '<div class="fam-g"><span class="lbl">' + (pt.length ? 'Other children' : 'Children') + '</span>' + rest.map(function (c, i) { return kidRow(byChild[c], rest.length > 1 ? i + 1 : 0); }).join('') + '</div>';
    if (sib.length) fam += '<div class="fam-g"><span class="lbl">Siblings</span>' + sib.map(function (s) { return relRow(s.id, (s.half ? 'half-' : '') + R.word('sibling', d.people[s.id].gender) + (s.half ? ' through ' + s.shared.map(function (x) { return d.people[x].name.split(' ')[0]; }).join(' & ') : '')); }).join('') + '</div>';
    if (!fam) fam = '<p style="color:var(--muted);margin:0 0 6px">No family linked yet.</p>';
    var mems = (p.memories || []).filter(function (mm) { return !mm.correction; }).slice().reverse();
    var hidden = p.private && S.me !== id;
    var quote = (mems.filter(function (mm) { return mm.text && mm.text.length < 160; })[0] || {}).text || (p.facts || [])[0] || '';
    var soon = R.upcoming(d, new Date(), 7).filter(function (u) { return u.id === id; })[0];
    var hasStory = p.bio || (p.facts || []).length || mems.length;
    dr.innerHTML = '<div class="d-scroll">' +
      '<div class="d-bar"><button class="d-back" data-dclose>' + ICON.back + ' Back</button>' + (hidden ? '' : '<button class="btn btn-soft btn-sm" id="dedit">' + ICON.pen + ' Edit</button>') + '</div>' +
      '<div class="d-hero' + (late ? ' late' : '') + '">' + avatar(p) +
        '<div class="d-name">' + esc(p.name) + '</div>' + (p.maidenName && !hidden ? '<div class="d-aka">née ' + esc(p.maidenName) + '</div>' : '') + (p.otherNames ? '<div class="d-aka">also known as ' + esc(p.otherNames) + '</div>' : '') +
        (kin ? '<span class="d-kin">' + esc(kin === 'you' ? 'This is you' : 'Your ' + kin.replace(/^your /, '')) + '</span>' : '') +
        (late ? '<span class="d-mem">Remembered with love</span>' : '') +
        (R.years(p) && !hidden ? '<div class="d-years">' + esc(R.years(p)) + (p.place ? ' · ' + esc(p.place) : '') + '</div>' : '') +
        (quote && !hidden ? '<blockquote class="d-quote">“' + esc(quote) + '”</blockquote>' : '') +
        (soon && !hidden ? '<div class="d-soon">' + (soon.kind === 'birthday' ? '🎂 ' : '🕯️ ') + esc(dayLine(soon)) + '</div>' : '') +
        contactHtml(p, hidden) + metHtml(p, id) + '</div>' +
      (hidden ? '<div class="d-sec"><div class="banner">' + esc(p.name.split(' ')[0]) + ' keeps their details private. You can still see where they sit in the family.</div></div>' : '') +
      (hidden ? '' : '<div class="d-sec"><div class="grid">' +
        cell('Born', p.born ? R.niceDate(p.born) : '') + cell(late ? 'Passed on' : 'Status', late ? (p.died ? R.niceDate(p.died) : 'Year not known') : p.living === true ? 'Living' : '') +
        cell('Age', age !== null && age >= 0 && age < 130 ? (late ? 'aged ' + age : String(age)) : '') + cell('Lives in', p.place) +
        cell('Born in', p.bornPlace) + cell('Work or calling', p.occupation) + cell('Gender', p.gender === 'F' ? 'Woman' : p.gender === 'M' ? 'Man' : '') +
      '</div>' + (p.hobbies ? '<div class="hobbies"><span class="lbl">Loves</span>' + p.hobbies.split(/[,;]+/).map(function (h) { return h.trim() ? '<span class="hob">' + esc(h.trim()) + '</span>' : ''; }).join('') + '</div>' : '') + bornFacts(p) + '</div>') +
      '<div class="d-sec"><h3><span class="grow">Family</span></h3>' + fam +
        '<div class="add-rel">' + ['parent', 'partner', 'child', 'sibling'].map(function (w) { return '<button class="btn btn-soft btn-sm" data-addrel="' + w + '">' + ICON.plus.replace('<svg', '<svg width="14" height="14"') + ' ' + w.charAt(0).toUpperCase() + w.slice(1) + '</button>'; }).join('') +
        '<button class="btn btn-soft btn-sm" data-kids="">' + ICON.plus.replace('<svg', '<svg width="14" height="14"') + ' Several children</button></div>' +
        '<button class="linkbtn" data-act="views" data-vid="' + esc(id) + '">See ' + esc(S.me === id ? 'your' : p.name.split(' ')[0] + '’s') + ' part of the family</button></div>' +
      (hidden ? '' : '<div class="d-sec"><h3><span class="grow">Their story</span></h3>' +
        (p.bio ? '<p class="bio">' + esc(p.bio) + '</p>' : '') +
        ((p.facts || []).length ? '<ul class="facts" style="margin-bottom:14px">' + p.facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
        mems.map(function (mm) { return '<div class="memory' + (mm.audio ? ' voice' : '') + '">' + (mm.audio ? audioHtml(mm.audio) : '') + (mm.text ? '<p>' + esc(mm.text) + '</p>' : '') + '<div class="by">' + esc(mm.by || 'Someone') + ' · ' + esc(ago(mm.at)) + '</div></div>'; }).join('') +
        (!hasStory ? '<p style="color:var(--muted);margin:0 0 12px">No stories yet. Be the first to add one.</p>' : '') +
        '<div class="catcher" id="catcher"><div class="q"><span id="cq"></span><button type="button" id="cnext">Another question</button></div>' +
        '<textarea class="input" id="ctext" rows="3" maxlength="4000" placeholder="Type what you remember. A few words is enough."></textarea>' +
        '<div class="acts"><button class="btn btn-soft btn-sm" id="cmem">Save as a memory</button><button class="btn btn-line btn-sm" id="cfact">Save as a short fact</button><button class="btn btn-line btn-sm" id="cvoice">🎙 Record your voice</button></div></div>' +
      '</div>') +
      '<div class="more"><button class="btn btn-green btn-sm" data-act="show" data-id="' + esc(id) + '">Show in the tree</button><button class="btn btn-line btn-sm" data-walk="' + esc(id) + '" data-act="walkview">Close-up</button>' +
        (S.me === id ? '<button class="btn btn-line btn-sm" id="dpriv">' + (p.private ? 'Show my details again' : 'Keep my details private') + '</button>' : '') +
        '<button class="btn btn-line btn-sm" id="dfix">Something wrong?</button>' +
        (S.me !== id ? '<button class="btn btn-line btn-sm" id="dme">This is me</button>' : '') +
        '<button class="btn btn-line btn-sm" id="dmerge">Same person as…</button><button class="btn btn-danger btn-sm" id="drem">Remove</button></div>' +
      (p.by ? '<p class="log" style="padding:0 26px">First added by ' + esc(p.by) + (p.at ? ' · ' + esc(ago(p.at)) : '') + '</p>' : '') +
      '</div>';
    var qi = hash(id + new Date().toDateString()) % PROMPTS.length;
    var dp = $('#dpriv', dr); if (dp) dp.onclick = function () {
      var on = !p.private;
      (on ? confirmBox('Keep your details private?', 'Relatives will still see your name and where you sit in the family. Your dates, places, photo and stories will be hidden from everyone using the tree.', 'Keep them private') : Promise.resolve(true)).then(function (y) {
        if (y) commit([{ op: 'updatePerson', id: id, fields: { private: on } }], on ? 'Your details are private now.' : 'Your details show again.');
      });
    };
    $('#dfix', dr).onclick = function () { pointOut(id); };
    $$('[data-kids]', dr).forEach(function (b) { b.onclick = function () { addChildren(id, b.dataset.kids || undefined); }; });
    $$('[data-kind]', dr).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); changeKind(b.dataset.kind); }; });
    var mt = $('#dmet', dr); if (mt) mt.onclick = function () { var on = (p.met || []).map(R.norm).indexOf(R.norm(S.who)) < 0; commit([{ op: 'meet', id: id, on: on }], on ? 'Ticked. You have met ' + p.name.split(' ')[0] + '.' : 'Unticked.'); };
    if (hidden) { $('[data-dclose]', dr).onclick = closeDrawer; var dm2 = $('#dme', dr); if (dm2) dm2.onclick = function () { setMe(id); toast('Got it.'); }; $('#drem', dr).onclick = function () { confirmBox('Remove ' + p.name + '?', 'This takes them and every link to them out of the tree.', 'Remove', true).then(function (y) { if (y) commit([{ op: 'removePerson', id: id }], 'Removed.').then(function (ok) { if (ok) closeDrawer(); }); }); }; $('#dmerge', dr).onclick = function () { mergeWith(id); }; return; }
    $('#cvoice', dr).onclick = function () { store.set('did:memory', true); recordVoice(id); };
    $('#cq', dr).textContent = R.isPlaceholder(p) ? 'Do you know their name or anything about them?' : PROMPTS[qi];
    $('#cnext', dr).onclick = function () { qi = (qi + 1) % PROMPTS.length; $('#cq', dr).textContent = PROMPTS[qi]; };
    function saveStory(asFact) {
      var t = $('#ctext', dr).value.trim();
      if (!t) { $('#ctext', dr).focus(); return; }
      store.set('did:memory', true);
      commit([{ op: 'addMemory', id: id, text: t, asFact: asFact }], asFact ? 'Fact saved.' : 'Memory saved. Thank you.');
    }
    $('#cmem', dr).onclick = function () { saveStory(false); };
    $('#cfact', dr).onclick = function () { saveStory(true); };
    $('[data-dclose]', dr).onclick = closeDrawer;
    $('#dedit', dr).onclick = function () { S.editing = true; renderEdit(id); $('.d-scroll', dr).scrollTop = 0; };
    var dm = $('#dme', dr); if (dm) dm.onclick = function () { setMe(id); toast('Got it. Labels now show how everyone is related to you.'); };
    $('#drem', dr).onclick = function () {
      confirmBox('Remove ' + p.name + '?', 'This takes ' + esc(p.name) + ' and every link to them out of the tree. The Activity list keeps a note that it happened.', 'Remove', true).then(function (y) {
        if (y) commit([{ op: 'removePerson', id: id }], 'Removed.').then(function (ok) { if (ok) closeDrawer(); });
      });
    };
    $('#dmerge', dr).onclick = function () { mergeWith(id); };
    $$('[data-unlink]', dr).forEach(function (b) {
      b.onclick = function () {
        var l = S.data.links[b.dataset.unlink];
        confirmBox('Remove this link?', esc(R.sentence(S.data, l)) + '.<br>Both people stay in the tree.', 'Remove link', true).then(function (y) { if (y) commit([{ op: 'removeLink', id: l.id }], 'Link removed.'); });
      };
    });
    $$('[data-addrel]', dr).forEach(function (b) { b.onclick = function () { openBuilder({ b: { id: id }, word: b.dataset.addrel }); }; });
  }
  // something looks wrong: leave a note for the family to check
  function pointOut(id) {
    var p = S.data.people[id];
    openModal(head('Something wrong about ' + esc(p.name) + '?') + '<div class="m-body"><p style="margin:0 0 12px;color:var(--muted);line-height:1.5">Say what looks wrong. It shows under Help grow, so whoever knows can fix it. If it is about you, you can also keep your details private from your own page.</p><textarea class="input" id="fx" rows="4" maxlength="600" placeholder="For example, her surname was Okon before she married"></textarea><div id="fxerr"></div></div>' +
      '<div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-green" id="fxgo">Send to the family</button></div>', function (m) {
      $('#fxgo', m).onclick = function () { var t = $('#fx', m).value.trim(); if (!t) { $('#fx', m).focus(); return; } closeModal(); commit([{ op: 'addMemory', id: id, text: t, correction: true }], 'Thank you. The family will see it under Help grow.'); };
    });
  }
  function renderEdit(id) {
    var p = S.data.people[id], dr = $('#drawer');
    var g = function (v) { return '<button type="button" class="chip" data-g="' + v + '" aria-pressed="' + (p.gender === v) + '">' + { F: 'Woman', M: 'Man', U: 'Not said' }[v] + '</button>'; };
    var lv = p.living === true ? 'yes' : p.living === false ? 'no' : '';
    var l = function (v, t) { return '<button type="button" class="chip" data-lv="' + v + '" aria-pressed="' + (lv === v) + '">' + t + '</button>'; };
    var bpos = R.birthPlace(S.data, id), nsib = bpos ? bpos.of : Math.max(R.siblings(S.data, id).filter(function (x) { return !x.half; }).length + 1, 1);
    dr.innerHTML = '<div class="d-scroll"><div class="d-bar"><button class="d-back" id="eback">' + ICON.back + ' Back</button><button class="btn btn-green btn-sm" type="submit" form="ef">Save</button></div><div class="d-hero"><div class="d-name">Edit ' + esc(p.name.split(' ')[0]) + '</div><div class="d-aka">Fill in what you know. Leave the rest for someone else.</div></div><form class="d-sec" id="ef" autocomplete="off">' +
      '<label class="field"><span>Full name</span><input class="input" name="name" maxlength="120" value="' + esc(p.name) + '"></label>' +
      '<label class="field"><span>Maiden name (surname before marriage)</span><input class="input" name="maidenName" maxlength="120" value="' + esc(p.maidenName) + '"></label>' +
      '<label class="field"><span>Other names (nickname, title, other spellings)</span><input class="input" name="otherNames" maxlength="160" value="' + esc(p.otherNames) + '"></label>' +
      '<div class="field"><span class="lbl">Gender</span><div class="seg">' + g('F') + g('M') + g('U') + '</div></div>' +
      '<div class="field"><span class="lbl">Are they still with us?</span><div class="seg">' + l('yes', 'Living') + l('no', 'Passed on') + l('', 'Not sure') + '</div></div>' +
      dateField('born', 'Born', p.born) + dateField('died', 'Passed on', p.died) +
      '<label class="field"><span>Place among brothers and sisters</span><select class="input" name="order"><option value="">Not sure</option>' + (function () { var o = ''; for (var i = 1; i <= Math.max(nsib, (p.order || 0), 3) + 1; i++) o += '<option value="' + i + '"' + (p.order === i ? ' selected' : '') + '>' + cap(R.ORDINAL(i)) + ' born</option>'; return o; })() + '</select></label>' +
      '<label class="field"><span>Born in (town, state, country)</span><input class="input" name="bornPlace" maxlength="160" placeholder="Eket, Akwa Ibom, Nigeria" value="' + esc(p.bornPlace) + '"></label>' +
      '<div class="row2"><label class="field"><span>Lives or lived in</span><input class="input" name="place" maxlength="160" value="' + esc(p.place) + '"></label><label class="field"><span>Work or calling</span><input class="input" name="occupation" maxlength="160" value="' + esc(p.occupation) + '"></label></div>' +
      '<label class="field"><span>Hobbies and interests (commas between them)</span><input class="input" name="hobbies" maxlength="160" placeholder="Football, cooking, choir" value="' + esc(p.hobbies) + '"></label>' +
      '<label class="field"><span>Their story in a few lines</span><textarea class="input" name="bio" maxlength="4000">' + esc(p.bio) + '</textarea></label>' +
      '<label class="field"><span>Short facts (one per line)</span><textarea class="input" name="facts" maxlength="6000">' + esc((p.facts || []).join('\n')) + '</textarea></label>' +
      '<label class="field"><span>Other birth parent, if not in the tree</span><input class="input" name="otherParentNote" maxlength="160" value="' + esc(p.otherParentNote) + '"></label>' +
      '<label class="field"><span>Photo link (Google Drive share link or any https image)</span><input class="input" name="photo" maxlength="500" placeholder="https://" value="' + esc(p.photo) + '"></label>' +
      '<div class="step-t">Ways to reach ' + (S.me === id ? 'you' : 'them') + '</div><p class="hint">' + (S.me === id ? 'Relatives in the tree can message you. Keep your details private from your page to hide them.' : 'Only add a number they are happy for family to have.') + '</p>' +
      '<div class="row2"><label class="field"><span>Phone or WhatsApp</span><input class="input" name="phone" type="tel" maxlength="40" placeholder="+234 803 000 0000" value="' + esc(p.phone) + '"></label><label class="field"><span>Email</span><input class="input" name="email" type="email" maxlength="120" value="' + esc(p.email) + '"></label></div>' +
      '<div style="display:flex;gap:10px;margin-top:6px"><button class="btn btn-green" type="submit">Save</button><button class="btn btn-line" type="button" id="ecancel">Cancel</button></div></form></div>';
    var gender = p.gender, living = lv;
    $$('[data-g]', dr).forEach(function (b) { b.onclick = function () { gender = b.dataset.g; $$('[data-g]', dr).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
    $$('[data-lv]', dr).forEach(function (b) { b.onclick = function () { living = b.dataset.lv; $$('[data-lv]', dr).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
    $('#eback', dr).onclick = function () { S.editing = false; renderPerson(id); };
    $('#ecancel', dr).onclick = function () { S.editing = false; renderPerson(id); };
    $('#ef', dr).onsubmit = function (e) {
      e.preventDefault();
      var f = e.target, val = function (n) { return f.elements[n].value; };
      if (!val('name').trim()) { f.elements.name.focus(); return; }
      var fields = { name: val('name').trim(), maidenName: val('maidenName').trim(), otherNames: val('otherNames'), gender: gender, born: dateVal(f, 'born'), died: dateVal(f, 'died'), bornPlace: val('bornPlace'), hobbies: val('hobbies'), order: val('order'), place: val('place'), occupation: val('occupation'), bio: val('bio'), facts: val('facts'), otherParentNote: val('otherParentNote'), photo: val('photo'), phone: val('phone'), email: val('email'), living: living === 'yes' ? true : living === 'no' ? false : null };
      if (fields.died) fields.living = false;
      var go = function () { S.editing = false; commit([{ op: 'updatePerson', id: id, fields: fields }], 'Saved.'); };
      // a new surname: maybe they married
      var oldLast = lastName(p.name), newLast = lastName(fields.name);
      if (oldLast && newLast && R.norm(oldLast) !== R.norm(newLast) && !fields.maidenName && R.norm(fields.name) !== R.norm(p.name)) {
        var her = gender === 'M' ? 'his' : gender === 'F' ? 'her' : 'their', she = gender === 'M' ? 'he' : gender === 'F' ? 'she' : 'they';
        openModal(head('Did ' + esc(fields.name.split(' ')[0]) + ' take a new name at marriage?') + '<div class="m-body"><p class="hint" style="margin-top:0">The surname changed from <b>' + esc(oldLast) + '</b> to <b>' + esc(newLast) + '</b>. Keeping the old one helps relatives who knew ' + (gender === 'F' ? 'her' : gender === 'M' ? 'him' : 'them') + ' before.</p>' +
          '<div class="viewlist"><button class="viewopt" data-nm="maiden"><b>Yes, ' + esc(oldLast) + ' was ' + her + ' maiden name</b><small>Shows as “née ' + esc(oldLast) + '” under ' + her + ' name</small></button>' +
          '<button class="viewopt" data-nm="other"><b>Keep ' + esc(oldLast) + ' as another name</b><small>For a name ' + she + ' used before for another reason</small></button>' +
          '<button class="viewopt" data-nm="no"><b>No, the old name was wrong</b><small>Just save the new name</small></button></div></div>', function (m) {
          $$('[data-nm]', m).forEach(function (b) { b.onclick = function () {
            var k = b.dataset.nm;
            if (k === 'maiden') fields.maidenName = oldLast;
            if (k === 'other') fields.otherNames = [fields.otherNames, p.name].filter(Boolean).join(', ');
            closeModal(); go();
          }; });
        });
        return;
      }
      go();
    };
  }
  function lastName(n) { var parts = String(n || '').trim().split(/\s+/); return parts.length > 1 ? parts[parts.length - 1] : ''; }
  // a date as year, month and day boxes, so every date is stored the same tidy way
  function dateField(name, label, v) {
    var dp = R.dateParts(v), mo = '<option value="">Month</option>', dy = '<option value="">Day</option>';
    R.MONTH_NAMES.forEach(function (mn, i) { mo += '<option value="' + (i + 1) + '"' + (dp.m === i + 1 ? ' selected' : '') + '>' + mn + '</option>'; });
    for (var i = 1; i <= 31; i++) dy += '<option value="' + i + '"' + (dp.d === i ? ' selected' : '') + '>' + i + '</option>';
    return '<div class="field"><span class="lbl">' + label + ' <small>(the year alone is fine)</small></span><div class="datef"><input class="input" name="' + name + 'Y" inputmode="numeric" maxlength="4" placeholder="Year" value="' + (dp.y || '') + '"><select class="input" name="' + name + 'M">' + mo + '</select><select class="input" name="' + name + 'D">' + dy + '</select></div></div>';
  }
  function dateVal(f, name) { return R.joinDate(f.elements[name + 'Y'].value, f.elements[name + 'M'].value, f.elements[name + 'D'].value); }
  function genderChips(cur) { return [['F', 'A woman'], ['M', 'A man'], ['U', 'Not said']].map(function (g2) { return '<button type="button" class="chip" data-gn="' + g2[0] + '" aria-pressed="' + (cur === g2[0]) + '">' + g2[1] + '</button>'; }).join(''); }
  function wireGender(host, cb) { if (!host) return; host.onclick = function (e) { var b = e.target.closest('[data-gn]'); if (!b) return; $$('[data-gn]', host).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); cb(b.dataset.gn); }; }
  function waNum(ph) { var n = String(ph || '').replace(/[^\d+]/g, ''); if (n.charAt(0) === '0' && n.length === 11) n = '234' + n.slice(1); return n.replace(/^\+/, ''); }
  function contactHtml(p, hidden) {
    if (hidden || (!p.phone && !p.email)) return '';
    return '<div class="d-contact">' + (p.phone ? '<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="https://wa.me/' + esc(waNum(p.phone)) + '">' + ICON.wa + ' WhatsApp</a><a class="btn btn-line btn-sm" href="tel:' + esc(p.phone.replace(/[^\d+]/g, '')) + '">Call</a>' : '') +
      (p.email ? '<a class="btn btn-line btn-sm" href="mailto:' + esc(p.email) + '">Email</a>' : '') + '</div>';
  }
  function metHtml(p, id) {
    if (S.me === id || store.get('hideMet', false)) return '';
    var met = p.met || [], mine = S.who && met.map(R.norm).indexOf(R.norm(S.who)) >= 0;
    var others = met.filter(function (x) { return R.norm(x) !== R.norm(S.who); }).length;
    return '<div class="d-met"><button class="metbtn" id="dmet" aria-pressed="' + !!mine + '">' + (mine ? '✓ I have met ' : 'I have met ') + esc(p.name.split(' ')[0]) + '</button>' + (others ? '<small>' + others + ' ' + (others === 1 ? 'relative has' : 'relatives have') + ' met ' + (p.gender === 'M' ? 'him' : p.gender === 'F' ? 'her' : 'them') + '</small>' : '') + '</div>';
  }
  // change what a couple were to each other
  function changeKind(linkId) {
    var l = S.data.links[linkId]; if (!l) return;
    var a = S.data.people[l.from], b = S.data.people[l.to];
    var kind = l.kind;
    openModal(head(esc(a.name.split(' ')[0]) + ' and ' + esc(b.name.split(' ')[0])) + '<div class="m-body"><div class="seg wrap" id="pks">' + R.PARTNER_KINDS.map(function (k) { return '<button type="button" class="chip" data-pk="' + k + '" aria-pressed="' + (l.kind === k) + '">' + R.PARTNER_LABEL[k] + '</button>'; }).join('') + '</div>' +
      '<label class="field" style="margin-top:16px"><span>Year it began (married, or got together)</span><input class="input" id="pky" inputmode="numeric" maxlength="4" placeholder="For example, 1962" value="' + (l.year || '') + '"></label>' +
      '<p class="hint">The year puts partners in order, so a second marriage after a death or a divorce shows as second. If one of them has passed on, Roots shows “married until her death”.</p></div>' +
      '<div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-green" id="pkgo">Save</button></div>', function (m) {
      $$('[data-pk]', m).forEach(function (bt) { bt.onclick = function () { kind = bt.dataset.pk; $$('[data-pk]', m).forEach(function (x) { x.setAttribute('aria-pressed', x === bt); }); }; });
      $('#pkgo', m).onclick = function () { var y = $('#pky', m).value.trim(); closeModal(); commit([{ op: 'updateLink', id: linkId, fields: { kind: kind, year: y } }], 'Saved.'); };
    });
  }
  // add several children of one couple at once
  function addChildren(id, otherId) {
    var d = S.data, me2 = d.people[id], pts = R.partnerLinks(d, id).map(function (l) { return R.other(l, id); });
    if (otherId === undefined && pts.length === 1) otherId = pts[0];
    if (otherId === undefined && pts.length > 1) {
      openModal(head('Children of ' + esc(me2.name.split(' ')[0]) + ' and…') + '<div class="m-body"><div class="viewlist">' + pts.map(function (o) { var l = R.partnerLinks(d, id).filter(function (x) { return R.other(x, id) === o; })[0]; return '<button class="viewopt" data-po="' + esc(o) + '"><b>' + esc(d.people[o].name) + '</b><small>' + esc(R.PARTNER_LABEL[l.kind]) + '</small></button>'; }).join('') + '<button class="viewopt" data-po=""><b>Someone else, or not known</b></button></div></div>', function (m) {
        $$('[data-po]', m).forEach(function (b) { b.onclick = function () { addChildren(id, b.dataset.po || null); }; });
      });
      return;
    }
    var o = otherId ? d.people[otherId] : null;
    var have = R.children(d, id, R.PARENT_KINDS).filter(function (c) { return !o || R.parents(d, c, R.PARENT_KINDS).indexOf(otherId) >= 0; });
    var row = function () { return '<div class="kidrow"><input class="input kn" maxlength="120" placeholder="Name"><div class="seg sm">' + genderChips('') + '</div><input class="input ky" inputmode="numeric" maxlength="4" placeholder="Born"></div>'; };
    openModal(head('Children of ' + esc(me2.name.split(' ')[0]) + (o ? ' and ' + esc(o.name.split(' ')[0]) : '')) + '<div class="m-body">' +
      (have.length ? '<p class="hint" style="margin-top:0">Already in the tree: ' + R.inBirthOrder(d, have).map(function (c) { return esc(d.people[c].name.split(' ')[0]); }).join(', ') + '. Add the rest in the order they were born.</p>' : '<p class="hint" style="margin-top:0">Add them in the order they were born, oldest first. A first name is enough.</p>') +
      '<div id="kids">' + row() + row() + '</div><button class="btn btn-line btn-sm" id="krow" type="button">' + ICON.plus.replace('<svg', '<svg width="14" height="14"') + ' Another child</button><div id="kerr"></div></div>' +
      '<div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-primary" id="kgo">Add them</button></div>', function (m) {
      var wire = function () { $$('.kidrow .seg', m).forEach(function (sg) { if (!sg.dataset.w) { sg.dataset.w = 1; wireGender(sg, function () {}); } }); };
      wire();
      $('#krow', m).onclick = function () { $('#kids', m).insertAdjacentHTML('beforeend', row()); wire(); var all = $$('.kn', m); all[all.length - 1].focus(); };
      $('#kgo', m).onclick = function () {
        var ops = [], n = have.length;
        $$('.kidrow', m).forEach(function (r) {
          var name = $('.kn', r).value.trim(); if (!name) return;
          var g = ($('[data-gn][aria-pressed=true]', r) || {}).dataset; var y = $('.ky', r).value.trim();
          var pid = R.uid('p'); n++;
          ops.push({ op: 'addPerson', person: { id: pid, name: name, gender: g ? g.gn : 'U', born: /^\d{4}$/.test(y) ? y : '', order: n } });
          ops.push({ op: 'addLink', link: { type: 'parent', from: id, to: pid, kind: 'birth' } });
          if (otherId) ops.push({ op: 'addLink', link: { type: 'parent', from: otherId, to: pid, kind: 'birth' } });
        });
        if (!ops.length) { $('#kerr', m).innerHTML = '<div class="err">Type at least one name.</div>'; return; }
        closeModal();
        commit(ops, ops.filter(function (x) { return x.op === 'addPerson'; }).length + ' added. Thank you.').then(function (ok) { if (ok && S.sel) renderPerson(S.sel); });
      };
    });
  }
  function mergeWith(id) {
    var p = S.data.people[id], other = null;
    openModal(head('Is ' + esc(p.name) + ' the same person as someone else?') + '<div class="m-body"><p style="margin:0 0 14px;color:var(--muted);line-height:1.5">When two relatives add the same person, merge them into one. Every link, fact and memory is kept.</p><div class="picker" id="mp"></div><div id="merr"></div></div><div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-green" id="mgo">Merge</button></div>', function (m) {
      picker($('#mp', m), { placeholder: 'Find the other record', allowNew: false, onChange: function (v) { other = v; } });
      $('#mgo', m).onclick = function () {
        if (!other || !other.id || other.id === id) { $('#merr', m).innerHTML = '<div class="err">Choose a different person from the list.</div>'; return; }
        try { R.applyOps(S.data, [{ op: 'merge', keep: id, drop: other.id }], 'x'); } catch (e) { $('#merr', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; return; }
        closeModal();
        if (S.me === other.id) setMe(id);
        commit([{ op: 'merge', keep: id, drop: other.id }], 'Merged into one record.');
      };
    });
  }
  function setMe(id) { S.me = id; store.set('me', id); if (!S.who && id && S.data.people[id]) { S.who = S.data.people[id].name; store.set('who', S.who); } renderAll(); }

  // ---------- people list ----------
  function renderPeople() {
    var el = $('#v-people'), q = S.peopleQ || '';
    var ids = q ? R.search(S.data, q, 500) : Object.keys(S.data.people).sort(function (a, b) { return S.data.people[a].name.localeCompare(S.data.people[b].name); });
    var all = Object.keys(S.data.people), metN = S.who ? all.filter(function (x) { return x !== S.me && (S.data.people[x].met || []).map(R.norm).indexOf(R.norm(S.who)) >= 0; }).length : 0;
    var html = '<div class="page"><h1>Everyone in the <em>tree</em></h1><p class="lede">' + all.length + ' people so far. Tap anyone to see their story or add to it.</p>' +
      funHtml() +
      (S.who && all.length > 1 && !store.get('hideMet', false) ? '<div class="metbar' + (S.metMode ? ' sticky' : '') + '"><div><b>You have met ' + metN + ' of ' + (all.length - (S.me ? 1 : 0)) + '</b><small>' + (S.metMode ? 'Tap everyone you have met, then save' : 'Tick everyone you have met in one go') + '</small></div><span class="metring" style="--p:' + Math.round(metN * 100 / Math.max(1, all.length - (S.me ? 1 : 0))) + '"></span>' +
        (S.metMode ? '<button class="btn btn-green btn-sm" data-act="metsave">Save</button><button class="btn btn-line btn-sm" data-act="metmode">Cancel</button>' : '<button class="btn btn-soft btn-sm" data-act="metmode">Tick people</button>') + '</div>' : '') +
      '<input class="input" id="pq" type="search" placeholder="Search by name" value="' + esc(q) + '" style="margin-bottom:18px"><div class="plist">';
    var letter = '';
    ids.forEach(function (id) {
      var p = S.data.people[id], L = (p.name || '?').charAt(0).toUpperCase();
      if (!q && L !== letter) { letter = L; html += '<div class="letter">' + esc(L) + '</div>'; }
      var kin = S.me ? R.kinship(S.data, S.me, id) : '';
      var metNow = S.who && (p.met || []).map(R.norm).indexOf(R.norm(S.who)) >= 0;
      if (S.metMode && id !== S.me) { var on2 = S.metPick[id] !== undefined ? S.metPick[id] : metNow; html += '<button class="prow pick' + (on2 ? ' on' : '') + '" data-pick="' + esc(id) + '"><span class="pickbox">' + (on2 ? '✓' : '') + '</span>' + avatar(p) + '<span><span class="p-name">' + esc(p.name) + '</span><br><span class="p-sub">' + esc(kin || R.years(p) || ' ') + '</span></span></button>'; return; }
      html += '<button class="prow" data-act="open" data-id="' + esc(id) + '">' + avatar(p) + '<span><span class="p-name">' + esc(p.name) + '</span><br><span class="p-sub">' + esc([R.years(p), p.occupation, p.place].filter(Boolean).join(' · ') || ' ') + '</span></span>' + (kin ? '<span class="p-kin">' + esc(kin) + '</span>' : '') + '</button>';
    });
    if (!ids.length) html += '<p style="color:var(--muted)">No one by that name yet.</p>';
    el.innerHTML = html + '</div></div>';
    $$('[data-pick]', el).forEach(function (b) { b.onclick = function () { var id2 = b.dataset.pick, p2 = S.data.people[id2]; var cur = S.metPick[id2] !== undefined ? S.metPick[id2] : (p2.met || []).map(R.norm).indexOf(R.norm(S.who)) >= 0; S.metPick[id2] = !cur; b.classList.toggle('on', !cur); $('.pickbox', b).textContent = !cur ? '✓' : ''; }; });
    var input = $('#pq', el);
    input.oninput = function () { S.peopleQ = this.value; var pos = this.selectionStart; renderPeople(); var i = $('#pq'); i.focus(); i.setSelectionRange(pos, pos); };
  }

  // ---------- help grow ----------
  function renderGrow() {
    var el = $('#v-grow'), d = S.data;
    var dups = R.possibleDuplicates(d), gaps = R.gaps(d);
    var tag = { name: 'A name', parents: 'Parents', born: 'A date', story: 'A story' };
    var html = '<div class="page"><h1>Help the tree <em>grow</em></h1><p class="lede">Share the family’s news, and fill the gaps. If you do not know something, ask the relative who might.</p>' + newsHtml();
    html += '<div class="growcards"><button class="growcard" data-act="grow"><b>Grow from me</b><span>A few easy questions about your own family.</span></button><button class="growcard" data-act="invite"><b>Invite relatives</b><span>Send the link on WhatsApp or anywhere.</span></button></div>';
    var fixes = []; Object.keys(d.people).forEach(function (pid) { (d.people[pid].memories || []).forEach(function (mm) { if (mm.correction) fixes.push({ id: pid, m: mm }); }); });
    if (fixes.length) {
      html += '<div class="sec-t">Things to check</div>';
      fixes.forEach(function (f) { var p2 = d.people[f.id]; html += '<div class="gap">' + avatar(p2) + '<div class="g-t"><span class="gap-tag">' + esc(p2.name) + '</span><br>' + esc(f.m.text) + '<br><small class="muted">' + esc(f.m.by || 'Someone') + ' · ' + esc(ago(f.m.at)) + '</small></div><button class="btn btn-soft btn-sm" data-act="open" data-id="' + esc(f.id) + '">Look</button><button class="btn btn-green btn-sm" data-fixed="' + esc(f.id) + '|' + esc(f.m.id) + '">Sorted</button></div>'; });
    }
    var soon = R.upcoming(d, new Date(), 14).filter(function (u) { return !(u.kind === 'birthday' && u.years !== null && u.years > 129); });
    if (soon.length) html += '<div class="sec-t">Coming up</div>' + soon.slice(0, 8).map(function (u) { return '<button class="gap soonrow" data-act="open" data-id="' + esc(u.id) + '">' + avatar(d.people[u.id]) + '<div class="g-t"><span class="gap-tag">' + (u.kind === 'birthday' ? 'Birthday' : 'Remembrance') + '</span><br>' + esc(dayLine(u)) + '</div></button>'; }).join('');
    if (dups.length) {
      html += '<div class="sec-t">Are these the same person?</div>';
      dups.slice(0, 10).forEach(function (pr) {
        var a = d.people[pr[0]], b = d.people[pr[1]];
        html += '<div class="gap">' + avatar(a) + '<div class="g-t"><span class="gap-tag">Maybe twice</span><br>' + esc(a.name) + ' appears twice: ' + esc(describe(pr[0]) || 'one record') + ', and ' + esc(describe(pr[1]) || 'another record') + '.</div><button class="btn btn-soft btn-sm" data-compare="' + esc(pr[0]) + '|' + esc(pr[1]) + '">Compare them</button></div>';
      });
    }
    if (gaps.length) {
      html += '<div class="sec-t">What we are missing</div>';
      gaps.slice(0, 60).forEach(function (gp) {
        var p = d.people[gp.id];
        var btn = gp.kind === 'parents' ? '<button class="btn btn-primary btn-sm" data-gp="parent" data-id="' + esc(gp.id) + '">Add a parent</button>'
          : gp.kind === 'story' ? '<button class="btn btn-soft btn-sm" data-act="open" data-id="' + esc(gp.id) + '">Share a memory</button>'
          : '<button class="btn btn-soft btn-sm" data-gp="edit" data-id="' + esc(gp.id) + '">Fill it in</button>';
        html += '<div class="gap">' + avatar(p) + '<div class="g-t"><span class="gap-tag">' + tag[gp.kind] + '</span><br>' + esc(gp.text) + '</div>' + btn + '<button class="btn btn-line btn-sm" data-ask="' + gaps.indexOf(gp) + '">Ask the family</button></div>';
      });
      if (gaps.length > 60) html += '<p style="color:var(--muted)">And ' + (gaps.length - 60) + ' more.</p>';
    } else html += '<div class="banner">Nothing obvious is missing. Keep adding stories.</div>';
    el.innerHTML = html + '</div>';
    $$('[data-gp]', el).forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.gp === 'parent') openBuilder({ b: { id: b.dataset.id }, word: null });
        else { openPerson(b.dataset.id); S.editing = true; renderEdit(b.dataset.id); }
      };
    });
    $$('[data-ask]', el).forEach(function (b) { b.onclick = function () { askFor(gaps[+b.dataset.ask]); }; });
    $$('[data-fixed]', el).forEach(function (b) { b.onclick = function () { var x = b.dataset.fixed.split('|'); commit([{ op: 'removeMemory', id: x[0], mid: x[1] }], 'Marked as sorted.'); }; });
    wireNews(el);
    $$('[data-compare]', el).forEach(function (b) { b.onclick = function () { var pr = b.dataset.compare.split('|'); compare(pr[0], pr[1]); }; });
    $$('[data-merge]', el).forEach(function (b) {
      b.onclick = function () {
        var pr = b.dataset.merge.split('|');
        confirmBox('Merge these two records?', 'They become one ' + esc(d.people[pr[0]].name) + ', keeping every link, fact and memory from both.', 'Merge').then(function (y) {
          if (y) { if (S.me === pr[1]) setMe(pr[0]); commit([{ op: 'merge', keep: pr[0], drop: pr[1] }], 'Merged.'); }
        });
      };
    });
  }

  // ---------- more: activity and settings ----------
  function renderMore() {
    var el = $('#v-more');
    var html = '<div class="page"><h1>Activity and <em>settings</em></h1><p class="lede">Who added what, plus ways to keep a copy of the tree.</p>' +
      (S.demo ? '<div class="banner"><span>This is the demo with a made-up family. Changes stay in this browser only.</span><button class="btn btn-line btn-sm" id="reset">Start the demo again</button></div>' : '') +
      (S.demo ? startOwnHtml() : '') +
      (REMOTE || FAM ? '<div class="settings-card"><h3>Invite relatives</h3><p>Share the tree in your family WhatsApp group. ' + (S.hasCode ? 'Send the family word separately.' : 'Anyone with the link can see and add to the tree.') + '</p><button class="btn btn-wa" data-act="invite">' + ICON.wa + ' Share on WhatsApp</button><div class="row2" style="margin-top:12px"><input class="input" id="shareLink" readonly value="' + esc(shareLink()) + '"><button class="btn btn-line" id="copyLink">Copy link</button></div></div>' : '') +
      ((REMOTE || GAS) && HOSTED ? '<div class="settings-card"><h3>Move this tree into the Roots app</h3><p>Copies everyone, every link and every story into a tree Roots keeps, so relatives only ever need the app. The Google Sheet stays as it is.</p><button class="btn btn-soft btn-sm" data-act="moveapp">Move it into the app</button></div>' : '') +
      '<div class="settings-card"><h3>How Roots looks</h3><div class="seg">' + [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Same as my phone']].map(function (t) { return '<button type="button" class="chip" data-act="theme" data-v="' + t[0] + '" aria-pressed="' + ((localStorage.getItem('roots:theme') || 'light') === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<p style="margin-top:14px">The ticks for people you have met: <button class="btn btn-line btn-sm" data-act="hidemet">' + (store.get('hideMet', false) ? 'Show them' : 'Hide them') + '</button></p></div>' +
      (S.demo || (FAM && S.keeper) ? '<div class="settings-card"><h3>For the person who started the tree</h3><p>Only you see this. The family name is <b>' + esc(S.familyName) + '</b>. ' + (S.hasCode ? 'Relatives need the family word to open the tree.' : 'There is no family word yet, so anyone with the link can see the tree, including phone numbers. Setting one is a good idea.') + '</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-soft btn-sm" data-act="renamefam">Change the family name</button>' + (FAM ? '<button class="btn btn-soft btn-sm" data-act="setcode">' + (S.hasCode ? 'Change the family word' : 'Set a family word') + '</button><button class="btn btn-line btn-sm" data-act="history">Undo a big mistake</button>' : '') + '</div></div>' : '') +
      '<div class="settings-card"><h3>How to use Roots</h3><p>A short walk through the tree, for you or anyone you are helping.</p><button class="btn btn-soft btn-sm" data-act="tour">Show me how</button></div>' +
      '<div class="settings-card"><h3>You</h3><p>' + (S.me ? 'You are <b>' + esc(S.data.people[S.me].name) + '</b> in this tree. ' : 'You have not said who you are in the tree yet. ') + (S.who ? 'Your changes are signed “' + esc(S.who) + '”.' : '') + '</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-soft btn-sm" id="whoami">' + (S.me ? 'I am someone else' : 'Find me in the tree') + '</button><button class="btn btn-soft btn-sm" id="rename">Change my name on changes</button><button class="btn btn-soft btn-sm" id="big">' + (document.body.classList.contains('big') ? 'Normal text' : 'Bigger text') + '</button></div></div>' +
      (S.installEv ? '<div class="settings-card"><h3>Roots on your phone</h3><p>Add Roots to your home screen, so the tree opens like an app.</p><button class="btn btn-green btn-sm" id="install">Add to home screen</button></div>' : '') +
      '<div class="settings-card"><h3>The family newsletter</h3><p>Once a month, on the 1st: news and photos the family shared, birthdays and days to remember, and a story from the tree. A few days before, a short note asks if you have any news. Nothing else.</p><div class="row2"><input class="input" id="subName" placeholder="Your name" value="' + esc(S.who) + '"><input class="input" id="subEmail" type="email" placeholder="you@example.com"></div><button class="btn btn-green btn-sm" id="sub" style="margin-top:12px">Send me the newsletter</button></div>' +
      '<div class="settings-card"><h3>Keep a copy</h3><p>Download the whole tree. The GEDCOM file opens in FamilySearch, Ancestry, MyHeritage, Gramps and most other family tree apps.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-soft btn-sm" id="dlj">Download a backup</button><button class="btn btn-soft btn-sm" id="dlg">Download GEDCOM</button><label class="btn btn-line btn-sm" style="cursor:pointer">Add people from a backup<input type="file" id="imp" accept=".json,application/json" hidden></label></div></div>' +
      '<div class="sec-t">Recent activity</div>' +
      (S.activity.length ? S.activity.slice(0, 80).map(function (a) { return '<div class="act"><span class="dot"></span><div><b>' + esc(a.who) + '</b> ' + esc(a.what) + '<div class="when">' + esc(ago(a.when)) + '</div></div></div>'; }).join('') : '<p style="color:var(--muted)">Nothing yet.</p>') +
      '<p style="color:var(--muted);font-size:.8rem;margin-top:30px">Roots is free and open source. Built for every family that remembers more than any one person can.</p></div>';
    el.innerHTML = html;
    wireStartOwn(el);
    var ins = $('#install', el); if (ins) ins.onclick = function () { S.installEv.prompt(); S.installEv.userChoice.then(function () { S.installEv = null; renderMore(); }); };
    var tg = $('#treeGo', el);
    if (tg) tg.onclick = function () {
      var u = treeUrl($('#treeIn', el).value);
      if (!u) { $('#treeErr', el).innerHTML = '<div class="err">That does not look like an Apps Script web app link. It ends in /exec.</div>'; return; }
      tg.disabled = true;
      fetch(u, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'ping' }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j || !j.ok || !j.data || j.data.app !== 'roots') throw new Error('x'); location.href = location.pathname + '?tree=' + encodeURIComponent(u); })
        .catch(function () { tg.disabled = false; $('#treeErr', el).innerHTML = '<div class="err">Could not reach a Roots tree at that link. Check it was deployed with access set to Anyone.</div>'; });
    };
    var cl = $('#copyLink', el);
    if (cl) cl.onclick = function () {
      var inp = $('#shareLink', el); inp.select();
      var ok = function () { store.set('did:invite', true); toast('Link copied.'); };
      try { navigator.clipboard.writeText(inp.value).then(ok, function () { document.execCommand('copy'); ok(); }); } catch (e) { document.execCommand('copy'); ok(); }
    };
    var rs = $('#reset', el); if (rs) rs.onclick = function () { store.del(DEMO_KEY); store.del('me'); store.del('collapsed'); S.me = null; S.collapsed = {}; S.fitted = false; reload().then(function () { whoAreYou(); }); };
    $('#whoami', el).onclick = whoAreYou;
    $('#rename', el).onclick = function () { S.who = ''; askName().then(renderMore, function () {}); };
    $('#big', el).onclick = function () { var on = !document.body.classList.contains('big'); document.body.classList.toggle('big', on); store.set('big', on); renderMore(); };
    $('#sub', el).onclick = function () {
      var n = $('#subName', el).value.trim(), em = $('#subEmail', el).value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { toast('Please type a full email address.', true); return; }
      sync(true); api.subscribe(n, em).then(function (msg) { toast(msg); $('#subEmail', el).value = ''; }).catch(function (e) { toast(errText(e), true); }).finally(function () { sync(false); });
    };
    $('#dlj', el).onclick = function () { download(slug() + '-backup.json', JSON.stringify({ app: 'roots', version: 1, exported: new Date().toISOString(), people: S.data.people, links: S.data.links }, null, 1), 'application/json'); };
    $('#dlg', el).onclick = function () { download(slug() + '.ged', R.gedcom(S.data, S.familyName), 'text/plain'); };
    $('#imp', el).onchange = function () {
      var f = this.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var json = String(rd.result);
        try { var parsed = R.importJSON(JSON.parse(json)); } catch (e) { toast('That file is not a Roots backup.', true); return; }
        confirmBox('Add ' + Object.keys(parsed.data.people).length + ' people?', 'They are added next to everyone already in the tree. If some are the same people, Help grow will offer to merge them.', 'Add them').then(function (y) {
          if (!y) return;
          var go = function () { sync(true); api.importBackup(json).then(function (p) { takePayload(p); renderAll(); toast('Added from the backup.'); }).catch(function (e) { toast(errText(e), true); }).finally(function () { sync(false); }); };
          if (!S.who) askName().then(go, function () {}); else go();
        });
      };
      rd.readAsText(f);
    };
  }
  function shareLink() { return location.origin + location.pathname + (FAM ? '?fam=' + FAM : '?tree=' + encodeURIComponent(treeId(REMOTE))); }
  function slug() { return (S.familyName || 'family').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'family'; }
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------- who are you ----------
  function whoAreYou() {
    if (!Object.keys(S.data.people).length) { startWithMe(); return; }
    var chosen = null;
    openModal(head('Welcome. Who are you?') + '<div class="m-body"><p style="margin:0 0 14px;color:var(--muted);line-height:1.5">Find yourself, and the tree will show how everyone is related to you: your aunt, your cousin, your great-grandmother.</p><div class="picker" id="wp"></div><div class="field" id="wgen" hidden style="margin-top:14px"><span class="lbl">You are</span><div class="seg">' + genderChips('') + '</div></div></div>' +
      (S.demo ? '<p class="demo-note">This is a made-up family to look around. <button class="link" id="wown">Start your own family’s tree</button></p>' : '') +
      '<div class="m-foot"><button class="btn btn-line" id="wlook">Just looking</button><span class="grow"></span><button class="btn btn-green" id="wok">That is me</button></div>', function (m) {
      var wg = 'U';
      picker($('#wp', m), { placeholder: 'Type your name', allowNew: true, onChange: function (v) { chosen = v; $('#wgen', m).hidden = !(v && !v.id); } });
      wireGender($('#wgen .seg', m), function (g2) { wg = g2; });
      $('#wlook', m).onclick = function () { store.set('me', null); store.set('looked', true); closeModal(); };
      var wo = $('#wown', m); if (wo) wo.onclick = function () { store.set('looked', true); closeModal(); setView('more'); setTimeout(function () { var c = $('.start-own'); if (c) c.scrollIntoView({ behavior: 'smooth' }); }, 80); };
      $('#wok', m).onclick = function () {
        if (!chosen) { $('#wp input', m) && $('#wp input', m).focus(); return; }
        if (chosen.id) { closeModal(); setMe(chosen.id); S.fitted = false; setView('tree'); return; }
        S.who = chosen.name; store.set('who', S.who);
        closeModal();
        var ops = [{ op: 'addPerson', person: { id: R.uid('p'), name: chosen.name, gender: wg, living: true } }];
        commit(ops, 'Welcome. Now add someone you remember.').then(function (ok) {
          if (ok) { setMe(ops[0].person.id); S.fitted = false; setView('tree'); setTimeout(function () { store.set('did:grow', true); growFlow(ops[0].person.id); }, 500); }
        });
      };
    });
  }
  function startWithMe() {
    openModal(head('Let us start with you') + '<div class="m-body"><label class="field"><span>Your full name</span><input class="input" id="sm" maxlength="120" placeholder="For example, Ekaette Etim"></label><div class="row2"><label class="field"><span>Born (optional)</span><input class="input" id="smb" maxlength="20" placeholder="e.g. 1990"></label><div class="field"><span class="lbl">You are</span><div class="seg" id="smg"><button type="button" class="chip" data-g="F" aria-pressed="false">A woman</button><button type="button" class="chip" data-g="M" aria-pressed="false">A man</button></div></div></div></div><div class="m-foot"><button class="btn btn-primary" id="smok">Plant the tree</button></div>', function (m) {
      var g = 'U';
      $('#smg', m).onclick = function (e) { var b = e.target.closest('[data-g]'); if (!b) return; g = b.dataset.g; $$('[data-g]', m).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); };
      $('#smok', m).onclick = function () {
        var n = $('#sm', m).value.trim(); if (!n) { $('#sm', m).focus(); return; }
        if (!S.who) { S.who = n; store.set('who', n); }
        var id = R.uid('p');
        closeModal();
        commit([{ op: 'addPerson', person: { id: id, name: n, gender: g, born: $('#smb', m).value.trim(), living: true } }], 'Your tree is planted.').then(function (ok) {
          if (ok) { setMe(id); S.fitted = false; renderTree(); setTimeout(function () { store.set('did:grow', true); growFlow(id); }, 400); }
        });
      };
    });
  }
  function showCodeGate() {
    var g = document.createElement('div'); g.className = 'gate';
    g.innerHTML = '<div class="gate-card">' + LOGO.replace('<svg', '<svg width="64" height="64"') + '<h1>This family tree is private</h1><p>Type the family code. Ask the relative who sent you the link if you do not have it.</p><label class="field"><span>Family code</span><input class="input" id="gc" autocomplete="off"></label><div id="gerr"></div><button class="btn btn-green" id="gok" style="width:100%;margin-top:6px">Open the tree</button></div>';
    document.body.appendChild(g);
    function go() {
      S.code = $('#gc', g).value.trim();
      $('#gok', g).disabled = true;
      api.load().then(function (p) { store.set('code', S.code); g.remove(); takePayload(p); renderAll(); afterLoad(); })
        .catch(function (e) { $('#gerr', g).innerHTML = '<div class="err">' + (errText(e).indexOf('CODE') >= 0 ? 'That code is not right. Check the spelling and try again.' : esc(errText(e))) + '</div>'; })
        .finally(function () { $('#gok', g).disabled = false; });
    }
    $('#gok', g).onclick = go; $('#gc', g).onkeydown = function (e) { if (e.key === 'Enter') go(); };
    setTimeout(function () { $('#gc', g).focus(); }, 50);
  }

  // ---------- generations: soft bands behind each row, named from where you stand ----------
  var GEN_NAMES = { '-4': 'Great-great-grandparents', '-3': 'Great-grandparents', '-2': 'Grandparents', '-1': 'Parents', '0': 'Your generation', '1': 'Children', '2': 'Grandchildren', '3': 'Great-grandchildren' };
  function genBands(L) {
    var rows = {}, myGen = null; S.genLabels = [];
    L.nodes.forEach(function (n) { rows[n.y] = rows[n.y] || { y: n.y, x0: Infinity, x1: -Infinity, gen: n.gen }; rows[n.y].x0 = Math.min(rows[n.y].x0, n.x); rows[n.y].x1 = Math.max(rows[n.y].x1, n.x + L.W); if (n.id === S.me) myGen = n.gen; });
    var ys = Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }), out = '';
    ys.forEach(function (y, i) {
      var r = rows[y], label = myGen === null ? 'Generation ' + (i + 1) : (GEN_NAMES[String(r.gen - myGen)] || (r.gen < myGen ? (myGen - r.gen) + ' generations back' : (r.gen - myGen) + ' generations on'));
      out += '<rect class="band' + (i % 2 ? ' alt' : '') + (myGen !== null && r.gen === myGen ? ' mine' : '') + '" x="-4000" y="' + (y - 30) + '" width="' + (L.width + 8000) + '" height="' + (L.H + 60) + '"/>';
      S.genLabels.push({ y: y, label: label, mine: myGen !== null && r.gen === myGen });
    });
    return out;
  }
  // tap a line to hear what it means
  function edgeSay(id) {
    var ids = String(id).split('+'), d = S.data;
    var t = ids.map(function (x) { var l = d.links[x]; return l ? R.sentence(d, l) : ''; }).filter(Boolean);
    if (t.length === 2) { var a = d.links[ids[0]], b = d.links[ids[1]]; return d.people[a.from].name + ' and ' + d.people[b.from].name + ' are the parents of ' + d.people[a.to].name; }
    return t.join('. ');
  }
  function showBubble(text, x, y) {
    var b = $('#bubble'); if (!b) { b = document.createElement('div'); b.id = 'bubble'; b.className = 'bubble'; $('#v-tree').appendChild(b); }
    b.textContent = text; b.style.left = x + 'px'; b.style.top = y + 'px'; b.classList.add('on');
    clearTimeout(S.bubbleT); S.bubbleT = setTimeout(function () { b.classList.remove('on'); }, 3800);
  }
  // where the tree opens: you, or the eldest generation at a size you can read
  function startView() {
    if (S.me && S.data.people[S.me]) return focusOn(S.me, false, 1);
    var r = canvasRect(), pad = 60, k = Math.min((r.width - pad * 2) / Math.max(S.L.width, 1), (r.height - pad * 2 - 60) / Math.max(S.L.height, 1));
    if (k >= 0.75) return fit();
    var top = S.L.nodes.filter(function (n) { return n.gen === 0; }), mid = top.length ? top.reduce(function (s, n) { return s + n.x; }, 0) / top.length + S.L.W / 2 : S.L.width / 2;
    k = phone() ? 0.8 : 0.95;
    S.cam = { k: k, x: r.width / 2 - mid * k, y: 150 };
    applyCam();
  }
  function phone() { return window.innerWidth <= 760; }

  // ---------- close-up: one person and the people around them ----------
  function walkTo(id) { if (!S.data.people[id]) return; if (S.walk && S.walk !== id) { S.trail = (S.trail || []).filter(function (x) { return x !== S.walk; }).concat([S.walk]).slice(-6); } S.walk = id; renderWalk(); var el = $('#v-walk'); if (el) el.scrollTop = 0; }
  function walkStart() {
    if (S.walk && S.data.people[S.walk]) return S.walk;
    if (S.me && S.data.people[S.me]) return S.me;
    var L = S.L || R.layout(S.data, {}), top = L.nodes.filter(function (n) { return n.gen === 0; });
    return top.length ? top[0].id : Object.keys(S.data.people)[0];
  }
  function renderWalk() {
    var el = $('#walkbody'), d = S.data;
    if (!Object.keys(d.people).length) { el.innerHTML = '<div class="page"><p class="lede">The tree is empty. Start with yourself.</p><button class="btn btn-primary" data-act="startme">Start with me</button></div>'; return; }
    var id = S.walk = walkStart(), p = d.people[id], kin = S.me ? R.kinship(d, S.me, id) : '';
    var chip = function (x, sub) { var q = d.people[x]; return '<button class="wchip" data-walk="' + esc(x) + '">' + avatar(q) + '<span><b>' + esc(q.name) + '</b><small>' + esc(sub) + '</small></span></button>'; };
    var sec = function (title, ids, word, subFn) {
      return '<section class="wsec"><div class="wsec-h"><h3>' + title + '</h3><button class="btn btn-soft btn-sm" data-addrel="' + word + '" data-id="' + esc(id) + '">' + ICON.plus.replace('<svg', '<svg width="14" height="14"') + ' Add</button></div>' +
        (ids.length ? '<div class="wrow">' + ids.map(function (x) { return chip(x, subFn(x)); }).join('') + '</div>' : '<p class="muted">Nobody added yet.</p>') + '</section>';
    };
    var w = function (rel, x) { return cap(R.word(rel, d.people[x].gender)) + (R.years(d.people[x]) ? ' · ' + R.years(d.people[x]) : ''); };
    var parents = R.parents(d, id), partners = R.partners(d, id), sibs = R.siblings(d, id), kids = R.children(d, id).sort(function (a, b) { return (R.yearOf(d.people[a].born) || 9999) - (R.yearOf(d.people[b].born) || 9999); });
    var trail = (S.trail || []).filter(function (x) { return d.people[x] && x !== id; });
    el.innerHTML = '<div class="page walk">' +
      (trail.length ? '<nav class="trail" aria-label="Where you have been">' + trail.map(function (x) { return '<button data-walk="' + esc(x) + '">' + esc(d.people[x].name.split(' ')[0]) + '</button>'; }).join('<span>›</span>') + '</nav>' : '') +
      sec('Parents', parents, 'parent', function (x) { return w('parent', x); }) +
      '<div class="wme' + (R.isLate(p) ? ' late' : '') + '">' + avatar(p) + '<div><h2>' + esc(p.name) + '</h2><p>' + esc([R.years(p), p.place].filter(Boolean).join(' · ')) + '</p>' + (kin ? '<span class="d-kin">' + esc(kin === 'you' ? 'This is you' : 'Your ' + kin.replace(/^your /, '')) + '</span>' : '') +
        '<div class="wme-b"><button class="btn btn-green btn-sm" data-act="open" data-id="' + esc(id) + '">Their page</button><button class="btn btn-line btn-sm" data-act="show" data-id="' + esc(id) + '">Show on the map</button></div></div></div>' +
      sec(partners.length > 1 ? 'Partners' : 'Partner', partners, 'partner', function (x) { return w('partner', x); }) +
      sec('Brothers and sisters', sibs.map(function (s2) { return s2.id; }), 'sibling', function (x) { var s3 = sibs.filter(function (z) { return z.id === x; })[0]; return (s3.half ? 'Half-' + R.word('sibling', d.people[x].gender) : cap(R.word('sibling', d.people[x].gender))) + (R.years(d.people[x]) ? ' · ' + R.years(d.people[x]) : ''); }) +
      sec('Children', kids, 'child', function (x) { return w('child', x); }) + '</div>';
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  // ---------- grow your family: a few easy questions, one at a time ----------
  function growFlow(focus) {
    focus = focus || S.me;
    if (!focus || !S.data.people[focus]) { whoAreYou(); return; }
    var st = { skip: {}, added: 0, multi: null };
    function nm(id) { return id === S.me ? 'you' : S.data.people[id].name.split(' ')[0]; }
    function poss(id) { return id === S.me ? 'your' : S.data.people[id].name.split(' ')[0] + '’s'; }
    function parentOf(id, g) { return R.parents(S.data, id).filter(function (x) { return S.data.people[x].gender === g; })[0]; }
    function next() {
      var d = S.data, qs = [];
      [['F', 'mother'], ['M', 'father']].forEach(function (g) { if (!parentOf(focus, g[0])) qs.push({ key: g[1], word: g[1], b: focus, q: cap(poss(focus)) + ' ' + g[1] + '?', ask: 'Who is ' + poss(focus) + ' ' + g[1] + '?' }); });
      R.parents(d, focus).forEach(function (pp) {
        if (R.isPlaceholder(d.people[pp])) return;
        [['F', 'mother'], ['M', 'father']].forEach(function (g) { if (!parentOf(pp, g[0])) qs.push({ key: pp + g[1], word: g[1], b: pp, ask: 'Who was ' + d.people[pp].name.split(' ')[0] + '’s ' + g[1] + '?' }); });
      });
      if (!R.partners(d, focus).length) qs.push({ key: 'partner', word: 'partner', b: focus, ask: focus === S.me ? 'Are you married, or with someone? Who?' : 'Who is ' + nm(focus) + ' married to?', kindQ: true });
      qs.push({ key: 'sibling', word: 'sibling', b: focus, ask: focus === S.me ? 'Do you have brothers or sisters? Add one at a time.' : 'Brothers or sisters of ' + nm(focus) + '?', multi: true });
      qs.push({ key: 'child', word: 'child', b: focus, ask: focus === S.me ? 'Do you have children? Add one at a time.' : 'Children of ' + nm(focus) + '?', multi: true });
      return qs.filter(function (q) { return !st.skip[q.key]; })[0];
    }
    function step() {
      var q = next();
      if (!q) return finish();
      var pick = null, born = '', living = null, gender = q.word === 'sibling' || q.word === 'child' ? null : 'x';
      var words = q.word === 'sibling' ? [['sister', 'Sister'], ['brother', 'Brother']] : q.word === 'child' ? [['daughter', 'Daughter'], ['son', 'Son']] : q.word === 'partner' ? [['wife', 'Wife'], ['husband', 'Husband'], ['partner', 'Partner']] : null;
      var word = words ? words[0][0] : q.word;
      openModal(head(esc(q.ask)) + '<div class="m-body"><div class="gdots">' + (st.added ? '<span class="pill">' + st.added + ' added so far</span>' : '<span class="muted">A few easy questions. Skip any you do not know.</span>') + '</div>' +
        (words ? '<div class="seg" id="gw">' + words.map(function (x, i) { return '<button type="button" class="chip" data-w="' + x[0] + '" aria-pressed="' + (i === 0) + '">' + x[1] + '</button>'; }).join('') + '</div>' : '') +
        '<div class="picker" id="gp" style="margin-top:12px"></div><div id="gmore"></div><div id="gerr"></div></div>' +
        '<div class="m-foot"><button class="btn btn-line" id="gskip">' + (q.multi && st.multi === q.key ? 'No more' : 'Skip') + '</button><span class="grow"></span><button class="btn btn-primary" id="gadd">' + (q.multi ? 'Add, then another' : 'Add') + '</button></div>', function (m) {
        picker($('#gp', m), { placeholder: 'Type their name', allowNew: true, onChange: function (v) {
          pick = v;
          var more = $('#gmore', m);
          if (v && !v.id) {
            more.innerHTML = '<div class="row2" style="margin-top:12px"><label class="field"><span>Born (a year is fine)</span><input class="input" id="gb" inputmode="numeric" maxlength="20" placeholder="e.g. 1952"></label><div class="field"><span class="lbl">Still with us?</span><div class="seg" id="gl"><button type="button" class="chip" data-l="yes" aria-pressed="false">Living</button><button type="button" class="chip" data-l="no" aria-pressed="false">Passed on</button></div></div></div>';
            $('#gb', m).oninput = function () { born = this.value; };
            $('#gl', m).onclick = function (e) { var b = e.target.closest('[data-l]'); if (!b) return; living = b.dataset.l === 'yes'; $$('[data-l]', m).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); };
          } else more.innerHTML = '';
        } });
        var gw = $('#gw', m); if (gw) gw.onclick = function (e) { var b = e.target.closest('[data-w]'); if (!b) return; word = b.dataset.w; $$('[data-w]', gw).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); };
        $('#gskip', m).onclick = function () { st.skip[q.key] = 1; st.multi = null; S.modalClose = null; closeModal(); setTimeout(step, 120); };
        $('#gadd', m).onclick = function () {
          if (!pick) { $('#gp input', m) && $('#gp input', m).focus(); return; }
          var a = pick.id ? { id: pick.id } : { name: pick.name, born: born, living: living };
          var ops, nv = R.needsVia(S.data, { word: word, a: a, b: { id: q.b } });
          try { ops = R.resolve(S.data, { a: a, word: word, b: { id: q.b }, kind: null, via: nv && nv.options[0] ? nv.options[0].value : null }); R.applyOps(S.data, ops, S.who || 'x'); }
          catch (e) { $('#gerr', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; return; }
          S.modalClose = null; closeModal();
          commit(ops).then(function (ok) {
            if (ok) { st.added++; if (q.multi) st.multi = q.key; else st.skip[q.key] = 1; toast('Added. Thank you.'); }
            setTimeout(step, 250);
          });
        };
      });
      S.modalClose = function () { /* closing the window ends the questions */ };
    }
    function finish() {
      openModal(head(st.added ? 'Your tree grew by ' + st.added + (st.added === 1 ? ' person' : ' people') : 'That is all for now') + '<div class="m-body"><p style="margin:0;line-height:1.55">The rest of the family remembers what you do not. Send them the link, and ask them to add what they know.</p></div>' +
        '<div class="m-foot"><button class="btn btn-line" data-cancel>Done</button><span class="grow"></span><button class="btn btn-green" id="ginv">Invite relatives</button></div>', function (m) {
        $('#ginv', m).onclick = function () { closeModal(); invite(); };
      });
    }
    if (!S.who) return askName().then(step, function () {});
    step();
  }

  // ---------- inviting and asking the family ----------
  function inviteUrl() { return FAM || REMOTE ? shareLink() : location.href.split('#')[0]; }
  // WhatsApp is how most families share, so it opens straight away
  function sendText(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); }
  function inviteText() { return 'I am growing our family tree on Roots. Tap to see it and add what you remember: ' + inviteUrl() + (S.hasCode ? ' (I will send you the family word.)' : ''); }
  function invite() {
    store.set('did:invite', true);
    sendText(inviteText());
  }
  function askFor(gp) {
    var p = S.data.people[gp.id], n = p ? p.name : 'someone';
    var q = gp.kind === 'parents' ? 'Do you know who ' + n + '’s parents were?' : gp.kind === 'name' ? 'Do you know the name of ' + (describe(gp.id) || 'this relative') + '?' : gp.kind === 'born' ? 'Do you know when ' + n + ' was born?' : 'Do you have a story about ' + n + '?';
    sendText(q + ' Add it to our family tree: ' + inviteUrl());
  }

  // ---------- voice memories ----------
  function recordVoice(id) {
    if (!window.MediaRecorder || !navigator.mediaDevices) { toast('This browser cannot record sound. Try Chrome or Safari on your phone.', true); return; }
    var rec = null, chunks = [], blob = null, t0 = 0, tick = null, max = S.demo ? 45 : 180, stream = null;
    openModal(head('Record a memory of ' + esc(S.data.people[id].name)) + '<div class="m-body"><p style="margin:0 0 14px;color:var(--muted);line-height:1.5">Tell a story, sing their song, or say what you remember. Up to ' + (max / 60 >= 1 ? Math.round(max / 60) + ' minutes' : max + ' seconds') + '.</p>' +
      '<div class="recbox"><button class="recbtn" id="rb" aria-label="Start recording"><span></span></button><div class="rtime" id="rt">0:00</div></div><audio id="ra" controls hidden></audio>' +
      '<label class="field" style="margin-top:12px"><span>A few words about it (optional)</span><input class="input" id="rcap" maxlength="200" placeholder="For example, Grandma singing at Christmas"></label><div id="rerr"></div></div>' +
      '<div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><span class="grow"></span><button class="btn btn-primary" id="rsave" disabled>Save the memory</button></div>', function (m) {
      function stopAll() { if (rec && rec.state !== 'inactive') rec.stop(); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); clearInterval(tick); }
      S.modalClose = stopAll;
      $('#rb', m).onclick = function () {
        if (rec && rec.state === 'recording') { stopAll(); return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s2) {
          stream = s2; chunks = [];
          var opts = {}; ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].some(function (t) { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) { opts.mimeType = t; return true; } return false; });
          if (S.demo) opts.audioBitsPerSecond = 24000;
          rec = new MediaRecorder(stream, opts);
          rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
          rec.onstop = function () { blob = new Blob(chunks, { type: (rec.mimeType || 'audio/webm').split(';')[0] }); var a = $('#ra', m); a.src = URL.createObjectURL(blob); a.hidden = false; $('#rsave', m).disabled = false; $('#rb', m).classList.remove('on'); };
          rec.start(); t0 = Date.now(); $('#rb', m).classList.add('on');
          tick = setInterval(function () { var sec = Math.floor((Date.now() - t0) / 1000); $('#rt', m).textContent = Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2); if (sec >= max) stopAll(); }, 250);
        }).catch(function () { $('#rerr', m).innerHTML = '<div class="err">Roots could not use the microphone. Allow it in your browser settings and try again.</div>'; });
      };
      $('#rsave', m).onclick = function () {
        if (!blob) return;
        var b = this; b.disabled = true; b.textContent = 'Saving…';
        var go = function () {
          api.voice(blob).then(function (ref) {
            S.modalClose = null; closeModal();
            commit([{ op: 'addMemory', id: id, text: $('#rcap', m).value.trim(), audio: ref }], 'Your voice is in the tree now. Thank you.');
          }).catch(function (e) { b.disabled = false; b.textContent = 'Save the memory'; $('#rerr', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; });
        };
        if (!S.who) askName().then(go, function () { b.disabled = false; b.textContent = 'Save the memory'; }); else go();
      };
    });
  }
  function audioHtml(a) {
    if (/^data:audio/.test(a)) return '<audio controls preload="none" src="' + esc(a) + '"></audio>';
    if (/^drive:/.test(a)) return '<audio controls preload="none" src="https://drive.google.com/uc?export=download&id=' + esc(a.slice(6)) + '"></audio>';
    if (/^media:/.test(a)) return '<button class="btn btn-soft btn-sm" data-media="' + esc(a.slice(6)) + '">▶ Play the recording</button>';
    return '';
  }
  function playMedia(btn) {
    btn.disabled = true; btn.textContent = 'Loading…';
    rpc('roots_media', { t: FAM, code: S.code, m: btn.dataset.media }).then(function (r) {
      var bin = atob(r.b64), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var au = document.createElement('audio'); au.controls = true; au.src = URL.createObjectURL(new Blob([arr], { type: r.mime })); btn.replaceWith(au); au.play().catch(function () {});
    }).catch(function () { btn.disabled = false; btn.textContent = 'Could not play it. Try again'; });
  }

  // ---------- birthdays and remembrance days ----------
  function dayLine(u) {
    var p = S.data.people[u.id], n = p.name, when = u.inDays === 0 ? 'today' : u.inDays === 1 ? 'tomorrow' : 'in ' + u.inDays + ' days';
    if (u.kind === 'birthday') return R.isLate(p) ? n + ' would have been ' + u.years + ' ' + when : u.years !== null && u.years < 130 ? n + ' turns ' + u.years + ' ' + when : n + '’s birthday is ' + when;
    return 'Remembering ' + n + (u.years ? ', who passed on ' + (u.inDays === 0 ? 'on this day ' : '') + u.years + ' years ago' + (u.inDays ? ', ' + when : '') : ', ' + when);
  }
  function todayBanner() {
    var el = $('#today'); if (!el) return;
    var list = R.upcoming(S.data, new Date(), 0).filter(function (u) { return !(u.kind === 'birthday' && u.years !== null && u.years > 129); });
    // in the last days of the month, a gentle ask for news for the newsletter
    var day = new Date().getDate(), mk = 'newsAsk:' + monthName(1);
    if (!S.demo && day >= 22 && !store.get(mk, false) && !thisMonthNews().some(function (x) { return S.who && R.norm(x.who) === R.norm(S.who); }) && (!list.length || store.get('todaySeen', '') === new Date().toDateString())) {
      el.innerHTML = '<div class="today"><span class="today-i">📰</span><span><button class="link" data-act="sharenews">Any news for the ' + monthName(1) + ' newsletter?</button></span><button class="icon-btn small" data-act="newsaskx" aria-label="Hide">' + ICON.x + '</button></div>';
      return;
    }
    if (!list.length || store.get('todaySeen', '') === new Date().toDateString()) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="today">' + '<span class="today-i">' + (list[0].kind === 'birthday' ? '🎂' : '🕯️') + '</span><span>' + list.slice(0, 2).map(function (u) { return '<button class="link" data-act="open" data-id="' + esc(u.id) + '">' + esc(dayLine(u)) + '</button>'; }).join('<br>') + '</span><button class="icon-btn small" data-act="todayx" aria-label="Hide">' + ICON.x + '</button></div>';
  }

  // ---------- first steps ----------
  function firstSteps() {
    var el = $('#steps'); if (!el) return;
    if (store.get('stepsDone', false) || !Object.keys(S.data.people).length) { el.innerHTML = ''; return; }
    var steps = [
      ['Find yourself in the tree', !!S.me, 'findme'],
      ['Grow it with a few questions', !!store.get('did:grow', false), 'grow'],
      ['Share a memory or a voice note', !!store.get('did:memory', false), 'memory'],
      ['Invite relatives', !!store.get('did:invite', false), 'invite']
    ];
    if (steps.every(function (x) { return x[1]; })) { store.set('stepsDone', true); el.innerHTML = ''; return; }
    var open = store.get('stepsOpen', false);
    el.innerHTML = '<div class="steps' + (open ? ' open' : '') + '"><button class="steps-h" data-act="stepstoggle"><b>First steps</b><span>' + steps.filter(function (x) { return x[1]; }).length + ' of ' + steps.length + '</span></button>' +
      (open ? '<ol>' + steps.map(function (x) { return '<li class="' + (x[1] ? 'done' : '') + '"><button data-act="step" data-v="' + x[2] + '">' + x[0] + '</button></li>'; }).join('') + '</ol><button class="link small" data-act="stepsx">Hide these</button>' : '') + '</div>';
  }

  // ---------- start your own tree ----------
  function startOwnHtml() {
    return '<div class="settings-card start-own"><h3>Start your family’s own tree</h3><p>It is free and ready in a minute.</p>' +
      (HOSTED ? '<button class="btn btn-primary" data-act="newtree">Start our family tree</button>' : '') +
      '<details class="own-opt"><summary>Keep it in your own Google Sheet instead</summary><p>For families who want the tree in their own Google account.</p><ol class="own-steps">' +
        '<li>' + (CFG.sheetTemplate ? '<a href="' + esc(CFG.sheetTemplate) + '" target="_blank" rel="noopener">Make a copy of the Roots Sheet</a>.' : 'Make a Google Sheet and paste in the Roots script (the <a href="https://github.com/kankyumana/roots#set-it-up-for-your-family-about-5-minutes-free" target="_blank" rel="noopener">guide</a> shows how).') + '</li>' +
        '<li>In the copy, choose <b>Extensions → Apps Script</b>, then <b>Deploy → New deployment → Web app</b>. Set who has access to <b>Anyone</b>, and copy the link.</li>' +
        '<li>Paste the link here.</li></ol>' +
        '<div class="row2"><input class="input" id="treeIn" placeholder="https://script.google.com/macros/s/…/exec"><button class="btn btn-green" id="treeGo">Open the tree</button></div><div id="treeErr"></div></details></div>';
  }
  function wireStartOwn() { /* the buttons go through data-act */ }
  // a new family tree, all inside the app
  function newTree() {
    var g = 'U';
    openModal(head('Start your family tree') + '<div class="m-body">' +
      '<label class="field"><span>Family name</span><input class="input" id="nfam" maxlength="80" placeholder="The Etim family"></label>' +
      '<label class="field"><span>Your full name</span><input class="input" id="nme" maxlength="120" placeholder="Ekaette Etim"></label>' +
      '<div class="field"><span class="lbl">You are</span><div class="seg" id="ngen">' + genderChips('') + '</div></div>' +
      '<details class="field"><summary>Keep the tree to family only (optional)</summary><label class="field" style="margin-top:10px"><span>Family word</span><input class="input" id="ncode" maxlength="40" placeholder="A word relatives type once"></label><p class="hint">Relatives type it once on their phone. Without it, anyone with the link can see the tree.</p></details>' +
      '<div id="nerr"></div></div><div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-primary" id="ngo">Plant our tree</button></div>', function (m) {
      wireGender($('#ngen', m), function (v) { g = v; });
      $('#ngo', m).onclick = function () {
        var fam = $('#nfam', m).value.trim(), me = $('#nme', m).value.trim(), code = $('#ncode', m).value.trim();
        if (!fam) { $('#nfam', m).focus(); return; }
        if (!me) { $('#nme', m).focus(); return; }
        var bt = this; bt.disabled = true; bt.textContent = 'Planting…';
        var key = ownerKey();
        rpc('roots_create', { name: fam, code: code }).then(function (id) { return rpc('roots_claim', { t: id, owner: key }).then(function () { return id; }); }).then(function (id) {
          var ns = 'roots:fam-' + String(id).slice(0, 13) + ':';
          try { localStorage.setItem(ns + 'owner', JSON.stringify(key)); } catch (e) {}
          try { localStorage.setItem(ns + 'code', JSON.stringify(code)); localStorage.setItem(ns + 'newme', JSON.stringify({ name: me, gender: g })); localStorage.setItem(ns + 'who', JSON.stringify(me)); } catch (e) {}
          location.href = location.pathname + '?fam=' + id;
        }).catch(function (e) { bt.disabled = false; bt.textContent = 'Plant our tree'; $('#nerr', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; });
      };
    });
  }
  // copy a Sheet tree into one Roots keeps
  function moveToApp() {
    confirmBox('Move ' + esc(S.familyName) + ' into the app?', 'Roots makes a new tree with everyone in this one, and opens it. Share the new link with the family from then on. ' + (S.hasCode ? 'It keeps the same family word.' : ''), 'Move it').then(function (y) {
      if (!y) return;
      sync(true);
      var json = JSON.stringify({ app: 'roots', version: 1, exported: new Date().toISOString(), people: S.data.people, links: S.data.links });
      var key = ownerKey();
      rpc('roots_create', { name: S.familyName || 'Our family', code: S.code || '' }).then(function (id) { return rpc('roots_claim', { t: id, owner: key }).then(function () { return id; }); }).then(function (id) {
        var ns = 'roots:fam-' + String(id).slice(0, 13) + ':';
        try { localStorage.setItem(ns + 'owner', JSON.stringify(key)); } catch (e) {}
        try {
          localStorage.setItem(ns + 'code', JSON.stringify(S.code || ''));
          localStorage.setItem(ns + 'import', json);
          if (S.who) localStorage.setItem(ns + 'who', JSON.stringify(S.who));
          if (S.me) localStorage.setItem(ns + 'me', JSON.stringify(S.me));
          localStorage.setItem('roots:toured', '1');
        } catch (e) {}
        location.href = location.pathname + '?fam=' + id;
      }).catch(function (e) { sync(false); toast(errText(e), true); });
    });
  }
  // joining with a link or code a relative sent
  function joinTree() {
    openModal(head('Open your family’s tree') + '<div class="m-body"><p class="hint" style="margin-top:0">Paste the link a relative sent you on WhatsApp. If your family’s tree is in a Google Sheet, paste its web app link (it ends in /exec).</p><input class="input" id="jl" placeholder="Paste the link here"><div id="jerr"></div></div><div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-green" id="jgo">Open it</button></div>', function (m) {
      $('#jgo', m).onclick = function () {
        var t = $('#jl', m).value.trim(), f = t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i), tr = treeUrl(t) || treeUrl(decodeURIComponent((t.match(/[?&]tree=([^&]+)/) || [])[1] || ''));
        if (f) location.href = location.pathname + '?fam=' + f[0];
        else if (tr) location.href = location.pathname + '?tree=' + encodeURIComponent(treeId(tr));
        else $('#jerr', m).innerHTML = '<div class="err">That does not look like a Roots link. Ask the relative to send it again.</div>';
      };
    });
  }
  // the first screen when no tree is open yet
  function landing() {
    var last = null; try { last = JSON.parse(localStorage.getItem('roots:last') || 'null'); } catch (e) {}
    var el = document.createElement('div'); el.className = 'landing'; el.id = 'landing';
    el.innerHTML = '<div class="land-card">' + LOGO.replace('<svg', '<svg width="64" height="64"') + '<h1>Roots</h1><p>Your family tree, grown together. Everyone adds the people and stories they remember, right from their phone.</p>' +
      (last && last.url ? '<a class="btn btn-primary land-btn" href="' + esc(last.url) + '">Open ' + esc(last.name || 'our family tree') + '</a>' : '') +
      (HOSTED ? '<button class="btn ' + (last ? 'btn-soft' : 'btn-primary') + ' land-btn" data-act="newtree">Start our family tree</button>' : '') +
      '<button class="btn btn-soft land-btn" data-act="join">I have a link from family</button>' +
      '<button class="btn btn-line land-btn" data-act="demo">Look around an example family</button>' +
      '<p class="land-small">Free, and kept for your family alone.</p></div>';
    document.body.appendChild(el);
  }
  function rememberTree() {
    if (!FAM && !REMOTE) return;
    try { localStorage.setItem('roots:last', JSON.stringify({ url: shareLink(), name: S.familyName })); } catch (e) {}
  }

  // ---------- family news ----------
  function monthName(add) { var d = new Date(); return R.MONTH_NAMES[new Date(d.getFullYear(), d.getMonth() + (add || 0), 1).getMonth()]; }
  function loadNews() {
    if (!api.news) return Promise.resolve([]);
    return api.news().then(function (list) { S.news = list || []; return S.news; }).catch(function () { S.news = S.news || []; return S.news; });
  }
  function thisMonthNews() { var st = new Date(new Date().getFullYear(), new Date().getMonth(), 1); return (S.news || []).filter(function (n) { return new Date(n.at) >= st; }); }
  function imgSrc(src) { return /^media:/.test(src) ? '' : src; }
  function newsHtml() {
    if (S.news === undefined) { loadNews().then(function () { if (S.view === 'grow') renderGrow(); }); }
    var list = thisMonthNews(), next = monthName(1);
    return '<div class="newsbox"><div class="news-h"><div><b>📰 News for the ' + next + ' newsletter</b><small>It goes to everyone on the list on 1 ' + next + '. New babies, weddings, new jobs, trips, good photos.</small></div>' +
      '<button class="btn btn-primary btn-sm" data-act="sharenews">Share news</button></div>' +
      (list.length ? list.map(function (n) {
        var mine = S.who && R.norm(n.who) === R.norm(S.who), about = n.person && S.data.people[n.person] ? ' · about ' + esc(S.data.people[n.person].name) : '';
        return '<div class="newsitem"><div class="ni-h"><b>' + esc(n.who) + '</b><small>' + esc(ago(n.at)) + about + '</small>' + (mine ? '<button class="link small" data-unnews="' + esc(n.id) + '">Take down</button>' : '') + '</div>' +
          (n.text ? '<p>' + esc(n.text) + '</p>' : '') + ((n.images || []).length ? '<div class="ni-pics">' + n.images.map(function (im) { return /^media:/.test(im) ? '<img data-media-img="' + esc(im.slice(6)) + '" alt="">' : '<img src="' + esc(im) + '" alt="">'; }).join('') + '</div>' : '') + '</div>';
      }).join('') : '<p class="hint" style="margin:6px 0 0">Nothing shared yet this month.</p>') +
      '<div class="news-f"><button class="link small" data-act="previewnews">See what the newsletter will look like</button></div></div>';
  }
  function wireNews(el) {
    $$('[data-unnews]', el).forEach(function (b) { b.onclick = function () { confirmBox('Take this down?', 'It will not go in the newsletter.', 'Take it down', true).then(function (y) { if (y) api.removeNews(b.dataset.unnews).then(function (l) { S.news = l; renderGrow(); }).catch(function (e) { toast(errText(e), true); }); }); }; });
    $$('[data-media-img]', el).forEach(function (im) {
      S.imgCache = S.imgCache || {};
      var id = im.dataset.mediaImg;
      if (S.imgCache[id]) { im.src = S.imgCache[id]; return; }
      rpc('roots_media', { t: FAM, code: S.code, m: id }).then(function (r) { if (r) { S.imgCache[id] = 'data:' + r.mime + ';base64,' + r.b64; im.src = S.imgCache[id]; } }).catch(function () {});
    });
  }
  // shrink a photo on the phone before it is sent, so it is quick to upload and to email
  function shrinkPhoto(file) {
    return new Promise(function (ok, no) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.8).split(',')[1]);
      };
      img.onerror = function () { no(new Error('That file is not a photo Roots can read.')); };
      img.src = url;
    });
  }
  function shareNews() {
    var photos = [], person = null, next = monthName(1);
    openModal(head('Share news with the family') + '<div class="m-body"><p class="hint" style="margin-top:0">It goes in the ' + next + ' newsletter and shows here for everyone in the tree.</p>' +
      '<textarea class="input" id="nt" rows="4" maxlength="2000" placeholder="For example: Ifiok passed her final exams and starts work at the hospital in January."></textarea>' +
      '<div class="field" style="margin-top:12px"><span class="lbl">Who is it about? (optional)</span><div class="picker" id="np"></div></div>' +
      '<div class="pics" id="npics"></div><label class="btn btn-line btn-sm" style="cursor:pointer;margin-top:10px">📷 Add a photo<input type="file" id="nf" accept="image/*" multiple hidden></label><div id="nerr"></div></div>' +
      '<div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-primary" id="ngo">Share it</button></div>', function (m) {
      picker($('#np', m), { placeholder: 'Type a name', allowNew: false, onChange: function (v) { person = v && v.id; } });
      var draw = function () { $('#npics', m).innerHTML = photos.map(function (b, i) { return '<span class="pic"><img src="data:image/jpeg;base64,' + b + '" alt=""><button type="button" data-rm="' + i + '" aria-label="Remove">✕</button></span>'; }).join(''); $$('[data-rm]', m).forEach(function (x) { x.onclick = function () { photos.splice(+x.dataset.rm, 1); draw(); }; }); };
      $('#nf', m).onchange = function () {
        var files = Array.prototype.slice.call(this.files).slice(0, 3 - photos.length);
        Promise.all(files.map(shrinkPhoto)).then(function (bs) { photos = photos.concat(bs).slice(0, 3); draw(); }).catch(function (e) { $('#nerr', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; });
        this.value = '';
      };
      $('#ngo', m).onclick = function () {
        var t = $('#nt', m).value.trim();
        if (!t && !photos.length) { $('#nt', m).focus(); return; }
        var go = function () {
          var bt = $('#ngo', m); bt.disabled = true; bt.textContent = 'Sharing…';
          api.addNews(t, person, photos).then(function (l) { S.news = l; closeModal(); setView('grow'); toast('Shared. It goes in the ' + next + ' newsletter.'); })
            .catch(function (e) { bt.disabled = false; bt.textContent = 'Share it'; $('#nerr', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; });
        };
        if (!S.who) askName().then(go, function () {}); else go();
      };
    });
  }
  function previewNews() {
    var now = new Date(), month = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    // the preview shows this month's news, the way it will arrive on the 1st
    var fake = JSON.parse(JSON.stringify(S.data)), st = new Date(now.getFullYear(), now.getMonth() - 1, 15).toISOString();
    var news = thisMonthNews().map(function (n) { return { who: n.who, text: n.text, person: n.person, images: (n.images || []).map(function (im) { return /^media:/.test(im) ? ((S.imgCache || {})[im.slice(6)] || '') : im; }).filter(Boolean) }; });
    Object.keys(fake.people).forEach(function (id) { var p = fake.people[id]; if (p.at && new Date(p.at) >= new Date(now.getFullYear(), now.getMonth(), 1)) p.at = st; else if (p.at) p.at = '2000-01-01T00:00:00Z'; });
    var m = RootsNews.newsletter(fake, { family: S.familyName, month: new Date(month.getTime()), news: news, link: shareLink() });
    // the newsletter covers the month before it is sent, so shift "this month" into place
    openModal(head('The ' + monthName(1) + ' newsletter') + '<div class="m-body"><p class="hint" style="margin-top:0">A preview. More news can still be added until it goes out on the 1st.</p><iframe class="nl-frame" id="nlf" title="Newsletter preview"></iframe></div>', function (md) { $('#nlf', md).srcdoc = m.html; });
  }

  // ---------- two records, side by side, before you decide ----------
  function compare(a, b) {
    var d = S.data;
    var col = function (id) {
      var p = d.people[id];
      var rel = function (lbl, ids) { return ids.length ? '<div class="cmp-r"><span>' + lbl + '</span>' + ids.map(function (x) { return esc(d.people[x].name); }).join(', ') + '</div>' : ''; };
      return '<div class="cmp-c">' + avatar(p) + '<b>' + esc(p.name) + '</b><small>' + esc([R.years(p), p.place].filter(Boolean).join(' · ') || 'No dates yet') + '</small>' +
        rel('Parents', R.parents(d, id, R.PARENT_KINDS)) + rel('Partners', R.partnerLinks(d, id).map(function (l) { return R.other(l, id); })) +
        rel('Children', R.children(d, id, R.PARENT_KINDS)) + rel('Brothers and sisters', R.siblings(d, id).map(function (s2) { return s2.id; })) +
        (p.bornPlace ? '<div class="cmp-r"><span>Born in</span>' + esc(p.bornPlace) + '</div>' : '') + (p.occupation ? '<div class="cmp-r"><span>Work</span>' + esc(p.occupation) + '</div>' : '') +
        '<div class="cmp-r"><span>Added by</span>' + esc(p.by || 'someone') + (p.at ? ', ' + esc(ago(p.at)) : '') + '</div></div>';
    };
    openModal(head('Are these the same person?') + '<div class="m-body"><div class="cmp">' + col(a) + col(b) + '</div></div>' +
      '<div class="m-foot"><button class="btn btn-line" id="cno">Two different people</button><span class="grow"></span><button class="btn btn-green" id="cyes">Same person, merge them</button></div>', function (m) {
      $('#cno', m).onclick = function () { closeModal(); commit([{ op: 'notSame', a: a, b: b }], 'Got it. They stay as two people.'); };
      $('#cyes', m).onclick = function () { closeModal(); if (S.me === b) setMe(a); commit([{ op: 'merge', keep: a, drop: b }], 'Merged into one.'); };
    });
  }

  // ---------- coming back after a while ----------
  function welcomeBack() {
    var last = store.get('lastSeen', 0), now = Date.now();
    store.set('lastSeen', now);
    if (!last || now - last < 21 * 86400000) return;
    var since = new Date(last), acts = (S.activity || []).filter(function (a) { return new Date(a.when) > since; });
    var people = acts.filter(function (a) { return /^added /.test(a.what) || /^said /.test(a.what); }).length;
    if (!acts.length) return;
    setTimeout(function () { toast('Welcome back. ' + acts.length + (acts.length === 1 ? ' change' : ' changes') + ' since you were last here' + (people ? ', including new people' : '') + '. See them under More.'); }, 900);
  }

  // ---------- family name ----------
  // the person who starts a tree keeps a key in their browser; only they can rename it
  function ownerKey() { var a = new Uint8Array(24); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function checkKeeper() {
    if (!FAM) return;
    var key = store.get('owner', '');
    rpc('roots_owner', { t: FAM, owner: key || 'x' }).then(function (r) {
      // a tree started before keepers existed: the first person to open it from their own browser after this becomes its keeper
      if (r === 'none') { key = key || ownerKey(); return rpc('roots_claim', { t: FAM, owner: key }).then(function (r2) { if (r2 === 'yes') store.set('owner', key); return r2; }); }
      return r;
    }).then(function (r) { S.keeper = r === 'yes'; if (S.view === 'more') renderMore(); }).catch(function () {});
  }
  function renameFamily() {
    openModal(head('Change the family name') + '<div class="m-body"><input class="input" id="fn" maxlength="80" value="' + esc(S.familyName) + '"><div id="fnerr"></div></div><div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-green" id="fngo">Save</button></div>', function (m) {
      $('#fngo', m).onclick = function () {
        var n = $('#fn', m).value.trim(); if (!n) { $('#fn', m).focus(); return; }
        if (S.demo) { store.set('famName', n); S.familyName = n; closeModal(); renderAll(); toast('Saved.'); return; }
        rpc('roots_rename', { t: FAM, code: S.code || '', nm: n, owner: store.get('owner', '') }).then(function () { S.familyName = n; closeModal(); renderAll(); rememberTree(); toast('Saved.'); })
          .catch(function (e) { $('#fnerr', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; });
      };
    });
  }
  // ---------- keeper: family word and undoing a mistake ----------
  function setCode() {
    openModal(head(S.hasCode ? 'Change the family word' : 'Set a family word') + '<div class="m-body"><p class="hint" style="margin-top:0">Relatives type it once on each phone. Use at least six letters; two words together work well, like “mango tree”. Leave it empty to open the tree to anyone with the link.</p><input class="input" id="cw" maxlength="40" autocomplete="off"><div id="cwerr"></div></div><div class="m-foot"><button class="btn btn-line" data-cancel>Cancel</button><button class="btn btn-green" id="cwgo">Save</button></div>', function (m) {
      $('#cwgo', m).onclick = function () {
        var w = $('#cw', m).value.trim();
        rpc('roots_set_code', { t: FAM, code: S.code || '', owner: store.get('owner', ''), newcode: w }).then(function (msg) {
          S.code = w; store.set('code', w); S.hasCode = !!w; closeModal(); renderMore(); toast(msg);
        }).catch(function (e) { $('#cwerr', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; });
      };
    });
  }
  function showHistory() {
    openModal(head('Undo a big mistake') + '<div class="m-body"><p class="hint" style="margin-top:0">Roots keeps the tree as it was before each of the last 60 changes. Put it back to one of them. Changes made after it are undone.</p><div id="hl">Loading…</div></div>', function (m) {
      rpc('roots_history_list', { t: FAM, code: S.code || '', owner: store.get('owner', '') }).then(function (list) {
        $('#hl', m).innerHTML = list.length ? '<div class="viewlist">' + list.slice(0, 30).map(function (h) { return '<button class="viewopt" data-h="' + esc(h.id) + '"><b>Before ' + esc(h.who) + '’s change, ' + esc(ago(h.at)) + '</b><small>' + h.people + ' people in the tree then</small></button>'; }).join('') + '</div>' : '<p class="hint">Nothing to undo yet.</p>';
        $$('[data-h]', m).forEach(function (b) { b.onclick = function () {
          confirmBox('Put the tree back?', 'The tree goes back to how it was then. The way it is now is kept too, so you can change your mind.', 'Put it back').then(function (y) {
            if (!y) return;
            rpc('roots_restore', { t: FAM, code: S.code || '', owner: store.get('owner', ''), h: b.dataset.h }).then(function (p) { takePayload(p); S.fitted = false; renderAll(); toast('The tree is back as it was.'); }).catch(function (e) { toast(errText(e), true); });
          });
        }; });
      }).catch(function (e) { $('#hl', m).innerHTML = '<div class="err">' + esc(errText(e)) + '</div>'; });
    });
  }
  // ---------- many ticks at once ----------
  function saveMet() {
    var ops = Object.keys(S.metPick || {}).filter(function (id) { var was = (S.data.people[id].met || []).map(R.norm).indexOf(R.norm(S.who)) >= 0; return was !== S.metPick[id]; }).map(function (id) { return { op: 'meet', id: id, on: S.metPick[id] }; });
    S.metMode = false; S.metPick = {};
    if (!ops.length) { renderPeople(); return; }
    commit(ops, 'Saved ' + ops.length + (ops.length === 1 ? ' tick.' : ' ticks.'));
  }
  // ---------- light and dark ----------
  function applyTheme() {
    var t = localStorage.getItem('roots:theme') || 'light';
    var dark = t === 'dark' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', !!dark);
    var mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.setAttribute('content', dark ? '#0F1A13' : '#FBF3E8');
  }
  function setTheme(t) { try { localStorage.setItem('roots:theme', t); } catch (e) {} applyTheme(); if (S.view === 'more') renderMore(); }
  applyTheme();
  if (window.matchMedia) try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { /* older browsers */ }

  // ---------- just looking: the tree alone, and a gentle wander through it ----------
  function immerse(on) {
    document.body.classList.toggle('immersive', on);
    if (on) { closeDrawer(); setView('tree'); setTimeout(fit, 80); if (document.documentElement.requestFullscreen && phone()) document.documentElement.requestFullscreen().catch(function () {}); }
    else { wander(false); if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); setTimeout(function () { applyCam(); }, 60); }
  }
  function wander(on) {
    S.wandering = on; clearTimeout(S.wanderT);
    var b = $('#wanderBtn'); if (b) b.textContent = on ? 'Stop wandering' : 'Wander through the family';
    var cap = $('#immCap');
    if (!on) { if (cap) cap.classList.remove('on'); return; }
    var ids = Object.keys(S.data.people).filter(function (id) { return !R.isPlaceholder(S.data.people[id]) && !(S.L && S.L.hidden[id]); });
    if (!ids.length) return;
    var stepW = function () {
      if (!S.wandering) return;
      var id = ids[Math.floor(Math.random() * ids.length)], p = S.data.people[id];
      focusOn(id, true, phone() ? 0.95 : 1.1);
      var quote = (p.private ? '' : ((p.memories || []).filter(function (mm) { return mm.text && !mm.correction && mm.text.length < 140; })[0] || {}).text || (p.facts || [])[0] || (p.bio || '').slice(0, 140)) || '';
      var kin = S.me ? R.kinship(S.data, S.me, id) : '';
      cap.innerHTML = '<b>' + esc(p.name) + '</b>' + (kin && kin !== 'you' ? ' · <span>your ' + esc(kin.replace(/^your /, '')) + '</span>' : '') + (R.years(p) ? '<small>' + esc(R.years(p)) + (p.place ? ' · ' + esc(p.place) : '') + '</small>' : '') + (quote ? '<i>“' + esc(quote) + '”</i>' : '');
      cap.classList.add('on');
      S.wanderT = setTimeout(stepW, 6500);
    };
    stepW();
  }

  // ---------- family fun ----------
  function funHtml() {
    var d = S.data, f = R.funFacts(d), nm = function (id) { return '<button class="funname" data-act="open" data-id="' + esc(id) + '">' + esc(d.people[id].name.split(' ')[0]) + '</button>'; };
    var list = function (ids, max) { var s2 = ids.slice(0, max || 6).map(nm).join(', '); return s2 + (ids.length > (max || 6) ? ' and ' + (ids.length - (max || 6)) + ' more' : ''); };
    var cards = [];
    f.hobbies.slice(0, 2).forEach(function (h) { cards.push(['🎯', 'Same hobby', list(h.ids) + ' all love ' + esc(h.hobby) + '. Someone start a group chat.']); });
    if (f.eldest) cards.push(['🌳', 'Our eldest', nm(f.eldest) + ' is ' + R.ageOf(d.people[f.eldest]) + '. The tree grows from people like this.']);
    if (f.mostKids) cards.push(['👨‍👩‍👧‍👦', 'Fullest house', nm(f.mostKids[0]) + ' has ' + f.mostKids[1] + ' children in the tree.']);
    f.twins.slice(0, 2).forEach(function (t) { var dm = R.dayMonth(d.people[t[0]].born); cards.push(['🎂', 'Birthday twins', list(t) + ' share a birthday: ' + dm.d + ' ' + R.MONTH_NAMES[dm.m - 1] + '. One cake, many candles.']); });
    if (f.name) cards.push(['📛', 'Favourite name', 'There are ' + f.name.ids.length + ' people called ' + esc(f.name.name) + ': ' + list(f.name.ids) + '.']);
    if (f.towns[0]) cards.push(['📍', 'Home town', f.towns[0].ids.length + ' people were born in ' + esc(f.towns[0].town) + '.']);
    if (f.sameYear[0]) { var sy = f.sameYear.sort(function (a, b) { return b.ids.length - a.ids.length; })[0]; cards.push(['🗓️', 'Born the same year', list(sy.ids) + ' were all born in ' + sy.year + '.']); }
    if (!cards.length) return '';
    return '<div class="sec-t">Family fun</div><div class="funrow">' + cards.map(function (c) { return '<div class="fun"><div class="fun-ic">' + c[0] + '</div><b>' + c[1] + '</b><p>' + c[2] + '</p></div>'; }).join('') + '</div>';
  }
  // ---------- the year and day they were born ----------
  // a few things that happened around then, at home and in the world, and well known people born that year
  var YEARS = {
    1900: ['Funmilayo Ransome-Kuti was born'], 1904: ['Nnamdi Azikiwe was born'], 1909: ['Obafemi Awolowo was born'],
    1914: ['Northern and Southern Nigeria were joined into one country'], 1918: ['the First World War ended'],
    1929: ['women in the east rose up in the Aba Women’s War'], 1930: ['Chinua Achebe was born'], 1931: ['Flora Nwapa was born'],
    1934: ['Wole Soyinka was born'], 1938: ['Fela Anikulapo-Kuti was born'], 1939: ['the Second World War began'],
    1944: ['Buchi Emecheta was born'], 1945: ['the Second World War ended'], 1948: ['University College Ibadan opened, Nigeria’s first university'],
    1956: ['oil was found at Oloibiri', 'Queen Elizabeth II visited Nigeria'], 1957: ['Ghana became independent'],
    1958: ['Things Fall Apart was published'], 1959: ['Ben Okri was born'], 1960: ['Nigeria became independent on 1 October'],
    1963: ['Nigeria became a republic', 'the Organisation of African Unity was founded'], 1966: ['two coups changed who led Nigeria'],
    1967: ['the civil war began'], 1969: ['people walked on the moon for the first time'], 1970: ['the civil war ended'],
    1971: ['Nigeria joined OPEC'], 1973: ['the naira and kobo replaced the pound'], 1976: ['Abuja was chosen as the new capital', 'Nigeria grew from 12 to 19 states'],
    1977: ['Lagos hosted FESTAC 77', 'Chimamanda Ngozi Adichie was born'], 1979: ['the Second Republic began'], 1980: ['the Super Eagles won the Africa Cup of Nations for the first time, in Lagos'],
    1983: ['a coup ended the Second Republic'], 1986: ['Wole Soyinka won the Nobel Prize in Literature'], 1987: ['Akwa Ibom State was created'],
    1989: ['the Berlin Wall fell'], 1990: ['Nelson Mandela walked free'], 1991: ['Abuja became the capital', 'Burna Boy was born'],
    1993: ['the 12 June election was annulled'], 1994: ['Nigeria won the Africa Cup of Nations', 'Nelson Mandela became president of South Africa'],
    1996: ['the Super Eagles won Olympic gold in Atlanta'], 1999: ['Nigeria returned to democracy'], 2007: ['the first iPhone came out'],
    2008: ['Barack Obama was elected in America'], 2013: ['the Super Eagles won the Africa Cup of Nations'], 2020: ['the world stayed home for Covid-19', 'young people marched in the EndSARS protests']
  };
  function bornFacts(p) {
    var y = R.yearOf(p.born); if (!y) return '';
    var out = [], day = R.bornOn(p.born);
    if (day) out.push('Born on a ' + day + '.');
    var near = [];
    [y, y - 1, y + 1].forEach(function (yy) { (YEARS[yy] || []).forEach(function (t) { near.push((yy === y ? 'That year, ' : yy < y ? 'The year before, ' : 'The year after, ') + t + '.'); }); });
    out = out.concat(near.slice(0, 3));
    var same = Object.keys(S.data.people).filter(function (x) { return S.data.people[x] !== p && R.yearOf(S.data.people[x].born) === y && !R.isPlaceholder(S.data.people[x]); });
    if (same.length) out.push('Also born in ' + y + ': ' + same.slice(0, 4).map(function (x) { return S.data.people[x].name.split(' ')[0]; }).join(', ') + '.');
    if (!out.length) return '';
    return '<div class="bornfacts"><b>When ' + esc(p.name.split(' ')[0]) + ' was born</b><ul>' + out.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
  }

  // ---------- a short tutorial ----------
  var TOUR = [
    ['🌳', 'This is your family', 'Each circle is a person. Lines join parents to children, and partners to each other. Tap any line to hear what it means.'],
    ['👆', 'Move around like a map', 'Drag with one finger to move. Pinch with two fingers to zoom. The square button fits everyone back on the screen.'],
    ['👤', 'Tap a person', 'Their page opens with their story, family and dates. Swipe it down, tap the tree, or press Back to close it.'],
    ['➕', 'Add who you remember', 'On anyone’s page, tap Parent, Partner, Child or Sibling. Add several children of one couple at once. A first name is enough.'],
    ['👀', 'Choose what you see', 'Tap Showing at the top to see only your ancestors, your descendants or your close family. Tap ✕ to see everyone again.'],
    ['💬', 'Bring the family in', 'Share the tree on WhatsApp. Relatives fill in what you do not know, and tick off who they have met.']
  ];
  function tutorial() {
    var i = 0;
    localStorage.setItem('roots:toured', '1');
    var draw = function (m) {
      var t = TOUR[i];
      $('.m-body', m).innerHTML = '<div class="tour"><div class="tour-ic">' + t[0] + '</div><h3>' + t[1] + '</h3><p>' + t[2] + '</p><div class="tour-dots">' + TOUR.map(function (_, k) { return '<span' + (k === i ? ' class="on"' : '') + '></span>'; }).join('') + '</div></div>';
      $('#tback', m).style.visibility = i ? 'visible' : 'hidden';
      $('#tnext', m).textContent = i === TOUR.length - 1 ? 'Start' : 'Next';
    };
    openModal(head('How Roots works') + '<div class="m-body"></div><div class="m-foot"><button class="btn btn-line" id="tback">Back</button><span class="grow"></span><button class="btn btn-green" id="tnext">Next</button></div>', function (m) {
      draw(m);
      $('#tback', m).onclick = function () { if (i > 0) { i--; draw(m); } };
      $('#tnext', m).onclick = function () { if (i < TOUR.length - 1) { i++; draw(m); } else closeModal(); };
      var sx = 0; m.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
      m.addEventListener('touchend', function (e) { var dx = e.changedTouches[0].clientX - sx; if (dx < -50 && i < TOUR.length - 1) { i++; draw(m); } else if (dx > 50 && i > 0) { i--; draw(m); } });
    });
  }

  // ---------- family views: everyone, or one part of the family, always labelled ----------
  var VIEWS = [
    ['all', 'Everyone', 'The whole family, every branch'],
    ['line', 'Family line', 'Parents, grandparents and further back, brothers and sisters, children and grandchildren'],
    ['ancestors', 'Ancestors', 'Parents, grandparents, great-grandparents and further back'],
    ['descendants', 'Descendants', 'Children, grandchildren and everyone after them'],
    ['household', 'Close family', 'Parents, brothers and sisters, partners and children']
  ];
  function viewName(vw) {
    if (!vw || vw.kind === 'all') return 'Everyone';
    var p = S.data.people[vw.id], who2 = p ? (vw.id === S.me ? 'Your' : p.name.split(' ')[0] + '’s') : '';
    var v = VIEWS.filter(function (x) { return x[0] === vw.kind; })[0];
    return who2 + ' ' + (v ? v[1].toLowerCase() : '');
  }
  function viewLabel() {
    var b = $('#viewpick'); if (!b) return;
    var all = !S.vw || S.vw.kind === 'all';
    b.innerHTML = '<small>Showing</small> <b>' + esc(viewName(S.vw)) + '</b> ' + (all ? '▾' : '<span class="vx" data-act="viewall" aria-label="Show everyone">✕</span>');
    b.classList.toggle('on', !all);
  }
  function pickView(forId) {
    var whoId = forId || (S.vw && S.vw.id) || S.me || S.sel;
    var p = whoId && S.data.people[whoId];
    openModal(head('What would you like to see?') + '<div class="m-body">' +
      '<div class="field"><span class="lbl">Whose family</span><div class="picker" id="vwho"></div></div>' +
      '<div class="viewlist">' + VIEWS.map(function (v) { return '<button class="viewopt" data-vk="' + v[0] + '"><b>' + (v[0] === 'all' ? v[1] : '<span class="vname">' + esc(p ? (whoId === S.me ? 'Your' : p.name.split(' ')[0] + '’s') : 'Their') + '</span> ' + v[1].toLowerCase()) + '</b><small>' + v[2] + '</small></button>'; }).join('') + '</div></div>', function (m) {
      var pk = picker($('#vwho', m), { placeholder: 'Type a name', allowNew: false, onChange: function (v2) { if (v2 && v2.id) { whoId = v2.id; var nm2 = whoId === S.me ? 'Your' : S.data.people[whoId].name.split(' ')[0] + '’s'; $$('.vname', m).forEach(function (x) { x.textContent = nm2; }); } } });
      if (p) pk.set({ id: whoId });
      $$('[data-vk]', m).forEach(function (b) { b.onclick = function () {
        var k = b.dataset.vk;
        if (k !== 'all' && !whoId) { toast('Pick whose family first.', true); return; }
        S.vw = k === 'all' ? { kind: 'all' } : { kind: k, id: whoId };
        closeModal(); closeDrawer(); store.set('closeup', false); setView('tree'); S.fitted = false;
        requestAnimationFrame(function () { if (S.vw.id) focusOn(S.vw.id, false, phone() ? 0.8 : 0.95); else startView(); });
      }; });
    });
  }

  // ---------- start ----------
  function afterLoad() {
    setView('tree'); rememberTree(); checkKeeper();
    if ($('#landing')) return;
    intro();
  }
  function intro() {
    if (QS.get('news') !== null) { setView('grow'); setTimeout(shareNews, 300); return; }
    if (QS.get('unsub') && FAM) { rpc('roots_unsubscribe', { t: FAM, email: QS.get('unsub') }).then(function (m) { toast(m); }).catch(function (e) { toast(errText(e), true); }); }
    welcomeBack();
    var imp = null; try { imp = localStorage.getItem(NS + 'import'); } catch (e) {}
    if (imp && !Object.keys(S.data.people).length) {
      try { localStorage.removeItem(NS + 'import'); } catch (e) {}
      sync(true);
      api.importBackup(imp).then(function (p) { takePayload(p); S.fitted = false; renderAll(); toast('Your tree is in the app now. Share this new link with the family.'); })
        .catch(function (e) { try { localStorage.setItem(NS + 'import', imp); } catch (x) {} toast(errText(e), true); }).finally(function () { sync(false); });
      return;
    }
    var nm = store.get('newme', null);
    if (nm && !Object.keys(S.data.people).length) {
      store.del('newme');
      var id = R.uid('p');
      commit([{ op: 'addPerson', person: { id: id, name: nm.name, gender: nm.gender || 'U', living: true } }], 'Your tree is planted.').then(function (ok) {
        if (!ok) return;
        setMe(id); S.fitted = false; renderTree();
        setTimeout(function () { store.set('did:grow', true); growFlow(id); }, 400);
      });
      return;
    }
    var toured = localStorage.getItem('roots:toured');
    if (!toured && Object.keys(S.data.people).length) { setTimeout(function () { tutorial(); S.modalClose = function () { if (!S.me && !store.get('looked', false)) setTimeout(whoAreYou, 250); }; }, 350); return; }
    if (!S.me && !store.get('looked', false)) setTimeout(whoAreYou, 350);
  }
  function start() {
    shell();
    var seenDemo = false; try { seenDemo = sessionStorage.getItem('roots:demo') === '1'; } catch (e) {}
    if (!GAS && !REMOTE && !FAM && QS.get('demo') === null && !seenDemo) landing();
    $('#cards').innerHTML = '';
    $('#v-tree').classList.add('on');
    var loading = document.createElement('div'); loading.className = 'loading'; loading.id = 'loading';
    loading.style.cssText = 'position:absolute;inset:0;z-index:8;background:var(--cream)';
    loading.innerHTML = '<div><svg class="sprout" viewBox="0 0 48 48">' + LOGO.replace(/^<svg[^>]*>/, '').replace('</svg>', '') + '</svg><div>Gathering the family…</div></div>';
    $('#v-tree').appendChild(loading);
    api.load().then(function (p) { takePayload(p); loading.remove(); renderAll(); afterLoad(); })
      .catch(function (e) { loading.remove(); if (errText(e).indexOf('CODE') >= 0) showCodeGate(); else { loading.innerHTML = '<div>Could not open the tree.<br><small>' + esc(errText(e)) + '</small></div>'; $('#v-tree').appendChild(loading); } });
    if (GAS || REMOTE || FAM) setInterval(function () {
      if (document.hidden || S.busy || $('#modal').classList.contains('on') || S.editing) return;
      api.version().then(function (v) { if (v && v !== S.version) reload(true); }).catch(function () {});
    }, 45000);
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.installEv = e; if (S.view === 'more') renderMore(); });
  // installable like an app on the Roots website
  if (!GAS && 'serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) { try { navigator.serviceWorker.register('sw.js'); } catch (e) { /* fine without */ } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
