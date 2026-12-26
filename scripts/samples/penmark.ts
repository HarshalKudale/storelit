// Penmark: an invented browser extension for highlighting web pages. Every page shown is made up.
import type { Sample } from './types.ts'

const C = {
  i: '#1f2a44',
  p: '#fbfaf7',
  y: '#ffd95a',
  r: '#f2a38c',
  b: '#a9cdf0',
  g: '#b8dca0',
  m: '#767c8c',
  l: '#e7e5de',
}

const css = `
body{background:${C.p};color:${C.i};font-size:13px;line-height:1.5}
.w{display:flex;height:100%}
.serif{font-size:16px;line-height:1.75}
h1{font-size:38px;font-weight:760;letter-spacing:-1.3px;line-height:1.1}
h2{font-size:22px;font-weight:740;letter-spacing:-.5px}
small{color:${C.m};font-size:12px}
mark{color:inherit;padding:2px 1px;border-radius:3px}
  .side{width:290px;background:#fff;border-left:1px solid ${C.l};padding:22px;flex-shrink:0}
.note{border-radius:12px;background:#f6f4ee;padding:13px 14px 13px 18px;margin-top:12px;position:relative;overflow:hidden}
.note:before{content:'';position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--c)}
.nav{width:212px;background:${C.i};color:#cfd5e4;padding:24px 16px;flex-shrink:0}
.nav div{padding:9px 12px;border-radius:9px;font-weight:550;margin-bottom:3px;display:flex;justify-content:space-between}.nav .on{background:#35425f;color:#fff}
.lg{font-size:18px;font-weight:760;color:#fff;margin:0 12px 24px;display:flex;gap:9px;align-items:center}
.lg:before{content:'';width:20px;height:20px;border-radius:6px;background:${C.y}}
.main{flex:1;padding:28px 32px;overflow:hidden}
.card{background:#fff;border:1px solid ${C.l};border-radius:14px;padding:18px}
.bt{display:inline-block;background:${C.i};color:#fff;border-radius:9px;padding:9px 16px;font-weight:650}
.chip{display:inline-block;border-radius:8px;padding:4px 10px;font-weight:600;font-size:12px;margin-right:6px;background:#eeebe2}
.in{background:#fff;border:2px solid ${C.i};border-radius:12px;padding:13px 16px;font-size:17px}
`
const m = (c: string, t: string) => `<mark style="background:${c}">${t}</mark>`
const note = (c: string, q: string, t = '') =>
  `<div class="note" style="--c:${c}"><b style="font-weight:600">${q}</b>${t ? `<div style="color:${C.m};margin-top:5px">${t}</div>` : ''}</div>`
const nav = (on: number) =>
  `<div class="nav"><div class="lg" style="padding:0;justify-content:flex-start;border-radius:0">Penmark</div>${[
    ['Library', '128'],
    ['Search', ''],
    ['Collections', '9'],
    ['Reading', ''],
    ['Export', ''],
    ['Settings', ''],
  ]
    .map(([t, n], i) => `<div class="${i === on ? 'on' : ''}">${t}<span>${n}</span></div>`)
    .join('')}</div>`
/** An abstract landscape for the made-up articles. */
const art = (h: number, a = '#e6b98a', b = '#5f7f86', c = '#2f4858') =>
  `<svg width="100%" height="${h}" viewBox="0 0 600 220" preserveAspectRatio="xMidYMid slice" style="border-radius:12px;display:block"><rect width="600" height="220" fill="${a}"/><circle cx="440" cy="76" r="38" fill="#fff3d6"/><path d="M0 140Q120 70 240 130T480 110T600 140V220H0Z" fill="${b}"/><path d="M0 180Q160 120 300 176T600 160V220H0Z" fill="${c}"/></svg>`

