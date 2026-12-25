<p align="center">
  <img src="windows/app/ui/brand/VoxMask-Stacked-Dark.svg" alt="VoxMask" width="260">
</p>

<p align="center"><b>Disguise your voice for AI assistants and voice agents, automatically.<br>Calls with people stay untouched.</b></p>

<p align="center">
  <a href="https://cdn.jsdelivr.net/gh/Naimelhas/voxmask@main/docs/demo/voxmask-demo.mp4"><img src="docs/demo/voxmask-demo-poster.jpg" alt="Watch the VoxMask demo video (1 min 31 s)" width="720"></a>
</p>

<p align="center"><b><a href="https://cdn.jsdelivr.net/gh/Naimelhas/voxmask@main/docs/demo/voxmask-demo.mp4">Watch the Windows app demo</a></b> (1:31, with sound)<br><sub>The voices are synthetic. The app was filmed in a test environment with simulated Claude and Zoom mic sessions.</sub></p>

VoxMask changes your voice before an AI service hears it, so ChatGPT, Claude, Gemini, Copilot and other voice agents never receive your natural voice. Meetings and calls with people (Zoom, Teams, Meet, WhatsApp) keep your real microphone. Everything runs on your own computer and nothing is sent anywhere.

It comes in two versions. Install the one that matches where you talk to AI, or both.

| Version | Covers | Folder |
| --- | --- | --- |
| **Browser extension** | AI websites in Chrome, Edge, Brave, Opera and Arc (chatgpt.com, claude.ai, gemini.google.com and about 25 more) | [`extension/`](extension/) |
| **Windows app** | AI apps installed on your PC (ChatGPT, Claude, Copilot, Perplexity desktop apps) | [`windows/`](windows/) |

Windows only sees that "Chrome" is using the mic, not which site is open, so the extension is the part that tells AI websites apart from Meet or Zoom in the browser.

## Features

- **Automatic:** turns on the moment an AI site or app starts using your mic, and off again when it stops.
- **Manual:** switch it on or off any time, with **Alt+Shift+V** in the browser or **Ctrl+Alt+M** on Windows.
- **8 tones, each with its own icon:** Shadow, Mist, Bright, Velvet, Giant, Pixie, Robot and Radio, plus a pitch fine-tune slider.
- **Voiceprint scramble:** a slow, irregular pitch drift so your voice never sits at one steady pitch.
- **Hear yourself:** record 5 seconds and play it back in every tone.
- **Private:** all processing is local, with no accounts, analytics or uploads.

## Screenshots

**Windows app**

| Voice | AI apps | Settings |
| --- | --- | --- |
| <img src="docs/screenshots/windows-voice-v1.2.png" alt="VoxMask Windows app, Voice tab: masking is on with the Pixie tone, and all 8 tones, pitch fine-tune and voiceprint scramble are shown" width="280"> | <img src="docs/screenshots/windows-ai-apps-v1.2.png" alt="VoxMask Windows app, AI apps tab: Claude and Codex are masked automatically, other apps are untouched" width="280"> | <img src="docs/screenshots/windows-settings-v1.2.png" alt="VoxMask Windows app, Settings tab: when to run, microphone, start with Windows, notifications and the Ctrl+Alt+M shortcut" width="280"> |

**Browser extension**

| Popup | Voice lab |
| --- | --- |
| <img src="docs/screenshots/extension-popup-v1.2.png" alt="VoxMask browser extension popup on claude.ai: masking your mic, Pixie tone selected, pitch fine-tune and voiceprint scramble" width="280"> | <img src="docs/screenshots/extension-voice-lab-v1.2.png" alt="VoxMask voice lab: how VoxMask works, and recording a sample to hear it in every tone" width="460"> |

## Install

- **Browser extension:** download this repository, open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick the `extension` folder. Full steps in [`extension/README.md`](extension/README.md).
- **Windows app:** download **VoxMask-Setup .exe** from the [latest release](https://github.com/Naimelhas/voxmask/releases/latest) and run it, or build the installer yourself from [`windows/`](windows/) (see below). The installer isn't code-signed yet, so Windows SmartScreen may ask you to confirm: choose **More info**, then **Run anyway**. On first run, a three-step guide sets up the free [VB-CABLE](https://vb-audio.com/Cable/) virtual mic and points your AI app at it. Full steps in [`windows/README.md`](windows/README.md).

### Build the Windows app

Needs [Node.js](https://nodejs.org/) 20 or newer.

```bash
cd windows
npm install
npm start        # run it
npm run dist     # build the installer into windows/dist/
```

## What it can and can't do

VoxMask is a disguise, not a guarantee. Modern speaker-recognition systems look at many features, and some survive pitch and timbre changes. Strong tones (Giant, Pixie, Robot, Radio) with Voiceprint scramble on give the most protection. Your words, accent and speaking rhythm are not changed. Use headphones in live voice chats, so the AI's own voice doesn't leak into your mic.

## Contact

Questions, feedback or press: [contact@naim.sarl](mailto:contact@naim.sarl)

## License

[MIT](LICENSE)

The Michroma display font bundled in `extension/src/fonts/` and `windows/app/ui/fonts/` is by The Michroma Project Authors, under the SIL Open Font License 1.1 (see `OFL.txt` in those folders).
