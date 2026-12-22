# VoxMask for Windows

VoxMask disguises your voice for AI apps on your computer, such as the ChatGPT, Claude, Copilot and Perplexity desktop apps. Zoom, Teams, WhatsApp, Discord and other call apps keep your real microphone.

## Install

1. Build the installer (`npm install`, then `npm run dist`), and run **VoxMask-Setup-1.0.1.exe** from `dist/`. Windows may show "Windows protected your PC" because the app isn't code-signed yet. Click **More info**, then **Run anyway**.
2. VoxMask opens with a three-step setup guide:
   1. **Install VB-CABLE**, a free virtual microphone. Click *Download VB-CABLE*, unzip it, right-click `VBCABLE_Setup_x64.exe`, choose **Run as administrator**, then click **Install Driver**. Click *Check again* in VoxMask afterwards. Restart Windows if it isn't found.
   2. **Point your AI app at the virtual mic.** Start a voice chat in the AI app once. In the Windows volume mixer (Settings > System > Sound > Volume mixer), set that app's **Input device** to **CABLE Output (VB-Audio Virtual Cable)**. You do this once per AI app.
   3. **Check your AI app is listed** in the *AI apps* tab. Known AI apps are detected automatically, and you can switch on any other app.

### Testing with OBS Studio

OBS Studio is always listed in the *AI apps* tab, switched on, so you can record the masked voice and listen back. Switch it off when you use OBS for anything else. OBS picks its microphone itself: in OBS, open **Settings > Audio** and set **Mic/Auxiliary Audio** to **CABLE Output (VB-Audio Virtual Cable)**, or add an *Audio Input Capture* source with that device. Then start recording, speak, and play the file back.

## How it works

- **Automatic:** when an AI app starts using the microphone, VoxMask turns on, listens to your real mic, disguises your voice and feeds it to the virtual mic the AI app listens to. When the AI app stops, VoxMask releases your mic.
- **Manual:** use the *Disguise my voice* switch, the tray icon menu, or **Ctrl+Alt+M** from anywhere. When masking is off, AI apps hear your real voice.
- **Always on:** in Settings, *When to run > Always on* keeps the virtual mic fed all the time, for apps VoxMask can't detect.
- **Tones:** Shadow, Mist, Bright, Velvet, Giant, Pixie, Robot and Radio, plus pitch fine-tune and voiceprint scramble. Use *Hear yourself* to record 5 seconds and compare tones.
- VoxMask lives in the system tray. Closing the window keeps it running. Right-click the tray icon to quit.

## Good to know

- **Use headphones for live voice chats.** With speakers, the AI's own voice can leak into your mic and get disguised too, which may make the AI interrupt itself.
- VoxMask adds about 0.1 s of delay, and the first half-second of speech can be missed when an AI app first opens the mic.
- It's a disguise, not a guarantee. Strong tones (Giant, Pixie, Robot, Radio) with scramble on give the most protection. Your words, accent and rhythm are not changed.
- Everything runs on your computer. Nothing is sent anywhere.
- For AI websites in Chrome or Edge, use the VoxMask browser extension. It needs no virtual mic.

## Uninstall

Settings > Apps > Installed apps > VoxMask > Uninstall. VB-CABLE can be removed by running its setup again and choosing *Remove Driver*.
