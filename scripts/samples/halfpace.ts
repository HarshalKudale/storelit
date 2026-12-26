// Halfpace: an invented iOS app for training runs, on phone and tablet. Every shape is drawn here.
import type { Sample } from './types.ts'

const C = {
  b: '#121417',
  s: '#1d2126',
  e: '#2b3037',
  o: '#ff6a2b',
  w: '#f5f2ec',
  m: '#8f969f',
  g: '#b9d36c',
  k: '#6cb3d3',
}

const css = `
body{background:${C.b};color:${C.w};font-size:16px}
.app{height:100%;position:relative}
.main{padding:22px 22px 0}
.top{display:flex;justify-content:space-between;font-size:15px;font-weight:650;padding:0 6px 20px}
h1{font-size:35px;font-weight:780;letter-spacing:-1.3px;line-height:1.06;margin-bottom:18px}
small{display:block;color:${C.m};font-size:14px;font-weight:500}
.c{background:${C.s};border-radius:24px;padding:20px;margin-bottom:14px;break-inside:avoid}
.r{display:flex;align-items:center;justify-content:space-between;gap:12px}
.n{font-size:40px;font-weight:780;letter-spacing:-1.8px;line-height:1.05;font-variant-numeric:tabular-nums}
.tabs{position:absolute;left:0;right:0;bottom:0;height:92px;background:#181b1f;display:flex;justify-content:space-around;padding-top:18px}
.tabs i{width:26px;height:26px;border-radius:9px;background:#3a4048}.tabs i.on{background:${C.o};width:58px}
.btn{background:${C.o};color:#1a0d05;border-radius:20px;padding:19px;text-align:center;font-weight:750;font-size:18px}
.tag{font-size:13px;font-weight:650;padding:6px 12px;border-radius:12px;background:${C.e}}
.light{background:#f1ede4;color:#1a1c1f}.light .c{background:#fff}.light small{color:#74726c}.light .tag{background:#e8e2d5}
.orange{background:${C.o};color:#1a0d05}.orange small{color:#5e240a}.orange .c{background:#ff844f}
body.pad .main{padding:30px 34px 0 112px}
body.pad .top{padding:0 0 26px}
body.pad h1{font-size:50px;letter-spacing:-2px;margin-bottom:24px}
body.pad .flow{columns:2;column-gap:18px}body.pad .c{margin-bottom:18px;padding:24px}
body.pad .wide{column-span:all}
body.pad .tabs{top:0;right:auto;width:78px;height:auto;flex-direction:column;justify-content:center;align-items:center;gap:34px;padding:0}
body.pad .tabs i.on{width:44px;height:44px;border-radius:14px}
body.pad .n{font-size:46px}
`
const frame = (tab: number, title: string, body: string, tone = '', extra = '') =>
  `<div class="app ${tone}"><div class="main"><div class="top"><span>7:42</span><span>${extra}</span></div><h1>${title}</h1><div class="flow">${body}</div></div><div class="tabs" ${tone ? `style="background:${tone === 'light' ? '#e8e2d5' : '#f25a1a'}"` : ''}>${[0, 1, 2, 3].map((i) => `<i class="${i === tab ? 'on' : ''}" ${tone === 'orange' ? `style="background:${i === tab ? '#1a0d05' : '#ff9d72'}"` : ''}></i>`).join('')}</div></div>`

const route =
  'M60 250C70 200 50 170 84 140S150 130 168 96S230 40 276 62S330 120 314 160S250 200 262 244S220 300 170 286S80 300 60 250Z'
const map = (h: number, dark = true) => {
  const [land, water, road, park] = dark
    ? ['#20262b', '#1b3542', '#343c44', '#24382c']
    : ['#e6e0d2', '#bcd7e2', '#ffffff', '#c9dcb6']
  return `<svg width="100%" height="${h}" viewBox="0 0 380 340" preserveAspectRatio="xMidYMid slice" style="display:block"><rect width="380" height="340" fill="${land}"/><path d="M0 0H140C120 50 60 70 40 130S20 250 0 280Z" fill="${water}"/><path d="M200 80Q260 60 290 100T280 190Q230 210 200 170T200 80Z" fill="${park}"/><path d="M0 310 380 220M120 0 210 340M300 0 260 340M0 190 380 130M380 60 160 20" stroke="${road}" stroke-width="7" fill="none"/><path d="M60 340 90 0M340 0V340M0 240 380 300" stroke="${road}" stroke-width="3" fill="none"/><path d="${route}" fill="none" stroke="${C.o}" stroke-width="7" stroke-linejoin="round"/><circle cx="60" cy="250" r="9" fill="${C.w}" stroke="${C.o}" stroke-width="5"/></svg>`
}
const bars = (v: number[], hi: number, h: number, c: string = C.e) =>
  `<div style="display:flex;align-items:flex-end;gap:8px;height:${h}px">${v.map((x, i) => `<div style="flex:1;height:${x}%;border-radius:8px;background:${i === hi ? C.o : c}"></div>`).join('')}</div>`
