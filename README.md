# SpoTV

A Spicetify theme that turns desktop Spotify into a TV app, made for Plasma Bigscreen on Arch. Big covers, big text, works from the couch with a remote, a controller, a keyboard or a mouse. You bring the blanket.

![SpoTV home screen in the Breeze colour scheme](screenshots/home.png)

| Queue | Search |
| --- | --- |
| ![The queue next to the song that's playing](screenshots/queue.png) | ![Search with the on-screen keyboard](screenshots/search.png) |

## Install

You need [Spicetify](https://spicetify.app/docs/getting-started) working first. Then:

```sh
./install.sh            # or: ./install.sh OLED, ./install.sh Bubblegum
```

Colour schemes: `Breeze` (default, matches Plasma, that's the one up top), `OLED`, `Bubblegum`.

| OLED | Bubblegum |
| --- | --- |
| ![Home screen in the OLED colour scheme](screenshots/home-oled.png) | ![Home screen in the Bubblegum colour scheme](screenshots/home-bubblegum.png) |

After a Spotify update the theme disappears, because the update replaces the patched files. Run `spicetify backup apply` to get it back.

## Buttons

| Action | Remote / keyboard | PlayStation | Xbox |
| --- | --- | --- | --- |
| Move | Arrows | D-pad, left stick | D-pad, left stick |
| Select | OK / Enter | ✕ | A |
| Back | Back / Esc | ○, Create | B, View |
| Options | Hold Enter, Menu, `m` | □, hold ✕ | X, hold A |
| Show current song | `0` | △ | Y |
| Switch tab | Tab, Shift+Tab | L1, R1 | LB, RB |
| Play / pause | Space, `5` | Options | Menu |
| Previous / next | `4`, `6`, Page Up/Down | L2, R2 | LT, RT |
| Seek 10 s | `7`, `9`, Rewind / Fast forward | | |
| Home, Search, Library, Lyrics | `1`, `2`, `3`, `8` | | |
| Regular Spotify | F9 | | |

On the Search tab, letters and numbers type instead. Most TV remotes can't hold a button or open a menu, so song rows have a `...` button: press right to reach it.

When there's nothing left to close, Back minimizes Spotify and the music keeps playing. Open Spotify again from its app tile or icon to continue where you were (in fullscreen it won't be in the list of open windows). To really exit, or to get the regular layout, go to Settings.

## Controllers and Bigscreen

SpoTV reads the controller itself. Plasma stops turning its buttons into key presses while an app does that, so triangle opens the current song and not the on-screen keyboard.

The catch: Chromium (inside Spotify) holds on to the controller until Spotify quits. By default, Bigscreen's home screen won't react to the controller while Spotify plays in the background. To fix that, go to Bigscreen's own settings, open the controller page and turn off **Automatic input suppression**. SpoTV ignores the duplicate key presses this causes, but games might not, so turn it back on if a game acts strangely.

If you'd rather leave that alone, turn off **Settings > Direct controller input** in SpoTV and restart Spotify. Bigscreen then sends the buttons as key presses. That changes a few of them: triangle does nothing, R2 shows the current song and L2 goes back.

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
