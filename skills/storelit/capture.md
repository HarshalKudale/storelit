# Taking the captures

You take them yourself, from the product as it runs. Ask the user for files only when you cannot run it, and then say
exactly which screens you need.

## Before you start

- Work in a new folder outside the user's repository, such as one made with `mktemp -d`. Write nothing into their repository
  and install nothing in it. Building the app the way its own README says is fine.
- Never show private data. If a screen needs the user to sign in, ask them to.
- Name the files in the order they should appear: `1-home.png`, `2-search.png`. Recordings: `use.mp4`.

## A capture worth showing

No template saves a dull screen. Most of the work is here.

**Choose moments, not menus.** Go through the product as its happiest user would, and pick the five to eight moments in which it is worth having: the answer, the finished thing, the
progress, the surprise. The first one shows what it is for without a word beside it. Leave out login, onboarding, settings, empty screens, and two screens that look alike.

**Fill it with a life.** Before the first capture put in data of one believable person on one day, through the app's own seed script, demo mode, database, a stand-in for its server, or by hand:

- Real names, places and amounts, no "Test", "Item 1", "asdf", `user@example.com` or lorem ipsum. No real people, brands or photos you have no right to.
- Enough of it: a list with five to seven entries of different lengths, a chart that rises and has one bad day, a streak that is not 1 or 1000.
- Something is going on: one entry done, one due, one marked. All zeros, and everything at 100 percent, look dead.
- The same person, date and numbers on every screen. If the list says 350 ml, so does the detail.
- Pictures where the product has pictures. An empty grey square is never shown.

**Set the scene.**

- One appearance for all, light or dark, whichever the product is known for. The other one once, if it is a feature.
- Scroll so that cards are whole. The most important card should lie in the upper two thirds and be complete, because it is lifted off the screen later.
- No keyboard, cursor, scrollbar, tooltip, toast, spinner, cookie notice, error, or badge of a development build. Use a release or production build if there is one: Flutter
  draws a DEBUG ribbon, and web frameworks a button in a corner.
- Usual text size, the language of the listing, full battery, no notifications.

**Take twelve, keep the best.** Open every capture at full size. Take it again if any of this is true: something is loading, cut off or covered; a text ends in "…" or runs over; a number contradicts another
capture; a picture is missing; a person's data is real; you would scroll past it.

## Where the cards are

Templates show parts of a capture larger, above the device. `storelit cut` needs their place in pixels of the capture. Ask the product instead of guessing:

- Android: `uiautomator dump` (below) gives `bounds="[60,1063][1020,1320]"`. `cut` takes that text as it is, in quotes.
- Web: `boundingBox()` of the element, times the `deviceScaleFactor`. The script below prints it.
- Elsewhere: open the capture, measure, cut, open the piece, and correct it by the pixels that are too many or missing.

Take the whole card with its own background, without its shadow and without the space around it. The best ones make sense alone: a number with its name, a finished task, a button that says what happens.
Write the places down while the screen is open: after the next tap they are gone.

## What is needed

| For                        | Captures                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| Phone stores               | Whole screen, upright, full resolution, all from the same device                                       |
| Google Play, tablets       | At least four from an Android tablet, upright or sideways                                              |
| App Store with an iPad app | The same screens from a 13-inch iPad                                                                   |
| Folding phones             | Both screens, each in its own exact size: see "Folding phones"                                         |
| Websites, desktop apps     | The page or window's content without the browser's bars, 1600×1000 or larger                           |
| Browser extensions         | Pages it works on, in a window about 900 wide at three times its size; the popup alone at 2 to 3 times |
| Films                      | A recording at least as long as the film, one clear action at a calm pace. Screenshots work too        |

**Each device has captures of its own.** In mockups and films a device shows its own captures first, then those of a device with
nearly the same shape of screen, and nothing else. So take a set in the size of each device they want to see. `storelit list devices` prints the sizes: 1440×3120 for the Samsung Ultra style, 2064×2752 for the
iPad. On an emulator `adb shell wm size 1280x2856` sets it; `wm size reset` afterwards. An ordinary capture, such as 1080×2400, goes to the usual phone
by itself. Where they name another device, add it with `--device <id>`, if its screen has about that shape.

Never put a capture in a device frame yourself. Storelit draws the device. In a product that also has a website, add
sideways tablet captures with `--platform android`, or they count as the website's.

## Android

