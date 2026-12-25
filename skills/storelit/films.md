# Films

There are two kinds. A **promo film** tells about the product: an opening line, its screens one after another with a line
each, and an end with logo and name. The others show a device from all sides **without words**. `storelit list films` says
which is which, with devices and seconds. Choose the device first, one that the product has captures for: `storelit show Loam cinematics` lists
them, and `storelit preview Loam cinematics/iphone-pro` shows a moment of every film on one. A film is then named by its address, as in
`cinematics/iphone-pro/story`.

```
storelit preview Loam cinematics/iphone-pro/turntable                              # one film from start to end
storelit export Loam cinematics/iphone-pro/turntable --format wide --quality quick     # a draft, in seconds
storelit preview Loam cinematics/iphone-pro/turntable --format wide --still 2.5 --quality high   # one frame of the final film, and how long all of it takes
storelit export Loam cinematics/iphone-pro/turntable --format wide --quality high      # final
storelit export Loam cinematics/iphone-pro/turntable --still 2.5                       # one moment as a large PNG
```

Files go to `exports/cinematics/<device>/`. Without a device, `cinematics --film turntable` takes the one that has captures.

## Quality

| `--quality` | What it is                             | One frame on a fast graphics card |
| ----------- | -------------------------------------- | --------------------------------- |
| `quick`     | 1080p in simple light                  | next to nothing                   |
| `standard`  | 1080p in real light, 64 samples        | 1 to 2 seconds                    |
| `high`      | 1080p in real light, 128 samples       | 2 to 4 seconds                    |
| `best`      | 4K in real light, 128 samples          | 8 to 15 seconds                   |

- A film has 30 frames a second, so 210 for seven seconds, **for each shape**. `preview --still` with the same options says how long
  yours takes on this computer. Tell the user before you start anything over ten minutes, and offer the preset below it.
- To change a part of a preset: `--samples 8` to `1024` (paths of light for each pixel: more are calmer and take longer in
  proportion), `--resolution 720p|1080p|1440p|4k`, `--fps 24|30|60`. For example `--quality high --resolution 1440p --fps 60`.
- Without any of these the project's own settings count, which the user may have chosen in the editor. If the user has said
  what they want, keep it: `storelit set Loam '{ "cinematics": { "quality": "high", "fps": 60 } }'`.
- **Run a film in real light in the background**, one shape at a time, and do not set a short time limit. It prints the frames done and
  the time left.
- If real light cannot be used, the command stops and says so. Use `--quality quick`, and tell the user.

## Good to know

- Looks: `soft` bright studio, `dark` dark studio, `glow` lit by the screens, `flat` plain colours.
- A still is named after its picture number, 30 for each second.
- Films have no sound. They suit websites, posts and YouTube. They cannot be App Store previews: Apple
  wants plain footage of the app there.
- A device in a film shows only captures that are for it: see `changes.md`. `list films` says `for` which devices a film is.
- You can change a film's colours, look, words and screens for each device: `storelit set Loam cinematics/iphone-pro/hero '{ "look": "dark" }'`.
- **Every screen of every scene can have its own capture**: `'{ "screens": { "turn.phone": "home.png", "close.phone": "chat.mp4" } }'`. `show` lists the
  scenes of a film with their times and what is on each screen: see "One scene of a film" in `changes.md`. For camera moves of your own see "Movements of a film" there. Write a film
  (below) only for other scenes, another set or another length.

## A promo film

For a "promo", "launch video", "trailer", "ad" or "explainer". Everything in it comes from the project:

- The opening line is the tagline. Each capture brings its `headline` and `subline`. The end shows logo, name and tagline.
- There is a scene for each capture, up to five, in the order of the project. Three or four make the best film. The strongest
  screen comes first. With only one capture it is short.

1. `story` (phone) and `story-laptop` are calm and dark. `poster` (phone) and `poster-window` (a browser window) are loud, with very large words
   and a new colour for each scene. Choose by what suits the product. For a folding phone there are `fold-story` and `fold-poster` (outer
   screen), `fold-story-open` and `fold-poster-open` (inner screen; the first unfolds the phone).
2. Write what is missing first, with `storelit set`: a tagline and a headline for each capture shown. Two to five words, never over 44 letters. A scene
   without a headline is a phone beside an empty place, so write one or leave the capture out.
