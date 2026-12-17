# Hanzi Lens (`汉/漢 Lens`)

Zero-backend static web app (PWA) for reading Chinese text and screenshots (Xiaohongshu / WeChat / menus / EV engineering job posts) with **5-layer interlinear annotations**:
1. **Spoken Pinyin** (with `一`/`不` tone sandhi & context-aware polyphones)
2. **Primary Hanzi** (toggleable between Simplified `简` and Taiwan Traditional `繁`)
3. **1-to-1 `简↔繁` Character Diff** (via `opencc-js` `cn ⇄ tw`; only displays characters that actually differ so identical glyphs don't add visual clutter)
4. **Contextual Word-Order English Gloss** (`~` = `的`, tap any word for Mandarin TTS audio, slang/engineering notes, Taiwan regional vocab, and `⭐ Save`)
5. **Natural Full-Sentence English** (with **Quiz Blur** toggle)

For screenshots/photos, switch anytime between:
- **`Split + Callout`:** Clean numbered OCR regions on the original image + floating callout card on tap, synced with the full reader stream.
- **`On-Image Squeeze`:** Overlays Pinyin + Hanzi pills right onto the screenshot boxes (drag any box if neighbors are tight).

---

## 1. Free API Key Setup ($0/mo, 20 seconds)
1. Open **https://aistudio.google.com/apikey** and sign in with your Google account.
2. Click **Create API key** (no credit card required on the Free Tier).
3. In the app, click **`⚙️ Key`**, paste the `AIza...` key, click **`Test & Load Models`**, and click **`Save`**.
   - Your key is saved strictly in `localStorage` on your own browser/device—never in these files.

---

## 2. Run Locally on PC
Double-click **`run.bat`** (opens `http://localhost:8765`).
- **Fastest screenshot flow on Windows:** Press `Win + Shift + S` to snip any region (web Xiaohongshu, PDF, video, job post), switch to the tab, and press **`Ctrl + V`** anywhere on the page.

---

## 3. Put It on Your iPhone (Zero Server / Zero Docker Maintenance)

Because there is no backend server, you can host these exact static files in either place:

### Option A: Reuse Your Existing Home Assistant Static Folder (No Add-on Needed)
1. Copy the files in this folder (`index.html`, `styles.css`, `app.js`, `manifest.json`, `icon.svg`) into your Home Assistant `/config/www/chinese/` directory (via Samba / File Editor / Studio Code Server).
2. On your iPhone in **Safari** (not inside the HA app webview), open:
   `https://<your-remote-ha-url>/local/chinese/index.html`
3. Tap **Share → Add to Home Screen**, open the new **Hanzi Lens** icon, and paste your Gemini API key once in **`⚙️ Key`**.

### Option B: Free GitHub Pages (Works Independent of Home Assistant)
1. Push this folder to a GitHub repo and turn on **Settings → Pages** (`main` branch).
2. Open `https://<your-username>.github.io/<repo>/` in iPhone Safari → **Share → Add to Home Screen** → paste your API key in **`⚙️ Key`**.

### Fastest iPhone Workflow (Little Red Book / WeChat)
- **3-tap Screenshot Paste (keeps Camera Roll clean):** Take screenshot → tap thumbnail → tap **`Copy & Delete`** → switch to **Hanzi Lens** → tap **`📋 Paste`**.
- **Physical Menus / Signs:** Tap **`📷 Photo / Screenshot` → Take Photo** directly inside the app.
- **Optional 1-Tap iOS Shortcut (Back Tap or Action Button):**
  Create a Shortcut in the Apple **Shortcuts** app with 3 actions:
  1. `Take Screenshot`
  2. `Copy [Screenshot] to Clipboard`
  3. `Open URLs` → `<your Hanzi Lens URL>`
  Bind it under **Settings → Accessibility → Touch → Back Tap → Double Tap** (or **Action Button**), then just tap **`📋 Paste`** when it opens.
