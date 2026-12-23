# صديق المسلم (Sadiq Al-Muslim) — Android

Native Android application built with **Kotlin** and **Jetpack Compose** (Material 3), rewritten from the original React + Capacitor app while preserving its core features, RTL Arabic experience, and live data integrations.

## Features

- **المصحف (Mushaf Reader)**:
  - 604 Madani Mushaf SVG pages (`alfurqan.online`) with RTL swipe paging, zoom controls, dark-mode reading comfort, and local page caching.
  - Customizable Uthmani text reading mode with 9 bundled offline Arabic `.ttf` fonts (KFGQPC Hafs Uthmanic default, Scheherazade New, Amiri, Harmattan, Noto Naskh Arabic, Mada, Noto Sans Arabic, IBM Plex Sans Arabic, Lateef) and optional gold double-frame mode.
  - Surahs/Juzs/Page index, Quran search, bookmarks, mark-page-read, keep-awake toggle, and ayah action sheet (sample listen, tafsir, bookmark, share PNG card).
- **يومي (Daily)**:
  - **مواقيت الصلاة (Prayer Times)**: Astronomical solar calculation, 14 Syrian cities (UTC+3), device GPS location (runtime permission), manual coordinates, calculation methods, Asr madhab, live countdown, and local prayer notifications.
  - **الأذكار (Adhkar)**: Complete Hisn al-Muslim catalog (Morning, Evening, After Prayer, Sleep, Waking) with time-based suggestion badge, daily progress, increment/decrement counters, and reset.
- **القرّاء (Reciters)**:
  - 10 curated MP3Quran v3 reciters with moshaf/riwaya switcher, normalized Arabic search, Juz filter, play-all queue, offline MP3 download/cancel/delete, favourite surahs, and custom playlists.
  - Floating mini-player with seek, playback speed, sleep timer, repeat modes, queue navigation, and offline badge.
- **التفسير (Understanding)**:
  - 6 Quran.com v4 tafsir books (Ibn Kathir, Al-Muyassar, Al-Sa'di, Al-Qurtubi, Al-Baghawi, Al-Wasit) plus English translation (`en.sahih`), safe HTML-to-Compose formatting, expand/collapse, copy, font sizing, sample audio, and share PNG.
  - Rule-based **Tajweed** coloring with underline accents and complete rule legend.
- **الختمة (Khatma)**:
  - Upcoming prayer shortcut, deterministic Ayah of the Day (offline stale fallback + share PNG), reading progress out of 604 pages, daily/longest streak, +1/-1 logging, 30-Juz completion map, duration plans (30/60/90/180/365 days), and local Wird reminders (first, second, evening nudge, test notification).
- **الإعدادات (Settings)**:
  - Light / Sepia / Dark / System themes, default reciter, Quran font picker with live preview, reading toggles, tafsir preferences, offline cache stats & clear, JSON backup export/import (via FileProvider & Storage Access Framework — no broad storage permissions), and data source credits.

## Tech Stack

- Kotlin 2.1.10, Jetpack Compose (BOM 2025.02.00), Material 3
- Kotlinx Serialization JSON, Kotlinx Coroutines
- Coil + Coil SVG for cached Madani Mushaf pages
- Android `MediaPlayer`, `AlarmManager`, `FileProvider`, `LocationManager`
- `minSdk = 24`, `targetSdk = 36`, `compileSdk = 36`

## Notes

- Original `woff2` DigitalKhatt fonts were replaced with KFGQPC Hafs Uthmanic and other bundled `.ttf` fonts supported natively by Android resources.
- The GitHub delta/APK self-updater from the Capacitor build is intentionally omitted in this native Play-compliant rewrite.
- Reminders use inexact/idle-safe `AlarmManager` scheduling (no `SCHEDULE_EXACT_ALARM` permission).

## Build

```bash
./gradlew :app:assembleDebug
```