const article = `<div class="w"><div style="flex:1;padding:32px 48px;overflow:hidden"><small>Coastlines · 9 minute read</small><h1 style="margin:8px 0 18px">The lighthouse that moved inland</h1>${art(150)}<p class="serif" style="margin-top:20px">When the cliff began to fall away, the village had two choices. ${m(C.y, 'They could lose the tower, or they could pick it up and carry it.')} In the spring they laid rails across the field.</p><div style="position:relative"><div style="position:absolute;left:250px;top:-8px;background:${C.i};border-radius:12px;padding:8px 10px;display:flex;gap:8px;box-shadow:0 8px 24px #1f2a4440">${[C.y, C.r, C.b, C.g].map((c) => `<i style="width:22px;height:22px;border-radius:50%;background:${c}"></i>`).join('')}<span style="color:#fff;font-weight:650;padding:0 4px">Note</span></div></div><p class="serif" style="margin-top:40px">It took eleven days. The keeper, who had never missed a night, ${m(C.b, 'kept the lamp lit the whole way')}, and ships reported a light that seemed to walk.</p></div><div class="side"><h2>On this page</h2><small>3 highlights</small>${note(C.y, 'They could lose the tower, or they could pick it up.', 'Use this as the opening line.')}${note(C.b, 'kept the lamp lit the whole way')}${note(C.r, 'a light that seemed to walk', 'Lovely image. Ask Ines about it.')}</div></div>`

const doc = (t: string, s: string, n: number, cs: string[], a: string[]) =>
  `<div class="card" style="padding:12px">${art(104, a[0], a[1], a[2])}<b style="display:block;margin-top:11px;font-size:14.5px;line-height:1.3">${t}</b><small>${s}</small><div style="display:flex;gap:5px;margin-top:9px;align-items:center">${cs.map((c) => `<i style="width:26px;height:8px;border-radius:4px;background:${c}"></i>`).join('')}<small style="margin-left:auto">${n}</small></div></div>`
const A = [
  ['#e6b98a', '#5f7f86', '#2f4858'],
  ['#c9dbe6', '#7fa0b0', '#3f5f72'],
  ['#f0d6cf', '#c98a7a', '#7d4a45'],
  ['#dfe6c4', '#8fa86a', '#4c6640'],
  ['#e5dcf0', '#9a8bb5', '#55497a'],
  ['#f4e2b0', '#d6a24a', '#8a5a26'],
]
const library = `<div class="w">${nav(0)}<div class="main"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:22px"><h1 style="font-size:31px">Library</h1><span class="bt">New collection</span></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:18px">${[
  ['The lighthouse that moved inland', 'Coastlines'],
  ['How bridges learn to breathe', 'Field Letters'],
  ['A short history of red ink', 'The Margin'],
  ['Why moss is winning', 'Slow Garden'],
  ['Maps drawn from memory', 'Coastlines'],
  ['Baking at high altitude', 'Kitchen Notes'],
]
  .map(([t, s], i) => doc(t!, s!, [12, 7, 23, 5, 9, 14][i]!, [C.y, C.b, C.r, C.g].slice(i % 2, 2 + (i % 3)), A[i]!))
  .join('')}</div></div></div>`

const hit = (t: string, s: string, body: string, c: string) =>
  `<div class="card" style="margin-top:14px;border-left:7px solid ${c}"><div style="font-size:16px;line-height:1.55">${body}</div><small>${t} · ${s}</small></div>`
const search = `<div class="w">${nav(1)}<div class="main"><h1 style="font-size:31px;margin-bottom:18px">Search</h1><div class="in">lamp</div><div style="margin:16px 0 4px"><span class="chip" style="background:${C.i};color:#fff">All 14</span><span class="chip">With notes</span><span class="chip">This year</span></div>${hit('The lighthouse that moved inland', 'March', `kept the ${m(C.y, 'lamp')} lit the whole way, and ships reported a light`, C.b)}${hit('A short history of red ink', 'February', `By ${m(C.y, 'lamp')}light the clerks could not tell brown from red`, C.r)}${hit('Maps drawn from memory', 'January', `She set the ${m(C.y, 'lamp')} down and began again from the river`, C.g)}${hit('How bridges learn to breathe', 'January', `Each ${m(C.y, 'lamp')} on the deck moves about four centimetres`, C.y)}</div></div>`