3. `storelit check Loam cinematics --film story` lists every scene and every word under the name it is changed by, and says what is missing.
4. `storelit preview Loam cinematics --film story --format wide`, then `tall`: open them. Each scene is there twice, as it begins and as it stands.
5. `storelit export Loam cinematics --film story --quality quick` makes all three sizes, in about twenty seconds each with a graphics card.
   A film begins on an empty ground: for a cover picture add `--still` with a second at which its words stand. `poster` is always quick. Real light makes `story` a little softer and takes many minutes: only if the user asks for the best quality.

What can be changed for one film alone, with `storelit set Loam cinematics/iphone-pro/story`:

```json
{
  "words": { "title.open": "Know your soil", "line.two": "", "title.one": null },
  "font": "nunito",
  "screens": { "phone.2": null },
  "taps": { "one": [0.5, 0.22] },
  "theme": { "ground": "#17332a" }
}
```

Without an address the same stands in `"cinematics": { "film": "story", … }`.

- `words`: `title.<scene>` and `line.<scene>`. `""` leaves one out, `null` goes back to the project's own.
- `screens`: another capture for a scene, or `null` to leave its scene out. The film gets shorter by it. `"two.phone": "budget.png"`
  names the scene, `phone.2` the second capture: here they are the same.
- `taps`: where a finger taps on the screen in that scene, from its upper left corner (`[0, 0]`) to the lower right (`[1, 1]`). Only on
  what is a button there. `null` takes it out.
- `look`: `story` can stand in any light. `poster` is made of plain colours and has no other.
- `theme`: a promo film follows the `brand` colours of the project. Set the brand first, and a colour here only if one does not suit.

## A film without words

- One phone: `turntable`, `hero`, `glide`. Several phone screens: `trio`, `steps`.
- A website, extension or desktop app: `desk`, `windows`, `studio`. A tablet: `tablet`.
- A folding phone: `fold-open` shows it going from shut to flat. It needs an `inner` capture, and shows a `cover` one until it opens. `fold-revolve`, `fold-podium` (one phone), `fold-cascade`,
  `fold-drift` (three) and `fold-terraces` (two) show it shut, and with `-open` at the end (`fold-revolve-open`, `fold-podium-open`,
  `fold-cascade-open`, `fold-drift-open`, `fold-terraces-open`) open.
- More than one kind of screen: `pair` (laptop and phone), `family` (laptop, tablet and phone).
- "Dark", "moody" and "cinematic" are the `dark` and `glow` looks. Set the film's `theme` to the product's colours, as for a kit.
- If the user does not say which kind: a promo film for a launch or an ad, one without words for the top of a website.
- If the user does not say how many: one film, `wide` for a website or YouTube and `tall` for a phone feed.

## A film of your own

`storelit template show cinematics hero > film.json`: give it an `id` that starts with `my-`,
change it, `storelit template save film.json`, and choose it with `--film` or in `set`. To write a promo film, start from `story` or
`poster`. A film has:

- `devices`: each with an `id`, a `device`, `also` (devices of another size that you tried there, left out by most), the `slot` it shows (`phone.1`, `desktop.2`) and its `place`. One unit is ten
  centimetres, the floor is at height 0, and `yaw` turns its face to the right.
- `shots`, one after another, each with `seconds` and a view `from` and `to`. A view says what it looks at (`on`: a
  device's id, or `all`), from where (`yaw` from the right, `pitch` from above) and how much of the picture that fills
  (`fill`: 1 touches the edges). The distance follows. `square` and `tall` hold other values for those formats.
- A folding phone takes `fold` as well, how far it is open: 0 is shut, 180 flat, and past 90 its inner screen is on (`changes.md`). In `moves`, `fold` opens it
  further or closes it: with `"fold": 180`, `"phone": { "from": { "fold": -180 }, "end": 0.6 }` opens it from shut to flat. Its `slot` is `cover.1` or
  `inner.1`; when it opens on camera, the other screen takes the capture with the same number.
- In a shot, `moves` moves devices, `slots` changes what one shows and `hide` leaves some out.
- A shot can have `words`: what its `title` and `line` say (`tagline`, `name`, or `headline` and `subline` of the capture it shows), their
  place in the picture (`x`, `y` and `w` as parts of its width and height), and when they come. `sky` gives it a colour of its own, `enter` how its
  screen or colour comes in. `check` and `preview` name every scene where words touch a device.

Keep `yaw` within 75 degrees of a screen's front, a film without words between 5 and 15 seconds and a promo film below 30. A slip in a name is
refused with the names there are. Look at `storelit preview Loam cinematics --film my-film` in every `--format`.