const line = (label: string, value: string, note = '') =>
  `<div class="r" style="padding:13px 0;border-top:1px solid ${C.e}"><span style="font-weight:600">${label}</span><span style="font-weight:700;font-variant-numeric:tabular-nums">${value} <span style="color:${C.m};font-weight:500">${note}</span></span></div>`

const today = frame(
  0,
  'Easy eight,<br>then rest',
  `<div class="c wide" style="background:${C.o};color:#1a0d05"><div class="r"><b>Today</b><span class="tag" style="background:#ff8d5b">Zone 2</span></div><div class="n" style="font-size:84px;margin:22px 0 4px;letter-spacing:-5px">8.0<span style="font-size:28px;letter-spacing:-1px"> km</span></div><div style="font-weight:600">About 46 minutes at 5:45 per km</div></div>
<div class="c"><div class="r"><div><small>This week</small><div class="n">31.4<span style="font-size:18px;letter-spacing:0"> km</span></div></div><div style="width:150px">${bars([40, 0, 72, 34, 90, 0, 12], 4, 74)}</div></div></div>
<div class="c"><div class="r"><div><small>Fresh legs</small><div class="n">82</div></div><svg width="86" height="86" viewBox="0 0 86 86"><circle cx="43" cy="43" r="34" fill="none" stroke="${C.e}" stroke-width="11"/><circle cx="43" cy="43" r="34" fill="none" stroke="${C.g}" stroke-width="11" stroke-dasharray="175 214" stroke-linecap="round" transform="rotate(-90 43 43)"/></svg></div></div>
<div class="c" style="padding:0;overflow:hidden">${map(210)}<div class="r" style="padding:18px 20px"><b>Harbour loop</b><small>8.1 km, flat</small></div></div>
<div class="c"><small>Last run</small><b style="font-size:19px">Tempo, 10.2 km</b>${line('Pace', '4:52', '/km')}${line('Climb', '64', 'm')}</div><div class="btn">Start run</div>`,
)
const routeScreen = `<div class="app"><div style="position:absolute;inset:0">${map(1376).replace('height="1376"', 'height="100%"')}</div><div class="main" style="position:relative"><div class="top"><span>7:42</span></div></div><div style="position:absolute;left:18px;right:18px;bottom:112px;max-width:560px;margin:auto" class="c"><div class="r"><div><b style="font-size:23px">Harbour loop</b><small>Quiet streets, two crossings</small></div><span class="tag" style="background:${C.g};color:#1c240b">Flat</span></div><div class="r" style="margin:20px 0">${[
  ['8.1', 'km'],
  ['38', 'm climb'],
  ['46', 'min'],
]
  .map(([a, b]) => `<div><div class="n">${a}</div><small>${b}</small></div>`)
  .join(
    '',
  )}</div><div class="btn">Run this route</div></div><div class="tabs">${[0, 1, 2, 3].map((i) => `<i class="${i === 1 ? 'on' : ''}"></i>`).join('')}</div></div>`