const notes = `<div class="w"><div style="flex:1;padding:46px 54px;background:#f3f0e7;overflow:hidden"><small>A short history of red ink</small><p class="serif" style="font-size:18px;margin-top:16px">Teachers did not choose red because it was angry. ${m(C.r, 'They chose it because it was cheap, and because black was taken.')}</p><p class="serif" style="font-size:18px;margin-top:16px">The colour gathered its meaning later, one returned page at a time. ${m(C.g, 'By 1900 a red mark meant a mistake')}, even when the note beside it was kind.</p><p class="serif" style="font-size:18px;margin-top:16px">Some schools now ask for green or violet. Pupils, asked about it, mostly shrug: ${m(C.y, 'the colour was never the point.')}</p></div><div style="flex:1;padding:46px 48px;background:#fff"><h1 style="font-size:32px">Essay draft</h1><div class="serif" style="margin-top:18px">Open with the price of ink, not the feeling.</div>${note(C.r, 'They chose it because it was cheap.', 'Check the source for this')}<div class="serif" style="margin-top:20px">Then turn to how it changed.</div>${note(C.g, 'By 1900 a red mark meant a mistake')}<div class="serif" style="margin-top:20px">End on the shrug.</div>${note(C.y, 'the colour was never the point.')}</div></div>`

const exp = `<div class="w">${nav(4)}<div class="main" style="display:flex;gap:30px"><div style="flex:1"><h1 style="font-size:31px;margin-bottom:20px">Export</h1>${[
  ['Markdown', 'Headings, quotes and links', 1],
  ['Plain text', 'Only the words', 0],
  ['Spreadsheet', 'One row for each highlight', 0],
  ['Printed page', 'Two columns with notes', 0],
]
  .map(
    ([t, s, on]) =>
      `<div class="card" style="margin-bottom:12px;display:flex;gap:14px;align-items:center;${on ? `border:2px solid ${C.i}` : ''}"><i style="width:20px;height:20px;border-radius:50%;border:${on ? 6 : 2}px solid ${C.i}"></i><div><b style="font-size:15px">${t}</b><br><small>${s}</small></div></div>`,
  )
  .join(
    '',
  )}<div style="margin-top:20px"><span class="bt">Save file</span></div></div><div style="flex:1.1;background:${C.i};color:#e6eaf5;border-radius:16px;padding:28px;font:500 14px/1.85 'Inter';height:520px"><b style="color:${C.y}"># The lighthouse that moved inland</b><br><br>&gt; They could lose the tower, or they could pick it up and carry it.<br><br>Use this as the opening line.<br><br>&gt; kept the lamp lit the whole way<br><br>&gt; a light that seemed to walk<br><br>Lovely image. Ask Ines about it.<br><br><b style="color:${C.b}">## Tags</b><br>coast, memory, engineering</div></div></div>`

const reading = `<div class="w">${nav(3)}<div class="main"><h1 style="font-size:31px;margin-bottom:20px">Reading</h1><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">${[
  ['42', 'pages this month', C.y],
  ['318', 'highlights', C.b],
  ['11 h', 'reading time', C.g],
]
  .map(
    ([a, b, c]) =>
      `<div class="card" style="background:${c};border:0"><b style="font-size:42px;letter-spacing:-2px;line-height:1.1">${a}</b><div style="font-weight:600">${b}</div></div>`,
  )
  .join(
    '',
  )}</div><div class="card" style="margin-top:16px"><b style="font-size:15px">Highlights by day</b><div style="display:grid;grid-template-columns:repeat(23,1fr);gap:5px;margin-top:16px">${Array.from(
  { length: 138 },
  (_, i) =>
    `<i style="aspect-ratio:1;border-radius:4px;background:${['#efece4', '#ffefb5', C.y, '#e6b52b'][[0, 1, 0, 2, 3, 1, 0, 2, 1, 0, 3][(i * 7 + (i % 5) * 3) % 11]!]}"></i>`,
).join('')}</div></div></div></div>`

const night = `<div class="w" style="background:#171b26;color:#e4e2da"><div style="flex:1;padding:36px 56px"><small style="color:#8d94a6">Slow Garden · 6 minute read</small><h1 style="margin:8px 0 20px">Why moss is winning</h1>${art(170, '#33415a', '#3f5d52', '#22352f')}<p class="serif" style="margin-top:22px">It has no roots and no hurry. <mark style="background:#6b5a18">Moss waits for the rain and then does everything at once</mark>, which turns out to be a very good plan for a roof.</p><p class="serif" style="margin-top:14px">On north walls it holds up to twenty times its weight in water. <mark style="background:#28506b">The wall behind stays dry.</mark></p></div><div class="side" style="background:#1f2533;border-color:#2c3446"><h2>On this page</h2><small style="color:#8d94a6">2 highlights</small><style>.nt .note{background:#2a3142}</style><div class="nt">${note(C.y, 'Moss waits for the rain and then does everything at once', 'Title for the talk?')}${note(C.b, 'The wall behind stays dry.')}</div></div></div>`

