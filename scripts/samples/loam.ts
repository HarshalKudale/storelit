// Loam: an invented Android app for looking after house plants. Every shape is drawn here.
import type { Sample } from './types.ts'

const C = { g: '#2f6b4a', d: '#173527', l: '#dfeadb', c: '#f7f4ea', t: '#d9764a', y: '#e9b949', m: '#7a8a7d' }

/** A potted plant. `kind` picks the leaf shape. */
function plant(kind: number, size: number, pot = C.t, leaf = C.g) {
  const leaves = [
    // Broad leaves on stems
    () =>
      [-52, -26, 0, 26, 52]
        .map(
          (a, i) =>
            `<g transform="rotate(${a} 60 88)"><path d="M60 88V${40 - (i % 2) * 8}" stroke="${C.d}" stroke-width="1.6"/><path d="M60 ${58 - (i % 2) * 8}C42 ${46 - (i % 2) * 8} 44 ${22 - (i % 2) * 8} 60 ${10 - (i % 2) * 8 + 6}C76 ${22 - (i % 2) * 8} 78 ${46 - (i % 2) * 8} 60 ${58 - (i % 2) * 8}Z" fill="${i % 2 ? leaf : '#4c8a62'}"/><path d="M60 58V20" stroke="#ffffff" stroke-opacity=".28"/></g>`,
        )
        .join(''),
    // Upright blades
    () =>
      [-24, -12, 0, 12, 24]
        .map(
          (a, i) =>
            `<path transform="rotate(${a} 60 90)" d="M54 90C50 60 54 ${26 - (i % 3) * 6} 60 ${8 + (i % 3) * 6}C66 ${26 - (i % 3) * 6} 70 60 66 90Z" fill="${i % 2 ? '#6fa06a' : leaf}"/><path transform="rotate(${a} 60 90)" d="M60 86V24" stroke="#e8efc9" stroke-opacity=".5" stroke-width="1.4"/>`,
        )
        .join(''),
    // Trailing beads
    () =>
      `${[30, 42, 54, 66, 78, 90]
        .map((x, i) =>
          Array.from(
            { length: 5 + (i % 3) },
            (_, n) =>
              `<circle cx="${x + Math.sin(n + i) * 3}" cy="${82 + n * 8 - (n === 0 ? 4 : 0)}" r="4.4" fill="${(n + i) % 2 ? leaf : '#6fa06a'}"/>`,
          ).join(''),
        )
        .join('')}<ellipse cx="60" cy="78" rx="30" ry="12" fill="#4c8a62"/>`,
    // Round coin leaves
    () =>
      [
        [36, 50],
        [58, 30],
        [82, 46],
        [48, 66],
        [74, 68],
        [94, 66],
        [26, 72],
      ]
        .map(
          ([x, y], i) =>
            `<path d="M60 90L${x} ${y}" stroke="${C.d}" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="${11 - (i % 3)}" fill="${i % 2 ? leaf : '#5d9a6c'}"/><circle cx="${x}" cy="${y}" r="1.8" fill="#f7f4ea"/>`,
        )
        .join(''),
  ]
  const trail = kind % 4 === 2
  const potShape = `<path d="M36 86H84L79 122Q78 126 74 126H46Q42 126 41 122Z" fill="${pot}"/><rect x="33" y="82" width="54" height="9" rx="2.5" fill="${pot}"/><rect x="33" y="82" width="54" height="9" rx="2.5" fill="#000" opacity=".1"/>`
  const top = leaves[kind % 4]!()
  return `<svg width="${size}" height="${size * 1.08}" viewBox="0 0 120 130">${trail ? potShape + top : top + potShape}</svg>`
}