const split = [
  ['1', '5:02', 70],
  ['2', '4:58', 74],
  ['3', '4:51', 82],
  ['4', '4:49', 85],
  ['5', '4:55', 78],
  ['6', '4:44', 90],
  ['7', '4:41', 95],
  ['8', '4:38', 100],
] as const
const splits = frame(
  2,
  'Stronger<br>every km',
  `<div class="c wide"><div class="r">${[
    ['10.2', 'km'],
    ['4:49', 'per km'],
    ['158', 'bpm'],
  ]
    .map(([a, b]) => `<div><div class="n">${a}</div><small>${b}</small></div>`)
    .join('')}</div></div><div class="c">${split
    .map(
      ([k, t, w], i) =>
        `<div class="r" style="margin:9px 0"><span style="width:16px;color:${C.m};font-weight:600">${k}</span><div style="flex:1"><div style="width:${w}%;height:31px;border-radius:9px;background:${i === 7 ? C.o : C.e}"></div></div><b style="font-variant-numeric:tabular-nums">${t}</b></div>`,
    )
    .join('')}</div>
<div class="c"><small>Heart rate</small><svg width="100%" height="120" viewBox="0 0 340 120" preserveAspectRatio="none" style="margin-top:10px"><path d="M0 100C20 90 30 60 60 58S110 62 130 48S180 52 200 38S260 44 280 24S320 20 340 12V120H0Z" fill="#3a2419"/><path d="M0 100C20 90 30 60 60 58S110 62 130 48S180 52 200 38S260 44 280 24S320 20 340 12" fill="none" stroke="${C.o}" stroke-width="4"/></svg></div><div class="c"><small>How it felt</small><b style="font-size:19px">Hard, but in control</b>${line('Cadence', '176', 'spm')}${line('Stride', '1.18', 'm')}</div>`,
)
const week = (n: number, label: string, kms: number[], now = false) =>
  `<div class="c" ${now ? `style="outline:3px solid ${C.o}"` : ''}><div class="r" style="margin-bottom:16px"><b>Week ${n}</b><small>${label}</small></div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:7px">${kms.map((k, i) => `<div style="height:58px;border-radius:13px;background:${k > 15 ? C.o : k > 9 ? C.k : k ? '#3a4149' : '#23282d'};color:${k > 9 ? '#121417' : C.w};display:grid;place-items:center;font-weight:700;font-size:15px">${k || ''}</div><!--${i}-->`).join('')}</div></div>`
const planScreen = frame(
  1,
  'Nine weeks<br>to half',
  `${week(4, '38 km', [6, 0, 10, 6, 0, 0, 16], true)}${week(5, '42 km', [8, 0, 10, 6, 0, 0, 18])}${week(6, '32 km, easier', [6, 0, 8, 6, 0, 0, 12])}${week(7, '46 km', [8, 0, 12, 6, 0, 0, 20])}${week(8, '40 km', [6, 0, 12, 6, 0, 0, 16])}`,
)
const live = frame(
  0,
  'Tempo',
  `<div class="wide"><small style="font-size:18px;font-weight:650">Pace per km</small><div class="n" style="font-size:154px;letter-spacing:-11px;margin:0 0 20px -6px">4:46</div></div><div class="c"><small>Distance</small><div class="n" style="font-size:66px">6.32</div></div><div class="c"><small>Time</small><div class="n" style="font-size:66px">30:08</div></div><div class="c"><div class="r"><div><small>Next</small><b style="font-size:20px">2 km at 4:40</b></div><b style="font-size:20px">in 680 m</b></div><div style="height:12px;background:#ffb08d;border-radius:7px;margin-top:16px"><div style="width:62%;height:12px;border-radius:7px;background:#1a0d05"></div></div></div><div class="btn wide" style="background:#1a0d05;color:#fff;margin-top:4px">Pause</div>`,
  'orange',
)
const shoe = (c: string, s: string) =>
  `<svg width="132" height="78" viewBox="0 0 132 78"><path d="M10 14C22 22 34 20 42 12C54 30 78 38 106 42C120 44 126 50 126 58H8C4 44 6 28 10 14Z" fill="${c}"/><path d="M6 58H127C127 67 122 70 112 70H18C10 70 6 66 6 58Z" fill="${s}"/><path d="M52 24 44 34M62 30 54 40M72 34 65 45" stroke="${s}" stroke-width="4" stroke-linecap="round"/></svg>`
