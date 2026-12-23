# Films

`storelit list films` shows each film, its devices and its seconds. `storelit preview Loam cinematics --all` shows a
moment of each, `storelit preview Loam cinematics --film hero` one film from start to end.

```
storelit export Loam cinematics --film turntable --format wide --quality quick     # a draft, in seconds
storelit export Loam cinematics --film turntable --format wide                     # final, light is traced
storelit export Loam cinematics --film turntable --still 2.5                       # one moment as a large PNG
```

- Traced light takes about a second a frame on a fast graphics card, so minutes for a film and much longer in 4K. **Run
  it in the background**, one format at a time, and do not set a short time limit. It prints the time left.
- If traced light cannot be used, the command stops and says so. Use `--quality quick`, and tell the user.
- Looks: `soft` bright studio, `dark` dark studio, `glow` lit by the screens, `flat` plain colours.
- A still is named after its picture number, 30 for each second.
- Films have no sound and no titles. They suit websites, posts and YouTube. They cannot be App Store previews: Apple
  wants plain footage of the app there.
- You can change a film's colours, look, devices and screens in the project. For camera moves of your own, write a film (below).

## Which film

- One phone: `turntable`, `hero`, `glide`. Several phone screens: `trio`, `steps`.
- A website, extension or desktop app: `desk`, `windows`, `studio`. A tablet: `tablet`.
- More than one kind of screen: `pair` (laptop and phone), `family` (laptop, tablet and phone).
- "Dark", "moody" and "cinematic" are the `dark` and `glow` looks. Set the film's `theme` to the product's colours, as for a kit.
- If the user does not say how many: one film, `wide` for a website or YouTube and `tall` for a phone feed.

## A film of your own

`storelit template show cinematics hero > film.json`: give it an `id` that starts with `my-`,
change it, `storelit template save film.json`, and choose it with `--film` or in `set`. A film has:

- `devices`: each with an `id`, a `device`, the `slot` it shows (`phone.1`, `desktop.2`) and its `place`. One unit is ten
  centimetres, the floor is at height 0, and `yaw` turns its face to the right.
- `shots`, one after another, each with `seconds` and a view `from` and `to`. A view says what it looks at (`on`: a
  device's id, or `all`), from where (`yaw` from the right, `pitch` from above) and how much of the picture that fills
  (`fill`: 1 touches the edges). The distance follows. `square` and `tall` hold other values for those formats.
- In a shot, `moves` moves devices, `slots` changes what one shows and `hide` leaves some out.

Keep `yaw` within 75 degrees of a screen's front and the whole film between 5 and 15 seconds. A slip in a name is
refused with the names there are. Look at `storelit preview Loam cinematics --film my-film` in every `--format`.
