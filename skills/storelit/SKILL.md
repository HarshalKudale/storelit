---
name: storelit
description: Makes finished store and launch media for the user's product with the Storelit app. It takes the screenshots and recordings from the running product, sets up a project, designs templates from the product's own colours, cards and drawings, and exports App Store, Google Play, Chrome, Firefox, Edge, Microsoft, Mac and Snap store images, Product Hunt and Gumroad galleries, link previews, device mockups from plain to photo-real, promo films with words and logo, and cinematic 3D product films (MP4). Use when someone types /storelit, or asks for store screenshots, listing images, Play Store or App Store mockups, launch graphics, device mockups, 3D cinematics, or a promo or launch video for their app, extension, website or desktop app.
---

# Storelit

The user says what they want in a few words, such as "create Play Store mockups for our app" or "get me 3D cinematics for
our app". You do the rest: take the captures from their product, choose the look, write the words, check the result by eye
and hand over finished files.

Storelit is an app on the user's computer. It holds the store rules, sizes, templates, device models, camera moves,
lighting and rendering. Do not draw images or build 3D scenes yourself. It sends nothing anywhere.

Five files beside this one hold the details. Read each when you get to it: `capture.md` (taking screenshots and
recordings), `design.md` (a look made from the product's own design), `changes.md` (everything a project can change, and every layer of a
template), `mockups.md` (pictures of devices, from plain to photo-real), `films.md` (promo films and 3D films).

## 1. The app is there

```
storelit --version
```

This guide is for version 0.2.0. If the command is missing, fails or prints a lower number, say in one line that you are installing
Storelit, and run:

```
npm install -g --allow-remote=root https://github.com/storelit/storelit/releases/download/v0.2.0/storelit-0.2.0.tgz
```

- `--allow-remote=root` is for this one command: from version 12 on, npm refuses a package from a web address without it.
- It needs Node 22 or newer. Never use `sudo`. If npm may not write to its global folder, add `--prefix ~/.local` and call
  `~/.local/bin/storelit`.
- If you are not allowed to install, give the user this command to run, and wait.
- After installing, run `storelit doctor` once. Drawing uses an installed Chrome, Chromium, Brave or Edge, hidden and on a
  throwaway profile. If there is none, ask the user to install one. `STORELIT_BROWSER` names another one.

Every command takes `--json`. Results go to stdout, progress to stderr. Exit code 1 means that something asked for was
not made, and the message says what to do. No command asks a question. `storelit help` lists everything.

## 2. What they want

| They say                                             | Make                                                                                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screenshots, images or mockups for a store           | That store's kit: `play-store`, `app-store`, `mac-app-store`, `chrome-web-store`, `edge-addons`, `firefox-addons`, `microsoft-store`, `snap-store` |
| Device mockups for a website, a post or a press kit  | `mockups`                                                                                                                                          |
| A hero image, a product photo, a realistic or premium mockup | `mockups`, one of the realistic ones                                                                                                       |
| A promo, launch or explainer video, an ad            | `cinematics`, a promo film: `story` or `poster`                                                                                                    |
| 3D cinematics, an animation of the device            | `cinematics`, a film without words                                                                                                                 |
| A Product Hunt or Gumroad launch                     | `product-hunt`, `gumroad`                                                                                                                          |
| Link previews, social images                         | `link-previews`                                                                                                                                    |
| "Everything", "a launch kit"                         | The kits of its own stores, `product-hunt`, `link-previews`, `mockups`, and a promo film                                                               |
| Nothing after `/storelit`                            | Look at the product, say in two or three lines what you could make, and ask which                                                                  |

Make what they asked for and no more. Do not ask about things you can find out or choose yourself: name, colours,
screens, template, words. They can change any of it afterwards.

## 3. The product

Read the code of the product you are in, for:

- **Its name**, as users see it, and in one line what it does and for whom.
- **What it is**: `android` (an AndroidManifest), `ios` (an Xcode project), `chrome-extension` (a manifest.json with
  `manifest_version`), `firefox-addon`, `web`, `desktop` (Electron, Tauri). Flutter, React Native and Expo apps are often both
  `android` and `ios`. Give every type that applies.
- **Its look**: colours, tinted surfaces, corners, font, illustrations and icons, from its theme files (`colors.xml`, `Theme.kt`, Tailwind or CSS
  variables, asset catalogues) and its real screens. You need them in step 6.
- **Its story**: the five to eight moments in which it is worth having, the best first. They decide which screens you capture and what the headlines say.

If the folder holds no product, or several, ask which one is meant.

## 4. The project

```
storelit list projects --json
```

**There is one for this product** (the same name): use it. `storelit show Loam` says what is in it. Never make a second one, and never undo what
is there: the user may have changed words, colours and positions by hand. Add only what this request still needs, such as a
recording for a film or tablet screens. A file added under a name that is already there replaces the old one everywhere.

**There is none**: make it, with every type of the product.

```
storelit create "Loam" --type android --tagline "Know your soil"
```

## 5. Captures

Take them now if the project lacks what this request needs. **Read `capture.md` first.** Then add the folder:

```
storelit add Loam <folder with the captures and the logo>
```

It reads what each file is. If it is wrong, add that file again with `--as logo`, `--as screenshot` or `--as recording`. A product with
both an Android and an iOS app needs `--platform android` or `--platform ios` for its captures, in separate folders. `--device <id>` says which
device they are for, such as `samsung-fold`, when their size does not: in mockups and films each device shows only its own.

