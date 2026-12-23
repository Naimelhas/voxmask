# Product

<!-- impeccable:product-schema 1 -->

> Written by `/impeccable init` without a live interview. The owner asked for the restyle to go ahead unattended, so every fact below comes from the repository (README, extension and Windows app code and copy). Lines marked *(inferred)* are reasoned from that evidence and await the owner's confirmation.

## Platform

adaptive

The product ships two surfaces that share one design language: a Chromium browser extension (popup at 360px wide, full-page voice lab) and an Electron desktop app for Windows 10/11 (a compact, phone-proportioned window around 580x950). Both are web technology; "adaptive" here means one language across two shells, not native iOS/Android.

## Users

People who talk to AI assistants and voice agents (ChatGPT, Claude, Gemini, Copilot, Perplexity, Grok and similar) by voice and do not want those services to receive their natural voice. They open VoxMask briefly to check it is on, pick a tone, or set up routing, then leave it running in the background. *(inferred)* Privacy-minded, comfortable installing a browser extension or a virtual audio driver, not necessarily audio experts.

## Product Purpose

VoxMask disguises the user's voice before an AI service hears it, automatically: it turns on when an AI site or app starts using the microphone and off when it stops, while calls with people (Zoom, Teams, Meet, WhatsApp) keep the real microphone. Success is that the user never has to think about it: the right calls are masked, human calls are untouched, and the user can tell at a glance which state they are in.

## Positioning

Automatic, per-destination masking: it tells AI destinations apart from human calls and switches itself. Everything runs locally with no accounts, analytics or uploads.

## Operating Context

- Browser extension: toolbar popup (status for the current site, master switch, tone, pitch fine-tune, voiceprint scramble), a voice lab page (record 5 seconds and hear every tone, settings, site lists), and a small on-page notice when masking starts. Shortcut Alt+Shift+V.
- Windows app: tray app with one window (status hero with level meter and the main "Disguise my voice" switch; tabs for Voice, AI apps and Settings), and a three-step first-run setup sheet for VB-CABLE and app routing. Shortcut Ctrl+Alt+M.
- Glance use: users mostly check state and flip a switch; setup happens once.

## Capabilities and Constraints

- 8 tones: Shadow, Mist, Bright, Velvet, Giant, Pixie, Robot, Radio; pitch fine-tune from -6 to +6 semitones; voiceprint scramble; hear-yourself recording.
- All audio processing is local Web Audio. No network calls besides the VB-CABLE download link.
- Extension pages follow Manifest V3 CSP; the Windows window uses a strict CSP (no remote fonts, scripts or styles), so every asset must be bundled.
- No build step: plain HTML, CSS and JS. The extension's `ui.css` and the Windows app's `base.css` carry the same shared tokens and components.
- Copy and behaviour are product truth: restyles must keep every label, state and control working.

## Brand Commitments

- Name: VoxMask. The mark is the owner's slanted "VM" monogram (from 2026-12-23; five colour versions in `docs/brand/`), used with the VoxMask wordmark in `*/brand/`; do not redraw it.
- Brand colours from the logo: violet `#C0A1FF` (UI accent `#A395FF`), teal `#43E5CF`.
- Voice: plain, honest and calm. The product states its limits openly ("a disguise, not a guarantee").
- Binding visual reference from the owner (2026-12-23): a dark charcoal, violet-glow sci-fi HUD look with thin, wide-tracked uppercase labels, clipped-corner panels and buttons, and big bold numerals. Treated as mood, not a copy.

## Evidence on Hand

- README screenshots in `docs/screenshots/` (`*-v1.2.png`): Windows app Voice, AI apps and Settings tabs, extension popup and voice lab. They are rendered from the UI with sample data, not taken from a real install.
- No testimonials, user counts or benchmarks exist; do not invent any.

## Product Principles

1. State first: the user must see in one glance whether their voice is masked right now, and for what.
2. Never get in the way of human calls; automatic behaviour must be predictable and visible.
3. Honest about limits; no overclaiming of protection.
4. Local and private by construction; nothing leaves the device.
5. Quick to operate: one switch, one tone choice, then back to the conversation.

## Accessibility & Inclusion

*(inferred)* Keyboard-operable switches, tabs and tone buttons with visible focus; text contrast at WCAG AA on dark surfaces; motion limited to state changes and respectful of reduced-motion settings.
