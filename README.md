<div align="center">

![Now Playing: one control for Spotify, Apple Music, Deezer and YouTube Music](screenshots/now-playing-social-banner.jpg)

# 🎵 Now Playing: universal control for Spotify, Apple Music, Deezer and YouTube Music

**Cover, title, progress, volume and a live VU meter on your deck. One set of keys for every player, no account to connect**

Works with Ajazz AKP03E and Stream Dock. There are also versions for [Elgato Stream Deck](elgato) and, in beta, for [Ulanzi decks](ulanzi).

[![Download](https://img.shields.io/badge/⬇_Download-ZIP-2ecc71?style=for-the-badge)](https://github.com/cherry-terry/ajazz-now-playing/releases/latest)
[![Live demo](https://img.shields.io/badge/▶_Live_demo-deck.k10pixel.com-f3fe39?style=for-the-badge)](https://deck.k10pixel.com/?app=now-playing)
[![Downloads](https://img.shields.io/github/downloads/cherry-terry/ajazz-now-playing/total?style=for-the-badge&label=downloads&color=2ecc71)](https://github.com/cherry-terry/ajazz-now-playing/releases)
[![Report a problem](https://img.shields.io/badge/Report_a_problem-GitHub-ff6b5e?style=for-the-badge)](https://github.com/cherry-terry/ajazz-now-playing/issues/new)

![Device](https://img.shields.io/badge/device-Ajazz_AKP03E_%7C_any_Stream_Dock-3ddc84)
![Platform](https://img.shields.io/badge/platform-Windows_10%2F11-0078d4)
![No admin](https://img.shields.io/badge/admin_rights-not_needed-3ddc84)
[![Elgato](https://img.shields.io/badge/Elgato_Stream_Deck-supported-3ddc84)](elgato)
[![Ulanzi](https://img.shields.io/badge/Ulanzi-beta-f3fe39)](ulanzi)
![License](https://img.shields.io/github/license/cherry-terry/ajazz-now-playing)

<img src="screenshots/keys.png" alt="All Now Playing keys" width="820">

</div>

---

## ✨ Features

- 🎧 **One control for all players**: start music anywhere and the keys pick it up by themselves.
- 🖼️ **Track** in three looks: Cover, Wave and Full cover, with the title, time and progress.
- 📈 **VU meter**: the live sound level of the player as a needle, a ladder or a pulse.
- 🎛️ **Volume on a knob**: changes only the player, games and calls stay as they are.
- ⏯️ **All the buttons**: play, previous, next, 10 seconds back and forward, mute, shuffle, repeat.
- 🔀 **Player key**: two players are open? Tap to choose which one the keys control.
- 🔒 **No sign-in**: the plugin reads the media controls of Windows. Nothing is sent to the internet.

## 🎶 Spotify, Apple Music, Deezer and YouTube Music

| Service | Where it plays | Good to know |
|---|---|---|
| **Spotify** | Windows app or browser | |
| **Apple Music** | Windows app or browser | Shuffle and Repeat are usually not offered to other programs |
| **Deezer** | Windows app or browser | If the app does not show up, play Deezer in the browser |
| **YouTube Music** | Browser | Volume and Mute work for the whole browser, not for one tab |

Other players work too if they show up in the media controls of Windows. A player decides by itself what it shares: if it does not allow shuffle, repeat or a jump, the key is dim or says **Not available**.

## 🖥️ Supported devices

| Device | Download | Status |
|---|---|---|
| Ajazz AKP03E | [NowPlaying-v1.0.1.zip](https://github.com/cherry-terry/ajazz-now-playing/releases/latest/download/NowPlaying-v1.0.1.zip) | ✅ Tested: keys and knobs |
| Other Ajazz, MiraBox and VSDinside devices with the Stream Dock app, Fifine AmpliGame D6 | [NowPlaying-v1.0.1.zip](https://github.com/cherry-terry/ajazz-now-playing/releases/latest/download/NowPlaying-v1.0.1.zip) | 🟡 Should work, not tested |
| Elgato Stream Deck, Stream Deck + with its touch strip | [com.diy.nowplaying.streamDeckPlugin](https://github.com/cherry-terry/ajazz-now-playing/releases/latest/download/com.diy.nowplaying.streamDeckPlugin) | ✅ Tested with Stream Deck Mobile |
| Ulanzi D200, D200H, D200X, Dial | [NowPlaying-Ulanzi-beta.zip](https://github.com/cherry-terry/ajazz-now-playing/releases/latest/download/NowPlaying-Ulanzi-beta.zip) | 🧪 Beta, not tested on a device |

On a device without knobs everything works except the volume: a key can mute the player, but cannot change its volume.

## 📦 Installation

### Ajazz, MiraBox, VSDinside and Fifine

> [!IMPORTANT]
> Quit Stream Dock completely, including the tray icon, before copying files. On a Fifine the app is called fifine Control Deck.

1. Download the ZIP from the [latest release](../../releases/latest) and unpack it.
2. Copy the `com.diy.nowplaying.sdPlugin` folder to
   `%APPDATA%\HotSpot\StreamDock\plugins\`
3. Start Stream Dock.
4. Drag actions from the **Now Playing** category onto your keys and knobs, then start some music.

### Elgato Stream Deck

1. Download [com.diy.nowplaying.streamDeckPlugin](https://github.com/cherry-terry/ajazz-now-playing/releases/latest/download/com.diy.nowplaying.streamDeckPlugin).
2. Double-click the file and confirm the installation in the Stream Deck app.
3. Drag actions from the **Now Playing** category onto your keys, or **Player Volume** onto a dial of a Stream Deck +.

Needs Windows and the Stream Deck app 7.1 or newer. The touch strip has four looks:

<img src="screenshots/elgato-touch-strip.png" alt="VU, Cover, Stereo and Tape on the touch strip of Stream Deck +" width="820">

### Ulanzi (beta)

1. Download [NowPlaying-Ulanzi-beta.zip](https://github.com/cherry-terry/ajazz-now-playing/releases/latest/download/NowPlaying-Ulanzi-beta.zip) and unpack it.
2. Quit Ulanzi Studio completely.
3. Copy the `com.ulanzi.diynowplaying.ulanziPlugin` folder to
   `%APPDATA%\Ulanzi\UlanziDeck\Plugins\`
4. Start Ulanzi Studio and drag actions from the **Now Playing** category onto your keys or dials.

The Ulanzi version was tested on a simulated device only. If something does not work, please [open an issue](https://github.com/cherry-terry/ajazz-now-playing/issues/new).

## 🎮 Actions

| Action | What it does |
|---|---|
| **Track** | Tap: play or pause. Hold: next track, previous track or nothing |
| **VU Meter** | The sound level of the player. Tap and hold work as on Track |
| **Play / Pause**, **Previous**, **Next** | Many players first go back to the start of the track |
| **Back 10 s**, **Forward 10 s** | Quick taps add up |
| **Mute** | Mutes the player, not the whole PC |
| **Shuffle**, **Repeat** | Repeat goes from off to all, then to one track |
| **Player** | Tap: the next open program. Hold: back to automatic |
| **Player Volume** (knob) | Turn: volume of the player. Press: play or pause |

A hold is half a second.

## ⚙️ Settings

| Setting | Default |
|---|---|
| Look, for Track and VU Meter | Cover, Needle |
| Player | Whatever is playing. A key can also stay on one program |
| Hold the key | Next track |
| Volume step | 5% (2, 5 or 10) |

<details>
<summary><b>Building the helper</b></summary>

`bin\nowplaying.exe` reads the media sessions and the sound levels of Windows. Source: `source/helper` (Rust)

```bash
cargo build --release --target x86_64-pc-windows-gnu
```

</details>

## 🛠️ Troubleshooting

- **Nothing playing, but music plays**: press the volume keys or open the quick settings of Windows. If the player is not shown there either, it does not share its data, and the plugin cannot see it.
- **No access to Windows media**: your antivirus may have blocked `nowplaying.exe`. Add the plugin folder to its exclusions.
- **No cover or no time**: the player did not send it to Windows.
- **The plugin is not in the list**: the folder must be `plugins\com.diy.nowplaying.sdPlugin` with `manifest.json` right inside.
- The log is in `com.diy.nowplaying.sdPlugin\plugin\log\plugin.log`.

## 💻 Requirements

Windows 10 (1809 or newer) or 11, and Stream Dock 3.10 or newer, Stream Deck 7.1 or newer, or Ulanzi Studio. No admin rights and no account.

## 🌐 More plugins

More free, open-source plugins for the same devices:

| Plugin | What it does |
|---|---|
| 📈 [**Metrics**](https://github.com/cherry-terry/ajazz-system-metrics) | CPU, RAM, GPU, disk, network, battery and FPS, live on your keys |
| 🎧 [**Audio Profiles**](https://github.com/cherry-terry/ajazz-audio-profiles) | Switch speakers, headphones and microphones, mix programs, push to talk |
| 🎥 [**OBS Deck**](https://github.com/cherry-terry/obs-deck-v1.0.0) | Control OBS Studio: scenes, recording, streaming and sound |
| 🎺 [**Soundboard**](https://github.com/cherry-terry/ajazz-soundboard) | Play short sounds into your microphone while you talk |
| 🍅 [**Pomodoro**](https://github.com/cherry-terry/ajazz-pomodoro) | Focus timer: work, take a break, repeat |
| 🚛 [**ETS2 Dash**](https://github.com/cherry-terry/ajazz-ets2-dash) | Live telemetry and truck controls for Euro Truck Simulator 2 and American Truck Simulator |
| 💬 [**Slack Keys**](https://github.com/cherry-terry/ajazz-slack-keys) | Unread Slack messages, people, channels, your status and a notification pause |
| 📅 [**Meeting Deck**](https://github.com/cherry-terry/ajazz-meeting-deck) | Google Meet, Zoom and Teams: next meeting, one-tap join, mic, camera and hand |
| 🎨 [**Icon Packs**](https://github.com/cherry-terry/ajazz-icon-packs) | 111 app icons for your keys in three styles, PNG and SVG |

Try them in the browser at [deck.k10pixel.com](https://deck.k10pixel.com/).

Something does not work, or you have an idea? [Write to me on GitHub](https://github.com/cherry-terry/ajazz-now-playing/issues/new): name your device, the player, the plugin version and what happened.

## 📄 License

[MIT](LICENSE). Text is drawn with [Inter](https://github.com/rsms/inter), SIL Open Font License 1.1. Songs and covers in the pictures are made up. Not affiliated with Spotify, Apple, Deezer, Google, Ajazz, MiraBox, VSDinside, Fifine, Elgato or Ulanzi.