## 6. The look

**For stores, launches and link previews, make a look of the product's own. Read `design.md` first.** In short:

1. Bring in its drawings with `storelit add Loam <files> --as art`, and lift one or two cards off each capture with `storelit cut`.
2. Write a design from its colours, corners, font and drawings, around one idea that only fits this product. `storelit template save` makes a template of every kit from it.
3. Look at it, and improve it until someone who knows the product would recognise it without the logo.
4. **Choose it for every kit you make**: `storelit set Loam '{ "kits": { "play-store": { "template": "my-loam-shelf" } } }'`. Saving is not choosing, and `--template` counts for one command only. `check` and `export` say which template they used.

A ready template is the exception: when the user picks one or wants something quick, or when a project already has a look, which you keep.
`storelit preview Loam play-store --all` draws all of them with the real captures into one picture and prints its path. Open it, choose, and give it the
product's colours. They are never taken over by themselves:

```
storelit set Loam '{
  "brand": { "primary": "#2f6b4a", "accent": "#e9b44c" },
  "kits": { "play-store": { "template": "morning", "theme": { "ground": "#eef3e6", "ink": "#17332a", "accent": "#e9b44c", "alt": "#2f6b4a", "font": "nunito" } } },
  "cinematics": { "film": "hero", "look": "dark", "theme": { "ground": "#17332a" } }
}'
```

- `ground` is the background, `ink` the headline, `accent` and `alt` the shapes. Headlines must stay easy to read on `ground`, and the screens must
  stand out from it. `storelit list fonts` shows the fonts: take the one closest to the product's.
- Leave devices alone. Each store kit starts with the ones that belong in it.
- The App Store and Google Play have a section for folding phones. Its pictures appear once there are captures from such a phone:
  `capture.md` says how to take them. Offer it if the app has a layout for them. Google wants three shapes there, and `check` says which is missing.

**Mockups and films** have presets of their own: `storelit preview Loam mockups --all` and the same for `cinematics`. They are made for one device at a time, and
each has an address: `mockups` or `cinematics`, the device, the preset.
`storelit show Loam mockups` lists the devices, `storelit show Loam mockups/samsung-ultra` the presets for one,
`storelit preview Loam mockups/samsung-ultra` draws them all, and `storelit show Loam mockups/samsung-ultra/leaf-shade` says what can be
changed there. `set`, `check`, `preview` and `export` take the same address. What is changed on one device never changes another. Give them the product's colours too.

`changes.md` lists everything else a project can change.

## 7. The words

A `headline` and a `subline` for each capture, written once. Every kit shows them on the picture that shows the capture.

```
storelit set Loam '{ "captures": { "1-scan.png": { "headline": "Know your soil", "subline": "One photo a week is enough" } } }'
```

- One idea for each picture, two to five words, about what the user gains. The first two pictures matter most.
- One word or two can stand out: `Know your *soil*`. Not in every headline.
- It must be true of the screen beside it. Never claim what the product does not do, and no prices, rankings, awards or "best" and "#1": stores refuse them.
- Write in the language of the product's own texts. Keep words that are already in the project.

## 8. Look, then export

1. `storelit preview Loam play-store` and **open the picture**. `--picture <id>` shows one kind larger. No capture twice, nothing cut off
   by accident, no drawing or card over something that matters, nothing private, every headline true and readable. Fix it and look again. A picture
   without a capture is left out: `check` says which, and more captures fill them.
2. `storelit check Loam play-store`. Lines that start with `PROBLEM` must be fixed. `Note` is worth a look. `Store rule` is not a
   fault that was found, but a rule for you to check.
3. `storelit export Loam play-store`. Several at once: `storelit export Loam play-store mockups/iphone-pro/leaf-shade`. For films, read `films.md` first: they take minutes. For mockups, read `mockups.md`.

The files are in `<project folder>/exports/<kit>/`, those of mockups and films in the folder of their device: `exports/mockups/iphone-pro/`.

## 9. Tell the user

- What was made, how many files, and the full path of the folder. Show one or two of the pictures if you can.
- What they still have to decide or do, such as a store rule or a larger logo.
- If the product already has a store icon of its own, that they should upload that one and not `icon-512.png`.
- That typing `storelit` opens the project in their browser, where they can change everything by hand and see every file that was
  made, under **Exports**. That command keeps running until it is stopped: if they want you to open it, run it in the background.
- One idea for a next request.

Do not upload or publish anything anywhere, and do not copy the files into their repository unless they ask.

## Apple-style devices

App Store pictures start with iPhone and iPad styles, Mac App Store pictures with Macs, and iOS captures get them in
launch kits, mockups and films too. They are Storelit's own drawings, without logos. Apple's marketing guidelines ask for
Apple's own device pictures and object to drawn or 3D ones, so `check` prints a note: pass it on to the user. If they would
rather not use one, set `"devices": false` for the kit, and leave out mockups and films on those devices.

## When something is wrong

- `storelit doctor` says which browser draws and what it can do.
- "Changed in another window": something else saved the project at the same moment. Run the command again. An open editor
  takes in your changes by itself.
- An option that this guide names is unknown: the app is older than this guide. Install it again as in step 1.