const settings = `<div class="w">${nav(5)}<div class="main"><h1 style="font-size:31px;margin-bottom:20px">Settings</h1><div style="display:grid;grid-template-columns:1fr 1fr;gap:18px"><div class="card"><h2 style="font-size:17px;margin-bottom:12px">Pens</h2>${[
  ['Important', C.y],
  ['Question', C.r],
  ['Fact', C.b],
  ['Idea', C.g],
]
  .map(
    ([t, c], i) =>
      `<div style="display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid ${C.l}"><i style="width:40px;height:22px;border-radius:7px;background:${c}"></i><b>${t}</b><span class="chip" style="margin:0 0 0 auto">Alt ${i + 1}</span></div>`,
  )
  .join('')}</div><div class="card"><h2 style="font-size:17px;margin-bottom:12px">Privacy</h2>${[
  'Keep notes on this computer',
  'Never read pages I do not mark',
  'Ask before opening a file',
  'Lock with a passphrase',
]
  .map(
    (t, i) =>
      `<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-top:1px solid ${C.l}"><b>${t}</b><i style="width:40px;height:23px;border-radius:12px;background:${i < 3 ? C.i : '#cfccc2'};padding:3px;display:flex;justify-content:${i < 3 ? 'flex-end' : 'flex-start'}"><i style="width:17px;height:17px;border-radius:50%;background:#fff"></i></i></div>`,
  )
  .join(
    '',
  )}</div></div><div class="card" style="margin-top:18px"><h2 style="font-size:17px">Storage</h2><div style="height:16px;border-radius:8px;background:#efece4;margin:16px 0 10px;display:flex;overflow:hidden"><i style="width:34%;background:${C.b}"></i><i style="width:18%;background:${C.y}"></i><i style="width:7%;background:${C.r}"></i></div><small>Pages 34 MB · Highlights 18 MB · Notes 7 MB</small></div></div></div>`

export const penmark: Sample = {
  id: 'penmark',
  name: 'Penmark',
  tagline: 'Highlight the web, keep what matters',
  types: ['chrome-extension', 'firefox-addon'],
  css,
  logo: `<svg viewBox="0 0 512 512"><path d="M96 372H416V428A28 28 0 0 1 388 456H124A28 28 0 0 1 96 428Z" fill="${C.y}"/><path d="M178 332 316 70A30 30 0 0 1 357 58L398 80A30 30 0 0 1 410 121L272 383Z" fill="${C.i}"/><path d="M178 332 272 383 178 424Z" fill="${C.r}"/></svg>`,
  brand: { primary: C.i, accent: C.y },
  sets: [
    {
      prefix: 'desktop',
      width: 1024,
      height: 640,
      scale: 2.5,
      screens: { article, library, search, notes, export: exp, reading, night, settings },
    },
  ],
  pieces: [
    ['article', 'Use this as the opening line.'],
    ['article', 'kept the lamp lit the whole way'],
    ['library', 'How bridges learn to breathe'],
    ['library', 'Maps drawn from memory'],
    ['search', 'By '],
    ['notes', 'Check the source for this'],
    ['export', 'Markdown'],
    ['reading', 'pages this month'],
    ['reading', 'reading time'],
    ['night', 'Title for the talk?'],
    ['settings', 'Storage'],
    ['settings', 'Pens'],
  ],
  texts: [
    ['Mark any page', 'Pick a colour, add a note, keep reading.'],
    ['One home for highlights', 'Every page you marked, easy to find again.'],
    ['Find that one quote', 'Search all your notes in a moment.'],
    ['Turn quotes into drafts', 'Write beside the page you are reading.'],
    ['Take it with you', 'Save as Markdown, text or a spreadsheet.'],
    ['See your reading habit', 'Pages, highlights and time.'],
    ['Easy on tired eyes', 'A dark page with the same colours.'],
    ['Private by default', 'Notes stay on your computer.'],
  ],
}
