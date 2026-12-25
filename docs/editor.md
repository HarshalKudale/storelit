# The editor

`storelit` opens it in your browser, at <http://127.0.0.1:4178/>. In Chrome, Edge or Brave you can install it from the address
bar to give it its own window. The local program must still be running; Ctrl+C stops it.

Each product is a folder, by default `~/Storelit/<name>`:

```
project.json        names, choices, words, position changes
assets/             your original files
exports/<kit>/      the finished store images
exports/mockups/    one folder for each device
exports/cinematics/
```

Under each screenshot in **Assets** there is room for a headline and a line below it. Every kit shows them on the picture
that shows this screenshot, so each is written once and stays with its screenshot when you reorder or replace files. A kit
can still say it differently: change the words there. The bar above the canvas then offers **Use in every kit**, which
puts them on the screenshot, and **Automatic**, which goes back to what is written there.

You can move, rename or copy that folder like any other. The first page lists your products with the last changed one on
top; "Find" tells it where a moved folder is now, "Open a folder…" takes one from another computer, and "Copy" makes a
second product to try something on.

## Find your way

A project opens on its **Overview**: what you worked on last, and at the beginning a few things that are ready to look at.
Name, description and kind are under **Details** there. The areas are on the left: **Overview**, **Assets**, **Store
Kits**, **Mockups**, **Cinematics** and **Exports**. The path at the top says where you are and leads back.

**Mockups and cinematics begin with the device.** Choose one, and its page shows its screenshots and recordings, and only
the presets made for it. Open a preset, and the others for the same device are beside it. Nothing in there changes the
device: for another one, go back in the path. What you change in a preset counts for this device alone, so the same preset
on another phone stays as it was.

Laptops, tablets and phones that stand together in one picture are under **Device Sets**, the last tile of the page.

**⋯** at the top right keeps what is open as a preset of your own, renames or deletes it, and takes back your changes. It
also copies the address, such as `mockups/samsung-fold/under-leaves`. Your agent and the command line know the preset by it.

**Store Kits** shows how far each kit is and when it was exported.