const shoes = frame(
  3,
  'Know when<br>to swap',
  [
    ['Daily pair', '412', 69, C.k, C.w, 'About 190 km left'],
    ['Race pair', '96', 24, C.o, C.w, 'Keep for race day'],
    ['Trail pair', '588', 96, C.g, '#f0e6c8', 'Time for a new pair'],
    ['Old faithful', '240', 48, '#d8a7b8', '#f5f2ec', 'Good for easy days'],
  ]
    .map(
      ([n, k, w, c, s, t]) =>
        `<div class="c"><div class="r">${shoe(c as string, s as string)}<div style="text-align:right"><b>${n}</b><div class="n">${k}</div><small>km</small></div></div><div style="height:9px;border-radius:5px;background:${C.e};margin:14px 0 10px"><div style="height:9px;border-radius:5px;width:${w}%;background:${(w as number) > 90 ? C.o : C.w}"></div></div><small>${t}</small></div>`,
    )
    .join(''),
)
const race = frame(
  2,
  'Your half,<br>today',
  `<div class="c wide" style="text-align:center;padding:30px 20px"><small>Predicted finish</small><div class="n" style="font-size:78px;letter-spacing:-4px;margin:8px 0">1:42:30</div><span class="tag" style="background:${C.g};color:#1c240b">3 minutes faster than April</span></div><div class="c"><svg width="100%" height="170" viewBox="0 0 340 170"><path d="M0 30H340M0 80H340M0 130H340" stroke="${C.e}"/><path d="M6 24 62 40 118 52 174 78 230 88 286 120 334 134" fill="none" stroke="${C.g}" stroke-width="5" stroke-linejoin="round"/>${[
    [6, 24],
    [62, 40],
    [118, 52],
    [174, 78],
    [230, 88],
    [286, 120],
    [334, 134],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${C.s}" stroke="${C.g}" stroke-width="4"/>`)
    .join(
      '',
    )}</svg></div><div class="c"><small>Other distances</small>${line('5 km', '22:04')}${line('10 km', '45:58')}${line('Marathon', '3:34:10')}</div>`,
)
const year = frame(
  3,
  'A year on foot',
  `<div class="c wide" style="background:#1a1c1f;color:#fff"><small style="color:#a5a8ad">Total</small><div class="n" style="font-size:80px;letter-spacing:-5px">1,482<span style="font-size:26px;letter-spacing:0"> km</span></div><small style="color:#a5a8ad">168 runs, 141 hours</small></div><div class="c"><small style="margin-bottom:14px">By month</small>${bars([38, 44, 60, 72, 66, 80, 58, 74, 100, 82, 50, 30], 8, 150, '#d9d2c2')}</div><div class="c" style="padding:0;overflow:hidden">${map(190, false)}<div class="r" style="padding:18px 20px"><b>Most run route</b><small>41 times</small></div></div><div class="c"><div class="r"><b>Longest streak</b><div class="n">19<span style="font-size:18px;letter-spacing:0"> days</span></div></div></div>`,
  'light',
)
const screens = { today, route: routeScreen, splits, plan: planScreen, live, shoes, race, year }

const five = { today, route: routeScreen, splits, plan: planScreen, live }

export const halfpace: Sample = {
  id: 'halfpace',
  name: 'Halfpace',
  tagline: 'Train for your first half marathon',
  types: ['ios'],
  css,
  logo: `<svg viewBox="0 0 512 512"><rect width="512" height="512" fill="${C.o}"/><path d="M120 380 214 132H284L190 380Z" fill="#1a0d05"/><path d="M252 380 346 132H416L322 380Z" fill="${C.w}"/></svg>`,
  brand: { primary: C.o, accent: C.g },
  sets: [
    { prefix: 'phone', width: 440, height: 956, scale: 3, screens },
    { prefix: 'tablet', width: 774, height: 1032, scale: 8 / 3, screens },
  ],
  // At the sizes Apple takes for iPhone Duo: 1398 x 2034 outside, 2853 x 2007 inside.
  folding: [
    { prefix: 'cover', width: 466, height: 678, scale: 3, screens: five },
    { prefix: 'inner', width: 951, height: 669, scale: 3, screens: five },
  ],
  pieces: [
    ['today', 'Fresh legs'],
    ['today', 'This week'],
    ['route', 'Harbour loop'],
    ['splits', 'Heart rate'],
    ['splits', 'per km'],
    ['plan', 'Week 4'],
    ['live', '30:08'],
    ['live', 'in 680 m'],
    ['shoes', 'Race pair'],
    ['shoes', 'Daily pair'],
    ['race', 'Predicted finish'],
    ['race', 'Other distances'],
    ['year', 'Total'],
    ['year', 'Longest streak'],
  ],
  texts: [
    ['Wake up to a plan', 'The right run for today, never too much.'],
    ['Routes worth running', 'Quiet streets near you, at any distance.'],
    ['Learn from each split', 'See where you sped up and why.'],
    ['Nine weeks, one goal', 'A plan that bends when life gets busy.'],
    ['Big numbers, no fuss', 'Readable at a glance, even in the rain.'],
    ['Look after your shoes', 'Know the distance on every pair.'],
    ['See your finish time', 'Updated after each run you do.'],
    ['Look how far you went', 'Your whole year on one page.'],
  ],
}
