# Caisse — Market & School Fair Checkout App (EN / FR)

An offline-first, tablet-friendly Point-of-Sale (POS) web app designed for a **Samsung Galaxy Tab S6** (landscape & portrait) — ideal for school Christmas markets, bake sales, and craft fairs.

---

## Features / Fonctionnalités

- **Bilingual (English & Français)**: Auto-detects browser language with a 1-tap `EN / FR` toggle in the top bar.
- **Multiple Checkouts (Projects / Projets)**: Run separate checkouts (e.g., *Christmas Market — Bake Stand*, *Drinks*, *Craft Booth*), each with its own catalog, theme color, currency (`€`, `£`, `$`, `CHF`), starting cash float (*fond de caisse*), and sales history.
- **Custom Articles**: Create articles with **name, price, color, category**, optional **stock counter**, and **image** — pick an icon, paste a URL, or take/upload a photo directly from the Tab S6 camera/gallery (automatically compressed for offline storage).
- **Fast Cash, Card & Split Payments**:
  - **Cash (*Espèces*)**: Smart quick-cash bill buttons + big numeric keypad, huge green **Change to Give (*Monnaie à rendre*)** readout, suggested **coin/bill breakdown**, and a non-auto-closing confirmation screen so you never forget the change.
  - **Card (*Carte*)**: Giant amount readout to type into a SumUp / Zettle / bank card terminal.
  - **Split (*Mixte*)**: Combine partial cash + remaining card balance in one sale.
  - **Custom Amount (*Montant libre*)** & **Hold Order (*Mettre en attente*)** for donations, odd items, or waiting customers.
- **Daily Totals & Per-Article Subtotals (*Bilan du jour*)**:
  - Daily total revenue, Cash vs. Card totals, and **Expected Cash in Drawer** (`Starting Float + Cash Sales`).
  - **Daily subtotal for every article** with quantity sold, percentage bars, and sorting.
  - Full receipt history with **Void / Restore**, **Export CSV** (Excel-ready with UTF-8 BOM), and **Print / Save PDF Z-Report**.
- **Volunteer Edit Lock (*Verrou bénévole*)** & **Keep Screen Awake**: Prevent accidental price edits during busy rushes and keep the tablet screen on.
- **100% Offline & Backup/Transfer**: All data (including photos) is stored locally on the tablet in IndexedDB. Export/Import a single `.json` backup file to move a setup from your laptop to the Tab S6 in seconds.

---

## Quick Start (Test Locally Right Now)

1. **Direct open**: Double-click `index.html` in Chrome, Safari, or Edge.
2. **Local web server** (enables Service Worker offline caching):
   ```bash
   cd /Users/lnezosi/caisse
   python3 -m http.server 8080
   ```
   Then open `http://localhost:8080` (or `http://<your-mac-ip>:8080` from the Samsung Tab S6 on the same Wi-Fi).

---

## Install as a Standalone Offline App on Samsung Tab S6 (PWA)

Android tablets support installing websites as full-screen native-style apps (just like iPadOS "Add to Home Screen"), and with the included `manifest.json` + `sw.js`, **Caisse continues working completely offline** once installed (no Wi-Fi needed at the school market!).

### Easiest Way to Host (Free, 1 Minute)
- **Option A — Netlify Drop**: Go to [app.netlify.com/drop](https://app.netlify.com/drop) and drag-and-drop the entire `caisse` folder. You get an instant `https://...` URL.
- **Option B — GitHub Pages**: Push the `caisse` folder to a GitHub repo and enable **Settings → Pages → Deploy from branch**.

### Install on the Samsung Galaxy Tab S6
1. Open your `https://...` URL in **Chrome** (recommended) or **Samsung Internet** on the Tab S6.
2. Tap the **⋮ menu** (top-right) → **Install app** (*Installer l'application*) or **Add to Home screen** (*Ajouter à l'écran d'accueil*).
3. A **Caisse** icon appears right on the Tab S6 home screen and launches full-screen without browser bars — even in Airplane Mode!

### Pro Tip: Prepare on Your Laptop, Transfer to the Tab S6
1. Set up your checkout project, articles, prices, and photos comfortably on your computer.
2. Open **Settings (⚙️) → Export Backup (.json)**.
3. Send that `.json` file to the Tab S6 (WhatsApp, email, Google Drive, or USB) and tap **Settings (⚙️) → Import Backup (.json)**.
