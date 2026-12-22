# RoadGuard AI — Urban Road Damage & Geospatial Monitoring

An AI-prioritized road damage complaint and geospatial monitoring web app built with **HTML, CSS, JavaScript**, **OpenStreetMap (Leaflet.js)**, **Chart.js**, and **Supabase** (Auth, PostgreSQL Database, and Photo Storage).

Instead of solving complaints randomly or first-come-first-served, RoadGuard AI scans every uploaded road-damage photo to:
1. **Score Risk Priority (`0–100`)** — Classifies issues as **High Risk** (Red), **Medium Risk** (Amber), or **Low Risk** (Green) so admins fix dangerous sinkholes & deep potholes first.
2. **Verify Real vs. Fake Photos** — Checks JPEG EXIF camera metadata, editing software tags (Photoshop/Canva/etc.), GPS distance mismatch against the submitted map pin, screenshot/UI band patterns, resolution, and perceptual **dHash duplicate detection**. Flagged photos appear in **Violet** on the map so admins verify authenticity before dispatching crews.

---

## Project Structure

```text
roadguard-ai/
├── index.html              # Landing page + Login / Citizen Sign Up + Demo Mode buttons
├── citizen.html            # Citizen portal (Photo upload, AI scan, OSM GPS pin, status tracker)
├── admin.html              # Admin dashboard (Color-coded OSM map, Chart.js graphs, priority table)
├── css/
│   └── styles.css          # Responsive civic-tech UI design system
├── js/
│   ├── config.js           # Supabase URL/Key, departments, map center, optional AI endpoint
│   ├── ui.js               # Toasts, badges, escaping, mode banner
│   ├── supabase-client.js  # Unified Supabase + local Demo Mode data/auth layer
│   ├── ai-scanner.js       # Client-side image analysis, EXIF parser, dHash & authenticity check
│   ├── auth.js             # Landing login/signup controller
│   ├── citizen.js          # Citizen portal controller
│   └── admin.js            # Admin geospatial map, charts & modal controller
└── supabase/
    └── schema.sql          # Full PostgreSQL schema, RLS policies & photo storage bucket
```

---

## Quick Start (Instant Demo Mode — No Setup Required)

1. Open `index.html` in your browser (or serve with VS Code **Live Server** / `npx serve .`).
2. Click **Try Citizen Portal** to upload a photo, watch the AI scanner score priority + real/fake authenticity, pin a location on OpenStreetMap, and submit.
3. Click **Try Admin Map** to inspect color-coded pins on OpenStreetMap, view Chart.js analytics, verify Real vs. Fake photos, assign departments, and resolve complaints.

---

## Connecting Live Supabase Backend

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the full contents of `supabase/schema.sql`, and click **Run**.
   - Creates `departments`, `profiles`, `complaints`, and `complaint_history` tables.
   - Enables Row Level Security (RLS) so citizens only see their own complaints and admins manage all.
   - Creates the `complaint-photos` storage bucket with upload/view policies.
3. Go to **Project Settings → API** and copy your **Project URL** and **anon public key**.
4. Paste them into `js/config.js`:
   ```js
   SUPABASE_URL: 'https://your-project.supabase.co',
   SUPABASE_ANON_KEY: 'your-anon-key',
   ```
5. Register your admin email from the Sign Up tab on `index.html`, then promote it to Admin in Supabase SQL Editor:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-admin@email.com';
   ```

---

## Plugging in a Real Cloud AI Vision Model (Optional)

The built-in `js/ai-scanner.js` works 100% in the browser out of the box (pixel/cavity/edge analysis, EXIF parser, GPS cross-check, and dHash duplicate check).

To upgrade to **Gemini Vision API / YOLOv8** for deep-learning pothole detection and AI-generated image forensics:
1. Deploy a Supabase Edge Function that accepts `multipart/form-data` (`image`, `lat`, `lng`, `hint`).
2. Set `AI_VISION_ENDPOINT` in `js/config.js` to your Edge Function URL.
3. Return JSON with `{ damage_type, priority, risk_score, ai_confidence, recommended_department, ai_summary, authenticity_status, authenticity_score, authenticity_checks }`.

---

## Features Checklist

- Citizen Sign Up / Login & Admin Role-Based Login (Supabase Auth)
- Photo upload with drag-and-drop & mobile camera support
- Auto GPS detection (`navigator.geolocation`) + OpenStreetMap pin picker + Nominatim reverse geocoding
- AI Priority Scoring (`High` / `Medium` / `Low`, `0–100`)
- Real vs. Fake Photo Authenticity Verification (EXIF, editing tool tag, GPS match, resolution, screenshot detection, duplicate hash)
- Admin color-coded OpenStreetMap markers (Red = High, Amber = Medium, Green = Low, Violet = Flagged/Fake)
- Admin Analytics with 5 Chart.js charts & bar graphs (Priority, Damage Type, Real vs. Fake, Department Workload, Status)
- Department assignment, Verify Real / Mark Fake & Reject actions, priority override & resolution remarks
- Citizen complaint tracking with step-by-step progress bar (`Submitted → AI Verified → Assigned → In Progress → Resolved`)
- CSV Report export for municipal records
