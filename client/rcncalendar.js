/* wiki-plugin-rcncalendar: a community calendar on a Federated Wiki page.
 *
 * The item holds a whole RCN Calendar (item.calendar, the tool's own file format), or reads one from a web address
 * (a FROM line). It draws a month as a list or a small grid. Open ↗ opens the full tool in its own tab, and the tool's
 * "Save to wiki" puts the calendar back into this item as an ordinary wiki edit.
 *
 * The two windows talk by postMessage. The plugin listens only to windows it opened itself, and the tool only to the
 * page that opened it.
 *   tool → page  { toolType:'rcn-calendar', action:'ready' }                    the tool has started
 *   page → tool  { …, action:'loadCalendar', calendar, page, key, canSave, date, show, walk }
 *   tool → page  { …, action:'saveCalendar', calendar }
 *   page → tool  { …, action:'saved', where:'site'|'browser' }  or  { …, action:'gone' }
 *
 * Marc Pierson and Claude Opus 5.5, December 2026. MIT licence.
 */
(function () {
  const SHARED = 'https://ndcgroup.relocalizecreativity.net/assets/calendar/empty-calendar.html'
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const DOW = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const MARK = 'Events, listed here by the calendar so that search finds them:'
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  const squash = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

  // ── the item's text: a caption, then settings, one to a line ──
  function settings (text) {
    const out = { caption: '', from: '', show: '', view: '', month: '' }
    String(text || '').split(MARK)[0].split('\n').forEach(l => {
      const m = l.trim().match(/^(FROM|SHOW|VIEW|MONTH)\s+(.+)$/)
      if (m) out[m[1].toLowerCase()] = m[2].trim()
      else if (l.trim() && !out.caption) out.caption = l.trim()
    })
    if (!/^(https?:\/\/|\/(?!\/))\S+$/i.test(out.from)) out.from = ''
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(out.month)) out.month = ''
    out.view = /^month$/i.test(out.view) ? 'month' : 'list'
    return out
  }
  // After a save: the person's own lines stay, and the list of events is written again.
  function words (text, cal) {
    const mine = String(text || '').split(MARK)[0].trim() || cal.name || 'Calendar'
    const list = (cal.events || []).slice().sort(order).map(e => e.date + ' ' + [when(e), e.title].filter(Boolean).join(' ') + (placeOf(cal, e) ? ', ' + placeOf(cal, e) : ''))
    return mine + (list.length ? '\n\n' + MARK + '\n' + list.join('\n') : '')
  }

  // ── the calendar ──
  function read (text) {   // a calendar's web page, or its saved .calendar.json
    const m = text.match(/<script id="rcn-calendar-data" type="application\/json">([\s\S]*?)<\/script>/)
    const d = JSON.parse(m ? m[1] : text)
    if (!d || !Array.isArray(d.events)) throw new Error('no events')
    return d
  }
  const order = (a, b) => (a.date + (a.start || '99')).localeCompare(b.date + (b.start || '99')) || String(a.title).localeCompare(String(b.title))
  function hm (t) { const p = t.split(':'), h = +p[0]; return (h % 12 || 12) + (p[1] !== '00' ? ':' + p[1] : '') + (h < 12 ? 'am' : 'pm') }
  function when (e) { return /^\d\d:\d\d/.test(e.start || '') ? hm(e.start) + (/^\d\d:\d\d/.test(e.end || '') ? '–' + hm(e.end) : '') : '' }
  function placeOf (cal, e) { const p = e.place && cal.places && cal.places[e.place]; return p ? p.name : e.placeText || '' }
  const inPart = (e, k) => k === '' ? !e.ics || !!e.ics.both : !!e.ics && e.ics.from === k
  function parts (cal) {   // the same parts the tool shows: events entered here, and those from each other calendar
    const k = []
    cal.events.forEach(e => { if (e.ics && !k.includes(e.ics.from)) k.push(e.ics.from) })
    return (cal.events.some(e => inPart(e, '')) ? [''] : []).concat(k)
  }
  const partName = (cal, k) => (cal.partNames || {})[k === null ? 'all' : k || 'own'] || (k === null ? 'All' : k || 'Entered here')
  function partFor (cal, show) { const q = squash(show); if (!q) return null; const k = parts(cal).find(x => squash(partName(cal, x)) === q || (x && squash(x) === q)); return k === undefined ? null : k }
  function today (cal) {   // the day it is where the calendar is
    const o = { year: 'numeric', month: '2-digit', day: '2-digit' }
    let p; try { p = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: cal.timeZone }, o)).formatToParts(new Date()) } catch (e) { p = new Intl.DateTimeFormat('en-US', o).formatToParts(new Date()) }
    const g = t => p.find(x => x.type === t).value
    return g('year') + '-' + g('month') + '-' + g('day')
  }
  // The month to open on: the one asked for; else this month; if nothing is in it, the next that has something; else the last.
  function firstMonth (events, asked, now) {
    if (asked) return asked
    const ms = [...new Set(events.map(e => e.date.slice(0, 7)))].sort(), m = now.slice(0, 7)
    return ms.find(x => x >= m) || ms[ms.length - 1] || m
  }
  function move (m, n) { const d = new Date(+m.slice(0, 4), +m.slice(5) - 1 + n, 1); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) }
  const weekday = s => (new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)).getDay() + 6) % 7
  const dayName = s => DOW[weekday(s)] + ' ' + +s.slice(8) + ' ' + MON[+s.slice(5, 7) - 1]
  // Web addresses and [[wiki pages]] in a note become links.
  function linked (s) {
    return String(s || '').split(/(\[\[[^\]]+\]\]|https?:\/\/[^\s<>"]+)/).map((t, i) => {
      if (!(i % 2)) return esc(t).replace(/\n/g, '<br>')
      if (t[0] === '[') { const n = t.slice(2, -2); return '<a class="internal" href="/' + slug(n) + '.html" data-page-name="' + slug(n) + '" title="view">' + esc(n) + '</a>' }
      const end = (t.match(/[).,;:!?]+$/) || [''])[0], u = t.slice(0, t.length - end.length)
      return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u) + '</a>' + esc(end)
    }).join('')
  }
  const slug = n => n.replace(/\s/g, '-').replace(/[^A-Za-z0-9-]/g, '').toLowerCase()

  // ── drawing ──
  const CSS = `.rcncalendar{position:relative;font:14px/1.45 system-ui,sans-serif;color:#1e293b;margin:8px 0}
.rcnc{border:1px solid #cbd5e1;border-radius:10px;background:#fff;padding:10px 12px;overflow-wrap:anywhere}
.rcnc h4{margin:0 0 6px;font-size:16px}.rcnc .bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 8px}
.rcnc button{font:inherit;font-size:13px;border:1px solid #cbd5e1;background:#fff;color:#1e293b;border-radius:7px;padding:3px 9px;cursor:pointer}
.rcnc button:focus-visible,.rcnc a:focus-visible{outline:2px solid #1d4ed8;outline-offset:1px}
.rcnc button[aria-pressed=true]{background:#dbeafe;color:#1e3a8a;font-weight:600}
.rcnc .seg{display:inline-flex;flex-wrap:wrap}.rcnc .seg button{border-radius:0;margin-left:-1px}.rcnc .seg button:first-child{border-radius:7px 0 0 7px;margin-left:0}.rcnc .seg button:last-child{border-radius:0 7px 7px 0}
.rcnc .mon{font-weight:700;min-width:9em;text-align:center}.rcnc .body{max-height:520px;overflow:auto}
.rcnc .day{font-weight:700;margin:10px 0 3px}.rcnc .day:first-child{margin-top:0}.rcnc .now{color:#b45309}
.rcnc .ev{display:block;width:100%;text-align:left;border:0;border-left:3px solid #94a3b8;border-radius:0 6px 6px 0;background:#f1f5f9;margin:3px 0;padding:4px 8px;font-size:14px}
.rcnc .ev.q{border-left-color:#dc2626}.rcnc .ev.off{text-decoration:line-through}.rcnc .ev[aria-expanded=true]{background:#dbeafe}
.rcnc .ev .p,.rcnc .small{color:#475569;font-size:13px}.rcnc .ev b{font-variant-numeric:tabular-nums}
.rcnc .card{border-left:3px solid #1d4ed8;margin:0 0 6px;padding:6px 10px;background:#f8fafc}.rcnc .card p{margin:0 0 6px}
.rcnc table{border-collapse:collapse;width:100%;table-layout:fixed}.rcnc th{font-size:12px;font-weight:600;padding:2px;text-align:center}.rcnc td{border:1px solid #e2e8f0;padding:0;height:42px;text-align:center}
.rcnc td button{border:0;border-radius:0;width:100%;height:42px;padding:2px;line-height:1.2}.rcnc td small{display:block;color:#1e3a8a;font-size:12px}.rcnc td.none{color:#94a3b8;background:#f8fafc;font-size:13px}.rcnc td.now{outline:2px solid #f59e0b;outline-offset:-2px}
.rcnc .foot{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center}.rcnc .say{margin:6px 0 0}`
  function css () { if (document.getElementById('rcncalendar-css')) return; const s = document.createElement('style'); s.id = 'rcncalendar-css'; s.textContent = CSS; document.head.appendChild(s) }

  function evRow (cal, e, st) {
    const q = (e.flags || []).filter(f => f.status !== 'answered').length, open = st.ev === e.id, pl = placeOf(cal, e)
    return '<button class="ev' + (q ? ' q' : '') + (e.status === 'cancelled' ? ' off' : '') + '" data-ev="' + esc(e.id) + '" aria-expanded="' + open + '">' + (when(e) ? '<b>' + when(e) + '</b> ' : '') + esc(e.title) +
      (e.status === 'cancelled' ? ' (cancelled)' : e.status === 'changed' ? ' (changed)' : '') + (pl ? ' <span class="p">· ' + esc(pl) + '</span>' : '') + (q ? ' <span title="An open question">⚑</span>' : '') + '</button>' + (open ? card(cal, e) : '')
  }
  function card (cal, e) {
    const p = (e.place && (cal.places || {})[e.place]) || {}, o = e.org && (cal.orgs || {})[e.org], q = (e.flags || []).filter(f => f.status !== 'answered')
    const L = (e.links || []).filter(u => /^https?:\/\//i.test(u))
    return '<div class="card"><p><b>' + dayName(e.date) + ' ' + e.date.slice(0, 4) + '</b>' + (when(e) ? ', ' + when(e) : '') + (e.repeat ? ' · ' + esc(e.repeat) : '') + '</p>' +
      (p.name || e.placeText ? '<p>' + esc(p.name || e.placeText) + (p.address ? '<br><span class="small">' + esc(p.address) + '</span>' : '') + '</p>' : '') + (o ? '<p>Run by ' + esc(o.name) + '</p>' : '') +
      (e.note ? '<p>' + linked(e.note) + '</p>' : '') + q.map(f => '<p>⚑ ' + esc(f.text) + '</p>').join('') + L.map(u => '<p>' + linked(u) + '</p>').join('') + '</div>'
  }
  function html (cal, st, set, held, owner) {
    const now = today(cal), ks = parts(cal); if (st.part !== null && !ks.includes(st.part)) st.part = null
    const all = cal.events.filter(e => /^\d{4}-\d\d-\d\d$/.test(e.date || '') && (st.part === null || inPart(e, st.part))).sort(order)
    if (!st.month) st.month = firstMonth(all, set.month, now)
    const es = all.filter(e => e.date.slice(0, 7) === st.month), days = {}; es.forEach(e => (days[e.date] = days[e.date] || []).push(e))
    let h = '<h4>' + esc(set.caption || cal.name || 'Calendar') + '</h4>'
    if (ks.length > 1) h += '<div class="bar"><span class="seg" role="group" aria-label="Which events to show">' + [null].concat(ks).map((k, i) => '<button data-part="' + i + '" aria-pressed="' + (st.part === k) + '">' + esc(partName(cal, k)) + '</button>').join('') + '</span></div>'
    h += '<div class="bar"><button data-go="-1" aria-label="The month before">◀</button><span class="mon" aria-live="polite">' + MON[+st.month.slice(5) - 1] + ' ' + st.month.slice(0, 4) + '</span><button data-go="1" aria-label="The next month">▶</button>' +
      '<span class="seg" role="group" aria-label="How to show it"><button data-view="list" aria-pressed="' + (st.view === 'list') + '">List</button><button data-view="month" aria-pressed="' + (st.view === 'month') + '">Month</button></span></div><div class="body">'
    const dayBlock = k => '<div class="day' + (k === now ? ' now' : '') + '">' + dayName(k) + (k === now ? ' · today' : '') + '</div>' + days[k].map(e => evRow(cal, e, st)).join('')
    const keys = Object.keys(days).sort()
    if (st.view === 'month') {
      const n = new Date(+st.month.slice(0, 4), +st.month.slice(5), 0).getDate(), lead = weekday(st.month + '-01')
      h += '<table><tr>' + DOW.map(d => '<th scope="col"><abbr title="' + d + '">' + d.slice(0, 3) + '</abbr></th>').join('') + '</tr><tr>' + '<td class="none"></td>'.repeat(lead)
      for (let d = 1; d <= n; d++) {
        const k = st.month + '-' + ('0' + d).slice(-2), c = (days[k] || []).length
        h += '<td class="' + (c ? '' : 'none') + (k === now ? ' now' : '') + '">' + (c ? '<button data-day="' + k + '" aria-pressed="' + (st.day === k) + '" aria-label="' + dayName(k) + ', ' + c + (c === 1 ? ' event' : ' events') + '">' + d + '<small>' + c + (c === 1 ? ' event' : ' events') + '</small></button>' : d) + '</td>'
        if ((lead + d) % 7 === 0 && d < n) h += '</tr><tr>'
      }
      h += '<td class="none"></td>'.repeat((7 - (lead + n) % 7) % 7) + '</tr></table>' + (st.day && days[st.day] ? dayBlock(st.day) : es.length ? '<p class="small say">Click a day to see what is on.</p>' : '')
    } else {
      const past = st.month === now.slice(0, 7) && !st.past ? keys.filter(k => k < now) : [], gone = past.reduce((n, k) => n + days[k].length, 0)
      if (gone) h += '<button data-past="1">Show ' + gone + ' earlier this month</button>'
      h += keys.filter(k => !past.includes(k)).map(dayBlock).join('')
    }
    if (!es.length) h += '<p class="small say">Nothing is listed for this month.</p>'
    h += '</div><div class="foot"><button data-open="1" title="Opens the full calendar in its own tab' + (held ? '. Its Save to wiki button puts your changes back here' : '') + '">' + (held ? 'Open to view or change ↗' : 'Open the full calendar ↗') + '</button>' +
      (cal.walks || []).map((w, i) => '<button data-walk="' + i + '" title="Plays in the full calendar">▶ ' + esc(w.title || w.name || 'Walk') + '</button>').join('') +
      (!held && owner ? '<button data-keep="1" title="Puts the whole calendar in this page, so you can change it here">Keep a copy on this page</button>' : '') + '</div>'
    return h
  }
  const owner = () => !!window.isOwner
  const box = ($item, h) => { $item.empty().append('<div class="rcnc">' + h + '<p class="small say" data-say aria-live="polite"></p></div>') }
  const say = ($item, t) => { $item.find('[data-say]').text(t) }

  function draw ($item, item, focus) {
    const el = $item.get(0), x = el.rcnc, y = $item.find('.body').scrollTop()
    box($item, html(x.cal, x.st, x.set, !x.set.from, owner()))
    if (focus) { $item.find('.body').scrollTop(y); const f = el.querySelector(focus); if (f) f.focus({ preventScroll: true }) }
  }
  function show ($item, item, cal, set) {
    const el = $item.get(0), was = el.rcnc && el.rcnc.st
    el.rcnc = { cal, set, st: was || { part: partFor(cal, set.show), month: '', view: set.view, ev: null, day: null, past: false } }
    $item.addClass('rcncalendar-source'); el.calendarData = () => cal   // for other items in the lineup
    draw($item, item)
  }
  function emit ($item, item) {
    css()
    const set = settings(item.text), el = $item.get(0)
    el.rcncTry = (el.rcncTry || 0) + 1; const mine = el.rcncTry
    if (set.from) {
      box($item, '<p class="small">Reading the calendar…</p>')
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000)
      return fetch(set.from, { cache: 'no-store', credentials: 'omit', signal: ac.signal }).then(r => { if (!r.ok) throw r.status; return r.text() }).then(x => { const c = read(x); if (el.rcncTry === mine) show($item, item, c, set) })
        .catch(() => { if (el.rcncTry === mine) box($item, '<h4>' + esc(set.caption || 'Calendar') + '</h4><p>The calendar could not be read from its address. Check the FROM line: <a target="_blank" rel="noopener" href="' + esc(set.from) + '">' + esc(set.from) + '</a></p>') })
        .then(() => clearTimeout(t))
    }
    if (item.calendar && Array.isArray(item.calendar.events)) return show($item, item, item.calendar, set)
    box($item, '<h4>' + esc(set.caption || 'A calendar for this page') + '</h4><p>Nothing is in this calendar yet.</p><div class="foot"><button data-open="1">Start this calendar ↗</button></div>' +
      '<p class="small say">The calendar opens in its own tab. Add events there, or open a calendar file you already have. Then press <b>Save to wiki</b>.</p><p class="small say">To show a calendar kept somewhere else, double-click here and add a line: FROM, then its web address.</p>')
  }

  // ── the full tool, and what comes back ──
  const opened = []   // { win, item, $item, page }
  function toolUrl (item) { return item.tool && /^https?:\/\//i.test(item.tool) ? item.tool : /(^|\.)localhost$/.test(window.location.hostname) ? 'http://localhost:8765/tools/rcn-calendar.html' : SHARED }
  function openTool ($item, item, walk) {
    const x = $item.get(0).rcnc, $p = $item.parents('.page:first'), part = x && x.st.part !== null ? squash(partName(x.cal, x.st.part)) : '', date = x && x.st.month ? x.st.month + '-01' : ''
    if (x && x.set.from && !/\.json(\?|$)/i.test(x.set.from)) {   // it has a page of its own
      const u = new URL(x.set.from, window.location.href), ref = window.location.origin + '/view/' + ($p.attr('id') || '').replace(/_.*$/, '')
      if (walk != null) u.searchParams.set('walk', walk); else { if (date) u.searchParams.set('date', date); if (part) u.searchParams.set('show', part) }
      u.searchParams.set('back', ref)
      window.open(u.href, '_blank', 'noopener'); return
    }
    const win = window.open(toolUrl(item), 'rcncalendar-' + item.id)
    if (!win) { say($item, 'Your browser stopped the new tab. Allow pop-ups for this site, then press the button again.'); return }
    const i = opened.findIndex(o => o.win === win); if (i >= 0) opened.splice(i, 1)
    opened.push({ win, item, $item, date, part, walk, cal: x ? x.cal : null, canSave: !(x && x.set.from), title: ($p.data('data') || {}).title || '' })
    win.focus()
  }
  function onMessage (ev) {
    const m = ev.data
    if (!m || m.toolType !== 'rcn-calendar') return
    const o = opened.find(x => x.win === ev.source); if (!o) return   // only a window this page opened
    const back = a => ev.source.postMessage(Object.assign({ toolType: 'rcn-calendar' }, a), ev.origin === 'null' ? '*' : ev.origin)
    if (m.action === 'ready') {
      back({ action: 'loadCalendar', calendar: o.canSave ? o.item.calendar || null : o.cal, page: o.title, caption: settings(o.item.text).caption, key: window.location.host + ':' + o.item.id, canSave: o.canSave, date: o.date, show: o.part, walk: o.walk }); return
    }
    if (m.action !== 'saveCalendar' || !o.canSave || !m.calendar || !Array.isArray(m.calendar.events)) return
    if (!document.contains(o.$item.get(0))) {   // the page was drawn again since: find the same item
      const el = [...document.querySelectorAll('.item.rcncalendar')].find(x => x.getAttribute('data-id') === o.item.id)
      if (!el) { back({ action: 'gone' }); return }
      o.$item = window.$(el); o.item = o.$item.data('item') || o.item
    }
    o.item.calendar = m.calendar
    o.item.text = words(o.item.text, m.calendar)
    save(o.$item, o.item)
    emit(o.$item, o.item)
    back({ action: 'saved', where: owner() ? 'site' : 'browser' })
  }
  function save ($item, item) { window.wiki.pageHandler.put($item.parents('.page:first'), { type: 'edit', id: item.id, item }) }

  // ⓘ: this plugin's About page in one click, as on the other RCN plugins.
  function aboutMark ($item) {
    const el = $item.get(0); if (el.__aboutMark) return; el.__aboutMark = true
    const add = () => {
      if (el.querySelector(':scope > .rcn-about')) return
      const a = document.createElement('a'); a.className = 'rcn-about'; a.href = '/view/about-rcncalendar-plugin'; a.title = 'About this plugin'; a.textContent = 'ⓘ'
      a.style.cssText = 'position:absolute;top:0;right:-18px;z-index:10;font:15px/1 system-ui,sans-serif;color:#64748b;text-decoration:none;padding:1px 2px'
      a.onclick = e => { e.preventDefault(); e.stopPropagation(); window.wiki.doInternalLink('about rcncalendar plugin', $item.parents('.page:first')) }
      el.appendChild(a)
    }
    add(); new MutationObserver(add).observe(el, { childList: true })
  }

  function bind ($item, item) {
    aboutMark($item)
    $item.off('.rcnc')
    $item.on('dblclick.rcnc', e => { if (!e.target.closest('button, a, .card')) window.wiki.textEditor($item, item) })
    $item.on('click.rcnc', 'button', function (e) {
      e.stopPropagation()
      const el = $item.get(0), x = el.rcnc, d = this.dataset
      if (d.open) return openTool($item, item)
      if (d.walk != null) return openTool($item, item, +d.walk)
      if (!x) return
      if (d.keep) {
        item.calendar = JSON.parse(JSON.stringify(x.cal))
        item.text = words(String(item.text || '').split(MARK)[0].split('\n').filter(l => !/^\s*FROM\s/.test(l)).join('\n'), x.cal)
        save($item, item); emit($item, item); say($item, 'The calendar is now on this page. Changes made at its old address will not show here.'); return
      }
      const st = x.st; let f = ''
      if (d.part) { st.part = [null].concat(parts(x.cal))[+d.part]; f = '[data-part="' + d.part + '"]' }
      if (d.go) { st.month = move(st.month, +d.go); st.day = st.ev = null; st.past = false; f = '[data-go="' + d.go + '"]' }
      if (d.view) { st.view = d.view; f = '[data-view="' + d.view + '"]' }
      if (d.day) { st.day = st.day === d.day ? null : d.day; f = '[data-day="' + d.day + '"]' }
      if (d.past) { st.past = true; f = '.ev' }
      if (d.ev) { st.ev = st.ev === d.ev ? null : d.ev; f = '[data-ev="' + window.CSS.escape(d.ev) + '"]' }
      draw($item, item, f)
    })
  }

  if (typeof window !== 'undefined') {
    window.plugins.rcncalendar = { emit, bind }
    if (!window.rcnCalendarListener) { window.rcnCalendarListener = onMessage; window.addEventListener('message', onMessage) }
  }
  if (typeof module !== 'undefined') module.exports = { settings, words, read, parts, partFor, firstMonth, move, linked, html, when, MARK }
})()