`adb devices` lists what is connected. Use an emulator (`emulator -list-avds`, then `emulator -avd <name>`; both are in the
Android SDK's `emulator` folder). A name that does not start with `emulator-` is a real phone: ask before you touch it. Give
`-s <device>` every time, in full.

Build and install the app as its project does (`./gradlew installDebug`, `flutter run`, `npx expo run:android`). Then tidy the
status bar, open the app and capture:

```sh
adb -s emulator-5554 shell settings put global sysui_demo_allowed 1
adb -s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command enter
adb -s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0930
adb -s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb -s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4 -e fully true
adb -s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command network -e mobile hide
adb -s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false

for s in window_animation_scale transition_animation_scale animator_duration_scale; do adb -s emulator-5554 shell settings put global $s 0; done
adb -s emulator-5554 shell am start -W -n <package>/<activity>
adb -s emulator-5554 exec-out screencap -p > 1-home.png
```

Look at the first capture's status bar. An emulator that has only just started ignores these commands: if it does not say 9:30, or
shows notification icons, send them again and take the capture again.

To move through the app, `adb -s emulator-5554 shell uiautomator dump /sdcard/ui.xml` and then
`adb -s emulator-5554 exec-out cat /sdcard/ui.xml` give every button with its `bounds`. Tap the middle of them with
`adb -s emulator-5554 shell input tap <x> <y>`. `input swipe <x1> <y1> <x2> <y2> 400` scrolls.

A recording runs beside the taps:

```sh
adb -s emulator-5554 shell screenrecord --time-limit 12 --bit-rate 16000000 /sdcard/use.mp4 &
# taps, with a pause of one or two seconds between them
wait
adb -s emulator-5554 pull /sdcard/use.mp4 use.mp4
adb -s emulator-5554 shell rm /sdcard/use.mp4
```

Begin on the screen the film should open with. The recorder only writes while something on the screen changes, so keep tapping or scrolling to the end, or the file is shorter
than the time you gave.

Movements are switched off for sharp captures. Put the three settings back to `1` before you record, and at the end. Afterwards:
`adb -s emulator-5554 shell am broadcast -a com.android.systemui.demo -e command exit`.

### Folding phones

Only the size in pixels says that a capture came from a folding phone, so keep to these. An ordinary phone
emulator can take them, a foldable one is not needed:

```sh
adb -s emulator-5554 shell wm density 420
adb -s emulator-5554 shell wm size 1248x1972      # the outer screen: cover-1-home.png and so on
adb -s emulator-5554 shell wm size 2448x1848      # the inner screen, opened: inner-1-home.png
adb -s emulator-5554 shell wm size 2106x2106      # square, which Google Play asks for as well: square-1-home.png
adb -s emulator-5554 shell wm size reset && adb -s emulator-5554 shell wm density reset
```

Wait two seconds after each change, as the app is laid out anew, and take the screens you want in that size. Three of the
first and second and two of the square ones are enough. Always reset at the end. If the app stays narrow between empty
bars on the inner screen, it has no layout for it: tell the user, and leave the foldable pictures out.

## iOS

On a Mac with Xcode. Boot an iPhone with a 6.9-inch screen, and a 13-inch iPad if the app has an iPad version:

```sh
xcrun simctl boot "<name from: xcrun simctl list devices available>"
xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
xcrun simctl launch booted <bundle id>
xcrun simctl io booted screenshot 1-home.png
xcrun simctl io booted recordVideo --codec=h264 use.mp4      # stop it with Ctrl+C (SIGINT), or the file is broken
```

`simctl` cannot tap. Reach other screens with the app's own links (`xcrun simctl openurl booted <url>`), its launch arguments,
or UI tests it already has. Otherwise ask the user to open each screen while you capture.

**iPhone Duo.** Its simulator comes with Xcode 27.1. The buttons below it in Device Hub open and close it: ask the user to do that
for you. Take the same screens shut and open, and look at the size of each file: 1398×2034 is the outer screen, 2007×2853 or
1878×2670 the inner one, either way up. If a file has another size, `storelit show` says which screen it was taken for, and
`changes.md` how to put that right.

## Websites and web apps

Start the project's own development server. If you have a browser tool that saves PNG files at two or three times the size, use
it. Otherwise use Playwright in your temporary folder, with the browser that `storelit doctor --json` names under `browser`:

```sh
npm init -y && npm install playwright-core
npx playwright-core install ffmpeg      # 2 MB, only for recordings
```

```js
// take.mjs
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: '<browser from storelit doctor --json>' })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })
await page.goto('http://localhost:3000')
await page.evaluate(() => document.fonts.ready)
await page.waitForLoadState('networkidle')
await page.screenshot({ path: '1-home.png', animations: 'disabled' })
// Where a card is, for "storelit cut".
const { x, y, width, height } = await page.locator('.today-card').first().boundingBox()
console.log('1-home.png', [x, y, width, height].map((v) => Math.round(v * 2)).join(','))

await page.screencast.start({ path: 'use.webm', size: { width: 1600, height: 1000 }, quality: 100 })
await page.getByRole('link', { name: 'Search' }).click()
await page.waitForTimeout(1600)
// more steps, until it is as long as the film
await page.screencast.stop()
await browser.close()
```

`await page.clock.setFixedTime(new Date('2026-05-14T09:30'))` before `goto` keeps one day on all screens, and `page.route` answers for the server with the
data you want to show. `page.addStyleTag` hides a badge or a scrollbar.

For a site on a phone, use a viewport of 412×915 with `deviceScaleFactor: 3`.

## Browser extensions

Load the unpacked extension in Playwright's own Chromium (`npx playwright-core install chromium`, about 170 MB; Chrome itself no
longer takes `--load-extension`), on a throwaway profile:

```js
const context = await chromium.launchPersistentContext('<empty folder>', {
  channel: 'chromium',
  viewport: { width: 900, height: 562 },
  deviceScaleFactor: 3,
  args: ['--disable-extensions-except=<folder>', '--load-extension=<folder>'],
})
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
const id = worker.url().split('/')[2]
```

The popup is the page `chrome-extension://<id>/<popup file from the manifest>`. Give it a viewport of its own size. Show the
extension at work on a page you wrote yourself, not on someone else's site with their logos and names.

## Desktop apps

Electron: Playwright's `_electron.launch` gives a page like a website's. For others, use the computer's own window
capture without its shadow, or ask the user.

## The logo

Look in the project for an SVG first (`logo.svg`, `icon.svg`, the vector icon of an Android app), then for the largest square PNG,
512 pixels or more (`playstore-icon.png`, `icon-512.png`, `AppIcon` at 1024). An Android vector drawable is not an SVG, but its
paths are the same: write an SVG with the same `viewBox`, paths and colours into your folder. Words in it must be
outlines. Never invent a logo. Name the file `logo.svg` or `logo.png`.
