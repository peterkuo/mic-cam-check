# Cam & Mic Check

A private, offline-ready pre-meeting bench for testing your **camera resolution & FPS**, **live microphone waveform & 5-second loopback playback**, and **stereo left/right headphones or speakers** — directly in your browser. Zero uploads, zero ads, no account required.

> **Status:** Local `v001 · Beta` — pending GitHub repository creation and GitHub Pages deployment (`https://peterkuo.github.io/mic-cam-check/`).

## Key features

- **Interactive out of the box:** Opens with a live Demo Preview calibration pattern and sample voice waveform so you can explore controls immediately before granting hardware permissions.
- **Camera check:** Live webcam preview (`1080p` / `720p` / `480p` / Auto), measured FPS, resolution, ambient brightness estimate (Dark / Dim / Balanced / Bright), Mirror toggle, rule-of-thirds Framing Grid, device picker, and local PNG Snapshot download.
- **Microphone check:** Real-time high-DPI waveform & dBFS meter with peak hold and clipping indicator, sample rate display, collapsible audio processing toggles (echo cancellation, noise suppression, auto gain), optional headphone Monitor playback, and a **5-second local PCM WAV loopback recorder** (cross-browser safe, including iOS Safari).
- **Zero-permission stereo test:** Play gentle **Left (L)**, **Right (R)**, **Center (L+R)**, or **Chime Sweep** tones with adjustable volume — uses `StereoPannerNode` with `ChannelMergerNode` fallback.
- **Readiness pills & JSON backup:** Track Camera / Microphone / Audio readiness locally, export a numeric-only diagnostic JSON report (up to 10 recent summaries saved in browser storage), or restore a backup JSON. No video, audio, or snapshots are ever stored or uploaded.

## Privacy & page views

All video frames, microphone audio, loopback clips, and snapshots stay strictly in browser memory on your device and are never transmitted to any server.

When hosted on the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page views under the fixed path `/mic-cam-check/` using a fixed title and random cache buster — excluding URL parameters, fragments, device details, and user actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

- Browser tabs automatically check for updates on open/reload.
- Installed home-screen apps keep a separate copy and update only when you tap **? → Check for updates and install** (never interrupting an active camera/mic stream or recording).
- Save a fixed offline copy anytime with `Ctrl+S`, `⌘S`, or **? → Download offline HTML**. The downloaded file never updates itself.
- **iPhone / iPad:** Safari → Share → Add to Home Screen → Add.
- **Android:** Chrome → ⋮ menu → Install or Add to Home screen.

## Languages

`v001 · Beta` provides full **English** and **Traditional Chinese (Taiwan)** tool UI, with shared chrome/help translations in all 18 languages (other tool labels temporarily fall back to English until Beta graduation). Automatic mode follows the browser's primary language (`navigator.languages[0]`), falling back to English when unsupported.

## Version history

Open **?** and expand **Version history** while online to open or download earlier standalone releases. Each archive keeps isolated preferences.

## Limitations & requirements

- Real camera and microphone access require a secure context (`https://` or `http://localhost` / `127.0.0.1`). Over plain LAN HTTP, the Demo signal and stereo speaker test remain usable.
- On iOS Safari, audio playback requires tapping a button to unlock Web Audio.

## Development

Requires Node.js 22.15+ (or 24+) and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the local preview](http://127.0.0.1:4173/). Public directory catalog: [webApps](https://peterkuo.github.io/webApps/) (once published).

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they'll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
