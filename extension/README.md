# VoxMask

Disguise your voice for AI assistants and voice agents, automatically. Calls with people stay untouched.

VoxMask is a small browser extension for Chrome, Edge, Brave, Opera and Arc. When you talk to an AI through your microphone on a site like ChatGPT, Claude, Gemini, Copilot or Grok, VoxMask changes your voice **before the website receives it**. The AI service never gets your natural voice. On Google Meet, Zoom, Teams, WhatsApp and other call sites your microphone is left exactly as it is.

Everything runs on your computer. VoxMask sends no audio, settings or usage data anywhere.

## Install on Windows (2 minutes)

1. Download this repository and keep the `extension` folder somewhere permanent, for example `Documents\VoxMask`. Don't delete that folder later, because the browser loads VoxMask from it.
2. Open your browser's extensions page:
   - **Chrome / Brave / Opera:** type `chrome://extensions` in the address bar.
   - **Edge:** type `edge://extensions`.
3. Turn on **Developer mode** (top right in Chrome, left side in Edge).
4. Click **Load unpacked** and select the `extension` folder (the one that contains `manifest.json`).
5. Click the puzzle icon in the toolbar and **pin VoxMask** so you can see it.
6. Reload any AI tab that was already open.

A welcome page opens after installing. Use its **Voice lab** to record five seconds of your voice and hear it in every tone.

## How to use it

| What you want | What to do |
| --- | --- |
| Talk to an AI with a masked voice | Nothing. On AI sites it turns on by itself the moment the site uses your mic. The toolbar icon shows **ON**. |
| Normal call with people | Nothing. Call sites are never changed automatically. |
| Mask on any other site | Open the VoxMask popup and turn on **this site**, or press **Alt+Shift+V**. |
| Use your real voice on an AI site | Turn the site switch off in the popup, or press **Alt+Shift+V**. |
| Pause VoxMask everywhere | Use the switch at the top of the popup. |
| Change the voice | Pick a tone in the popup. It changes live, even mid-conversation. |

If you turn masking **on** while a site already has the mic open, turn the mic off and on again in that page. Turning masking **off** or changing tone works instantly.

### Tones

| Tone | Sound | Strength |
| --- | --- | --- |
| Shadow (default) | Deeper and calm | Medium |
| Mist | Natural, light disguise | Light |
| Bright | Lighter and higher | Medium |
| Velvet | Soft and androgynous | Light to medium |
| Giant | Very deep and big | Strong |
| Pixie | Very high and small | Strong |
| Robot | Metallic and synthetic | Strong |
| Radio | Walkie-talkie | Medium |

**Pitch fine-tune** shifts any tone up or down by up to 6 semitones. **Voiceprint scramble** (on by default) adds a slow, irregular pitch drift so your voice never sits at one steady pitch.

### AI sites covered automatically

ChatGPT, OpenAI Platform, Claude, Gemini, Google AI Studio, NotebookLM, Microsoft Copilot, Grok, Perplexity, Meta AI, Pi, Character.AI, DeepSeek, Mistral Le Chat, Poe, You.com, Kimi, Qwen, Hugging Face, Sesame, Hume, ElevenLabs, Vapi, Retell, Bland, Play.ai and Manus. You can add your own in **Voice lab & settings → Your extra AI sites**.

## What VoxMask can and can't do

Please read this. It matters for your privacy.

**It does:**
- Change the pitch and timbre of your voice before any AI website gets it, so the service never receives or stores your natural voice.
- Work with every way these sites capture audio that goes through the browser's microphone API: live voice mode (WebRTC), voice messages and dictation that records audio.
- Leave calls and meetings completely alone unless you choose otherwise.

**It doesn't:**
- **Guarantee anonymity.** A voice changer is a disguise. Modern speaker-recognition systems look at many features, and some survive pitch and timbre changes. Light tones such as Mist give weak protection. For the most protection use a strong tone (Giant, Pixie, Robot or Radio) with Voiceprint scramble on.
- Change your words, accent, vocabulary or speaking rhythm. Those can also identify you.
- Cover **desktop or phone apps** (the ChatGPT or Claude desktop app, mobile apps). It works inside the browser only. Use the website version for masked voice chats.
- Mask the browser's own built-in speech recognition, which a few sites use for dictation. Audio there goes straight from the browser to its speech service. VoxMask warns you when a masked site does this (the icon shows **!**), and you can turn on **Block voice input VoxMask can't mask** in settings.

## Troubleshooting

- **The icon never shows ON on an AI site.** Reload the tab once after installing. Check that the popup says **Ready** for the site and that VoxMask isn't paused.
- **Popup says "Restart the mic".** The mic was opened before masking was on. Stop and start voice mode in the page.
- **Voice sounds choppy or delayed.** VoxMask adds about 0.1 s of delay, which is normal. Close heavy tabs if your computer is busy.
- **Microphone blocked in the Voice lab.** Click the mic icon in the address bar and allow the microphone.

## How it works (for the curious)

VoxMask wraps the browser's `getUserMedia` call. On sites where masking is active, the microphone is routed through a Web Audio graph (pitch shifter, tone EQ, optional drive and ring modulation, compressor) and the page receives the processed track instead of the raw one. On other sites the original microphone stream is returned untouched. Only native Web Audio nodes are used, so it works on every site regardless of its security policy, and it needs no drivers or installs.

Files:
- `manifest.json` – extension manifest (Manifest V3)
- `src/engine.js` – voice engine and tones
- `src/inject.js` – microphone hook in the page
- `src/bridge.js` – passes settings to the page and reports status
- `src/sites.js` – AI and call site lists, on/off rules
- `src/background.js` – toolbar badge and keyboard shortcut
- `src/popup.*` – toolbar popup
- `src/lab.*` – voice lab and settings page
