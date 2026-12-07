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
  var NS = 'roots:' + (GAS ? 'here' : REMOTE ? 'tree-' + treeId(REMOTE).slice(-16) : 'demo') + ':';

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
  var DEMO_KEY = 'demo-v1';
  function post(body) {
    return fetch(REMOTE, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error('The family tree did not answer (' + r.status + ').'); return r.json(); })
      .then(function (j) { if (!j || !j.ok) throw new Error((j && j.error) || 'Something went wrong.'); return j.data; });
  }
  var api = REMOTE ? {
    load: function () { return post({ a: 'data', code: S.code }); },
    save: function (ops) { return post({ a: 'save', code: S.code, ops: ops, who: S.who }); },
    version: function () { return post({ a: 'version', code: S.code }); },
    subscribe: function (name, email) { return post({ a: 'subscribe', code: S.code, name: name, email: email }); },
    importBackup: function (json) { return post({ a: 'import', code: S.code, json: json, who: S.who }); }
  } : GAS ? {
    load: function () { return call('getData', S.code).then(JSON.parse); },
    save: function (ops) { return call('saveChanges', S.code, JSON.stringify(ops), S.who).then(JSON.parse); },
    version: function () { return call('getVersion', S.code); },
    subscribe: function (name, email) { return call('subscribe', S.code, name, email); },
    importBackup: function (json) { return call('importBackup', S.code, json, S.who).then(JSON.parse); }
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
    subscribe: function () { return Promise.resolve('In the demo nothing is sent. On your family’s copy this adds you to the morning email.'); },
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
          '<div id="canvas"><div id="stage"><svg id="edges"></svg><div id="cards"></div></div></div>' +
          '<div class="tree-search picker" id="treeSearch"></div>' +
          '<details class="legend" id="legend"><summary>What the lines mean</summary>' +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#1F4A2B" stroke-width="2.4"/>', 'Child by birth') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#1F4A2B" stroke-width="2.4" stroke-dasharray="9 6"/>', 'Adopted') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#F2913A" stroke-width="2.8" stroke-dasharray="1 7" stroke-linecap="round"/>', 'Raised them') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#C0233F" stroke-width="2.4" stroke-dasharray="10 6"/>', 'Through the mother only') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#C9DB48" stroke-width="6" stroke-linecap="round"/>', 'Married or partners') +
            lg('<line x1="2" y1="5" x2="42" y2="5" stroke="#B9B29E" stroke-width="3" stroke-dasharray="6 6"/>', 'Divorced or separated') +
            lg('<ellipse cx="22" cy="5" rx="12" ry="3.5" fill="none" stroke="#E8B931" stroke-width="2.4"/>', 'Remembered with love') +
          '</details>' +
          '<div class="zoom"><button class="icon-btn" data-act="zin" aria-label="Zoom in">' + ICON.plus + '</button><button class="icon-btn" data-act="zout" aria-label="Zoom out">' + ICON.minus + '</button><button class="icon-btn" data-act="fit" aria-label="See the whole tree">' + ICON.fit + '</button><button class="icon-btn" data-act="findme" aria-label="Find me">' + ICON.me + '</button></div>' +
          '<div id="empty"></div>' +
        '</section>' +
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
    S.view = v;
    $$('.tab').forEach(function (t) { t.setAttribute('aria-selected', t.dataset.tab === v ? 'true' : 'false'); });
    $$('.view').forEach(function (el) { el.classList.toggle('on', el.id === 'v-' + v); });
    if (v === 'people') renderPeople();
    if (v === 'grow') renderGrow();
    if (v === 'more') renderMore();
    if (v === 'tree') { renderTree(); }
  }
  function renderAll() {
    $('#famName').textContent = S.familyName;
    document.title = S.familyName + ' · Roots';
    var g = R.gaps(S.data).filter(function (x) { return x.kind === 'name' || x.kind === 'parents'; }).length + R.possibleDuplicates(S.data).length;
    var gc = $('#growCount'); gc.hidden = !g; gc.textContent = g > 99 ? '99+' : g;
    renderTree();
    if (S.view === 'people') renderPeople();
    if (S.view === 'grow') renderGrow();
    if (S.view === 'more') renderMore();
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
    var L = S.L = R.layout(d, { collapsed: S.collapsed });
    var W = L.W, H = L.H;
    var stage = $('#stage');
    stage.style.width = (L.width + 200) + 'px'; stage.style.height = (L.height + 200) + 'px';
    var svg = $('#edges');
    svg.setAttribute('width', L.width + 200); svg.setAttribute('height', L.height + 200);
    var paths = '';
    L.edges.forEach(function (e) {
      if (e.type === 'partner') {
        if (e.adjacent) {
          var xa = Math.min(e.x1, e.x2) + W / 2 - 4, xb = Math.max(e.x1, e.x2) - W / 2 + 4;
          paths += '<path class="e-partner e-' + e.kind + '" d="M' + xa + ' ' + e.y1 + 'H' + xb + '"/>';
        } else {
          var top = e.y1 - H / 2 - 6, peak = top - 34;
          paths += '<path class="e-partner e-far e-' + e.kind + '" d="M' + e.x1 + ' ' + top + 'C' + e.x1 + ' ' + peak + ',' + e.x2 + ' ' + peak + ',' + e.x2 + ' ' + top + '"/>';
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
    });
    svg.innerHTML = paths;
    var html = '';
    L.nodes.forEach(function (n) {
      var p = d.people[n.id];
      var kin = S.me ? R.kinship(d, S.me, n.id) : '';
      var kids = R.children(d, n.id, R.PARENT_KINDS).length;
      var cls = 'card' + (R.isLate(p) ? ' late' : '') + (R.isPlaceholder(p) ? ' ghost' : '') + (n.id === S.me ? ' me' : '') + (n.id === S.sel ? ' sel' : '');
      var sub = [R.years(p), p.place].filter(Boolean).join(' · ');
      html += '<div class="' + cls + '" data-id="' + esc(n.id) + '" role="button" tabindex="0" style="left:' + n.x + 'px;top:' + n.y + 'px" aria-label="' + esc(p.name + (kin ? ', your ' + kin.replace(/^your /, '') : '')) + '">' +
        avatar(p) + '<span class="c-txt"><span class="c-name">' + esc(p.name) + '</span>' +
        (sub ? '<span class="c-sub" style="display:block">' + esc(sub) + '</span>' : '') +
        (kin && kin !== 'you' ? '<span class="c-kin">' + esc(kin.replace(/^your /, '')) + '</span>' : kin === 'you' ? '<span class="c-kin">you</span>' : '') + '</span>' +
        (p.otherParentNote && R.parents(d, n.id).length === 1 ? '<span class="c-badge" title="Other birth parent">' + esc(otherParentLabel(p)) + '</span>' : '') +
        (kids ? '<button class="fold" data-fold="' + esc(n.id) + '" aria-label="' + (S.collapsed[n.id] ? 'Show' : 'Hide') + ' ' + kids + ' children">' + (S.collapsed[n.id] ? '+' + kids : '–') + '</button>' : '') +
        '</div>';
    });
    $('#cards').innerHTML = html;
    if (!S.fitted && S.view === 'tree') { S.fitted = true; requestAnimationFrame(function () { if (S.me && S.data.people[S.me]) focusOn(S.me, false, 0.85); else fit(); }); }
    else applyCam();
  }
  function otherParentLabel(p) {
    var parent = S.data.people[R.parents(S.data, p.id)[0]];
    var w = parent && parent.gender === 'F' ? 'Father: ' : parent && parent.gender === 'M' ? 'Mother: ' : 'Other parent: ';
    return w + p.otherParentNote.replace(/\s*\(not in the tree\)\s*$/i, '');
  }
  function applyCam() { $('#stage').style.transform = 'translate(' + S.cam.x + 'px,' + S.cam.y + 'px) scale(' + S.cam.k + ')'; }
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
      var f = e.target.closest('[data-fold]');
      if (f) { var id = f.dataset.fold; S.collapsed[id] = !S.collapsed[id]; if (!S.collapsed[id]) delete S.collapsed[id]; store.set('collapsed', S.collapsed); renderTree(); return; }
      var c = e.target.closest('.card');
      if (c) openPerson(c.dataset.id);
    });
    cv.addEventListener('keydown', function (e) {
      var c = e.target.closest && e.target.closest('.card');
      if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPerson(c.dataset.id); }
    });
    window.addEventListener('resize', function () { if (S.view === 'tree') applyCam(); });
  }

  // ---------- global clicks ----------
  function wireGlobal() {
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-tab]');
      if (t) { setView(t.dataset.tab); return; }
      var a = e.target.closest('[data-act]');
      if (!a) return;
      var act = a.dataset.act;
      if (act === 'home') { e.preventDefault(); setView('tree'); fit(); }
      else if (act === 'add') openBuilder({});
      else if (act === 'zin') zoomAt(1.25);
      else if (act === 'zout') zoomAt(0.8);
      else if (act === 'fit') fit();
      else if (act === 'findme') { if (S.me) { setView('tree'); focusOn(S.me, true); } else whoAreYou(); }
      else if (act === 'startme') startWithMe();
      else if (act === 'open') { openPerson(a.dataset.id); }
      else if (act === 'show') { setView('tree'); closeDrawer(); setTimeout(function () { focusOn(a.dataset.id, true); }, 60); }
    });
    $('#scrim').addEventListener('click', function () { closeModal(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if ($('#modal').classList.contains('on')) closeModal(); else closeDrawer(); }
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
  function openModal(html, onReady) {
    var m = $('#modal'); m.innerHTML = html; m.classList.add('on'); $('#scrim').classList.add('on');
    var x = $('[data-close]', m); if (x) x.onclick = closeModal;
    $$('[data-cancel]', m).forEach(function (b) { b.onclick = closeModal; });
    if (onReady) onReady(m);
    var f = $('input:not([type=hidden]),textarea', m); if (f && window.innerWidth > 820) setTimeout(function () { f.focus(); }, 60);
  }
  function closeModal() {
    $('#modal').classList.remove('on'); $('#scrim').classList.remove('on');
    if (S.modalClose) { var f = S.modalClose; S.modalClose = null; f(); }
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
    var B = { a: pre.a || null, word: pre.word || null, b: pre.b || (S.me ? { id: S.me } : null), kind: null, via: null, born: '', living: null, otherParent: '' };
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
      var verb = B.word ? (wrd.rel === 'partner' && B.kind === 'divorced' ? 'was the ' + B.word + ' of' : 'is the ' + B.word + ' of') : 'is the ____ of';
      if (B.kind === 'raised' && wrd && wrd.rel === 'parent') verb = 'raised';
      if (B.kind === 'raised' && wrd && wrd.rel === 'child') verb = 'was raised by';
      $('#say', m).innerHTML = (B.a ? '<b>' + esc(nm(B.a)) + '</b>' : '<span class="blank">Someone</span>') + ' ' + esc(verb).replace('____', '<span class="blank">____</span>') + ' ' + (B.b ? '<b>' + esc(nm(B.b)) + '</b>' : '<span class="blank">someone</span>') + '.';
      // extra details for someone new
      var aMore = $('#aMore', m);
      if (B.a && !B.a.id) {
        if (!aMore.dataset.on) {
          aMore.dataset.on = '1';
          aMore.innerHTML = '<div class="row2" style="margin-top:12px"><label class="field"><span>Born (a year is fine)</span><input class="input" id="aBorn" inputmode="numeric" maxlength="20" placeholder="e.g. 1952"></label>' +
            '<div class="field"><span class="lbl">Are they still with us?</span><div class="seg" id="aLive"><button type="button" class="chip" data-l="yes" aria-pressed="false">Living</button><button type="button" class="chip" data-l="no" aria-pressed="false">Passed on</button><button type="button" class="chip" data-l="" aria-pressed="true">Not sure</button></div></div></div>';
          $('#aBorn', m).oninput = function () { B.born = this.value; };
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
      if (rel === 'partner') ex += '<div class="step-t">Are they…</div><div class="seg" data-q="kind">' + opt('married', 'Married') + opt('partner', 'Partners') + opt('divorced', 'Divorced or separated') + '</div>';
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
      var a = B.a.id ? { id: B.a.id } : { name: B.a.name, born: B.born, living: B.living };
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
    $('#drawer').classList.add('on');
    $$('.card.sel').forEach(function (c) { if (c.dataset.id !== id) c.classList.remove('sel'); });
    var c = $('.card[data-id="' + id + '"]'); if (c) c.classList.add('sel');
  }
  function closeDrawer() {
    $('#drawer').classList.remove('on'); S.sel = null; S.editing = false;
    $$('.card.sel').forEach(function (c) { c.classList.remove('sel'); });
  }
  function relRow(id, sub, linkId) {
    var p = S.data.people[id];
    return '<div class="rel">' + avatar(p) + '<button class="r-main" data-act="open" data-id="' + esc(id) + '"><span class="r-name">' + esc(p.name) + '</span><br><span class="r-sub">' + esc(sub) + '</span></button>' +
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
    if (pl.length) fam += '<div class="fam-g"><span class="lbl">Parents</span>' + pl.map(function (l) { return relRow(l.from, R.word('parent', d.people[l.from].gender) + ' · ' + (l.kind === 'raised' ? 'raised ' + (p.gender === 'M' ? 'him' : p.gender === 'F' ? 'her' : 'them') : kindTxt[l.kind]), l.id); }).join('') + '</div>';
    if (p.otherParentNote) fam += '<div class="fam-g"><span class="lbl">Other birth parent</span><div class="rel"><span class="av c2" aria-hidden="true">?</span><span class="r-main"><span class="r-name">' + esc(p.otherParentNote) + '</span><br><span class="r-sub">not in the tree</span></span></div></div>';
    if (pt.length) fam += '<div class="fam-g"><span class="lbl">' + (pt.length > 1 ? 'Partners' : 'Partner') + '</span>' + pt.map(function (l, i) { var o = R.other(l, id); return relRow(o, R.word('partner', d.people[o].gender) + (l.kind === 'divorced' ? ' · divorced or separated' : l.kind === 'partner' ? ' · partners' : '') + (pt.length > 1 ? ' · ' + ['first', 'second', 'third', 'fourth', 'fifth'][i] || '' : ''), l.id); }).join('') + '</div>';
    if (ch.length) fam += '<div class="fam-g"><span class="lbl">Children</span>' + ch.sort(function (a, b) { return (R.yearOf(d.people[a.to].born) || 9999) - (R.yearOf(d.people[b.to].born) || 9999); }).map(function (l) { return relRow(l.to, R.word('child', d.people[l.to].gender) + (l.kind !== 'birth' ? ' · ' + (l.kind === 'raised' ? 'raised by ' + (p.gender === 'M' ? 'him' : p.gender === 'F' ? 'her' : 'them') : 'adopted') : '') + (R.years(d.people[l.to]) ? ' · ' + R.years(d.people[l.to]) : ''), l.id); }).join('') + '</div>';
    if (sib.length) fam += '<div class="fam-g"><span class="lbl">Siblings</span>' + sib.map(function (s) { return relRow(s.id, (s.half ? 'half-' : '') + R.word('sibling', d.people[s.id].gender) + (s.half ? ' through ' + s.shared.map(function (x) { return d.people[x].name.split(' ')[0]; }).join(' & ') : '')); }).join('') + '</div>';
    if (!fam) fam = '<p style="color:var(--muted);margin:0 0 6px">No family linked yet.</p>';
    var mems = (p.memories || []).slice().reverse();
    var hasStory = p.bio || (p.facts || []).length || mems.length;
    dr.innerHTML = '<div class="d-scroll">' +
      '<div class="d-hero' + (late ? ' late' : '') + '"><button class="icon-btn d-close" data-dclose aria-label="Close">' + ICON.x + '</button>' + avatar(p) +
        '<div class="d-name">' + esc(p.name) + '</div>' + (p.otherNames ? '<div class="d-aka">also known as ' + esc(p.otherNames) + '</div>' : '') +
        (kin ? '<span class="d-kin">' + esc(kin === 'you' ? 'This is you' : 'Your ' + kin.replace(/^your /, '')) + '</span>' : '') +
        (late ? '<span class="d-mem">Remembered with love</span>' : '') + '</div>' +
      '<div class="d-sec"><div class="grid">' +
        cell('Born', p.born) + cell(late ? 'Passed on' : 'Status', late ? (p.died || 'Year not known') : p.living === true ? 'Living' : '') +
        cell('Age', age !== null && age >= 0 && age < 130 ? (late ? 'aged ' + age : String(age)) : '') + cell('Lives in', p.place) +
        cell('Work or calling', p.occupation) + cell('Gender', p.gender === 'F' ? 'Woman' : p.gender === 'M' ? 'Man' : '') +
      '</div></div>' +
      '<div class="d-sec"><h3><span class="grow">Family</span></h3>' + fam +
        '<div class="add-rel">' + ['parent', 'partner', 'child', 'sibling'].map(function (w) { return '<button class="btn btn-soft btn-sm" data-addrel="' + w + '">' + ICON.plus.replace('<svg', '<svg width="14" height="14"') + ' ' + w.charAt(0).toUpperCase() + w.slice(1) + '</button>'; }).join('') + '</div></div>' +
      '<div class="d-sec"><h3><span class="grow">Their story</span></h3>' +
        (p.bio ? '<p class="bio">' + esc(p.bio) + '</p>' : '') +
        ((p.facts || []).length ? '<ul class="facts" style="margin-bottom:14px">' + p.facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
        mems.map(function (mm) { return '<div class="memory"><p>' + esc(mm.text) + '</p><div class="by">' + esc(mm.by || 'Someone') + ' · ' + esc(ago(mm.at)) + '</div></div>'; }).join('') +
        (!hasStory ? '<p style="color:var(--muted);margin:0 0 12px">No stories yet. Be the first to add one.</p>' : '') +
        '<div class="catcher" id="catcher"><div class="q"><span id="cq"></span><button type="button" id="cnext">Another question</button></div>' +
        '<textarea class="input" id="ctext" rows="3" maxlength="4000" placeholder="Type what you remember. A few words is enough."></textarea>' +
        '<div class="acts"><button class="btn btn-soft btn-sm" id="cmem">Save as a memory</button><button class="btn btn-line btn-sm" id="cfact">Save as a short fact</button></div></div>' +
      '</div>' +
      '<div class="more"><button class="btn btn-green btn-sm" data-act="show" data-id="' + esc(id) + '">Show in the tree</button><button class="btn btn-line btn-sm" id="dedit">Edit details</button>' +
        (S.me !== id ? '<button class="btn btn-line btn-sm" id="dme">This is me</button>' : '') +
        '<button class="btn btn-line btn-sm" id="dmerge">Same person as…</button><button class="btn btn-danger btn-sm" id="drem">Remove</button></div>' +
      (p.by ? '<p class="log" style="padding:0 26px">First added by ' + esc(p.by) + (p.at ? ' · ' + esc(ago(p.at)) : '') + '</p>' : '') +
      '</div>';
    var qi = hash(id + new Date().toDateString()) % PROMPTS.length;
    $('#cq', dr).textContent = R.isPlaceholder(p) ? 'Do you know their name or anything about them?' : PROMPTS[qi];
    $('#cnext', dr).onclick = function () { qi = (qi + 1) % PROMPTS.length; $('#cq', dr).textContent = PROMPTS[qi]; };
    function saveStory(asFact) {
      var t = $('#ctext', dr).value.trim();
      if (!t) { $('#ctext', dr).focus(); return; }
      commit([{ op: 'addMemory', id: id, text: t, asFact: asFact }], asFact ? 'Fact saved.' : 'Memory saved. Thank you.');
    }
    $('#cmem', dr).onclick = function () { saveStory(false); };
    $('#cfact', dr).onclick = function () { saveStory(true); };
    $('[data-dclose]', dr).onclick = closeDrawer;
    $('#dedit', dr).onclick = function () { S.editing = true; renderEdit(id); };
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
  function renderEdit(id) {
    var p = S.data.people[id], dr = $('#drawer');
    var g = function (v) { return '<button type="button" class="chip" data-g="' + v + '" aria-pressed="' + (p.gender === v) + '">' + { F: 'Woman', M: 'Man', U: 'Not said' }[v] + '</button>'; };
    var lv = p.living === true ? 'yes' : p.living === false ? 'no' : '';
    var l = function (v, t) { return '<button type="button" class="chip" data-lv="' + v + '" aria-pressed="' + (lv === v) + '">' + t + '</button>'; };
    dr.innerHTML = '<div class="d-scroll"><div class="d-hero"><button class="icon-btn d-close" data-dclose aria-label="Close">' + ICON.x + '</button><div class="d-name">Edit details</div><div class="d-aka">Fill in what you know. Leave the rest for someone else.</div></div><form class="d-sec" id="ef" autocomplete="off">' +
      '<label class="field"><span>Full name</span><input class="input" name="name" maxlength="120" value="' + esc(p.name) + '"></label>' +
      '<label class="field"><span>Other names (maiden name, nickname, title)</span><input class="input" name="otherNames" maxlength="160" value="' + esc(p.otherNames) + '"></label>' +
      '<div class="field"><span class="lbl">Gender</span><div class="seg">' + g('F') + g('M') + g('U') + '</div></div>' +
      '<div class="field"><span class="lbl">Are they still with us?</span><div class="seg">' + l('yes', 'Living') + l('no', 'Passed on') + l('', 'Not sure') + '</div></div>' +
      '<div class="row2"><label class="field"><span>Born</span><input class="input" name="born" maxlength="40" placeholder="1952 or 3 May 1952" value="' + esc(p.born) + '"></label><label class="field"><span>Passed on</span><input class="input" name="died" maxlength="40" value="' + esc(p.died) + '"></label></div>' +
      '<div class="row2"><label class="field"><span>Lives or lived in</span><input class="input" name="place" maxlength="160" value="' + esc(p.place) + '"></label><label class="field"><span>Work or calling</span><input class="input" name="occupation" maxlength="160" value="' + esc(p.occupation) + '"></label></div>' +
      '<label class="field"><span>Their story in a few lines</span><textarea class="input" name="bio" maxlength="4000">' + esc(p.bio) + '</textarea></label>' +
      '<label class="field"><span>Short facts (one per line)</span><textarea class="input" name="facts" maxlength="6000">' + esc((p.facts || []).join('\n')) + '</textarea></label>' +
      '<label class="field"><span>Other birth parent, if not in the tree</span><input class="input" name="otherParentNote" maxlength="160" value="' + esc(p.otherParentNote) + '"></label>' +
      '<label class="field"><span>Photo link (Google Drive share link or any https image)</span><input class="input" name="photo" maxlength="500" placeholder="https://" value="' + esc(p.photo) + '"></label>' +
      '<div style="display:flex;gap:10px;margin-top:6px"><button class="btn btn-green" type="submit">Save</button><button class="btn btn-line" type="button" id="ecancel">Cancel</button></div></form></div>';
    var gender = p.gender, living = lv;
    $$('[data-g]', dr).forEach(function (b) { b.onclick = function () { gender = b.dataset.g; $$('[data-g]', dr).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
    $$('[data-lv]', dr).forEach(function (b) { b.onclick = function () { living = b.dataset.lv; $$('[data-lv]', dr).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
    $('[data-dclose]', dr).onclick = closeDrawer;
    $('#ecancel', dr).onclick = function () { S.editing = false; renderPerson(id); };
    $('#ef', dr).onsubmit = function (e) {
      e.preventDefault();
      var f = e.target, val = function (n) { return f.elements[n].value; };
      if (!val('name').trim()) { f.elements.name.focus(); return; }
      var fields = { name: val('name'), otherNames: val('otherNames'), gender: gender, born: val('born'), died: val('died'), place: val('place'), occupation: val('occupation'), bio: val('bio'), facts: val('facts'), otherParentNote: val('otherParentNote'), photo: val('photo'), living: living === 'yes' ? true : living === 'no' ? false : null };
      if (fields.died) fields.living = false;
      S.editing = false;
      commit([{ op: 'updatePerson', id: id, fields: fields }], 'Saved.');
    };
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
    var html = '<div class="page"><h1>Everyone in the <em>tree</em></h1><p class="lede">' + Object.keys(S.data.people).length + ' people so far. Tap anyone to see their story or add to it.</p>' +
      '<input class="input" id="pq" type="search" placeholder="Search by name" value="' + esc(q) + '" style="margin-bottom:18px"><div class="plist">';
    var letter = '';
    ids.forEach(function (id) {
      var p = S.data.people[id], L = (p.name || '?').charAt(0).toUpperCase();
      if (!q && L !== letter) { letter = L; html += '<div class="letter">' + esc(L) + '</div>'; }
      var kin = S.me ? R.kinship(S.data, S.me, id) : '';
      html += '<button class="prow" data-act="open" data-id="' + esc(id) + '">' + avatar(p) + '<span><span class="p-name">' + esc(p.name) + '</span><br><span class="p-sub">' + esc([R.years(p), p.occupation, p.place].filter(Boolean).join(' · ') || ' ') + '</span></span>' + (kin ? '<span class="p-kin">' + esc(kin) + '</span>' : '') + '</button>';
    });
    if (!ids.length) html += '<p style="color:var(--muted)">No one by that name yet.</p>';
    el.innerHTML = html + '</div></div>';
    var input = $('#pq', el);
    input.oninput = function () { S.peopleQ = this.value; var pos = this.selectionStart; renderPeople(); var i = $('#pq'); i.focus(); i.setSelectionRange(pos, pos); };
  }

  // ---------- help grow ----------
  function renderGrow() {
    var el = $('#v-grow'), d = S.data;
    var dups = R.possibleDuplicates(d), gaps = R.gaps(d);
    var tag = { name: 'A name', parents: 'Parents', born: 'A date', story: 'A story' };
    var html = '<div class="page"><h1>Help the tree <em>grow</em></h1><p class="lede">These are the gaps. If you know something, add it. If you do not, someone else in the family might.</p>';
    if (dups.length) {
      html += '<div class="sec-t">Are these the same person?</div>';
      dups.slice(0, 10).forEach(function (pr) {
        var a = d.people[pr[0]], b = d.people[pr[1]];
        html += '<div class="gap">' + avatar(a) + '<div class="g-t"><span class="gap-tag">Maybe twice</span><br>' + esc(a.name) + ' appears twice: ' + esc(describe(pr[0]) || 'one record') + ', and ' + esc(describe(pr[1]) || 'another record') + '.</div><button class="btn btn-green btn-sm" data-merge="' + esc(pr[0]) + '|' + esc(pr[1]) + '">Merge</button><button class="btn btn-line btn-sm" data-act="open" data-id="' + esc(pr[1]) + '">Look</button></div>';
      });
    }
    if (gaps.length) {
      html += '<div class="sec-t">What we are missing</div>';
      gaps.slice(0, 60).forEach(function (gp) {
        var p = d.people[gp.id];
        var btn = gp.kind === 'parents' ? '<button class="btn btn-primary btn-sm" data-gp="parent" data-id="' + esc(gp.id) + '">Add a parent</button>'
          : gp.kind === 'story' ? '<button class="btn btn-soft btn-sm" data-act="open" data-id="' + esc(gp.id) + '">Share a memory</button>'
          : '<button class="btn btn-soft btn-sm" data-gp="edit" data-id="' + esc(gp.id) + '">Fill it in</button>';
        html += '<div class="gap">' + avatar(p) + '<div class="g-t"><span class="gap-tag">' + tag[gp.kind] + '</span><br>' + esc(gp.text) + '</div>' + btn + '</div>';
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
      (S.demo ? '<div class="settings-card"><h3>Open your family’s tree</h3><p>Set up your family’s Google Sheet (the guide is in the Roots README), then paste its web app link here. Your tree stays in your own Google account.</p><div class="row2"><input class="input" id="treeIn" placeholder="https://script.google.com/macros/s/…/exec"><button class="btn btn-green" id="treeGo">Open the tree</button></div><div id="treeErr"></div></div>' : '') +
      (REMOTE ? '<div class="settings-card"><h3>Invite relatives</h3><p>Send this link to family. ' + (S.hasCode ? 'They will also need the family code.' : 'Anyone with the link can see and add to the tree, so consider setting a family code.') + '</p><div class="row2"><input class="input" id="shareLink" readonly value="' + esc(shareLink()) + '"><button class="btn btn-green" id="copyLink">Copy link</button></div></div>' : '') +
      '<div class="settings-card"><h3>You</h3><p>' + (S.me ? 'You are <b>' + esc(S.data.people[S.me].name) + '</b> in this tree. ' : 'You have not said who you are in the tree yet. ') + (S.who ? 'Your changes are signed “' + esc(S.who) + '”.' : '') + '</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-soft btn-sm" id="whoami">' + (S.me ? 'I am someone else' : 'Find me in the tree') + '</button><button class="btn btn-soft btn-sm" id="rename">Change my name on changes</button><button class="btn btn-soft btn-sm" id="big">' + (document.body.classList.contains('big') ? 'Normal text' : 'Bigger text') + '</button></div></div>' +
      '<div class="settings-card"><h3>Morning email</h3><p>Every morning, one relative’s story arrives in your inbox. It is a gentle way to meet the people you never met.</p><div class="row2"><input class="input" id="subName" placeholder="Your name" value="' + esc(S.who) + '"><input class="input" id="subEmail" type="email" placeholder="you@example.com"></div><button class="btn btn-green btn-sm" id="sub" style="margin-top:12px">Send me the morning email</button></div>' +
      '<div class="settings-card"><h3>Keep a copy</h3><p>Download the whole tree. The GEDCOM file opens in FamilySearch, Ancestry, MyHeritage, Gramps and most other family tree apps.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-soft btn-sm" id="dlj">Download a backup</button><button class="btn btn-soft btn-sm" id="dlg">Download GEDCOM</button><label class="btn btn-line btn-sm" style="cursor:pointer">Add people from a backup<input type="file" id="imp" accept=".json,application/json" hidden></label></div></div>' +
      '<div class="sec-t">Recent activity</div>' +
      (S.activity.length ? S.activity.slice(0, 80).map(function (a) { return '<div class="act"><span class="dot"></span><div><b>' + esc(a.who) + '</b> ' + esc(a.what) + '<div class="when">' + esc(ago(a.when)) + '</div></div></div>'; }).join('') : '<p style="color:var(--muted)">Nothing yet.</p>') +
      '<p style="color:var(--muted);font-size:.8rem;margin-top:30px">Roots is free and open source. Built for every family that remembers more than any one person can.</p></div>';
    el.innerHTML = html;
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
      var ok = function () { toast('Link copied.'); };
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
  function shareLink() { return location.origin + location.pathname + '?tree=' + encodeURIComponent(treeId(REMOTE)); }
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
    openModal(head('Welcome. Who are you?') + '<div class="m-body"><p style="margin:0 0 14px;color:var(--muted);line-height:1.5">Find yourself, and the tree will show how everyone is related to you: your aunt, your cousin, your great-grandmother.</p><div class="picker" id="wp"></div></div>' +
      '<div class="m-foot"><button class="btn btn-line" id="wlook">Just looking</button><span class="grow"></span><button class="btn btn-green" id="wok">That is me</button></div>', function (m) {
      picker($('#wp', m), { placeholder: 'Type your name', allowNew: true, onChange: function (v) { chosen = v; } });
      $('#wlook', m).onclick = function () { store.set('me', null); store.set('looked', true); closeModal(); };
      $('#wok', m).onclick = function () {
        if (!chosen) { $('#wp input', m) && $('#wp input', m).focus(); return; }
        if (chosen.id) { closeModal(); setMe(chosen.id); S.fitted = false; setView('tree'); return; }
        S.who = chosen.name; store.set('who', S.who);
        closeModal();
        var ops = [{ op: 'addPerson', person: { id: R.uid('p'), name: chosen.name, living: true } }];
        commit(ops, 'Welcome. Now add someone you remember.').then(function (ok) {
          if (ok) { setMe(ops[0].person.id); S.fitted = false; setView('tree'); setTimeout(function () { openBuilder({ b: { id: ops[0].person.id } }); }, 500); }
        });
      };
    });
  }
  function startWithMe() {
    openModal(head('Let us start with you') + '<div class="m-body"><label class="field"><span>Your full name</span><input class="input" id="sm" maxlength="120" placeholder="For example, Ekaette Etim"></label><div class="row2"><label class="field"><span>Born (optional)</span><input class="input" id="smb" maxlength="20" placeholder="e.g. 1990"></label><div class="field"><span class="lbl">You are a</span><div class="seg" id="smg"><button type="button" class="chip" data-g="F" aria-pressed="false">Woman</button><button type="button" class="chip" data-g="M" aria-pressed="false">Man</button></div></div></div></div><div class="m-foot"><button class="btn btn-primary" id="smok">Plant the tree</button></div>', function (m) {
      var g = 'U';
      $('#smg', m).onclick = function (e) { var b = e.target.closest('[data-g]'); if (!b) return; g = b.dataset.g; $$('[data-g]', m).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); };
      $('#smok', m).onclick = function () {
        var n = $('#sm', m).value.trim(); if (!n) { $('#sm', m).focus(); return; }
        if (!S.who) { S.who = n; store.set('who', n); }
        var id = R.uid('p');
        closeModal();
        commit([{ op: 'addPerson', person: { id: id, name: n, gender: g, born: $('#smb', m).value.trim(), living: true } }], 'Your tree is planted.').then(function (ok) {
          if (ok) { setMe(id); S.fitted = false; renderTree(); setTimeout(function () { openBuilder({ b: { id: id }, word: 'mother' }); }, 400); }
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

  // ---------- start ----------
  function afterLoad() {
    setView('tree');
    if (!S.me && !store.get('looked', false)) setTimeout(whoAreYou, 350);
  }
  function start() {
    shell();
    $('#cards').innerHTML = '';
    $('#v-tree').classList.add('on');
    var loading = document.createElement('div'); loading.className = 'loading'; loading.id = 'loading';
    loading.style.cssText = 'position:absolute;inset:0;z-index:8;background:var(--cream)';
    loading.innerHTML = '<div><svg class="sprout" viewBox="0 0 48 48">' + LOGO.replace(/^<svg[^>]*>/, '').replace('</svg>', '') + '</svg><div>Gathering the family…</div></div>';
    $('#v-tree').appendChild(loading);
    api.load().then(function (p) { takePayload(p); loading.remove(); renderAll(); afterLoad(); })
      .catch(function (e) { loading.remove(); if (errText(e).indexOf('CODE') >= 0) showCodeGate(); else { loading.innerHTML = '<div>Could not open the tree.<br><small>' + esc(errText(e)) + '</small></div>'; $('#v-tree').appendChild(loading); } });
    if (GAS || REMOTE) setInterval(function () {
      if (document.hidden || S.busy || $('#modal').classList.contains('on') || S.editing) return;
      api.version().then(function (v) { if (v && v !== S.version) reload(true); }).catch(function () {});
    }, 45000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
