# SpoTV

A Spicetify theme that turns desktop Spotify into a TV app, made for Plasma Bigscreen on Arch. Big covers, big text, works from the couch with a remote, a controller, a keyboard or a mouse. You bring the blanket.

## Install

You need [Spicetify](https://spicetify.app/docs/getting-started) working first. Then:

```sh
./install.sh            # or: ./install.sh OLED, ./install.sh Bubblegum
```

Colour schemes: `Breeze` (default, matches Plasma), `OLED`, `Bubblegum`.

After a Spotify update the theme disappears, because the update replaces the patched files. Run `spicetify backup apply` to get it back.

## Buttons

| Action | Remote / keyboard | Controller in Bigscreen | Controller, direct input |
| --- | --- | --- | --- |
| Move | Arrows | D-pad, left stick | D-pad, left stick |
| Select | OK / Enter | A | A |
| Options | Hold Enter, Menu, `m` | X, hold A | X, hold A |
| Back | Back / Esc | B, Select, LT | B, Select |
| Switch tab | Tab, Shift+Tab | LB, RB | LB, RB |
| Now Playing | `0` | RT | Start |
| Play / pause | Space, `5` | | Y |
| Previous / next | `4`, `6`, Page Up/Down | | LT, RT |
| Seek 10 s | `7`, `9`, Rewind / Fast forward | | |
| Home, Search, Library, Lyrics | `1`, `2`, `3`, `8` | | |
| Regular Spotify | F9 | | |

Buttons are named after an Xbox pad. On the Search tab, letters and numbers type instead. Most TV remotes can't hold a button or open a menu, so song rows have a `...` button: press right to reach it.

## Controllers: leave direct input off in Bigscreen

Bigscreen turns controller buttons into key presses, and SpoTV listens to those. Bigscreen also stops doing that for every app as soon as any app opens the controller itself.

**Settings > Direct controller input** makes SpoTV open the controller. That's what you want on a normal desktop. In Bigscreen it would leave the home screen deaf to your controller, because Chromium (inside Spotify) holds on to the controller until Spotify quits. So after turning the setting off, restart Spotify too.

## A button does nothing?

**Settings > Button tester** shows the name of the last button that arrived.

If a remote button never shows up there, Spotify isn't receiving it. Spotify runs through XWayland by default, which can't pass on some keys, such as the coloured buttons and channel up/down. Running it on Wayland may help. Add this line to `~/.config/spotify-flags.conf`:

```
--ozone-platform=wayland
```

## Undo

```sh
spicetify config current_theme marketplace   # or whichever theme you had
spicetify apply
```

## Poking at it

`SpoTV/theme.js` is one plain file with no build step. New button: add it to `KEYS` (keys) or `PAD` (direct input), pointing at something in `ACTIONS`. Run `./install.sh` to see your change.

SpoTV uses Spotify's internal APIs, so a Spotify update can break parts of it. It was tested on Spotify 1.2.96.518 with Spicetify 2.46.7.
