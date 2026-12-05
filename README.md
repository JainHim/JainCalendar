# 🪷 Digambar Jain Calendar 2027 (`digambar-jain-calendar`)

> **Verified Digambar Jain Calendar 2027 (and 2026 Archive), Fasting Meal-Prep Reminders, and Tirthankara Kalyanak Guides for Google Calendar, Apple Calendar, and Outlook.**

Digambar Jain Calendar & Panchang — open-source CLI & Google Calendar sync app. Cross-validates Parv Tithis (Ashtami, Chaturdashi), Das Lakshan Paryushan, Mahavir Jayanti, Deepavali, Rohini Vrat & 24 Tirthankara Kalyanaks with zero-error verification. Includes 2:00 PM IST fasting reminders for Upvas/Ekasana/Chauvihar meal prep and 8:00 PM IST temple visit reminders.

---

## ⚡ Easiest Ways to Use (Choose One Option Below)

### 🌟 Option 1: Add to Google Calendar (Android & Web)
1. Copy this 2027 calendar feed URL:  
   `https://jainhim.github.io/JainCalendar/jain_calendar_2027.ics`
2. Open **[Google Calendar](https://calendar.google.com/)**.
3. On the left sidebar, click **`+` next to "Other calendars" $\rightarrow$ From URL**.
4. Paste the calendar URL and click **Add calendar**!

*(A separate secondary calendar titled **"Digambar Jain Calendar 2027"** will instantly populate on your phone and web calendar!)*

---

### 📲 Option 2: iPhone, iPad & Mac Calendar
1. Download **[`jain_calendar_2027.ics`](https://jainhim.github.io/JainCalendar/jain_calendar_2027.ics)**.
2. Double-click or tap the downloaded file to open Apple Calendar and click **"Subscribe"**!

*(Any future updates will sync automatically to your device).*

---

### 📁 Option 3: Manual File Download & Import (.ics File)
1. Download **[`jain_calendar_2027.ics`](https://jainhim.github.io/JainCalendar/jain_calendar_2027.ics)**.
2. In Google Calendar, create a new calendar named **"Digambar Jain Calendar 2027"**.
3. Go to **Settings $\rightarrow$ Import & export $\rightarrow$ Import**, select `jain_calendar_2027.ics`, and click **Import**.

*(Need the 2026 calendar? [`jain_calendar_2026.ics`](https://jainhim.github.io/JainCalendar/jain_calendar_2026.ics) remains available in the repository.)*

---

## ✨ Key Features

- 🔔 **2:00 PM IST Fasting Prep Reminders**: Fires a notification at 2:00 PM IST the day BEFORE every fasting day (*Ashtami*, *Chaturdashi*, *Rohini Vrat*, *Das Lakshan Parv*, *Sugandh Dashami*) to complete grocery buying & cooking before sunset (*Chauvihar* / *Upvas* / *Ekasana*).
- 🪔 **8:00 PM IST Temple Visit Reminders**: Fires a notification at 8:00 PM IST the evening BEFORE every Tirthankara Kalyanak to plan your morning temple visit (*Jinendra Darshan / Pujan / Abhishek*).
- 🏛️ **Rich Tirthankara Metadata & Ritual Guides**: Every Kalyanak includes the Tirthankara's Symbol (Lanchhan 🐂🐍🦁), Parents, Birthplace, Moksha Kshetra, recommended Stotra (*Bhaktamara* / *Parshvanath Stotra*), and 108 Jaap Mantras.
- ✅ **100% Cross-Validated Accuracy**: Every date is cross-checked across multiple independent Digambar & Panchang sources (`thejainreligion.in`, `vitragvani.com`, `prokerala.com`, `susjainmandir.com`, Digambar Panchang) with zero margin of error.

---

## 📅 Key Events Included

- **Fasting Parv Tithis**: Every *Krishna Ashtami*, *Krishna Chaturdashi*, *Shukla Ashtami*, and *Shukla Chaturdashi*.
- **Das Lakshan Paryushan Parv**: Complete 10-day schedule (*Uttam Kshama* through *Anant Chaturdashi* & *Kshamavani Parv*).
- **Festivals & Vrats**: *Sugandh Dashami*, *Mahavir Jayanti*, *Deepavali / Mahavir Nirvana*, *Veer Nirvana Samvat 2553 / 2554*, *Rohini Vrat*, *Akshay Tritiya*, *Ashtahnika Parv*.
- **24 Tirthankara Kalyanaks**: All 5 Kalyanaks (*Garbh*, *Janma*, *Tap*, *Gyan*, *Moksha*) for all 24 Tirthankaras.

---

## 🛠️ CLI Developer Usage (Optional)

If you want to run the open-source CLI locally:
```bash
git clone https://github.com/JainHim/JainCalendar.git
cd JainCalendar
npm install
npm run build

# Scrape, cross-validate, and export 2027 events (outputs data/jain_events_2027.json & jain_calendar_2027.ics)
npx ts-node src/cli.ts sync --year 2027

# Or export 2026 events
npx ts-node src/cli.ts sync --year 2026

# Run test suite
npm test
```

---

## 📜 License

MIT License — Built with devotion for the global Jain community.
