// Built from src/core.js and src/server.gs by build.js. Edit those, then run: node build.js

/*
 * Roots core: the family data model, the rules that keep it sound,
 * relationship sentences, kinship names, tree layout and GEDCOM export.
 * Plain JavaScript with no dependencies. The same file runs in the browser,
 * in Google Apps Script and in Node (for tests).
 */
var Roots = (function () {
  'use strict';

  var PARENT_KINDS = ['birth', 'adopted', 'raised'];
  // married, together without marrying, separated, divorced, or had a child together without being a couple
  var PARTNER_KINDS = ['married', 'partner', 'separated', 'divorced', 'coparent'];
  var PARTNER_LABEL = { married: 'Married', partner: 'Together, not married', separated: 'Separated', divorced: 'Divorced', coparent: 'Had a child together' };
  var GENDERS = ['F', 'M', 'U'];
  var LIMITS = { name: 120, short: 160, text: 4000, facts: 60, memories: 200 };

  // ---------- small helpers ----------
  function uid(prefix) {
    var s = '';
    for (var i = 0; i < 8; i++) s += 'abcdefghijkmnpqrstuvwxyz23456789'.charAt(Math.floor(Math.random() * 32));
    return (prefix || 'x') + '_' + s;
  }
  function str(v, max) {
    if (v === null || v === undefined) return '';
    v = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
    return max ? v.slice(0, max) : v;
  }
  function now() { return new Date().toISOString(); }
  function norm(s) {
    return str(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function yearOf(v) {
    var m = str(v).match(/(\d{3,4})(?!.*\d{3,4})/);
    return m ? parseInt(m[1], 10) : null;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fail(msg) { var e = new Error(msg); e.rootsMessage = true; throw e; }

  function emptyData() { return { people: {}, links: {} }; }

  // ---------- people ----------
  function cleanPerson(p, base) {
    var o = base ? clone(base) : {};
    var has = function (k) { return Object.prototype.hasOwnProperty.call(p, k); };
    if (has('id')) o.id = str(p.id, 40);
    if (has('name')) o.name = str(p.name, LIMITS.name);
    if (has('otherNames')) o.otherNames = str(p.otherNames, LIMITS.short);
    if (has('gender')) o.gender = GENDERS.indexOf(p.gender) >= 0 ? p.gender : 'U';
    if (has('born')) o.born = str(p.born, 40);
    if (has('died')) o.died = str(p.died, 40);
    if (has('living')) o.living = p.living === false || p.living === 'no' ? false : (p.living === true || p.living === 'yes' ? true : null);
    if (has('place')) o.place = str(p.place, LIMITS.short);
    if (has('occupation')) o.occupation = str(p.occupation, LIMITS.short);
    if (has('bio')) o.bio = str(p.bio, LIMITS.text);
    if (has('otherParentNote')) o.otherParentNote = str(p.otherParentNote, LIMITS.short);
    if (has('maidenName')) o.maidenName = str(p.maidenName, LIMITS.name);
    if (has('bornPlace')) o.bornPlace = str(p.bornPlace, LIMITS.short);
    if (has('hobbies')) o.hobbies = str(p.hobbies, LIMITS.short);
    if (has('notSame')) o.notSame = (Array.isArray(p.notSame) ? p.notSame : []).map(function (x) { return str(x, 40); }).filter(Boolean).slice(0, 50);
    if (has('order')) { var bo = parseInt(p.order, 10); o.order = bo >= 1 && bo <= 40 ? bo : null; }
    if (has('phone')) o.phone = str(p.phone, 40).replace(/[^\d+ ()-]/g, '');
    if (has('email')) { var em = str(p.email, 120); o.email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) ? em : ''; }
    if (has('met')) o.met = (Array.isArray(p.met) ? p.met : []).map(function (x) { return str(x, 80); }).filter(Boolean).slice(0, 300);
    if (has('photo')) {
      var ph = str(p.photo, 500);
      o.photo = /^https:\/\//i.test(ph) ? ph : '';
    }
    if (has('facts')) {
      var f = Array.isArray(p.facts) ? p.facts : str(p.facts).split('\n');
      o.facts = f.map(function (x) { return str(x, LIMITS.short); }).filter(Boolean).slice(0, LIMITS.facts);
    }
    if (has('memories')) {
      o.memories = (Array.isArray(p.memories) ? p.memories : []).map(function (m) {
        var o2 = { id: str(m.id, 40) || uid('m'), text: str(m.text, LIMITS.text), by: str(m.by, 80), at: str(m.at, 40) || now() };
        var au = cleanAudio(m.audio); if (au) o2.audio = au;
        if (m.correction) o2.correction = true;
        return o2;
      }).filter(function (m) { return m.text || m.audio; }).slice(-LIMITS.memories);
    }
    if (has('private')) o.private = p.private === true;
    if (o.living === undefined) o.living = null;
    if (!o.gender) o.gender = 'U';
    if (!o.facts) o.facts = [];
    if (!o.memories) o.memories = [];
    if (!o.met) o.met = [];
    return o;
  }
  // a voice memory: a Drive file, a hosted file, or (in the demo only) the sound itself
  function cleanAudio(a) {
    a = typeof a === 'string' ? a : '';
    if (/^(drive|media):[\w-]{8,80}$/.test(a)) return a;
    if (/^data:audio\/[\w.;=+-]+;base64,[A-Za-z0-9+\/=]+$/.test(a) && a.length < 900000) return a;
    return '';
  }
  function isLate(p) { return !!p && (p.living === false || !!str(p.died)); }
  function isPlaceholder(p) { return !!p && /^(unknown|\?)/i.test(p.name || ''); }
  function displayName(p) { return p ? (p.name || 'Unnamed') : 'Someone'; }
  function years(p) {
    if (!p) return '';
    var b = yearOf(p.born), d = yearOf(p.died);
    if (b && d) return b + '–' + d;
    if (b && isLate(p)) return b + '–';
    if (b) return 'b. ' + b;
    if (d) return 'd. ' + d;
    return '';
  }

  // ---------- link queries ----------
  // An index of links by person, rebuilt only when the links change.
  var INDEX = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function touch(d) { d._rev = (d._rev || 0) + 1; }
  // Code that changes d.links directly (not through applyOp) must call touch(d) afterwards.
  function index(d) {
    var hit = INDEX && INDEX.get(d.links);
    if (hit && hit.rev === (d._rev || 0)) return hit;
    var ix = { rev: d._rev || 0, up: {}, down: {}, part: {}, all: {} };
    var push = function (m, k, l) { (m[k] = m[k] || []).push(l); };
    for (var k in d.links) {
      var l = d.links[k];
      push(ix.all, l.from, l); push(ix.all, l.to, l);
      if (l.type === 'parent') { push(ix.up, l.to, l); push(ix.down, l.from, l); }
      else { push(ix.part, l.from, l); push(ix.part, l.to, l); }
    }
    if (INDEX) INDEX.set(d.links, ix);
    return ix;
  }
  function pick(list, kinds) {
    if (!list) return [];
    return kinds ? list.filter(function (l) { return kinds.indexOf(l.kind) >= 0; }) : list.slice();
  }
  function linksOf(d, id) { return pick(index(d).all[id]); }
  function parentLinks(d, childId, kinds) { return pick(index(d).up[childId], kinds); }
  function childLinks(d, parentId, kinds) { return pick(index(d).down[parentId], kinds); }
  function partnerLinks(d, id) { return pick(index(d).part[id]); }
  function other(l, id) { return l.from === id ? l.to : l.from; }
  function parents(d, id, kinds) { return parentLinks(d, id, kinds || ['birth', 'adopted']).map(function (l) { return l.from; }); }
  function children(d, id, kinds) { return childLinks(d, id, kinds || ['birth', 'adopted']).map(function (l) { return l.to; }); }
  function partners(d, id) { return partnerLinks(d, id).map(function (l) { return other(l, id); }); }
  function siblings(d, id) {
    var mine = parents(d, id), seen = {}, out = [];
    mine.forEach(function (p) {
      children(d, p).forEach(function (c) {
        if (c === id || seen[c]) return;
        seen[c] = true;
        var theirs = parents(d, c);
        var shared = mine.filter(function (x) { return theirs.indexOf(x) >= 0; });
        var full = shared.length >= 2 || (shared.length === mine.length && shared.length === theirs.length);
        out.push({ id: c, half: !full, shared: shared });
      });
    });
    return out;
  }
  // ancestors with generation distance, following the given parent kinds
  function ancestorMap(d, id, kinds) {
    var ix = index(d), key = id + '|' + (kinds || []).join(',');
    ix.anc = ix.anc || {};
    if (ix.anc[key]) return ix.anc[key];
    return (ix.anc[key] = ancestorMapRaw(d, id, kinds));
  }
  function ancestorMapRaw(d, id, kinds) {
    var dist = {}, queue = [id];
    dist[id] = 0;
    while (queue.length) {
      var cur = queue.shift();
      parentLinks(d, cur, kinds).forEach(function (l) {
        if (dist[l.from] === undefined) { dist[l.from] = dist[cur] + 1; queue.push(l.from); }
      });
    }
    return dist;
  }
  function isAncestor(d, maybeAncestor, id) {
    return ancestorMap(d, id, PARENT_KINDS)[maybeAncestor] !== undefined && maybeAncestor !== id;
  }

  // ---------- validation ----------
  function checkLink(d, l, ignoreId) {
    if (l.type !== 'parent' && l.type !== 'partner') fail('That kind of link is not known.');
    if (!d.people[l.from] || !d.people[l.to]) fail('One of those people is not in the tree yet.');
    if (l.from === l.to) fail('A person cannot be linked to themselves.');
    for (var k in d.links) {
      var x = d.links[k];
      if (x.id === ignoreId) continue;
      var same = x.type === l.type && ((x.from === l.from && x.to === l.to) || (l.type === 'partner' && x.from === l.to && x.to === l.from));
      if (same) fail(names(d, l) + ' are already linked that way.');
      if (x.type === 'parent' && l.type === 'parent' && x.from === l.to && x.to === l.from) fail('Someone cannot be both parent and child of the same person.');
    }
    if (l.type === 'parent') {
      if (PARENT_KINDS.indexOf(l.kind) < 0) fail('Choose how they are a parent: by birth, by adoption or by raising them.');
      if (isAncestor(d, l.to, l.from)) fail(displayName(d.people[l.to]) + ' is already an ancestor of ' + displayName(d.people[l.from]) + ', so they cannot also be their child.');
      if (l.kind === 'birth') {
        var bp = parentLinks(d, l.to, ['birth']).filter(function (x) { return x.id !== ignoreId; });
        if (bp.length >= 2) fail(displayName(d.people[l.to]) + ' already has two birth parents. If this person raised them or adopted them, choose that instead.');
      }
      if (l.kind !== 'raised' && partners(d, l.from).indexOf(l.to) >= 0) fail('A partner cannot also be a parent.');
    } else {
      if (PARTNER_KINDS.indexOf(l.kind) < 0) fail('Choose married, together, separated, divorced or had a child together.');
      if (isAncestor(d, l.from, l.to) || isAncestor(d, l.to, l.from)) fail('A parent and child cannot also be partners.');
    }
  }
  function names(d, l) { return displayName(d.people[l.from]) + ' and ' + displayName(d.people[l.to]); }

  function cleanLink(l) {
    return {
      id: str(l.id, 40) || uid('l'),
      type: l.type === 'partner' ? 'partner' : 'parent',
      from: str(l.from, 40),
      to: str(l.to, 40),
      kind: str(l.kind, 20) || (l.type === 'partner' ? 'married' : 'birth'),
      year: (function (y) { y = parseInt(y, 10); return y > 1500 && y < 2200 ? y : null; })(l.year),
      note: str(l.note, LIMITS.short),
      by: str(l.by, 80),
      at: str(l.at, 40) || now()
    };
  }

  // ---------- operations ----------
  // Every change to a tree is one of these. applyOp mutates d and returns a change record.
  function applyOp(d, op, who) {
    var ch = { people: [], links: [], removedPeople: [], removedLinks: [], log: '' };
    var by = str(who, 80) || 'Someone';
    switch (op.op) {
      case 'addPerson': {
        var p = cleanPerson(op.person);
        if (!p.id) p.id = uid('p');
        if (d.people[p.id]) fail('That person is already in the tree.');
        if (!p.name) fail('Please give a name. "Unknown" is fine if no one remembers it.');
        p.by = by; p.at = now();
        d.people[p.id] = p; ch.people.push(p.id);
        ch.log = 'added ' + p.name;
        break;
      }
      case 'updatePerson': {
        var cur = d.people[op.id];
        if (!cur) fail('That person is no longer in the tree.');
        var fields = clone(op.fields || {}); delete fields.id; delete fields.memories;
        var next = cleanPerson(fields, cur);
        if (!next.name) fail('A name cannot be empty.');
        next.at = now();
        d.people[op.id] = next; ch.people.push(op.id);
        ch.log = 'updated ' + next.name;
        break;
      }
      case 'addMemory': {
        var pm = d.people[op.id];
        if (!pm) fail('That person is no longer in the tree.');
        var text = str(op.text, LIMITS.text), audio = cleanAudio(op.audio);
        if (!text && !audio) fail('The memory is empty.');
        if (op.correction) {
          pm.memories = (pm.memories || []).concat([{ id: uid('m'), text: text, by: by, at: now(), correction: true }]).slice(-LIMITS.memories);
          ch.log = 'pointed out something to check about ' + pm.name;
        } else if (audio) {
          pm.memories = (pm.memories || []).concat([{ id: uid('m'), text: text, by: by, at: now(), audio: audio }]).slice(-LIMITS.memories);
          ch.log = 'recorded a voice memory of ' + pm.name;
        } else if (op.asFact) {
          pm.facts = (pm.facts || []).concat([str(text, LIMITS.short)]).slice(0, LIMITS.facts);
          ch.log = 'added a fact about ' + pm.name;
        } else {
          pm.memories = (pm.memories || []).concat([{ id: uid('m'), text: text, by: by, at: now() }]).slice(-LIMITS.memories);
          ch.log = 'shared a memory of ' + pm.name;
        }
        ch.people.push(op.id);
        break;
      }
      case 'notSame': {
        var na = d.people[op.a], nb = d.people[op.b];
        if (!na || !nb) fail('That person is no longer in the tree.');
        na.notSame = (na.notSame || []).filter(function (x) { return x !== op.b; }).concat([op.b]);
        nb.notSame = (nb.notSame || []).filter(function (x) { return x !== op.a; }).concat([op.a]);
        ch.people.push(op.a, op.b); ch.log = 'said ' + na.name + ' and ' + nb.name + ' are two different people';
        break;
      }
      case 'meet': {
        var pm2 = d.people[op.id];
        if (!pm2) fail('That person is no longer in the tree.');
        pm2.met = (pm2.met || []).filter(function (x) { return norm(x) !== norm(by); });
        if (op.on) pm2.met.push(by);
        ch.log = op.on ? 'has met ' + pm2.name : 'took back meeting ' + pm2.name; ch.people.push(op.id);
        break;
      }
      case 'removeMemory': {
        var pmm = d.people[op.id];
        if (!pmm) fail('That person is no longer in the tree.');
        pmm.memories = (pmm.memories || []).filter(function (m) { return m.id !== op.mid; });
        ch.log = 'tidied the notes about ' + pmm.name; ch.people.push(op.id);
        break;
      }
      case 'removePerson': {
        var pr = d.people[op.id];
        if (!pr) fail('That person is no longer in the tree.');
        linksOf(d, op.id).forEach(function (l) { delete d.links[l.id]; ch.removedLinks.push(l.id); }); touch(d);
        delete d.people[op.id]; ch.removedPeople.push(op.id);
        ch.log = 'removed ' + pr.name;
        break;
      }
      case 'addLink': {
        var l = cleanLink(op.link);
        if (d.links[l.id]) fail('That link already exists.');
        checkLink(d, l);
        l.by = by; l.at = now();
        d.links[l.id] = l; touch(d); ch.links.push(l.id);
        ch.log = 'said ' + sentence(d, l);
        break;
      }
      case 'updateLink': {
        var ol = d.links[op.id];
        if (!ol) fail('That link is no longer in the tree.');
        var nl = cleanLink(Object.assign({}, ol, op.fields || {}, { id: ol.id, from: ol.from, to: ol.to, type: ol.type }));
        checkLink(d, nl, ol.id);
        d.links[ol.id] = nl; touch(d); ch.links.push(ol.id);
        ch.log = 'changed: ' + sentence(d, nl);
        break;
      }
      case 'removeLink': {
        var rl = d.links[op.id];
        if (!rl) fail('That link is no longer in the tree.');
        ch.log = 'removed the link: ' + sentence(d, rl);
        delete d.links[op.id]; touch(d); ch.removedLinks.push(op.id);
        break;
      }
      case 'merge': {
        var keep = d.people[op.keep], drop = d.people[op.drop];
        if (!keep || !drop) fail('Both people must be in the tree to merge them.');
        if (op.keep === op.drop) fail('Choose two different people.');
        if (isAncestor(d, op.keep, op.drop) || isAncestor(d, op.drop, op.keep)) fail('One of them is an ancestor of the other, so they cannot be the same person.');
        ['otherNames', 'born', 'died', 'place', 'occupation', 'bio', 'photo', 'otherParentNote'].forEach(function (f) { if (!keep[f] && drop[f]) keep[f] = drop[f]; });
        if (keep.gender === 'U') keep.gender = drop.gender;
        if (keep.living === null) keep.living = drop.living;
        if (isPlaceholder(keep) && !isPlaceholder(drop)) keep.name = drop.name;
        else if (norm(drop.name) !== norm(keep.name) && !isPlaceholder(drop)) keep.otherNames = [keep.otherNames, drop.name].filter(Boolean).join(', ').slice(0, LIMITS.short);
        keep.facts = (keep.facts || []).concat((drop.facts || []).filter(function (f) { return (keep.facts || []).indexOf(f) < 0; })).slice(0, LIMITS.facts);
        keep.memories = (keep.memories || []).concat(drop.memories || []).slice(-LIMITS.memories);
        linksOf(d, op.drop).forEach(function (lk) {
          var moved = clone(lk);
          if (moved.from === op.drop) moved.from = op.keep;
          if (moved.to === op.drop) moved.to = op.keep;
          delete d.links[lk.id]; touch(d);
          var ok = moved.from !== moved.to;
          if (ok) { try { checkLink(d, moved); } catch (e) { ok = false; } }
          if (ok) { d.links[moved.id] = moved; touch(d); ch.links.push(moved.id); } else ch.removedLinks.push(lk.id);
        });
        delete d.people[op.drop];
        keep.at = now();
        ch.people.push(op.keep); ch.removedPeople.push(op.drop);
        ch.log = 'merged two records of ' + keep.name;
        break;
      }
      default: fail('Unknown change.');
    }
    return ch;
  }
  // Apply a batch all-or-nothing. Returns {data, changes, log}.
  function applyOps(d, ops, who) {
    var work = clone(d), all = { people: {}, links: {}, removedPeople: {}, removedLinks: {} }, logs = [];
    ops.forEach(function (op) {
      var ch = applyOp(work, op, who);
      ch.people.forEach(function (id) { all.people[id] = 1; delete all.removedPeople[id]; });
      ch.links.forEach(function (id) { all.links[id] = 1; delete all.removedLinks[id]; });
      ch.removedPeople.forEach(function (id) { all.removedPeople[id] = 1; delete all.people[id]; });
      ch.removedLinks.forEach(function (id) { all.removedLinks[id] = 1; delete all.links[id]; });
      if (ch.log) logs.push(ch.log);
    });
    return {
      data: work,
      changes: { people: Object.keys(all.people), links: Object.keys(all.links), removedPeople: Object.keys(all.removedPeople), removedLinks: Object.keys(all.removedLinks) },
      log: logs
    };
  }

  // ---------- words ----------
  var WORDS = {
    mother: { rel: 'parent', g: 'F' }, father: { rel: 'parent', g: 'M' }, parent: { rel: 'parent' },
    daughter: { rel: 'child', g: 'F' }, son: { rel: 'child', g: 'M' }, child: { rel: 'child' },
    wife: { rel: 'partner', g: 'F' }, husband: { rel: 'partner', g: 'M' }, partner: { rel: 'partner' },
    sister: { rel: 'sibling', g: 'F' }, brother: { rel: 'sibling', g: 'M' }, sibling: { rel: 'sibling' },
    grandmother: { rel: 'grandparent', g: 'F' }, grandfather: { rel: 'grandparent', g: 'M' }, grandparent: { rel: 'grandparent' },
    granddaughter: { rel: 'grandchild', g: 'F' }, grandson: { rel: 'grandchild', g: 'M' }, grandchild: { rel: 'grandchild' },
    aunt: { rel: 'auntuncle', g: 'F' }, uncle: { rel: 'auntuncle', g: 'M' },
    niece: { rel: 'nibling', g: 'F' }, nephew: { rel: 'nibling', g: 'M' }
  };
  function word(rel, g) {
    var t = {
      parent: ['mother', 'father', 'parent'], child: ['daughter', 'son', 'child'], partner: ['wife', 'husband', 'partner'],
      sibling: ['sister', 'brother', 'sibling'], grandparent: ['grandmother', 'grandfather', 'grandparent'],
      grandchild: ['granddaughter', 'grandson', 'grandchild'], auntuncle: ['aunt', 'uncle', 'aunt or uncle'], nibling: ['niece', 'nephew', 'niece or nephew']
    }[rel];
    return t[g === 'F' ? 0 : g === 'M' ? 1 : 2];
  }
  function sentence(d, l) {
    var a = d.people[l.from], b = d.people[l.to];
    if (l.type === 'partner') {
      var w = word('partner', a && a.gender);
      if (l.kind === 'coparent') return displayName(a) + ' had a child with ' + displayName(b);
      if (l.kind === 'separated') return displayName(a) + ' is separated from ' + displayName(b);
      var pre = l.kind === 'divorced' ? 'was the ' + w : l.kind === 'partner' ? 'is the partner' : 'is the ' + w;
      return displayName(a) + ' ' + pre + ' of ' + displayName(b);
    }
    if (l.kind === 'raised') return displayName(b) + ' was raised by ' + displayName(a);
    var pw = word('parent', a && a.gender);
    return displayName(a) + ' is the ' + (l.kind === 'adopted' ? 'adoptive ' : '') + pw + ' of ' + displayName(b);
  }

  // ---------- relationship statements ----------
  // stmt: { a: {id}|{name,gender}, word: 'mother', b: {id}|{name,gender}, kind, via }
  // via: for sibling 'both' | parentId | 'unknown'; for grand/aunt: parentId of b | 'unknown'
  // Returns the list of ops that make the statement true.
  function resolve(d, stmt) {
    var ops = [], work = clone(d);
    var w = WORDS[stmt.word];
    if (!w) fail('Choose how they are related.');
    function ensure(ref, gender) {
      if (ref && ref.id) {
        if (!work.people[ref.id]) fail('That person is no longer in the tree.');
        return ref.id;
      }
      var name = str(ref && ref.name, LIMITS.name);
      if (!name) fail('Please type a name.');
      var p = { id: uid('p'), name: name, gender: (ref && ref.gender) || gender || 'U', living: ref && ref.living !== undefined ? ref.living : null, born: (ref && ref.born) || '', otherParentNote: (ref && ref.otherParentNote) || '' };
      var op = { op: 'addPerson', person: p };
      applyOp(work, op); ops.push(op);
      return p.id;
    }
    function link(type, from, to, kind) {
      var op = { op: 'addLink', link: { id: uid('l'), type: type, from: from, to: to, kind: kind } };
      applyOp(work, op); ops.push(op);
    }
    function placeholderParentOf(childId, label) {
      var op = { op: 'addPerson', person: { id: uid('p'), name: 'Unknown ' + (label || 'parent of ' + displayName(work.people[childId])), gender: 'U' } };
      applyOp(work, op); ops.push(op);
      link('parent', op.person.id, childId, 'birth');
      return op.person.id;
    }
    function pickParent(childId, via) {
      if (via && via !== 'unknown' && via !== 'both') {
        if (parents(work, childId).indexOf(via) < 0) fail('Choose one of their parents.');
        return via;
      }
      return placeholderParentOf(childId);
    }
    function makeSiblings(x, y, via) {
      if (via && via !== 'both' && via !== 'unknown') {
        // half siblings through one named parent of x or y
        var onX = parents(work, x).indexOf(via) >= 0, onY = parents(work, y).indexOf(via) >= 0;
        if (!onX && !onY) fail('Choose a parent they share.');
        if (!onX) link('parent', via, x, 'birth');
        if (!onY) link('parent', via, y, 'birth');
        return;
      }
      var px = parentLinks(work, x, ['birth']).map(function (l) { return l.from; });
      var py = parentLinks(work, y, ['birth']).map(function (l) { return l.from; });
      if (!px.length && !py.length) {
        var u = placeholderParentOf(x, 'parent of ' + displayName(work.people[x]) + ' and ' + displayName(work.people[y]));
        link('parent', u, y, 'birth');
        return;
      }
      var all = px.concat(py.filter(function (p) { return px.indexOf(p) < 0; }));
      if (all.length > 2) fail('They already have different parents in the tree. Choose the one parent they share.');
      all.forEach(function (p) {
        if (px.indexOf(p) < 0) link('parent', p, x, 'birth');
        if (py.indexOf(p) < 0) link('parent', p, y, 'birth');
      });
    }

    var aId = ensure(stmt.a, w.g);
    var bId = ensure(stmt.b);
    if (aId === bId) fail('Choose two different people.');
    if (w.g && work.people[aId].gender === 'U') {
      var gop = { op: 'updatePerson', id: aId, fields: { gender: w.g } };
      applyOp(work, gop); ops.push(gop);
    }
    var kind = stmt.kind;
    switch (w.rel) {
      case 'parent': link('parent', aId, bId, kind || 'birth'); break;
      case 'child': link('parent', bId, aId, kind || 'birth'); break;
      case 'partner': link('partner', aId, bId, kind || 'married'); break;
      case 'sibling': makeSiblings(aId, bId, stmt.via); break;
      case 'grandparent': link('parent', aId, pickParent(bId, stmt.via), kind || 'birth'); break;
      case 'grandchild': link('parent', bId, pickParent(aId, stmt.via), kind || 'birth'); break;
      case 'auntuncle': makeSiblings(aId, pickParent(bId, stmt.via), 'both'); break;
      case 'nibling': makeSiblings(bId, pickParent(aId, stmt.via), 'both'); break;
    }
    return ops;
  }
  // What extra question a statement needs before it can be saved.
  function needsVia(d, stmt) {
    var w = WORDS[stmt.word];
    if (!w) return null;
    var bId = stmt.b && stmt.b.id, aId = stmt.a && stmt.a.id;
    if (w.rel === 'sibling') {
      var opts = [];
      [aId, bId].forEach(function (id) { if (id) parents(d, id).forEach(function (p) { if (opts.indexOf(p) < 0) opts.push(p); }); });
      return { question: 'Do they share both parents?', options: [{ value: 'both', label: 'Yes, the same parents' }].concat(opts.map(function (p) { return { value: p, label: 'Only through ' + displayName(d.people[p]) }; })) };
    }
    var through = { grandparent: bId, auntuncle: bId, grandchild: aId, nibling: aId }[w.rel];
    if (w.rel in { grandparent: 1, auntuncle: 1, grandchild: 1, nibling: 1 }) {
      var ps = through ? parents(d, through) : [];
      var who = displayName(through ? d.people[through] : (w.rel === 'grandchild' || w.rel === 'nibling' ? stmt.a : stmt.b));
      return { question: 'Through which of ' + who + '’s parents?', options: ps.map(function (p) { return { value: p, label: displayName(d.people[p]) }; }).concat([{ value: 'unknown', label: 'Not sure, or not in the tree yet' }]) };
    }
    return null;
  }

  // ---------- kinship ----------
  var ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
  function greats(n) { return n <= 0 ? '' : n === 1 ? 'great-' : (n === 2 ? 'great-great-' : n + '× great-'); }
  function bloodLabel(up, down, g, half) {
    // up: steps from viewer to common ancestor; down: steps from target to common ancestor
    if (up === 0 && down === 0) return 'you';
    if (down === 0) return up === 1 ? word('parent', g) : greats(up - 2) + word('grandparent', g);
    if (up === 0) return down === 1 ? word('child', g) : greats(down - 2) + word('grandchild', g);
    if (up === 1 && down === 1) return (half ? 'half-' : '') + word('sibling', g);
    if (down === 1) return (up === 2 ? '' : greats(up - 2)) + word('auntuncle', g);
    if (up === 1) return (down === 2 ? '' : greats(down - 2)) + word('nibling', g);
    var deg = Math.min(up, down) - 1, rem = Math.abs(up - down);
    var s = (ORD[deg] || deg + 'th') + ' cousin';
    if (rem) s += ' ' + (rem === 1 ? 'once' : rem === 2 ? 'twice' : rem + ' times') + ' removed';
    return s;
  }
  function bloodPath(d, a, b, kinds) {
    var A = ancestorMap(d, a, kinds), B = ancestorMap(d, b, kinds), best = null;
    for (var k in A) {
      if (B[k] === undefined) continue;
      var score = A[k] + B[k];
      if (!best || score < best.score) best = { up: A[k], down: B[k], score: score, via: k };
    }
    if (!best) return null;
    var half = false;
    if (best.up === 1 && best.down === 1) {
      var pa = parents(d, a, kinds), pb = parents(d, b, kinds);
      var shared = pa.filter(function (x) { return pb.indexOf(x) >= 0; });
      half = shared.length === 1 && (pa.length > 1 || pb.length > 1);
    }
    best.half = half;
    return best;
  }
  function kinship(d, viewer, target) {
    if (!d.people[viewer] || !d.people[target]) return '';
    if (viewer === target) return 'you';
    var g = d.people[target].gender;
    var bp = bloodPath(d, viewer, target, ['birth', 'adopted']);
    if (bp) return bloodLabel(bp.up, bp.down, g, bp.half);
    // partners
    var pl = partnerLinks(d, viewer).filter(function (l) { return other(l, viewer) === target; })[0];
    if (pl) return pl.kind === 'coparent' ? 'the ' + word('parent', g) + ' of your child' : (pl.kind === 'divorced' ? 'former ' : pl.kind === 'separated' ? 'separated ' : '') + word('partner', g);
    // raised by / raised together
    var rp = bloodPath(d, viewer, target, PARENT_KINDS);
    if (rp) {
      var lbl = bloodLabel(rp.up, rp.down, g, false);
      if (rp.up === 1 && rp.down === 0) return word('parent', g) + ' who raised you';
      if (rp.up === 0 && rp.down === 1) return word('child', g) + ' you raised';
      return lbl + ' (raised together)';
    }
    var myParents = parents(d, viewer), myPartners = partners(d, viewer);
    // step-parent: partner of my parent
    for (var i = 0; i < myParents.length; i++) if (partners(d, myParents[i]).indexOf(target) >= 0) return 'step' + word('parent', g);
    // step-child: child of my partner
    for (i = 0; i < myPartners.length; i++) if (children(d, myPartners[i]).indexOf(target) >= 0) return 'step' + word('child', g);
    // step-sibling: child of my step-parent
    for (i = 0; i < myParents.length; i++) {
      var sp = partners(d, myParents[i]).filter(function (x) { return myParents.indexOf(x) < 0; });
      for (var j = 0; j < sp.length; j++) if (children(d, sp[j]).indexOf(target) >= 0) return 'step' + word('sibling', g);
    }
    // in-laws through my partner
    for (i = 0; i < myPartners.length; i++) {
      var q = bloodPath(d, myPartners[i], target, ['birth', 'adopted']);
      if (q) {
        if (q.up === 1 && q.down === 0) return word('parent', g) + '-in-law';
        if (q.up === 1 && q.down === 1) return word('sibling', g) + '-in-law';
        return 'your ' + word('partner', d.people[myPartners[i]].gender) + '’s ' + bloodLabel(q.up, q.down, g, q.half);
      }
    }
    // partner of my blood relative
    var tp = partners(d, target);
    for (i = 0; i < tp.length; i++) {
      var r = bloodPath(d, viewer, tp[i], ['birth', 'adopted']);
      if (r) {
        if (r.down === 0 && r.up >= 2) return 'step-' + bloodLabel(r.up, 0, g, false);
        if (r.up === 0 && r.down === 1) return word('child', g) + '-in-law';
        if (r.up === 1 && r.down === 1) return word('sibling', g) + '-in-law';
        return 'your ' + bloodLabel(r.up, r.down, d.people[tp[i]].gender, r.half) + '’s ' + word('partner', g);
      }
    }
    // stepchildren of my ancestors (children their partner had with someone else)
    var anc = ancestorMap(d, viewer, ['birth', 'adopted']);
    for (var aid in anc) {
      if (aid === viewer) continue;
      var aps = partners(d, aid);
      for (i = 0; i < aps.length; i++) {
        if (anc[aps[i]] !== undefined) continue;
        if (children(d, aps[i]).indexOf(target) >= 0 && children(d, aid).indexOf(target) < 0)
          return 'your ' + bloodLabel(anc[aid], 0, d.people[aid].gender, false) + '’s step' + word('child', g);
      }
    }
    return '';
  }

  // ---------- gaps: gentle prompts for what is missing ----------
  function gaps(d) {
    var out = [];
    Object.keys(d.people).forEach(function (id) {
      var p = d.people[id];
      if (isPlaceholder(p)) out.push({ id: id, kind: 'name', text: 'Does anyone know the name of ' + p.name.replace(/^unknown /i, 'the ') + '?' });
      var ps = parents(d, id, PARENT_KINDS);
      if (!ps.length && !isPlaceholder(p)) out.push({ id: id, kind: 'parents', text: 'Who were ' + displayName(p) + '’s parents?' });
      if (!p.born && !isPlaceholder(p)) out.push({ id: id, kind: 'born', text: 'Roughly when was ' + displayName(p) + ' born?' });
      if (!(p.memories || []).length && !(p.facts || []).length && !p.bio && !isPlaceholder(p)) out.push({ id: id, kind: 'story', text: 'Share something you remember about ' + displayName(p) + '.' });
    });
    var order = { name: 0, parents: 1, story: 2, born: 3 };
    return out.sort(function (a, b) { return order[a.kind] - order[b.kind]; });
  }
  function possibleDuplicates(d) {
    var byName = {}, out = [];
    Object.keys(d.people).forEach(function (id) {
      var p = d.people[id];
      if (isPlaceholder(p)) return;
      var k = norm(p.name);
      (byName[k] = byName[k] || []).push(id);
    });
    Object.keys(byName).forEach(function (k) {
      var ids = byName[k];
      for (var i = 0; i < ids.length; i++) for (var j = i + 1; j < ids.length; j++) {
        var a = d.people[ids[i]], b = d.people[ids[j]];
        var ya = yearOf(a.born), yb = yearOf(b.born);
        if (ya && yb && Math.abs(ya - yb) > 2) continue;
        if (isAncestor(d, ids[i], ids[j]) || isAncestor(d, ids[j], ids[i])) continue;
        if ((a.notSame || []).indexOf(ids[j]) >= 0 || (b.notSame || []).indexOf(ids[i]) >= 0) continue;
        out.push([ids[i], ids[j]]);
      }
    });
    return out;
  }
  function search(d, q, limit) {
    q = norm(q);
    if (!q) return [];
    var res = [];
    Object.keys(d.people).forEach(function (id) {
      var p = d.people[id], hay = norm(p.name + ' ' + (p.otherNames || ''));
      var idx = hay.indexOf(q);
      if (idx >= 0) res.push({ id: id, score: idx === 0 ? 0 : (hay.indexOf(' ' + q) >= 0 ? 1 : 2) });
      else {
        var parts = q.split(' ');
        if (parts.every(function (t) { return hay.indexOf(t) >= 0; })) res.push({ id: id, score: 3 });
      }
    });
    res.sort(function (a, b) { return a.score - b.score || displayName(d.people[a.id]).localeCompare(displayName(d.people[b.id])); });
    return res.slice(0, limit || 8).map(function (r) { return r.id; });
  }

  // ---------- layout ----------
  // Returns positions for a layered family tree that keeps partners side by side
  // and children under their parents. Handles several partners and half-siblings.
  function layout(d, opts) {
    opts = opts || {};
    var W = opts.nodeW || 196, H = opts.nodeH || 88, GAPX = opts.gapX || 28, GAPY = opts.gapY || 92, CLUSTER_GAP = opts.clusterGap || 56;
    var hidden = hiddenSet(d, opts.collapsed || {});
    var ids = Object.keys(d.people).filter(function (id) { return !hidden[id]; });
    var vis = {}; ids.forEach(function (id) { vis[id] = 1; });
    var plinks = [], partnersL = [];
    for (var k in d.links) {
      var l = d.links[k];
      if (!vis[l.from] || !vis[l.to]) continue;
      (l.type === 'parent' ? plinks : partnersL).push(l);
    }
    // generations
    var gen = {}; ids.forEach(function (id) { gen[id] = 0; });
    var guard = ids.length * 4 + 10, changed = true;
    function pushDown() {
      var c = false;
      plinks.forEach(function (l) { if (gen[l.to] < gen[l.from] + 1) { gen[l.to] = gen[l.from] + 1; c = true; } });
      partnersL.forEach(function (l) { var g = Math.max(gen[l.from], gen[l.to]); if (gen[l.from] !== g || gen[l.to] !== g) { gen[l.from] = gen[l.to] = g; c = true; } });
      return c;
    }
    while (changed && guard-- > 0) changed = pushDown();
    // pull parents down towards their children so married-in families do not float at the top
    for (var pass = 0; pass < 4; pass++) {
      var moved = false;
      ids.slice().sort(function (a, b) { return gen[b] - gen[a]; }).forEach(function (id) {
        var kids = plinks.filter(function (l) { return l.from === id; });
        if (!kids.length) return;
        var want = Math.min.apply(null, kids.map(function (l) { return gen[l.to] - 1; }));
        var group = [id].concat(partnersL.filter(function (l) { return l.from === id || l.to === id; }).map(function (l) { return other(l, id); }));
        var limit = Math.min.apply(null, group.map(function (g) {
          var ks = plinks.filter(function (l) { return l.from === g; });
          return ks.length ? Math.min.apply(null, ks.map(function (l) { return gen[l.to] - 1; })) : want;
        }));
        want = Math.min(want, limit);
        if (want > gen[id] && group.every(function (g) { return gen[g] <= want; })) { group.forEach(function (g) { gen[g] = want; }); moved = true; }
      });
      guard = ids.length * 4 + 10; changed = true;
      while (changed && guard-- > 0) changed = pushDown();
      if (!moved) break;
    }
    var minG = Infinity; ids.forEach(function (id) { minG = Math.min(minG, gen[id]); });
    ids.forEach(function (id) { gen[id] -= (isFinite(minG) ? minG : 0); });
    var maxG = 0; ids.forEach(function (id) { maxG = Math.max(maxG, gen[id]); });

    // partner clusters within a generation
    var clusterOf = {}, clusters = [];
    ids.forEach(function (id) {
      if (clusterOf[id] !== undefined) return;
      var stack = [id], members = [];
      clusterOf[id] = clusters.length;
      while (stack.length) {
        var cur = stack.pop(); members.push(cur);
        partnersL.forEach(function (l) {
          if (l.from !== cur && l.to !== cur) return;
          var o = other(l, cur);
          if (clusterOf[o] === undefined && gen[o] === gen[cur]) { clusterOf[o] = clusters.length; stack.push(o); }
        });
      }
      clusters.push({ id: clusters.length, members: orderCluster(members), gen: gen[id], x: 0 });
    });
    function orderCluster(m) {
      if (m.length <= 1) return m;
      var deg = {}; m.forEach(function (x) { deg[x] = partnersL.filter(function (l) { return (l.from === x || l.to === x) && m.indexOf(other(l, x)) >= 0; }).length; });
      var hub = m.slice().sort(function (a, b) { return deg[b] - deg[a]; })[0];
      var ring = partnersL.filter(function (l) { return l.from === hub || l.to === hub; })
        .sort(function (a, b) { return ((a.year || 9999) - (b.year || 9999)) || (a.at || '').localeCompare(b.at || ''); })
        .map(function (l) { return other(l, hub); }).filter(function (x) { return m.indexOf(x) >= 0; });
      var left = [], right = [];
      ring.forEach(function (x, i) { (i % 2 === 0 ? left : right).push(x); });
      var rest = m.filter(function (x) { return x !== hub && ring.indexOf(x) < 0; });
      return left.reverse().concat([hub]).concat(right).concat(rest);
    }
    var rows = []; for (var g = 0; g <= maxG; g++) rows.push([]);
    clusters.forEach(function (c) { rows[c.gen].push(c); });
    var bornKey = function (c) { var ys = c.members.map(function (m) { var pp = d.people[m]; return (yearOf(pp.born) || 9999) + (pp.order || 50) / 100; }); return Math.min.apply(null, ys); };
    var parentOfCluster = function (c) {
      var ps = [];
      c.members.forEach(function (m) { plinks.forEach(function (l) { if (l.to === m && l.kind !== 'raised') ps.push(l.from); }); });
      if (!ps.length) c.members.forEach(function (m) { plinks.forEach(function (l) { if (l.to === m) ps.push(l.from); }); });
      return ps;
    };
    var xOf = {};
    // the space between two neighbours: snug for brothers and sisters, wider between families
    var pkey = {};
    clusters.forEach(function (c) { pkey[c.id] = parentOfCluster(c).sort().join('|'); });
    function gapBetween(a, b) { return pkey[a.id] && pkey[a.id] === pkey[b.id] ? GAPX + 6 : CLUSTER_GAP + 24; }
    function place(row) {
      var x = -Infinity, prev = null;
      row.forEach(function (c) { if (prev) x = prev.x + width(prev) + gapBetween(prev, c); c.x = Math.max(c.x, x); prev = c; });
    }
    function width(c) { return c.members.length * W + (c.members.length - 1) * GAPX; }
    function setX(c) { c.members.forEach(function (m, i) { xOf[m] = c.x + i * (W + GAPX); }); }
    // initial order: root generation by family size, then barycentre of parents
    rows[0].sort(function (a, b) { return bornKey(a) - bornKey(b); });
    rows[0].forEach(function (c, i) { c.x = i * 1e-3; });
    place(rows[0]); rows[0].forEach(setX);
    for (g = 1; g <= maxG; g++) {
      rows[g].forEach(function (c) {
        var ps = parentOfCluster(c);
        c.bary = ps.length ? ps.reduce(function (s, p) { return s + (xOf[p] || 0); }, 0) / ps.length : Infinity;
        c.bk = bornKey(c);
      });
      rows[g].sort(function (a, b) { return (a.bary - b.bary) || (a.bk - b.bk); });
      var lastFinite = 0;
      rows[g].forEach(function (c) { if (!isFinite(c.bary)) c.bary = lastFinite; else lastFinite = c.bary; c.x = c.bary - width(c) / 2 + W / 2; });
      place(rows[g]); rows[g].forEach(setX);
    }
    // ordering sweeps: sort each row by where its parents (going down) or children (going up) sit
    function memberParentsMean(m) {
      var xs = plinks.filter(function (l) { return l.to === m && l.kind !== 'raised'; }).map(function (l) { return xOf[l.from]; });
      return xs.length ? xs.reduce(function (s, v) { return s + v; }, 0) / xs.length : null;
    }
    function orderPair(c) {
      if (c.members.length !== 2) return;
      var a = memberParentsMean(c.members[0]), b2 = memberParentsMean(c.members[1]);
      if (a !== null && b2 !== null && a > b2) c.members.reverse();
    }
    function kidsMean(c) {
      var xs = [];
      c.members.forEach(function (m) { plinks.forEach(function (l) { if (l.from === m && l.kind !== 'raised') xs.push(xOf[l.to]); }); });
      return xs.length ? xs.reduce(function (s, v) { return s + v; }, 0) / xs.length : null;
    }
    for (var sw = 0; sw < 3; sw++) {
      for (g = 1; g <= maxG; g++) {
        rows[g].forEach(function (c) {
          orderPair(c);
          var ps = parentOfCluster(c);
          c.key = ps.length ? ps.reduce(function (s, p) { return s + xOf[p]; }, 0) / ps.length : c.x;
        });
        rows[g].sort(function (a, b) { return (a.key - b.key) || (bornKey(a) - bornKey(b)); });
        rows[g].forEach(function (c) { c.x = Math.min(c.x, c.key); c.x = c.key - width(c) / 2 + W / 2; });
        place(rows[g]); rows[g].forEach(setX);
      }
      for (g = maxG - 1; g >= 0; g--) {
        rows[g].forEach(function (c) { var km = kidsMean(c); c.key = km === null ? c.x : km; });
        rows[g].sort(function (a, b) { return a.key - b.key; });
        rows[g].forEach(function (c) { c.x = c.key - width(c) / 2 + W / 2; });
        place(rows[g]); rows[g].forEach(setX);
      }
    }
    // remove avoidable crossings by trying neighbour swaps (small and medium trees)
    if (ids.length <= 300) {
      var crossEdges = plinks.filter(function (l) { return l.kind !== 'raised'; });
      var crossings = function () {
        var o = {};
        rows.forEach(function (row) { row.forEach(function (c, i) { c.members.forEach(function (m, j) { o[m] = i + (j + 1) / (c.members.length + 1); }); }); });
        var byRow = {}, n = 0;
        crossEdges.forEach(function (l) { (byRow[gen[l.to]] = byRow[gen[l.to]] || []).push([o[l.from], o[l.to]]); });
        Object.keys(byRow).forEach(function (k) {
          var es = byRow[k];
          for (var i = 0; i < es.length; i++) for (var j = i + 1; j < es.length; j++) if ((es[i][0] - es[j][0]) * (es[i][1] - es[j][1]) < 0) n++;
        });
        return n;
      };
      var best = crossings();
      for (var pass2 = 0; pass2 < 4 && best > 0; pass2++) {
        var improved = false;
        rows.forEach(function (row) {
          for (var i = 0; i < row.length - 1; i++) {
            var tmp = row[i]; row[i] = row[i + 1]; row[i + 1] = tmp;
            var c2 = crossings();
            if (c2 < best) { best = c2; improved = true; }
            else { row[i + 1] = row[i]; row[i] = tmp; }
          }
          row.forEach(function (c) {
            if (c.members.length !== 2) return;
            c.members.reverse();
            var c3 = crossings();
            if (c3 < best) { best = c3; improved = true; } else c.members.reverse();
          });
        });
        if (!improved) break;
      }
      rows.forEach(function (row) {
        var xs = row.map(function (c) { return c.x; }).sort(function (a, b) { return a - b; });
        row.forEach(function (c, i) { c.x = xs[i]; });
        place(row); row.forEach(setX);
      });
    }
    // refine: centre parents over children, children under parents, then resolve overlaps
    function centre(c) { return c.x + width(c) / 2; }
    function resolve(row) {
      for (var i = 1; i < row.length; i++) {
        var minX = row[i - 1].x + width(row[i - 1]) + gapBetween(row[i - 1], row[i]);
        if (row[i].x < minX) row[i].x = minX;
      }
      for (i = row.length - 2; i >= 0; i--) {
        var maxX = row[i + 1].x - gapBetween(row[i], row[i + 1]) - width(row[i]);
        if (row[i].x > maxX) row[i].x = maxX;
      }
      for (i = 1; i < row.length; i++) {
        var mn = row[i - 1].x + width(row[i - 1]) + gapBetween(row[i - 1], row[i]);
        if (row[i].x < mn) row[i].x = mn;
      }
    }
    for (var it = 0; it < 8; it++) {
      for (g = maxG - 1; g >= 0; g--) {
        rows[g].forEach(function (c) {
          var kids = [];
          c.members.forEach(function (m) { plinks.forEach(function (l) { if (l.from === m && l.kind !== 'raised') kids.push(l.to); }); });
          if (!kids.length) return;
          var lo = Infinity, hi = -Infinity;
          kids.forEach(function (k) { lo = Math.min(lo, xOf[k]); hi = Math.max(hi, xOf[k] + W); });
          var target = (lo + hi) / 2 - width(c) / 2;
          c.x += (target - c.x) * 0.6;
        });
        resolve(rows[g]); rows[g].forEach(setX);
      }
      for (g = 1; g <= maxG; g++) {
        rows[g].forEach(function (c) {
          var ps = parentOfCluster(c);
          if (!ps.length) return;
          var mid = ps.reduce(function (s, p) { return s + xOf[p] + W / 2; }, 0) / ps.length;
          c.x += (mid - centre(c)) * 0.5;
        });
        resolve(rows[g]); rows[g].forEach(setX);
      }
    }
    var minX = Infinity; ids.forEach(function (id) { minX = Math.min(minX, xOf[id]); });
    var nodes = ids.map(function (id) { return { id: id, x: xOf[id] - minX, y: gen[id] * (H + GAPY), gen: gen[id] }; });
    var pos = {}; nodes.forEach(function (n) { pos[n.id] = n; });

    // edges
    var edges = [];
    partnersL.forEach(function (l) {
      var a = pos[l.from], b = pos[l.to];
      edges.push({ type: 'partner', kind: l.kind, id: l.id, x1: a.x + W / 2, y1: a.y + H / 2, x2: b.x + W / 2, y2: b.y + H / 2, adjacent: Math.abs(a.x - b.x) <= W + GAPX + 1 && a.y === b.y });
    });
    var byChild = {};
    plinks.forEach(function (l) { (byChild[l.to] = byChild[l.to] || []).push(l); });
    Object.keys(byChild).forEach(function (cid) {
      var ls = byChild[cid], c = pos[cid];
      var main = ls.filter(function (l) { return l.kind !== 'raised'; });
      var raised = ls.filter(function (l) { return l.kind === 'raised'; });
      var drawn = {};
      if (main.length === 2 && partnersL.some(function (p) { return (p.from === main[0].from && p.to === main[1].from) || (p.to === main[0].from && p.from === main[1].from); })) {
        var a = pos[main[0].from], b = pos[main[1].from];
        if (a.y === b.y) {
          var kind = main[0].kind === main[1].kind ? main[0].kind : 'birth';
          edges.push({ type: 'child', kind: kind, id: main[0].id + '+' + main[1].id, child: cid, x1: (a.x + b.x) / 2 + W / 2, y1: a.y + H / 2, x2: c.x + W / 2, y2: c.y, fromCouple: true });
          drawn[main[0].id] = drawn[main[1].id] = 1;
        }
      }
      main.forEach(function (l) {
        if (drawn[l.id]) return;
        var p = pos[l.from];
        edges.push({ type: 'child', kind: l.kind, id: l.id, child: cid, x1: p.x + W / 2, y1: p.y + H, x2: c.x + W / 2, y2: c.y, single: main.length === 1 });
      });
      raised.forEach(function (l) {
        var p = pos[l.from];
        edges.push({ type: 'child', kind: 'raised', id: l.id, child: cid, x1: p.x + W / 2, y1: p.y + H, x2: c.x + W / 2 + 18, y2: c.y });
      });
    });
    var maxX = 0, maxY = 0;
    nodes.forEach(function (n) { maxX = Math.max(maxX, n.x + W); maxY = Math.max(maxY, n.y + H); });
    return { nodes: nodes, edges: edges, width: maxX, height: maxY, W: W, H: H, hidden: hidden };
  }
  // descendants hidden under collapsed people (but never someone with another visible parent line)
  function hiddenSet(d, collapsed) {
    var hidden = {};
    Object.keys(collapsed).forEach(function (id) {
      if (!collapsed[id] || !d.people[id]) return;
      var stack = children(d, id, PARENT_KINDS).slice();
      while (stack.length) {
        var c = stack.pop();
        if (hidden[c] || c === id) continue;
        hidden[c] = 1;
        children(d, c, PARENT_KINDS).forEach(function (x) { stack.push(x); });
        partners(d, c).forEach(function (pt) {
          var hasOwnRoots = parents(d, pt, PARENT_KINDS).length > 0;
          if (!hasOwnRoots) hidden[pt] = 1;
        });
      }
    });
    return hidden;
  }

  // ---------- GEDCOM 5.5.1 export ----------
  function gedcom(d, title) {
    var out = [], ix = {}, n = 0;
    Object.keys(d.people).forEach(function (id) { ix[id] = '@I' + (++n) + '@'; });
    function line(lv, tag, val) { out.push(lv + ' ' + tag + (val ? ' ' + String(val).replace(/[\r\n]+/g, ' ') : '')); }
    function text(lv, tag, val) {
      var parts = String(val).split(/\r?\n/);
      line(lv, tag, parts[0]);
      parts.slice(1).forEach(function (p) { line(lv + 1, 'CONT', p); });
    }
    line(0, 'HEAD'); line(1, 'SOUR', 'ROOTS'); line(2, 'NAME', 'Roots'); line(1, 'GEDC'); line(2, 'VERS', '5.5.1'); line(2, 'FORM', 'LINEAGE-LINKED');
    line(1, 'CHAR', 'UTF-8'); if (title) line(1, 'NOTE', title);
    // families: one per couple, plus one per single parent with children
    var fams = {}, fn = 0;
    function famKey(a, b) { return [a || '', b || ''].sort().join('|'); }
    function fam(a, b) {
      var k = famKey(a, b);
      if (!fams[k]) fams[k] = { id: '@F' + (++fn) + '@', a: a, b: b, kids: [], kind: null };
      return fams[k];
    }
    for (var k in d.links) { var l = d.links[k]; if (l.type === 'partner') { var f = fam(l.from, l.to); f.kind = l.kind; } }
    var famc = {};
    Object.keys(d.people).forEach(function (cid) {
      var groups = {};
      parentLinks(d, cid).forEach(function (pl) { (groups[pl.kind] = groups[pl.kind] || []).push(pl.from); });
      Object.keys(groups).forEach(function (kind) {
        var ps = groups[kind];
        var pairs = [];
        if (ps.length >= 2) pairs.push([ps[0], ps[1]]); else pairs.push([ps[0], null]);
        pairs.forEach(function (pr) {
          var fm = fam(pr[0], pr[1]);
          fm.kids.push(cid);
          (famc[cid] = famc[cid] || []).push({ fam: fm.id, pedi: kind === 'birth' ? 'birth' : kind === 'adopted' ? 'adopted' : 'foster' });
        });
      });
    });
    var famsOf = {};
    Object.keys(fams).forEach(function (key) { var f = fams[key]; [f.a, f.b].forEach(function (p) { if (p) (famsOf[p] = famsOf[p] || []).push(f.id); }); });
    Object.keys(d.people).forEach(function (id) {
      var p = d.people[id];
      line(0, ix[id] + ' INDI');
      var parts = String(p.name || 'Unknown').split(' ');
      var sur = parts.length > 1 ? parts.pop() : '';
      line(1, 'NAME', parts.join(' ') + ' /' + sur + '/');
      if (p.otherNames) { line(1, 'NAME', p.otherNames); line(2, 'TYPE', 'aka'); }
      line(1, 'SEX', p.gender === 'F' ? 'F' : p.gender === 'M' ? 'M' : 'U');
      if (p.born) { line(1, 'BIRT'); line(2, 'DATE', p.born); }
      if (isLate(p)) { line(1, 'DEAT', p.died ? '' : 'Y'); if (p.died) line(2, 'DATE', p.died); }
      if (p.place) { line(1, 'RESI'); line(2, 'PLAC', p.place); }
      if (p.occupation) line(1, 'OCCU', p.occupation);
      var notes = [p.bio].concat(p.facts || []).concat((p.memories || []).map(function (m) { return m.text + (m.by ? ' (' + m.by + ')' : ''); }));
      if (p.otherParentNote) notes.push('Other parent: ' + p.otherParentNote);
      notes.filter(Boolean).forEach(function (t) { text(1, 'NOTE', t); });
      (famc[id] || []).forEach(function (c) { line(1, 'FAMC', c.fam); line(2, 'PEDI', c.pedi); });
      (famsOf[id] || []).forEach(function (f) { line(1, 'FAMS', f); });
    });
    Object.keys(fams).forEach(function (key) {
      var f = fams[key];
      line(0, f.id + ' FAM');
      var a = d.people[f.a], b = d.people[f.b];
      var husb = f.a, wife = f.b;
      if (a && b && a.gender === 'F' && b.gender !== 'F') { husb = f.b; wife = f.a; }
      if (!b && a && a.gender === 'F') { wife = f.a; husb = null; }
      if (husb) line(1, 'HUSB', ix[husb]);
      if (wife) line(1, 'WIFE', ix[wife]);
      if (f.kind === 'married' || f.kind === 'divorced') line(1, 'MARR');
      if (f.kind === 'divorced') line(1, 'DIV');
      f.kids.forEach(function (c) { line(1, 'CHIL', ix[c]); });
    });
    line(0, 'TRLR');
    return out.join('\n') + '\n';
  }

  // ---------- import (JSON backup) ----------
  function importJSON(obj) {
    var d = emptyData();
    var people = Array.isArray(obj.people) ? obj.people : Object.keys(obj.people || {}).map(function (k) { return obj.people[k]; });
    var links = Array.isArray(obj.links) ? obj.links : Object.keys(obj.links || {}).map(function (k) { return obj.links[k]; });
    people.forEach(function (p) { var c = cleanPerson(p); if (!c.id) c.id = uid('p'); if (c.name) d.people[c.id] = c; });
    var skipped = 0;
    links.forEach(function (l) {
      var c = cleanLink(l);
      try { checkLink(d, c); d.links[c.id] = c; touch(d); } catch (e) { skipped++; }
    });
    return { data: d, skipped: skipped };
  }

  // ---------- dates and birth order ----------
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // split a stored date into year, month and day (any can be missing)
  function dateParts(v) {
    v = str(v);
    var dm = dayMonth(v), y = yearOf(v), m = null;
    if (!dm) { var mm = v.toLowerCase().match(/([a-z]{3})[a-z]*\.?\s+(\d{4})/); if (mm && MONTHS.indexOf(mm[1]) >= 0) m = MONTHS.indexOf(mm[1]) + 1; }
    return { y: dm && dm.y || y || null, m: dm ? dm.m : m, d: dm ? dm.d : null };
  }
  // put year, month and day back together the same way every time: 1952, May 1952, or 3 May 1952
  function joinDate(y, m, d) {
    y = parseInt(y, 10); m = parseInt(m, 10); d = parseInt(d, 10);
    if (!(y > 0)) return m >= 1 && d >= 1 ? d + ' ' + MONTH_NAMES[m - 1] : '';
    if (m >= 1 && m <= 12) return (d >= 1 && d <= 31 ? d + ' ' : '') + MONTH_NAMES[m - 1] + ' ' + y;
    return String(y);
  }
  function niceDate(v) { var p = dateParts(v); return p.y || p.m ? joinDate(p.y, p.m, p.d) : str(v); }
  // children in birth order: by birth order if given, then by year
  function inBirthOrder(d, ids) {
    // anyone with a birth order given sits in that place; everyone else fills in by year
    var yr = function (x) { return yearOf(d.people[x].born) || 9999; };
    var fixed = ids.filter(function (x) { return d.people[x].order; }).sort(function (a, b) { return d.people[a].order - d.people[b].order || yr(a) - yr(b); });
    var free = ids.filter(function (x) { return !d.people[x].order; }).sort(function (a, b) { return yr(a) - yr(b); });
    var out = new Array(ids.length);
    fixed.forEach(function (x) { var i = Math.min(d.people[x].order, ids.length) - 1; while (out[i] && i < ids.length - 1) i++; while (out[i] && i > 0) i--; out[i] = x; });
    for (var i = 0; i < out.length; i++) if (!out[i]) out[i] = free.shift();
    return out;
  }
  // "second of five children of Grace and Effiong"
  var BIRTH_ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
  function birthPlace(d, id) {
    var ps = parents(d, id, ['birth', 'adopted']).sort();
    if (!ps.length) return null;
    var sibs = children(d, ps[0], ['birth', 'adopted']).filter(function (c) { return parents(d, c, ['birth', 'adopted']).sort().join() === ps.join(); });
    if (sibs.length < 2) return null;
    var line = inBirthOrder(d, sibs), i = line.indexOf(id);
    return { n: i + 1, of: line.length, word: BIRTH_ORD[i] || (i + 1) + 'th', parents: ps };
  }

  // ---------- family views: the slice of the tree you want to see ----------
  function ancestorsOf(d, id) {
    var out = {}, stack = [id];
    while (stack.length) { var c = stack.pop(); if (out[c]) continue; out[c] = 1; parents(d, c, PARENT_KINDS).forEach(function (p) { stack.push(p); }); }
    return out;
  }
  function descendantsOf(d, id) {
    var out = {}, stack = [id];
    while (stack.length) { var c = stack.pop(); if (out[c]) continue; out[c] = 1; children(d, c, PARENT_KINDS).forEach(function (k) { stack.push(k); }); }
    return out;
  }
  function viewSet(d, kind, id) {
    if (!d.people[id]) return null;
    var set = {};
    var add = function (o) { for (var k in o) set[k] = 1; };
    if (kind === 'ancestors') add(ancestorsOf(d, id));
    else if (kind === 'descendants') add(descendantsOf(d, id));
    else if (kind === 'household') { set[id] = 1; parents(d, id, PARENT_KINDS).forEach(function (p) { set[p] = 1; }); children(d, id, PARENT_KINDS).forEach(function (c) { set[c] = 1; }); siblings(d, id).forEach(function (s2) { set[s2.id] = 1; }); }
    else { add(ancestorsOf(d, id)); add(descendantsOf(d, id)); siblings(d, id).forEach(function (s2) { set[s2.id] = 1; }); }
    // bring in partners, so couples stay together
    Object.keys(set).forEach(function (x) { partnerLinks(d, x).forEach(function (l) { set[other(l, x)] = 1; }); });
    var sub = { people: {}, links: {} };
    Object.keys(set).forEach(function (x) { if (d.people[x]) sub.people[x] = d.people[x]; });
    Object.keys(d.links).forEach(function (k) { var l = d.links[k]; if (set[l.from] && set[l.to]) sub.links[k] = l; });
    return sub;
  }

  // ---------- family fun ----------
  function ageOf(p, today) {
    var y = yearOf(p.born); if (!y || isLate(p)) return null;
    today = today || new Date();
    var dm = dayMonth(p.born), a = today.getFullYear() - y;
    if (dm && (today.getMonth() + 1 < dm.m || (today.getMonth() + 1 === dm.m && today.getDate() < dm.d))) a--;
    return a >= 0 && a < 120 ? a : null;
  }
  function funFacts(d, today) {
    var ids = Object.keys(d.people).filter(function (id) { return !isPlaceholder(d.people[id]); });
    var out = {};
    // hobbies more than one person shares
    var hb = {}; ids.forEach(function (id) { str(d.people[id].hobbies).toLowerCase().split(/[,;\n]+| and /).map(function (h) { return h.trim(); }).filter(function (h) { return h.length > 2; }).forEach(function (h) { (hb[h] = hb[h] || []).indexOf(id) < 0 && hb[h].push(id); }); });
    out.hobbies = Object.keys(hb).filter(function (h) { return hb[h].length > 1; }).map(function (h) { return { hobby: h, ids: hb[h] }; }).sort(function (a, b) { return b.ids.length - a.ids.length; });
    var living = ids.filter(function (id) { return ageOf(d.people[id], today) !== null; });
    out.eldest = living.sort(function (a, b) { return ageOf(d.people[b], today) - ageOf(d.people[a], today); })[0] || null;
    var kids = ids.map(function (id) { return [id, children(d, id, PARENT_KINDS).length]; }).sort(function (a, b) { return b[1] - a[1]; });
    out.mostKids = kids[0] && kids[0][1] > 1 ? kids[0] : null;
    var bd = {}; ids.forEach(function (id) { var dm = dayMonth(d.people[id].born); if (dm) { var k = dm.d + '-' + dm.m; (bd[k] = bd[k] || []).push(id); } });
    out.twins = Object.keys(bd).filter(function (k) { return bd[k].length > 1; }).map(function (k) { return bd[k]; });
    var yr = {}; ids.forEach(function (id) { var y = yearOf(d.people[id].born); if (y) (yr[y] = yr[y] || []).push(id); });
    out.sameYear = Object.keys(yr).filter(function (y) { return yr[y].length > 1; }).map(function (y) { return { year: +y, ids: yr[y] }; });
    var nm = {}; ids.forEach(function (id) { var f = norm(d.people[id].name).split(' ')[0]; if (f && f !== 'unknown') (nm[f] = nm[f] || []).push(id); });
    var top = Object.keys(nm).sort(function (a, b) { return nm[b].length - nm[a].length; })[0];
    out.name = top && nm[top].length > 1 ? { name: d.people[nm[top][0]].name.split(' ')[0], ids: nm[top] } : null;
    var towns = {}; ids.forEach(function (id) { var t = str(d.people[id].bornPlace).split(',')[0].trim(); if (t) (towns[t] = towns[t] || []).push(id); });
    out.towns = Object.keys(towns).filter(function (t) { return towns[t].length > 1; }).map(function (t) { return { town: t, ids: towns[t] }; }).sort(function (a, b) { return b.ids.length - a.ids.length; });
    return out;
  }
  // what the day and year someone was born were like
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function bornOn(v) {
    var dm = dayMonth(v); if (!dm || !dm.y) return null;
    var dt = new Date(Date.UTC(dm.y, dm.m - 1, dm.d));
    return DAYS[dt.getUTCDay()];
  }

  // ---------- dates: birthdays and remembrance days ----------
  var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function dayMonth(v) {
    v = str(v).toLowerCase();
    var m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return { d: +m[3], m: +m[2], y: +m[1] };
    m = v.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?,?\s*(\d{4})?/);
    if (m && MONTHS.indexOf(m[2]) >= 0) return { d: +m[1], m: MONTHS.indexOf(m[2]) + 1, y: m[3] ? +m[3] : null };
    m = v.match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?!\d)(?:st|nd|rd|th)?,?\s*(\d{4})?/);
    if (m && MONTHS.indexOf(m[1]) >= 0) return { d: +m[2], m: MONTHS.indexOf(m[1]) + 1, y: m[3] ? +m[3] : null };
    m = v.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/);
    if (m) return { d: +m[1], m: +m[2], y: +m[3] };
    return null;
  }
  // who has a birthday or a remembrance day within the next few days
  function upcoming(d, today, days) {
    today = today || new Date(); days = days || 0;
    var out = [], base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    Object.keys(d.people).forEach(function (id) {
      var p = d.people[id];
      [['born', 'birthday'], ['died', 'remembrance']].forEach(function (k) {
        var dm = dayMonth(p[k[0]]); if (!dm) return;
        if (k[1] === 'birthday' && p.private) return;
        for (var i = 0; i <= days; i++) {
          var t = new Date(base + i * 86400000);
          if (t.getUTCDate() === dm.d && t.getUTCMonth() + 1 === dm.m) out.push({ id: id, kind: k[1], inDays: i, years: dm.y ? t.getUTCFullYear() - dm.y : null });
        }
      });
    });
    return out.sort(function (a, b) { return a.inDays - b.inDays; });
  }

  return {
    dayMonth: dayMonth, upcoming: upcoming, ageOf: ageOf, funFacts: funFacts, bornOn: bornOn, cleanAudio: cleanAudio, dateParts: dateParts, joinDate: joinDate, niceDate: niceDate, MONTH_NAMES: MONTH_NAMES,
    ORDINAL: function (n) { return BIRTH_ORD[n - 1] || n + 'th'; }, inBirthOrder: inBirthOrder, birthPlace: birthPlace, viewSet: viewSet, PARTNER_LABEL: PARTNER_LABEL,
    PARENT_KINDS: PARENT_KINDS, PARTNER_KINDS: PARTNER_KINDS, WORDS: WORDS,
    uid: uid, norm: norm, touch: touch, yearOf: yearOf, emptyData: emptyData, cleanPerson: cleanPerson, cleanLink: cleanLink,
    isLate: isLate, isPlaceholder: isPlaceholder, displayName: displayName, years: years,
    parents: parents, children: children, partners: partners, siblings: siblings, parentLinks: parentLinks, childLinks: childLinks, partnerLinks: partnerLinks, linksOf: linksOf, other: other,
    applyOp: applyOp, applyOps: applyOps, checkLink: checkLink, sentence: sentence, word: word,
    resolve: resolve, needsVia: needsVia, kinship: kinship, gaps: gaps, possibleDuplicates: possibleDuplicates, search: search,
    layout: layout, gedcom: gedcom, importJSON: importJSON
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Roots;


/* Roots monthly newsletter. Builds the email from the tree and the news relatives shared.
   The same code runs in the page (to preview it), in a family's Google Sheet, and in the
   Roots mailer that sends newsletters for trees Roots keeps. Plain email HTML: tables and inline styles. */
(function (root) {
  'use strict';
  var R = root.Roots || (typeof require === 'function' ? require('./core.js') : null);
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var C = { forest: '#1F4A2B', cream: '#FBF3E8', paper: '#FFFDF8', line: '#E2D5BF', ink: '#1B2A1E', muted: '#5B6956', crimson: '#C0233F', lime: '#C9DB48', gold: '#FDE68A' };
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function first(p) { return String(p.name || '').split(' ')[0]; }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function addLink(base, q) { return base + (base.indexOf('?') >= 0 ? '&' : '?') + q; }

  // what goes in the newsletter for a month: the news from the month before, and the days coming up
  function gather(d, monthStart, news) {
    var m = monthStart.getMonth() + 1, y = monthStart.getFullYear();
    var prevStart = new Date(y, m - 2, 1), ids = Object.keys(d.people);
    var birthdays = [], remember = [], newPeople = [];
    ids.forEach(function (id) {
      var p = d.people[id];
      if (p.private || R.isPlaceholder(p)) return;
      var late = R.isLate(p);
      var b = R.dayMonth(p.born);
      if (b && b.m === m && !late) birthdays.push({ p: p, d: b.d, turns: b.y ? y - b.y : null });
      var dd = R.dayMonth(p.died);
      if (dd && dd.m === m) remember.push({ p: p, d: dd.d, years: dd.y ? y - dd.y : null });
      var at = p.at ? new Date(p.at) : null;
      if (at && at >= prevStart && at < monthStart) newPeople.push(p);
    });
    birthdays.sort(function (a, b) { return a.d - b.d; });
    remember.sort(function (a, b) { return a.d - b.d; });
    var stories = [];
    ids.forEach(function (id) { var p = d.people[id]; if (p.private) return; (p.memories || []).forEach(function (mm) { if (mm.text && !mm.correction && mm.text.length > 30 && mm.text.length < 700) stories.push({ p: p, m: mm }); }); });
    var story = stories.length ? stories[hash(y + '-' + m) % stories.length] : null;
    return { m: m, y: y, prev: MONTHS[prevStart.getMonth()], month: MONTHS[m - 1], news: news || [], birthdays: birthdays, remember: remember, newPeople: newPeople, story: story };
  }

  function section(title, body) {
    return '<tr><td style="padding:26px 32px 4px"><div style="font:600 12px Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:' + C.crimson + '">' + title + '</div>' + body + '</td></tr>';
  }
  function button(href, text, dark) {
    return '<a href="' + esc(href) + '" style="display:inline-block;background:' + (dark ? C.forest : C.crimson) + ';color:#fff;text-decoration:none;font:600 15px Arial,sans-serif;padding:13px 22px;border-radius:999px;margin:4px 6px 4px 0">' + esc(text) + '</a>';
  }
  function frame(o, title, inner) {
    return '<!doctype html><html><body style="margin:0;background:' + C.cream + ';padding:24px 12px">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:' + C.paper + ';border-radius:24px;overflow:hidden;border:1px solid ' + C.line + '">' +
      '<tr><td style="background:' + C.forest + ';padding:26px 32px"><div style="font:600 13px Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:' + C.lime + '">roots.</div>' +
      '<div style="font:600 28px Georgia,serif;color:#fff;margin-top:6px;line-height:1.2">' + title + '</div></td></tr>' + inner +
      '<tr><td style="padding:22px 32px 30px;font:13px/1.6 Arial,sans-serif;color:' + C.muted + '">You get this because you asked for news from ' + esc(o.family) + ' on Roots.' + (o.unsub ? ' <a href="' + esc(o.unsub) + '" style="color:' + C.muted + '">Stop these emails</a>.' : '') + '</td></tr>' +
      '</table></body></html>';
  }
  function para(t) { return '<p style="font:16px/1.6 Arial,sans-serif;color:' + C.ink + ';margin:10px 0">' + t + '</p>'; }

  // o: { family, month: first day of the month being sent, news: [{who, text, person, images: [src]}], link, unsub }
  function newsletter(d, o) {
    var g = gather(d, o.month, o.news), parts = '';
    parts += '<tr><td style="padding:26px 32px 0">' + para('Hello. Here is what the family shared in ' + g.prev + ', and the days to remember in ' + g.month + '.') + '</td></tr>';
    if (g.news.length) {
      parts += section('News from the family', g.news.map(function (n) {
        var who = n.person && d.people[n.person] ? ' <span style="color:' + C.muted + '">about ' + esc(d.people[n.person].name) + '</span>' : '';
        return '<div style="border-top:1px solid ' + C.line + ';padding:16px 0 6px">' +
          '<div style="font:600 15px Arial,sans-serif;color:' + C.forest + '">' + esc(n.who || 'Someone') + who + '</div>' + para(esc(n.text).replace(/\n/g, '<br>')) +
          (n.images || []).map(function (src) { return '<img src="' + esc(src) + '" alt="" width="536" style="display:block;width:100%;max-width:536px;height:auto;border-radius:16px;margin:10px 0">'; }).join('') + '</div>';
      }).join(''));
    } else {
      parts += section('News from the family', para('Nobody shared news in ' + g.prev + '. A new baby, a wedding, a new job, a good photo: share it for next month and it goes in here.'));
    }
    if (g.birthdays.length) parts += section('Birthdays in ' + g.month, g.birthdays.map(function (b) { return para('🎂 <b>' + b.d + ' ' + g.month + '</b> · ' + esc(b.p.name) + (b.turns && b.turns > 0 && b.turns < 120 ? ' turns ' + b.turns : '')); }).join(''));
    if (g.remember.length) parts += section('Remembering', g.remember.map(function (r) { return para('🕯️ <b>' + esc(r.p.name) + '</b>' + (r.years ? ', who passed on ' + r.years + (r.years === 1 ? ' year' : ' years') + ' ago' : '') + ' on ' + r.d + ' ' + g.month + '.'); }).join(''));
    if (g.newPeople.length) parts += section('New in the tree', para(g.newPeople.slice(0, 12).map(function (p) { return esc(p.name); }).join(', ') + (g.newPeople.length > 12 ? ' and ' + (g.newPeople.length - 12) + ' more' : '') + ' joined the tree in ' + g.prev + '.'));
    if (g.story) parts += section('A story from the tree', '<div style="background:' + C.cream + ';border-radius:18px;padding:16px 20px;margin-top:10px"><div style="font:italic 18px/1.55 Georgia,serif;color:' + C.ink + '">“' + esc(g.story.m.text) + '”</div><div style="font:14px Arial,sans-serif;color:' + C.muted + ';margin-top:8px">About ' + esc(g.story.p.name) + ', from ' + esc(g.story.m.by || 'the family') + '</div></div>');
    parts += '<tr><td style="padding:26px 32px 6px">' + (o.link ? button(o.link, 'Open the family tree', true) + button(addLink(o.link, 'news=1'), 'Share news for ' + g.month) : '') + '</td></tr>';
    return { subject: o.family + ': the ' + g.month + ' newsletter', html: frame(o, esc(o.family) + '<br><span style="font-size:18px;color:' + C.lime + '">' + g.month + ' ' + g.y + '</span>', parts), count: g.news.length };
  }

  // a few days before the 1st: a gentle ask for news
  function newsCall(d, o) {
    var next = MONTHS[o.month.getMonth()], shared = (o.news || []).length;
    var inner = '<tr><td style="padding:26px 32px 6px">' +
      para('The ' + next + ' newsletter goes to the family on the 1st.') +
      para('Is there anything you would like everyone to know? A new baby, a wedding, a graduation, a new job, a move, a trip, or simply a good photo of the family.') +
      (shared ? para(shared + (shared === 1 ? ' relative has' : ' relatives have') + ' shared news so far.') : '') +
      para('If not, that is fine. We will see you on the 1st.') +
      (o.link ? '<div style="padding:10px 0 0">' + button(addLink(o.link, 'news=1'), 'Share news or a photo') + '</div>' : '') + '</td></tr>';
    return { subject: 'Any news for the ' + o.family + ' newsletter?', html: frame(o, 'Any news for the family?', inner) };
  }

  var API = { newsletter: newsletter, newsCall: newsCall, gather: gather, MONTHS: MONTHS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.RootsNews = API;
})(typeof window !== 'undefined' ? window : this);


/*
 * Roots on Google Apps Script.
 * The Google Sheet this script is attached to is the family's database:
 *   People   one row per person
 *   Links    one row per relationship ("Ada is the mother of Ben")
 *   Activity who changed what, and when
 *   Emails   relatives who get the monthly newsletter
 *   News     news and photos relatives shared for the newsletter
 * Every change goes through Roots.applyOps, the same rules the page uses,
 * inside a lock so two relatives saving at once cannot overwrite each other.
 */

var SHEETS = {
  people: { name: 'People', cols: ['id', 'name', 'other_names', 'gender', 'born', 'died', 'living', 'place', 'occupation', 'bio', 'facts', 'memories', 'photo', 'other_parent', 'added_by', 'updated_at', 'private', 'maiden_name', 'birth_order', 'phone', 'email', 'met', 'born_place', 'not_same'] },
  links: { name: 'Links', cols: ['id', 'type', 'from_id', 'to_id', 'kind', 'note', 'in_words', 'added_by', 'added_at', 'year'] },
  activity: { name: 'Activity', cols: ['when', 'who', 'what'] },
  emails: { name: 'Emails', cols: ['name', 'email', 'active', 'joined'] },
  news: { name: 'News', cols: ['id', 'at', 'who', 'text', 'person', 'photos'] }
};

// The page can be served two ways:
//  1. by this script (open the web app link), or
//  2. from any static host such as GitHub Pages, which then talks to this
//     script through the small JSON API below (?tree=<web app link>).
function doGet(e) {
  if (e && e.parameter && e.parameter.unsub) { unsubscribe_(e.parameter.unsub); return HtmlService.createHtmlOutput('<p style="font:18px Arial,sans-serif;padding:40px">Done. You will not get these emails any more.</p>'); }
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
  return 'Done. The newsletter will come to ' + email + ' on the 1st of each month.';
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

// ---------- family news and the monthly newsletter ----------
// Relatives share news and photos in the app. On the 24th, people on the list get a gentle
// "any news?" email; on the 1st, the newsletter goes out with last month's news, the month's
// birthdays and remembrance days, and a story from the tree.
// Run setupMonthlyEmail once from the editor to switch it on.
var ROOTS_SITE = 'https://kankyumana.github.io/roots/';
function treeLink_() { var u = ScriptApp.getService().getUrl(); return u ? ROOTS_SITE + '?tree=' + encodeURIComponent((u.match(/\/macros\/s\/([\w-]+)\//) || [])[1] || u) : ROOTS_SITE; }
function photoFolder_() { var name = 'Roots family photos', it = DriveApp.getFoldersByName(name); return it.hasNext() ? it.next() : DriveApp.createFolder(name); }
function newsRows_() { return rows_('news').map(function (r) { return { id: cell_(r.id), at: cell_(r.at), who: cell_(r.who), text: cell_(r.text), person: cell_(r.person), photos: cell_(r.photos) ? cell_(r.photos).split(',') : [], _row: r._row }; }); }
function monthStart_(d, add) { return new Date(d.getFullYear(), d.getMonth() + (add || 0), 1); }
// news shared this month and last month, newest first, with links the page can show
function listNews(code) {
  checkCode_(code);
  var since = monthStart_(new Date(), -1);
  return JSON.stringify(newsRows_().filter(function (n) { return new Date(n.at) >= since; }).reverse().map(function (n) {
    return { id: n.id, at: n.at, who: n.who, text: n.text, person: n.person, images: n.photos.map(function (id) { return 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1200'; }) };
  }));
}
function addNews(code, who, text, person, photos) {
  checkCode_(code);
  text = String(text || '').trim().slice(0, 2000);
  photos = (photos || []).slice(0, 3);
  if (!text && !photos.length) throw new Error('Write a few words or add a photo.');
  var ids = photos.map(function (b64) {
    b64 = String(b64 || ''); if (b64.length > 3000000) throw new Error('That photo is too big.');
    var f = photoFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', 'news-' + Date.now() + '.jpg'));
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return f.getId();
  });
  sheet_('news').appendRow([Utilities.getUuid(), new Date().toISOString(), String(who || 'Someone').slice(0, 80), text, String(person || '').slice(0, 40), ids.join(',')]);
  sheet_('activity').appendRow([new Date().toISOString(), String(who || 'Someone').slice(0, 80), 'shared news for the newsletter']);
  bump_();
  return listNews(code);
}
function removeNews(code, id, who) {
  checkCode_(code);
  var n = newsRows_().filter(function (x) { return x.id === id; })[0];
  if (!n) return listNews(code);
  if (String(n.who).toLowerCase() !== String(who || '').toLowerCase()) throw new Error('Only the person who shared it can take it down.');
  sheet_('news').deleteRow(n._row);
  return listNews(code);
}
function setupMonthlyEmail() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['sendSpotlight', 'sendNewsletter', 'sendNewsCall'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendNewsCall').timeBased().onMonthDay(24).atHour(9).create();
  ScriptApp.newTrigger('sendNewsletter').timeBased().onMonthDay(1).atHour(8).create();
}
// older instructions said setupMorningEmail: it now sets up the monthly emails instead
function setupMorningEmail() { setupMonthlyEmail(); }
function subscribers_() { return rows_('emails').filter(function (r) { return String(r.active).toLowerCase() !== 'no' && cell_(r.email); }).map(function (r) { return cell_(r.email); }); }
function sendMonthly_(kind) {
  var to = subscribers_(); if (!to.length) return 0;
  var now = new Date(), d = redact_(load_().data);
  var month = kind === 'call' ? monthStart_(now, 1) : monthStart_(now, 0);
  var from = kind === 'call' ? monthStart_(now, 0) : monthStart_(now, -1), till = kind === 'call' ? monthStart_(now, 1) : monthStart_(now, 0);
  var inline = {}, k = 0;
  var news = newsRows_().filter(function (n) { var t = new Date(n.at); return t >= from && t < till; }).map(function (n) {
    return { who: n.who, text: n.text, person: n.person, images: n.photos.map(function (id) { var cid = 'p' + (k++); try { inline[cid] = DriveApp.getFileById(id).getBlob(); } catch (e) { return ''; } return 'cid:' + cid; }).filter(Boolean) };
  });
  var url = ScriptApp.getService().getUrl();
  to.forEach(function (email) {
    var o = { family: familyName_(), month: month, news: news, link: treeLink_(), unsub: url ? url + '?unsub=' + encodeURIComponent(email) : '' };
    var m = kind === 'call' ? RootsNews.newsCall(d, o) : RootsNews.newsletter(d, o);
    MailApp.sendEmail({ to: email, subject: m.subject, htmlBody: m.html, inlineImages: kind === 'call' ? undefined : inline, name: familyName_() + ' on Roots' });
  });
  return to.length;
}
function sendNewsletter() { return sendMonthly_('letter'); }
function sendNewsCall() { return sendMonthly_('call'); }
function unsubscribe_(email) {
  email = String(email || '').trim().toLowerCase();
  rows_('emails').forEach(function (r) { if (cell_(r.email).toLowerCase() === email) sheet_('emails').getRange(r._row, 3).setValue('no'); });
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
      case 'news': return { ok: true, data: JSON.parse(listNews(b.code)) };
      case 'addNews': return { ok: true, data: JSON.parse(addNews(b.code, b.who, b.text, b.person, b.photos)) };
      case 'removeNews': return { ok: true, data: JSON.parse(removeNews(b.code, b.id, b.who)) };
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
