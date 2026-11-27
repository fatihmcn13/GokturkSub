# 🐺 GokturkSub — Open-Source Dual Subtitles, Language Learning & Neural Dubbing

> [🇹🇷 Türkçe README](README.md) | 🇬🇧 English

A 100% **free, ad-free, open-source** browser extension for **YouTube, Netflix, and Amazon Prime Video** — built for bilingual subtitle watching, active language learning, and optional Neural Turkish dubbing.

<p align="center">
  <img src="https://github.com/user-attachments/assets/581295bc-22e4-4037-b921-0d7bd18d28b8" alt="GokturkSub — Dual Subtitles, Word Dictionary and Live Transcript" width="100%" />
</p>

---

## 📸 Screenshots

<table>
  <tr>
    <td width="72%" align="center" valign="top">
      <img src="https://github.com/user-attachments/assets/81ecdfc1-57c6-4e64-8247-82eb9c397752" alt="Vocabulary Hub and Practice Studio" width="100%" /><br/>
      <sub><b>Vocabulary Hub &amp; Practice Studio (SRS + 4 Modes)</b></sub>
    </td>
    <td width="28%" align="center" valign="top">
      <img src="https://github.com/user-attachments/assets/2d0628d9-f39a-4665-82e4-75609b36bbd4" alt="Quick Settings Popup" width="100%" /><br/>
      <sub><b>Quick Settings &amp; Daily Streak Popup</b></sub>
    </td>
  </tr>
</table>

---

## 💡 Why GokturkSub?

Turkish subtitles, Turkish UI support, and Turkish dubbing are often overlooked on global video platforms and expensive subscription-based language learning extensions.

**GokturkSub** was born out of that frustration with two clear goals:
1. **Accessibility:** Make foreign videos effortlessly watchable with clean translated subtitles and optional free **Microsoft Neural Turkish dubbing**.
2. **Active Language Learning:** Turn watching videos into a real study session with word & phrase lookup, bilingual example sentences, Spaced Repetition (SRS), and interactive practice modes.

## 🤖 Built with *Vibe Coding* & Open Source

This project was built from scratch using **AI-assisted *vibe coding*** with a simple mindset: *"we need this, so let's build it and share it freely."*

Released under the **MIT License** with zero commercial strings attached — fork it, improve it, add new platforms or languages, and make it even better!

---

## 🌐 Supported Platforms
- **YouTube** *(native `GS` & `≡` player bar buttons, word-level timing, full-sentence reconstruction)*
- **Netflix** *(TTML/DFXP subtitle interception + floating control dock)*
- **Amazon Prime Video** *(TTML/WebVTT subtitles + floating control dock)*

## ✨ Key Features
- **Full-Sentence Dual Subtitles:** Merges fragmented subtitle chunks into complete sentences, with independent toggles for Original & Translated tracks and quick multi-language switching.
- **Spoken-Word Karaoke Highlighting:** Live spoken-word highlighting on both tracks.
- **Word & Multi-Word Phrase Dictionary:** Auto-pause on hover, automatic phrase/collocation suggestions (e.g. *content creator*, *give up*), drag-to-select any 2–7 word phrase, bilingual example sentences, and audio pronunciation.
- **Live Transcript, Auto-Pause & Sentence Loop:** Searchable right-side transcript drawer, auto-pause after each sentence, and keyboard shortcuts (`A` Prev, `S` Repeat, `D` Next, `R` Loop).
- **Vocabulary Hub & Practice Studio:** SRS scheduling (`1 → 3 → 7 → 14 → 30` days), Daily Goal & Streak, Anki CSV / JSON Import & Export, and 4 practice modes: **Flashcards, Quiz, Typing, and Listening**.
- **Auto UI Language:** Automatically adapts to Turkish or English based on your OS/browser language (`src/i18n.js`).
- **Optional Neural Turkish Dubbing:** Pre-buffered, non-interrupting `edge-tts` (Emel / Ahmet Neural) dubbing with live `1.5x / 2x` speed sync.

## 🚀 Installation
1. Download ZIP or `git clone` this repository.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the project folder.
4. Open a captioned video on YouTube, Netflix, or Amazon Prime Video!

### Optional: Local Neural Dubbing Server
```bash
pip install edge-tts
python dubbing_server/server.py
```
*(On Windows, double-click `DublajBaslat.bat`, or `OtomatikBaslatKur.bat` for silent startup.)*

## 🤝 Contributing
Contributions, new platform adapters (`src/platforms.js`), new UI languages (`src/i18n.js`), and Pull Requests are always welcome!
