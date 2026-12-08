/*
 * A made-up family used for the demo. Every name and story here is fictional.
 * It shows the things Roots is built for: more than one wife, children who come
 * through their mother only, children raised by an uncle, and late relatives.
 */
var ROOTS_SAMPLE = (function () {
  var P = function (id, name, gender, extra) { var p = { id: id, name: name, gender: gender, living: true, facts: [], memories: [] }; for (var k in extra) p[k] = extra[k]; return p; };
  // a birthday and a remembrance day that always fall in the coming days, so the demo shows them
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var soon = function (days, year) { var d = new Date(Date.now() + days * 86400000); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + year; };
  var people = [
    P('p_bassey', 'Bassey Etim', 'M', { born: '1928', died: soon(4, 1999), living: false, place: 'Ikot Ekpene', occupation: 'Palm produce trader and village elder', facts: ['Kept a ledger of every family birth in a green notebook.', 'Built the family compound by hand with his brother.'], memories: [{ id: 'm1', text: 'He would sit under the mango tree every evening and ask each grandchild what they learnt that day.', by: 'Ekaette', at: '2026-03-02T09:00:00Z' }] }),
    P('p_nkoyo', 'Nkoyo Etim', 'F', { born: '1934', died: '1987', living: false, otherNames: 'Nkoyo Udo', place: 'Ikot Ekpene', occupation: 'Seamstress', facts: ['Sewed every wedding dress in the village for twenty years.'] }),
    P('p_arit', 'Arit Etim', 'F', { born: '1941', died: '2011', living: false, place: 'Uyo', occupation: 'Market leader' }),
    P('p_asuquo', 'Asuquo Etim', 'M', { born: '1931', died: '1968', living: false, occupation: 'Fisherman' }),
    P('p_inyang', 'Inyang Etim', 'F', { born: '1958', place: 'Calabar', occupation: 'Retired nurse' }),
    P('p_ekpo', 'Ekpo Etim', 'M', { born: '1961', place: 'Port Harcourt', occupation: 'Engineer' }),
    P('p_ima', 'Ima Okokon', 'F', { born: '1960', place: 'Lagos', occupation: 'Caterer', otherParentNote: 'Okokon Ita (not in the tree)' }),
    P('p_effiong', 'Effiong Etim', 'M', { born: '1964', place: 'Uyo', occupation: 'Civil servant', facts: ['Plays the saxophone at every family wedding.'] }),
    P('p_grace', 'Grace Etim', 'F', { born: soon(0, 1967), otherNames: 'Grace Adeyemi', place: 'Uyo', occupation: 'Headteacher' }),
    P('p_tunde', 'Tunde Adeyemi', 'M', { born: '1938', place: 'Ibadan', occupation: 'Retired printer' }),
    P('p_folake', 'Folake Adeyemi', 'F', { born: '1942', died: '2015', living: false, place: 'Ibadan', occupation: 'Baker', memories: [{ id: 'm2', text: 'Her coconut bread was the first thing gone at every christening.', by: 'Grace', at: '2026-04-10T12:00:00Z' }] }),
    P('p_kemi', 'Kemi Obi', 'F', { born: '1970', otherNames: 'Kemi Adeyemi', place: 'Enugu', occupation: 'Pharmacist' }),
    P('p_chidi', 'Chidi Obi', 'M', { born: '1968', place: 'Enugu', occupation: 'Architect' }),
    P('p_ada', 'Ada Obi', 'F', { born: '1999', place: 'Abuja', occupation: 'Product designer' }),
    P('p_kayode', 'Kayode Adeyemi', 'M', { born: '1965', place: 'Lagos', occupation: 'Banker' }),
    P('p_ubong', 'Ubong Etim', 'M', { born: '1993', place: 'Lagos', occupation: 'Software engineer' }),
    P('p_mfon', 'Mfon Etim', 'F', { born: '1997', place: 'Uyo', occupation: 'Doctor' }),
    P('p_ekaette', 'Ekaette Etim', 'F', { born: '2002', place: 'Uyo', occupation: 'Student' }),
    P('p_unknown', 'Unknown husband of Inyang Etim', 'M', { living: null }),
    P('p_ita', 'Ita Etim', 'M', { born: '2016', place: 'Lagos' }),
    P('p_sade', 'Sade Etim', 'F', { born: '1994', otherNames: 'Sade Bello', place: 'Lagos', occupation: 'Lawyer' })
  ];
  var n = 0;
  var L = function (type, from, to, kind, at) { n++; return { id: 'l_' + n, type: type, from: from, to: to, kind: kind, by: 'Demo', at: at || ('2026-01-' + String(10 + (n % 18)).padStart(2, '0') + 'T00:00:00Z') }; };
  var links = [
    L('partner', 'p_bassey', 'p_nkoyo', 'married', '2026-01-01T00:00:00Z'),
    L('partner', 'p_bassey', 'p_arit', 'married', '2026-01-02T00:00:00Z'),
    L('parent', 'p_asuquo', 'p_inyang', 'birth'), L('parent', 'p_asuquo', 'p_ekpo', 'birth'),
    L('parent', 'p_bassey', 'p_inyang', 'raised'), L('parent', 'p_bassey', 'p_ekpo', 'raised'),
    L('parent', 'p_arit', 'p_ima', 'birth'),
    L('parent', 'p_bassey', 'p_effiong', 'birth'), L('parent', 'p_nkoyo', 'p_effiong', 'birth'),
    L('partner', 'p_effiong', 'p_grace', 'married'),
    L('partner', 'p_tunde', 'p_folake', 'married'),
    L('parent', 'p_tunde', 'p_grace', 'birth'), L('parent', 'p_folake', 'p_grace', 'birth'),
    L('parent', 'p_tunde', 'p_kemi', 'birth'), L('parent', 'p_folake', 'p_kemi', 'birth'),
    L('parent', 'p_tunde', 'p_kayode', 'birth'), L('parent', 'p_folake', 'p_kayode', 'birth'),
    L('partner', 'p_chidi', 'p_kemi', 'married'),
    L('parent', 'p_chidi', 'p_ada', 'birth'), L('parent', 'p_kemi', 'p_ada', 'birth'),
    L('parent', 'p_effiong', 'p_ubong', 'birth'), L('parent', 'p_grace', 'p_ubong', 'birth'),
    L('parent', 'p_effiong', 'p_mfon', 'birth'), L('parent', 'p_grace', 'p_mfon', 'birth'),
    L('parent', 'p_effiong', 'p_ekaette', 'birth'), L('parent', 'p_grace', 'p_ekaette', 'birth'),
    L('partner', 'p_unknown', 'p_inyang', 'married'),
    L('partner', 'p_ubong', 'p_sade', 'married'),
    L('parent', 'p_ubong', 'p_ita', 'birth'), L('parent', 'p_sade', 'p_ita', 'birth')
  ];
  var d = { people: {}, links: {} };
  people.forEach(function (p) { p.by = 'Demo'; p.at = '2026-01-01T00:00:00Z'; d.people[p.id] = p; });
  links.forEach(function (l) { d.links[l.id] = l; });
  return d;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ROOTS_SAMPLE;