A mockup and a film come in three shapes, called canvases: **Wide**, **Square** and **Portrait**, or **Tall** for a film.
Which one is on show is chosen above the picture. Which ones are written is asked when you [export](#exporting).

## Your screenshots

In a store kit your screenshots are along the bottom. Select a picture or a device, then click the one to show there; the
one in use has a blue frame. In a mockup or film they are on the right, and only those of the device that is selected: in a
photographed mockup click it on the picture, in a film its screen in the scene that you mean, in the row **Screens** below the
picture. **Auto** there lets a screen take the first one that no other screen has. "Add assets…" and the plus take more files without leaving. To put them in order, write their headlines or replace a
file, open **Assets**.

You can also **drag files from your computer onto the editor**, anywhere and at any time. They join the assets of the
project, and the first one is shown where you drop it: on the device under the pointer, which is marked, or else on the
picture or screen that is selected. A line at the bottom says which one that is. The screenshots beside the picture can be
dragged the same way. One undo takes back both the file and its place. What a picture cannot show, such as a recording in a store
kit, is only added, and a note says why. A logo becomes the product's logo if there is none yet, or if you drop it on one.

A screen without a screenshot says "Drop a screenshot here". That is only in the editor and in previews, never in an
exported file.

## Edit on the canvas

| To                      | Do                                                                         |
| ----------------------- | -------------------------------------------------------------------------- |
| Zoom                    | Ctrl + scroll, pinch, `+` `-`, `0` for 100%, `1` everything, `2` one slide |
| Move around             | Scroll, Space + drag, middle-button drag, or drag an empty place           |
| Move a layer            | Drag it. Shift keeps it straight, Alt stops it settling on the middle      |
| Resize, stretch, turn   | Drag a corner, a side (words and shapes) or the round handle               |
| Change words            | Double-click them. Enter finishes, Shift + Enter starts a new line         |
| Nudge, hide             | Arrow keys (Shift for ten pixels), Delete                                  |
| Change what covers what | Drag rows in Layers, or Alt + up and down on a row                         |

Screenshots in the 3D templates sit on solid devices. In a store kit, pick another device or angle in the bar above the canvas, or drag
the round cube handle to turn it freely (Shift moves in steps of 15°). Any phone or window in the other templates can be
made solid the same way. A logo can become a tile too.

**Every device is its own**, and in mockups and films it shows only screenshots that are for it. The size of a file says which device that is:
1320×2868 is the iPhone Pro style, 2064×2752 the iPad style. A file of another size goes to the usual device of its kind, or
to the one that is on show when you add it. **Device of …** below each file in **Assets** changes it, and lists the
size of every screen. A device without screenshots says which size to bring. Two devices share screenshots only where
their screens have exactly the same proportions, such as the two plain laptops, or the iMac style and the monitor. A browser window takes any computer's. A device that has some of its own shows those.

Many presets are shared by devices of about the same size: the ordinary phones, the two tablets, the four laptops, the monitor
and the iMac. Spacing, props and camera were measured with each of them, and a device's page lists only what was. Foldables
have their own. An iPhone with a notch and the plain phone are no longer offered; a project that has screenshots for one still
shows it, under "No longer offered".

Each kit offers the devices that belong in it: iPhones and iPads for the App Store, Macs for the Mac App Store, Android
phones, folding phones and tablets for Play, laptops, monitors and windows for extensions and the desktop stores. Launch
kits follow the platform a screenshot came from, mockups and films the device it is for. **Devices**, on the right, puts one device into all pictures of a
kind at once: "From the template" goes back. A file made for one section of a store and showing another device
has the right size but may confuse people, so the kit says so.

**A folding phone** is one device with two screens and one hinge. It opens from shut (0°) to flat (180°): in a photographed
mockup by the knob at its free edge, and everywhere by the number under **Hinge**, on the right. Up to 90° its outer screen is
on, past that the inner one, and the inner screenshot bends with it. Where there are several, each has a hinge of its own.
Most presets have a second layout with more room, since an open phone is about twice as wide as a shut one. It comes as soon as one phone
is past 90°, so the picture jumps there. A phone that you turned or moved stays where you put it.

Each screen shows screenshots of its own. With some for the outer screen alone a phone opens to 90°, and with some for the
inner one alone it shuts to 91°; the panel says which size to add. In store kits it faces the front, and each picture is of one screen. Which screen
one came from is read from its exact size in pixels: 1398×2034 and 1878×2670 or 2007×2853 for an iPhone Duo, 1248×1972 and
2448×1848 for a Galaxy Z Fold8. If yours has another size, choose the screen below it in **Assets**. As soon as there is one, the App Store kit makes
the pictures for the iPhone Duo's two displays and the Play kit the ones for its foldable section, which must hold a square, a wide and an upright
one: the kit names what is missing.

A device keeps its own shape. A screenshot of another shape is shown whole, with bars in the colour of its edge, and when much of
the screen stays empty the kit or film names the size that fits. A wide one turns a phone or tablet on its side.

A narrow capture, such as an extension's popup, takes the place of a window without being cut or stretched: it is as tall
as the window would be. Google Play's tablet pictures appear as soon as there is a screenshot from a tablet, upright or
sideways, and show it without devices or words, as Google asks. If the product also has a website, a wide screenshot
counts as the website's until you choose **Android screenshot** below it.

A logo can be an SVG, which is sharp at every size. It is kept as it is and drawn without its movement, its colours for
dark desktops or anything it links to.

A logo that is an app icon already fills its place; one without a ground of its own gets a plate, whose colour is in the
bar above the canvas.

**Device frames** can be switched off for a whole kit, in the panel on the right. The same template then shows only the
screenshots, each exactly where it was on its device: same place, size and angle. So one template makes both packs.
Mockups and cinematics keep their devices. Google Play recommends screenshots without devices, and Apple's marketing
guidelines object to drawn or 3D ones like ours, so the app says so while they are on. None of the pages we read says
that a phone or desktop listing is rejected for them. The kits for Google Play and the App Stores name the pages.

Background shapes move only once selected, so dragging a background moves the canvas. "Save as new template", under **⋯**,
keeps the layout, colours and font for every product, in `~/Storelit/_templates/<kit>/`. Words and screenshots stay with
the product. Your own templates can be updated, renamed and deleted in the same place.

## Mockups

**Mockups** puts your screenshots on devices for a website, a post or a press kit. It needs no store kit. Choose a device and open
a preset. One that you have no screenshots for says what it needs.

**Photographed** ones, which your agent calls realistic, look real: devices among concrete, stone, wood or marble, with real light, shadows and focus.
They show at once in a simpler light, and a few seconds later in the light they are exported with. You can change the
light, the colours, where the devices stand and what each screen shows. They are written as PNG in 3840×2160, 2880×2880 and
2400×3000, and each takes 10 to 25 seconds on a fast graphics card. Real light needs WebGPU; without it pictures are made with
the simpler light, and the editor says so. Without WebGL there are only the flat ones.

**Take hold of a device** in a photographed one to move it: left, right, back and to the front. Click it, and a ring lies on the
ground around it. Drag the ring to turn the device, and pull the knob above it down to lean it back. Camera and light stay where
they are. A device stays on what it stands on, so it stops where its block or the free floor ends, and after 30 cm at the
latest; the dashed line shows how far it can go. It slides along whatever is in its way. Laptops and monitors, and a phone that
lies on a table, can be turned and moved but not leaned. A folding phone has one more knob, beside its free edge: pull it across to open the phone. One undo takes back one drag, and Shift turns, leans and opens in steps of 15°.

By keyboard, Tab goes to each device, and after them to the ring and the knobs of the selected one. The arrow keys move a device by half a centimetre and with Shift by
five, or turn, lean and open it by 1° and with Shift to the next 15°. Escape, or a click beside the device, goes back to the scene.

On the right are the light, the colours and the devices, or what belongs to the device that is selected: its screenshot, its hinge
and its position in numbers. Yellow lines say when a screen is hidden, cut off by the edge of the picture or turned away, and in
which sizes. "Reset this device" gives back everything it came with.

**Flat colour** ones are drawn at once, on flat shapes and colours, in 2400×1350, 2000×2000 and 1600×2000. Angles, colours
and positions are changed on the canvas like in any kit, on one shape at a time: each has positions of its own.

"Save as new mockup" keeps either kind for every product, under "My mockups". The files are in
`~/Storelit/_templates/mockups/`, and in `~/Storelit/_templates/studio/` for photographed ones. You or an agent can also write
new ones: see `skills/storelit/mockups.md`.

These pictures are not checked against any store's rules, and no store kit uses them.

## Cinematics

**Cinematics** plays your screen recordings and screenshots on 3D devices with a moving camera. Like the mockups it needs no kit
and begins with the device.

Those **with words** are promo films. They tell about your product: your tagline, your screens one after another with
their headlines, and your logo and name at the end. They are ready as soon as there are captures. **Words** on the right
changes a line in this film alone, and "Automatic" goes back to the project's own. The colours follow your brand until you choose others. The films **without words** show the device alone.

Open a film and press **Play**; recordings go on the screens first, then screenshots. You can change the light, the
colours, what is on each screen and where a recording starts. The preview shows every picture and waits for each, so on a slower
computer it plays slower than the film, never with gaps. It is small while it moves and full size once it rests; the
exported film always runs at full speed. **Save Frame**, beside the time, keeps the picture on show as a PNG, twice the size, in
**Exports**.

**Below the picture are the rows of the film.** All of them line up with the time, and the line that runs through them is the
moment on show. **Scenes** names the parts of the film: click one to go to it. **Screens** has a cell for each device in each scene,
with what it shows there. Click a cell to give that scene a capture of its own; the other scenes keep theirs. On the right:

- **Auto** gives the cell back to the film.
- **Starts at** is the second at which a recording begins. A recording chosen for a scene starts with that scene, and runs on
  if the next one shows it too.
- **Use in All Scenes** puts the capture on that device in the whole film. A film with words has no such button, as each of its scenes is
  about another capture.

A folding phone that opens in a scene has two cells there, one for each screen. In a film with words, scenes that have no capture stand at the end of
the row, under "Left out". Give one a capture and it comes in; **Leave This Scene Out** takes it away again. A file dragged onto a
cell goes to that scene. Escape goes back to the film.

**What moves has a row of its own**: the camera, each device, and the words. A bar is a movement and says what it does, such as "Turn, Lift". The two
signs at its ends are its keyframes: how it starts and how it ends. A thin line is something that stands still in that scene, with one keyframe
for all of it, and a "+" brings a device into a scene that it is not in. Click a keyframe to go to its moment, or a device on
the picture. What you change then is that keyframe alone:

- **On the picture**, a device has the ring and the knobs that it has in a [mockup](#mockups), and you drag it where it should be. For the
  camera drag the picture itself, and scroll to come closer. It changes in wide, square and tall together, each from how
  it is framed.
- **On the right**, under Movement, are the same in numbers, with Spin and Up for what is in the air. **Pace** says how it gets from one end to the
  other: steady, faster and faster, slower and slower, smooth, or there early and then settling.
- **In time**, drag a keyframe along its row, or move it with the arrow keys. The camera always takes its whole scene.

Something that stands still can be moved for the whole scene, and **Add Movement** gives it a start and an end. What stands on a block or the floor
keeps its foot there. Nothing goes through anything else, at any moment of the scene: it stops where it would, and the panel says why.
Where a film goes on without a cut, the end of one scene is the start of the next, so changing one changes both. **Take Out of This Scene** leaves
a device out of one scene. A filled keyframe is one that you changed, and **Reset** gives it back.

Click the **words** of a scene in their row to write them.

"Save as new film" keeps a film with your light, colours and devices for every product, in
`~/Storelit/_templates/cinematics/`. The file also holds the camera moves, so you or an agent can write new ones: see
`skills/storelit/films.md`.

Films are MP4 files (H.264, no sound) for YouTube, which Play and Chrome Web Store listings link to, and for websites and
posts. They are not App Store previews: Apple wants only footage of the app itself there. A GIF does not move in a film.

## Exporting

**Export kit**, **Export mockup** and **Export film** are at the top right of what is open. They open one window, which says what will be
written, how long that takes on your computer and which folder it goes to. **Export all kits**, on the page Store Kits, and **Export all mockups** or
**Export all films**, on the page of a device, take everything that is ready, and you can leave some out there. What lacks a screenshot
says so and is left out by itself.

For a kit there is nothing to choose, as the stores set the sizes. For mockups and films you choose the **canvases** and how good
the files should be:

| Quality  | A film                                  | A photographed mockup   |
| -------- | --------------------------------------- | ----------------------- |
| Quick    | Full HD in simple light, in seconds     | Simple light            |
| Standard | Full HD, 64 samples                     | 128 samples             |
| High     | Full HD, 128 samples                    | 256 samples             |
| Best     | 4K, 128 samples                         | 512 samples             |
| Custom   | Your own light, size, samples and speed | Light, size and samples |

Samples are the paths of light followed for each pixel. More of them make a film calmer, above all small text and thin
edges, and take longer in proportion. 4K has four times the pixels of Full HD, and takes four times as long. For scale: on an RTX
4080 SUPER one frame of a film takes 1 to 2 seconds in Standard, 2 to 4 in High and 8 to 15 in Best, and a film of seven seconds has
210 frames for each canvas. Both choices are kept with the product.

**Preview this frame**, or **Preview** for a mockup, draws one picture exactly as the export will. Click it to see every pixel. A single frame
cannot show how calm a film is: for that, export one canvas first.

**An export goes on while you work elsewhere**, in this project or another one. It draws everything as it was when you started it, so
what you change meanwhile is for the next one. Its progress is at the foot of the sidebar. Films and photographed mockups are made one after the
other; kits and flat mockups do not wait for them. Closing the window ends what is running, and the browser asks first. For a film that
should go on without a window, use the command: `storelit export Loam cinematics/iphone-pro/hero`.

**Exports**, in the sidebar, has everything that runs and every file that was written, by you or by your agent. **Stop** ends an export at once; files that were
finished before stay. Below are the files by folder, the last written first, and what is new is marked. Click one to see it
large or play it. **Copy path** is for a file dialog or your agent, and **Save a copy** puts the file anywhere else. What a store wants you to
check yourself stands above its files.

Exporting something again takes the place of its files. The other mockups and films in the same folder stay.

## The program

`STORELIT_HOME` changes where new projects go, and `STORELIT_PORT` changes the port. "Remove from list" never
deletes a folder. A backup from the first version can be brought in with "Import old backup".
