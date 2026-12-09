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