const icon = (d: string, s = 22, c = 'currentColor') =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`
const I = {
  drop: 'M12 3C8 8 6 11 6 14.5a6 6 0 0 0 12 0C18 11 16 8 12 3Z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  leaf: 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15ZM5 19 14 10',
  home: 'M4 11 12 4l8 7v9H4Z',
  cal: 'M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4',
  book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2Z M9 9h6M9 13h6',
  check: 'M5 12.5 10 17 19 7',
  back: 'M15 5l-7 7 7 7',
  scissors: 'M6 5l12 12M18 5 6 17M6 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM18 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
}

const nav = (on: number, dark = false) =>
  `<nav class="nav ${dark ? 'dk' : ''}">${[
    ['home', 'Today'],
    ['leaf', 'Plants'],
    ['cal', 'Calendar'],
    ['book', 'Journal'],
  ]
    .map(([i, t], n) => `<span class="${n === on ? 'on' : ''}"><i>${icon(I[i as keyof typeof I])}</i>${t}</span>`)
    .join('')}</nav>`
const status = (c = C.d) =>
  `<div class="st" style="color:${c}"><b>9:30</b><svg width="44" height="12" viewBox="0 0 44 12" fill="${c}"><path d="M0 11 11 1v10Z"/><rect x="18" y="1" width="22" height="10" rx="2.5"/><rect x="41" y="4" width="2" height="4" rx="1"/></svg></div>`
const task = (k: number, name: string, room: string, amount: string, done = false, pot = C.t) =>
  `<div class="card row"><div class="pic">${plant(k, 50, pot)}</div><div class="gr"><b>${name}</b><small>${room} · ${amount}</small></div><div class="tick ${done ? 'ok' : ''}">${done ? icon(I.check, 18, '#fff') : icon(I.drop, 18, C.g)}</div></div>`

const css = `
body{background:${C.c};color:${C.d};font-size:14px}
.st{display:flex;justify-content:space-between;align-items:center;padding:12px 22px 6px;font-size:13px}
.pad{padding:8px 20px}
h1{font-size:29px;font-weight:750;letter-spacing:-.8px;line-height:1.1}
h2{font-size:16px;font-weight:700;margin:18px 0 10px}
small{display:block;color:${C.m};font-size:12.5px;margin-top:2px}
.card{background:#fff;border-radius:20px;padding:14px;margin-bottom:10px}
.row{display:flex;align-items:center;gap:13px}.gr{flex:1}
.pic{width:58px;height:58px;border-radius:16px;background:${C.l};display:grid;place-items:center;overflow:hidden}
.tick{width:38px;height:38px;border-radius:50%;background:${C.l};display:grid;place-items:center}.ok{background:${C.g}}
.nav{position:absolute;bottom:0;left:0;right:0;height:78px;background:#fffdf6;display:flex;justify-content:space-around;padding-top:10px;font-size:11.5px;font-weight:600;color:${C.m}}
.nav span{display:flex;flex-direction:column;align-items:center;gap:3px}.nav i{padding:4px 18px;border-radius:16px;height:30px}
.nav .on{color:${C.d}}.nav .on i{background:${C.l}}
.chip{display:inline-block;padding:7px 14px;border-radius:20px;background:#fff;font-size:12.5px;font-weight:600;margin-right:6px}.chip.on{background:${C.d};color:#fff}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.btn{background:${C.g};color:#fff;border-radius:28px;padding:16px;text-align:center;font-weight:700;font-size:15px}
`
const today = `${status()}<div class="pad"><small>Tuesday 14 May</small><h1>Three plants<br>are thirsty</h1>
<div style="background:${C.g};color:#fff;border-radius:26px;padding:20px;margin-top:16px;position:relative;height:168px;overflow:hidden"><b style="font-size:42px;letter-spacing:-2px;font-weight:700">64%</b><div style="opacity:.85;font-size:13px">Humidity indoors</div><div style="margin-top:22px;font-size:13px;font-weight:600;max-width:150px;line-height:1.35">A good day to mist the ferns.</div><div style="position:absolute;right:4px;bottom:-14px">${plant(0, 158, C.y, '#8fc08a')}</div></div>
<h2>To water</h2>${task(0, 'Monstera', 'Living room', '350 ml', true)}${task(1, 'Snake plant', 'Bedroom', '120 ml', false, C.y)}${task(3, 'Pilea', 'Kitchen', '180 ml')}${task(2, 'String of pearls', 'Study', '60 ml', false, '#5b7fa6')}</div>${nav(0)}`

const tile = (k: number, n: string, s: string, bg: string, pot: string) =>
  `<div style="background:${bg};border-radius:22px;padding:12px 14px 14px"><div style="display:grid;place-items:center;height:120px">${plant(k, 108, pot)}</div><b>${n}</b><small>${s}</small></div>`
const plants = `${status()}<div class="pad"><h1>My plants</h1><div style="margin:14px 0 16px;white-space:nowrap;overflow:hidden"><span class="chip on">All 14</span><span class="chip">Living room</span><span class="chip">Kitchen</span><span class="chip">Study</span></div>
<div class="grid">${tile(0, 'Monstera', 'Water today', '#dfeadb', C.t)}${tile(3, 'Pilea', 'Water today', '#f3e3c4', '#5b7fa6')}${tile(1, 'Snake plant', 'In 9 days', '#f6d9c8', C.y)}${tile(2, 'Pearls', 'In 4 days', '#dbe4ec', C.t)}${tile(3, 'Money plant', 'In 2 days', '#ece6d3', C.g)}${tile(0, 'Calathea', 'In 3 days', '#dfeadb', '#b5533c')}</div></div>${nav(1)}`

const stat = (i: keyof typeof I, a: string, b: string) =>
  `<div class="card" style="margin:0;text-align:center;padding:14px 6px">${icon(I[i], 22, C.g)}<div style="font-weight:700;margin-top:6px">${a}</div><small>${b}</small></div>`
const detail = `<div style="background:#cfe0c8;height:392px;border-radius:0 0 36px 36px">${status()}<div class="pad" style="display:flex;justify-content:space-between">${icon(I.back)}${icon(I.scissors)}</div><div style="display:grid;place-items:center;margin-top:-10px">${plant(0, 278)}</div></div>
<div class="pad" style="padding-top:20px"><h1>Monstera</h1><small>Monstera deliciosa · with you for 2 years</small>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin:16px 0">${stat('drop', '350 ml', 'Every 8 days')}${stat('sun', 'Bright', 'Not direct')}${stat('leaf', '11 leaves', '2 new')}</div>
<div class="card"><div class="row"><b class="gr">Soil moisture</b><b style="color:${C.t}">Dry</b></div><div style="height:10px;border-radius:6px;background:${C.l};margin-top:12px"><div style="height:10px;border-radius:6px;background:${C.t};width:22%"></div></div><small style="margin-top:8px">Last watered 8 days ago</small></div><div class="btn">Mark as watered</div></div>`

const days = Array.from({ length: 35 }, (_, i) => i - 1)
const calendar = `${status()}<div class="pad"><h1>May</h1><div class="card" style="margin-top:16px;padding:16px 12px"><div style="display:grid;grid-template-columns:repeat(7,1fr);text-align:center;row-gap:9px;font-weight:600;font-size:13.5px">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<small>${d}</small>`).join('')}${days
  .map((d) => {
    const v = d >= 1 && d <= 31
    const n = v ? [0, 2, 1, 0, 3, 0, 1][(d * 3) % 7]! : 0
    return `<div style="height:44px;border-radius:14px;padding-top:7px;${d === 14 ? `background:${C.g};color:#fff` : ''}">${v ? d : ''}<div style="display:flex;gap:3px;justify-content:center;margin-top:5px">${[
      C.g,
      C.t,
      C.y,
    ]
      .slice(0, n)
      .map((c) => `<i style="width:5px;height:5px;border-radius:50%;background:${d === 14 ? '#fff' : c}"></i>`)
      .join('')}</div></div>`
  })
  .join('')}</div></div>
<h2>This week</h2>${task(2, 'String of pearls', 'Thursday', '60 ml', false, '#5b7fa6')}${task(0, 'Calathea', 'Friday', '200 ml', false, '#b5533c')}${task(3, 'Money plant', 'Saturday', '150 ml', false, C.g)}</div>${nav(2)}`

const light = `<div style="background:${C.d};color:#f3efdf;height:100%">${status('#f3efdf')}<div class="pad"><div class="row">${icon(I.back)}<b>Light meter</b></div>
<div style="text-align:center;margin-top:26px"><svg width="306" height="306" viewBox="0 0 306 306">${Array.from(
  { length: 41 },
  (_, i) => {
    const a = ((-220 + i * 6.5) * Math.PI) / 180
    const on = i <= 27
    const r = i % 5 ? 126 : 118
    return `<line x1="${153 + Math.cos(a) * r}" y1="${153 + Math.sin(a) * r}" x2="${153 + Math.cos(a) * 144}" y2="${153 + Math.sin(a) * 144}" stroke="${on ? C.y : '#3d5a4a'}" stroke-width="5" stroke-linecap="round"/>`
  },
).join(
  '',
)}<circle cx="153" cy="153" r="92" fill="${C.y}"/><text x="153" y="160" text-anchor="middle" font-size="50" font-weight="750" fill="${C.d}" letter-spacing="-2">8,400</text><text x="153" y="186" text-anchor="middle" font-size="15" font-weight="600" fill="${C.d}">lux</text></svg></div>
<h1 style="text-align:center;margin-top:-14px">Bright, not direct</h1><p style="text-align:center;opacity:.7;margin:8px 30px 22px;line-height:1.45">Hold your phone where the leaves are.</p>
<b>Happy in this spot</b><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:12px">${[0, 3, 2].map((k, i) => `<div style="background:#234836;border-radius:20px;padding:12px 6px;text-align:center;font-size:12.5px;font-weight:600">${plant(k, 78, [C.t, '#5b7fa6', C.y][i], '#8fc08a')}<br>${['Monstera', 'Pilea', 'Pearls'][i]}</div>`).join('')}</div></div></div>`

const journal = `${status()}<div class="pad"><h1>Growth journal</h1><div class="card" style="margin-top:16px;padding:18px"><small>Monstera, height</small><b style="font-size:32px;letter-spacing:-1px">84 cm</b><svg width="284" height="138" viewBox="0 0 284 138" style="margin-top:8px"><path d="M0 40H284M0 80H284M0 120H284" stroke="#ece8da"/><path d="M0 116C30 112 44 106 70 98S120 84 142 70S190 52 214 36S262 20 284 10V120H0Z" fill="${C.l}"/><path d="M0 116C30 112 44 106 70 98S120 84 142 70S190 52 214 36S262 20 284 10" fill="none" stroke="${C.g}" stroke-width="3.5"/><circle cx="214" cy="36" r="6" fill="#fff" stroke="${C.g}" stroke-width="3.5"/></svg><div class="row" style="justify-content:space-between"><small>Jan</small><small>Feb</small><small>Mar</small><small>Apr</small><small>May</small></div></div>
${[
  ['12 May', 'A new leaf opened', 0, '#dfeadb', C.t],
  ['28 April', 'Moved closer to the window', 3, '#f3e3c4', '#5b7fa6'],
  ['9 April', 'Repotted, fresh soil', 1, '#f6d9c8', C.y],
]
  .map(
    ([d, t, k, bg, pot]) =>
      `<div class="card row"><div class="pic" style="width:76px;height:76px;background:${bg}">${plant(k as number, 68, pot as string)}</div><div class="gr"><small style="margin:0">${d}</small><b>${t}</b></div></div>`,
  )
  .join('')}</div>${nav(3)}`

const guide = `<div style="background:#f3e3c4;height:100%">${status()}<div class="pad"><div class="row">${icon(I.back)}<b>What is wrong?</b></div><h1 style="margin-top:20px">Yellow leaves<br>near the bottom</h1><div style="display:grid;place-items:center;margin:4px 0">${plant(0, 210, '#5b7fa6', '#cfae3b')}</div></div><div style="background:#fffdf6;border-radius:32px 32px 0 0;padding:24px 20px;height:480px"><small>Most likely</small><b style="font-size:21px">Too much water</b><p style="line-height:1.5;margin:8px 0 16px;color:#4b5a50">Let the top 4 cm of soil dry out before you water again.</p>${[
  ['1', 'Check that the pot drains'],
  ['2', 'Skip the next watering'],
  ['3', 'Cut the yellow leaves off'],
]
  .map(
    ([n, t]) =>
      `<div class="row" style="padding:13px 0;border-top:1px solid #ece8da"><b style="width:32px;height:32px;border-radius:50%;background:${C.l};display:grid;place-items:center">${n}</b><b>${t}</b></div>`,
  )
  .join('')}<div class="btn" style="margin-top:14px">Remind me in 10 days</div></div></div>`

const rooms = `<div style="background:#12211a;color:#eef0e2;height:100%">${status('#eef0e2')}<div class="pad"><h1>Rooms</h1><div style="margin-top:16px">${[
  ['Living room', '6 plants', 'Bright', [0, 3], '#24493a'],
  ['Kitchen', '4 plants', 'Medium', [3, 2], '#4a3527'],
  ['Study', '3 plants', 'Low', [2, 1], '#2b3d52'],
  ['Bedroom', '1 plant', 'Low', [1], '#4a4327'],
]
  .map(
    ([n, c, l, ks, bg]) =>
      `<div style="background:${bg};border-radius:24px;height:142px;padding:18px;margin-bottom:12px;position:relative;overflow:hidden"><b style="font-size:19px">${n}</b><div style="opacity:.75;margin-top:3px;font-size:13px">${c}</div><div style="margin-top:32px;font-size:12.5px;font-weight:600">${l} light</div><div style="position:absolute;right:8px;bottom:-8px;display:flex">${(ks as number[]).map((k, i) => `<span style="margin-left:-22px">${plant(k, 104, [C.t, C.y, '#7ea2c9'][i], '#7fb383')}</span>`).join('')}</div></div>`,
  )
  .join(
    '',
  )}</div></div><style>.nav{background:#1a2d24!important;color:#8fa396!important}.nav .on{color:#fff!important}.nav .on i{background:#2f5a45!important}</style>${nav(1)}</div>`

const pair = (a: string, b: string) =>
  `<style>.two{display:grid;grid-template-columns:1fr 1fr;height:100%}.two>div{position:relative;overflow:hidden;height:100%}.two>div+div{border-left:1px solid #e4e0d0}.two>div+div .nav{display:none}</style><div class="two"><div>${a}</div><div>${b}</div></div>`
const beside = {
  today: pair(today, detail),
  plants: pair(plants, journal),
  calendar: pair(calendar, guide),
}

export const loam: Sample = {
  id: 'loam',
  name: 'Loam',
  tagline: 'House plants, kept alive',
  types: ['android'],
  css,
  logo: `<svg viewBox="0 0 512 512"><rect width="512" height="512" rx="116" fill="${C.g}"/><path d="M256 410V214" stroke="${C.c}" stroke-width="26" stroke-linecap="round"/><path d="M256 270C150 276 104 214 104 130C196 126 256 172 256 270Z" fill="${C.c}"/><path d="M256 320C258 236 314 190 408 194C408 278 356 326 256 320Z" fill="${C.y}"/></svg>`,
  brand: { primary: C.g, accent: C.t },
  sets: [
    {
      prefix: 'phone',
      width: 360,
      height: 800,
      scale: 3,
      screens: { today, plants, detail, calendar, light, journal, guide, rooms },
    },
  ],
  folding: [
    { prefix: 'cover', width: 624, height: 986, scale: 2, zoom: 1.5, screens: { today, plants, calendar } },
    // Opened, there is room for a list with what it leads to beside it.
    { prefix: 'inner', width: 816, height: 616, scale: 3, screens: beside },
    { prefix: 'square', width: 702, height: 702, scale: 3, screens: { today: beside.today, plants: beside.plants } },
  ],
  pieces: [
    ['today', 'Monstera'],
    ['today', 'Humidity indoors'],
    ['plants', 'Pilea'],
    ['plants', 'Snake plant'],
    ['detail', 'Soil moisture'],
    ['detail', '350 ml'],
    ['calendar', 'String of pearls'],
    ['light', 'Pilea'],
    ['journal', 'A new leaf opened'],
    ['journal', '84 cm'],
    ['guide', 'Remind me in 10 days'],
    ['rooms', 'Living room'],
    ['rooms', 'Bedroom'],
  ],
  texts: [
    ['Know who needs water today', 'One short list each morning, sorted by room.'],
    ['Every plant in one place', 'Add a photo and a room. Loam fills in the rest.'],
    ['Care made for each plant', 'Water, light and soil, in plain words.'],
    ['See the whole month', 'Plan around holidays and busy weeks.'],
    ['Find the right light', 'Measure any spot with your camera.'],
    ['Watch them grow', 'Heights, new leaves and photos over time.'],
    ['Fix yellow leaves', 'Find the cause and what to do next.'],
    ['Happy in every room', 'Group plants by where they live.'],
  ],
}
