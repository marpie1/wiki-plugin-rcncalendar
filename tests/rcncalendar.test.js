// The parts of the plugin that need no browser. Run: node tests/rcncalendar.test.js
const assert = require('assert')
const P = require('../client/rcncalendar.js')
let n = 0; const is = (name, got, want) => { n++; assert.deepStrictEqual(got, want, name) }
const cal = { name: 'Town', timeZone: 'America/Phoenix', places: { hall: { name: 'Hall' } }, partNames: { own: 'Leo’s' }, walks: [], events: [
  { id: 'b', date: '2027-01-09', start: '18:30', end: '20:00', title: 'Soup <b>night</b>', place: 'hall', note: 'See [[Soup Club]] and https://x.example/a). Bring a bowl', flags: [{ text: 'Where?', status: 'open' }] },
  { id: 'a', date: '2026-12-05', title: 'Market', ics: { from: 'Superior Happenings' } }] }
is('settings', P.settings('My calendar\nFROM https://x.example/c.html\nSHOW Leo’s\nVIEW month\nMONTH 2026-12'), { caption: 'My calendar', from: 'https://x.example/c.html', show: 'Leo’s', view: 'month', month: '2026-12' })
is('no script address', P.settings('FROM javascript:alert(1)').from, '')
is('no other-site shorthand', P.settings('FROM //x.example/a').from, '')
is('same-site path', P.settings('FROM /assets/calendar/a.html').from, '/assets/calendar/a.html')
is('bad month', P.settings('MONTH 2026-13').month, '')
const w = P.words('Mine\nSHOW Leo’s', cal); is('own lines kept', w.split('\n').slice(0, 2), ['Mine', 'SHOW Leo’s']); is('events listed in order', w.split('\n').slice(-2), ['2026-12-05 Market', '2027-01-09 6:30pm–8pm Soup <b>night</b>, Hall'])
is('a second save does not double the list', P.words(w, cal), w); is('a listed event is never read as a setting', P.settings(P.words('Mine', { events: [{ date: '2027-01-01', title: 'x\nFROM https://bad.example/' }] })).from, '')
is('parts', P.parts(cal), ['', 'Superior Happenings']); is('part by its name', P.partFor(cal, 'leos'), ''); is('part by its calendar', P.partFor(cal, 'Superior Happenings'), 'Superior Happenings'); is('no such part', P.partFor(cal, 'zzz'), null)
is('opens on the next month with events', P.firstMonth(cal.events, '', '2026-12-19'), '2026-12'); is('skips empty months', P.firstMonth([cal.events[0]], '', '2026-11-02'), '2027-01'); is('last month when all is past', P.firstMonth(cal.events, '', '2030-01-01'), '2027-01'); is('asked', P.firstMonth([], '2026-05', '2026-12-01'), '2026-05')
is('over the year end', [P.move('2026-12', 1), P.move('2027-01', -1)], ['2027-01', '2026-12'])
is('web page', P.read('<script id="rcn-calendar-data" type="application/json">{"events":[],"about":"<\\/b>"}</script>').about, '</b>'); is('saved file', P.read('{"events":[]}').events, []); assert.throws(() => P.read('{"x":1}')); assert.throws(() => P.read('<html>')); n += 2
const l = P.linked(cal.events[0].note); is('wiki link', l.includes('data-page-name="soup-club"'), true); is('address without its full stop', l.includes('href="https://x.example/a"') && l.includes('</a>).'), true)
const st = { part: null, month: '2027-01', view: 'list', ev: 'b' }, h = P.html(cal, st, P.settings(''), true, true)
is('title made safe', h.includes('Soup &lt;b&gt;night') && !h.includes('<b>night'), true); is('question shown', h.includes('⚑ Where?'), true); is('no copy button on a held calendar', h.includes('data-keep'), false); is('copy button for an owner only', [P.html(cal, st, P.settings(''), false, true).includes('data-keep'), P.html(cal, st, P.settings(''), false, false).includes('data-keep')], [true, false])
is('whole weeks in the grid', P.html(cal, Object.assign(st, { view: 'month' }), P.settings(''), true, true).match(/<td/g).length % 7, 0)
console.log(n + ' checks passed')
