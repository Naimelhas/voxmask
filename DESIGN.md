# Design

VoxMask's visual system, shared by the browser extension (`extension/src/ui.css`, `popup.css`, `lab.css`) and the Windows app (`windows/app/ui/base.css`, `app.css`). `ui.css` and `base.css` are the same file and must stay in step. Product truth lives in PRODUCT.md.

## World

A quiet instrument panel at night: charcoal surfaces, one violet signal colour, chamfered corners and wide-tracked uppercase labels, after the owner's sci-fi HUD reference (2026-12-23). Mode is Operate: the user glances at state and flips a switch, so the look stays restrained and every bright element means something.

- Violet glow appears only on things that are on: switches that are on, the selected tone, the live status orb, the primary button. Nothing glows while idle. This is deliberate and pinned by the owner's reference, so the detector's `dark-glow` warning is accepted for these state elements only.
- The faint 24–32px grid behind each page and the segmented level meter are the HUD details from the reference. Keep them at the current low opacity; never add grids inside cards.

## Colour

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#0c0c11` | Page ground (also the Electron window and title bar colour in `main.js`) |
| `--panel` / `--panel-2` / `--panel-3` | `#14141b` / `#1b1b24` / `#23232f` | Cards, controls, hover |
| `--line` / `--line-strong` | violet-white at 7.5% / 15% | Borders and dividers |
| `--text` / `--muted` / `--faint` | `#edecf4` / `#a2a0b3` / `#807e92` | Text; all pass AA on the panels |
| `--accent` / `--accent-strong` / `--accent-deep` | `#a395ff` / `#8a78ff` / `#5945f5` | Signal: selection, on-state, links, primary |
| `--accent-2` | `#43e5cf` | Teal from the logo; only the hot end of level meters and the "playing" tone |
| `--ok` / `--warn` / `--danger` | `#4fe0a8` / `#f5c451` / `#ff8a98` | Live, needs setup, destructive |

## Type

- UI text: the system stack (Segoe UI Variable on Windows), 13px base.
- Labels, tone names, buttons, tabs and setting titles: 10.5–11.5px, weight 700, uppercase, tracking 0.14–0.2em.
- Display: Michroma (SIL OFL, self-hosted in `fonts/`, see `fonts/OFL.txt`) for status titles, page headings and numeric readouts such as the pitch value and setup step numbers. Never for body text or buttons.

## Shape

Chamfers come from `corner-shape: bevel` with `border-radius`; Chromium before 139 shows them as rounded corners, which is an acceptable fallback.

- Cards and tiles cut the top-left and bottom-right corners (`--cut` 10px on cards, `--cut-s` 6px on tiles), with 2px on the other two.
- Buttons, switch tracks and knobs, keys and pills are bevelled on all four corners.
- Status markers are small rotated squares, not circles.

## Components

- Switch: chamfered slot, sliding block; on = violet gradient with glow.
- Tone tile: line icon in a chamfered box (`tone-icons.js`, 24px grid, 1.7px round stroke), uppercase name, muted hint; selected = violet border, faint violet wash, violet icon box, diamond marker top right.
- Slider: tick-marked rail (24 steps) with a chamfered white handle.
- Level meter: segmented bar, deep violet to violet to teal.
- Buttons: uppercase tracked labels; primary is a violet gradient, secondary is panel with a strong line that turns violet on hover.
- Motion: 150–250ms with `cubic-bezier(0.16, 1, 0.3, 1)`; only state changes animate. `prefers-reduced-motion` turns animation off.

## Assets

The VoxMask mark (a slanted "VM" monogram, violet `#C0A1FF` and teal `#43E5CF`) is the owner's own, from 2026-12-23; all five colour versions are in `docs/brand/`. The app's `*/brand/` logo, stacked logo and symbol use the two-tone mark (white for the idle status orb) with the existing VoxMask wordmark. App, extension and tray icons put the two-tone mark on a `#0C0C11` chamfered square; the idle tray icon is a light grey mark on `#2a2a36`.

`art/voice-wave.webp` (1600x600, about 31 KB, from the owner's "Violet Acoustic Mask in Darkness" artwork) sits behind the voice lab welcome card and the Windows setup sheet only. Keep a dark gradient between it and any text, and keep it off everyday screens.
