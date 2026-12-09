
# NORDEX — Crowdsourced Flood Reporting & Relief Coordination Platform

**NORDEX** is a real-time, mobile-first flood response and relief coordination platform built for **Assam, India**. It connects citizens on the ground with NGO/ASDMA command staff through geotagged flood reporting, spatial hazard zonation, ASDMA/NDRF relief hub routing, multimodal AI verification, offline IndexedDB queueing, and two-sided SLA tracking.

---

## Core Features

- **Geospatial Flood Mapping (Leaflet + MongoDB `2dsphere`):** Interactive light street / dark tactical map displaying Assam flood hazard polygons (`$geoIntersects`), severity-coded flood pins, 300m duplicate cluster alerts (`$near`), and **ASDMA / NDRF Relief Staging Hubs (`H`)** with live boat, medical kit, ration, and water stock popups.
- **Nearest-Hub Geospatial Routing (`$near`):** Calculates the closest relief staging depot with available resources for any verified flood incident and renders a live dispatch vector line with distance (`km`) directly on the map.
- **Multimodal AI Incident Verification (Gemini 2.5 Flash + EXIF Check):** Automatically validates uploaded flood photos, filters out fake or irrelevant images into an **AI Rejected** queue, assigns a severity score (`1–5`), and generates emergency guidance.
- **Community Ground Confirmations (`+1` Upvotes):** Allows citizens on the ground to confirm active flood incidents without creating duplicate pins, automatically escalating severity when 3 or more confirmations are reached.
- **Bilingual Reporting (`English` / `অসমীয়া`) & Live Weather:** Features a fixed command navbar with an instant English/Assamese language switcher for flood reporting (`River Overflow`, `Flash Flood`, `Urban Waterlogging`, `Embankment Breach`, `Stranded / Boat Rescue`) and live Guwahati precipitation/temperature telemetry via Open-Meteo.
- **NGO Resource Allocation, SLA Tracking & SitRep CSV Export:** Enables ASDMA/NGO coordinators to dispatch custom relief units with target fulfillment ETAs, tracks live KPIs (**Served On Time**, **SLA Rate**, **Pipeline**, and **Top Needs**), and exports timestamped Situation Report (`SitRep`) CSV files.
- **Mobile-First & Offline Resilient (IndexedDB):** Includes a thumb-friendly mobile bottom action bar, direct rear-camera capture plus gallery upload, client-side image compression, and an IndexedDB offline queue that automatically syncs pending reports when connectivity returns.

---

## Tech Stack & Required Packages

All dependencies are listed in `client/package.json` and `server/package.json` and install automatically via `npm install`.

### Frontend (`client/`)
- **Core UI & Build:** `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `@vitejs/plugin-basic-ssl`
- **Styling & Icons:** `tailwindcss`, `@tailwindcss/vite`, `lucide-react`
- **Mapping & Geospatial:** `leaflet`, `react-leaflet`
- **Networking & Real-Time:** `axios`, `socket.io-client`

### Backend (`server/`)
- **Server & Database:** `express`, `mongoose`, `cors`, `dotenv`
- **Real-Time WebSockets:** `socket.io`
- **Authentication & Security:** `jsonwebtoken`, `bcryptjs`, `express-rate-limit`
- **File Upload & Image Metadata:** `multer`, `exifr` / `exif-parser` (for EXIF metadata verification)
- **Cloud & AI Integrations:** `@google/genai` (Gemini 2.5 Flash), `imagekit`
- **Dev Tools:** `nodemon`

---

## Cloud Service Setup (Before Running)

Before running the app locally, configure the following three external services:

### 1. MongoDB Atlas Setup
1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. **Create a Database User:**
   - Go to **Security → Database Access → Add New Database User**.
   - Choose **Password** authentication, create a username and password (avoid special characters like `@` or `:` in the password, or URL-encode them), and grant **Read and write to any database**.
3. **Allow Network Access:**
   - Go to **Security → Network Access → Add IP Address**.
   - Click **Allow Access from Anywhere** (`0.0.0.0/0`) for local/mobile testing, or add your current IP address.
4. **Get Your Connection String (`MONGO_URI`):**
   - Go to **Deployment → Database → Connect → Drivers**.
   - Copy the Node.js connection string, replace `<password>` with your database user's password, and append your database name (`/nordex`):
     ```env
     MONGO_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/nordex?retryWrites=true&w=majority
     ```
5. **Geospatial Indexing:**
   - Mongoose automatically builds `2dsphere` indexes on the `Incident`, `HazardZone`, and `ReliefCenter` GeoJSON `location`/`geometry` fields when the server starts (`autoIndex: true`). All coordinates follow GeoJSON `[longitude, latitude]` order.

### 2. ImageKit CDN Setup
1. Sign up for a free account at [ImageKit.io](https://imagekit.io/).
2. In your ImageKit Dashboard, go to **Developer Options** (left sidebar).
3. Copy the three required credentials:
   - **URL Endpoint** (e.g., `https://ik.imagekit.io/your_imagekit_id`)
   - **Public Key** (`public_...`)
   - **Private Key** (`private_...`)
4. *(Optional)* In **Media Library**, create a folder named `/nordex-incidents` if you want uploaded flood proof photos organized separately.

### 3. Google Gemini API Setup
1. Visit [Google AI Studio](https://aistudio.google.com/) and click **Get API Key**.
2. Generate a new API key with access to `gemini-2.5-flash` and save it as `GEMINI_API_KEY`.

---

## Local Installation

### 1. Clone the Repository

```bash
git clone [https://github.com/kushalchakma458-arch/nordex.git](https://github.com/kushalchakma458-arch/nordex.git)
cd nordex

```

### 2. Configure Backend Environment Variables

Create a `.env` file inside the `server/` directory (`server/.env`) and paste your credentials:

```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/nordex?retryWrites=true&w=majority
JWT_SECRET=your_super_secret_jwt_key
GEMINI_API_KEY=your_google_gemini_api_key
IMAGEKIT_PUBLIC_KEY=your_imagekit_public_key
IMAGEKIT_PRIVATE_KEY=your_imagekit_private_key
IMAGEKIT_URL_ENDPOINT=[https://ik.imagekit.io/your_imagekit_id](https://ik.imagekit.io/your_imagekit_id)

```

### 3. Install All Dependencies

Run `npm install` in both the `server` and `client` folders:

```bash
# Terminal 1: Install backend packages
cd server
npm install

# Terminal 2: Install frontend packages
cd client
npm install

```

### 4. Seed Demo Accounts & Assam Flood Hazard Zones

Run the seed script once to populate the demo Citizen & NGO accounts along with the Guwahati/Assam flood hazard polygons (ASDMA/NDRF Relief Staging Hubs auto-seed on first API load):

```bash
cd server
npm run seed

```

*(If your seed file is located at `src/seed.js` without an npm script, run `node src/seed.js`.)*

---

## Running the Application

Start both the Express backend and the Vite HTTPS dev server:

```bash
# Terminal 1 — Start Backend API & Socket.io Server (Port 5000)
cd server
npm run dev

# Terminal 2 — Start Frontend Client with HTTPS & LAN Proxy (Port 5173)
cd client
npm run dev

```

* **Desktop URL:** `https://localhost:5173/`
* **Mobile LAN URL:** `https://<YOUR_LAPTOP_WIFI_IP>:5173/` (printed as the `Network` Wi-Fi URL in the Vite terminal)

> **Note on Local HTTPS Certificate:** Vite uses `@vitejs/plugin-basic-ssl` and proxies `/api` and `/socket.io` to port `5000` so mobile browsers allow GPS (`navigator.geolocation`) and rear-camera access over local Wi-Fi. When opening the URL for the first time, click **Advanced → Proceed to site (unsafe)** to accept the local development certificate.

---

## API Overview

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT |
| `GET` | `/api/incidents` | Public | Fetch all incidents (supports `?lng=&lat=&radius=`) |
| `GET` | `/api/incidents/hazard-zones` | Public | Fetch Assam flood hazard polygons |
| `GET` | `/api/incidents/relief-centers` | Public | Fetch active ASDMA/NDRF staging depots |
| `GET` | `/api/incidents/:id/nearest-depot` | Auth | Find closest relief depot (`$near`) and distance |
| `POST` | `/api/incidents` | Auth (Rate-Limited) | Submit geotagged flood report + photo for Gemini AI verification |
| `PATCH` | `/api/incidents/:id/upvote` | Auth | Toggle citizen ground confirmation (`+1` & severity escalation) |
| `PATCH` | `/api/incidents/:id/dispatch` | NGO / Admin | Allocate relief units, target ETA, or update delivery status |
| `PATCH` | `/api/incidents/:id/confirm-delivery` | Reporter / Admin | Confirm aid receipt on ground and calculate SLA fulfillment |
| `DELETE` | `/api/incidents/:id` | Reporter / NGO / Admin | Delete incident and broadcast removal via Socket.io |

---

## How to Test the Workflow

### 1. Quick Demo Accounts

Use the one-click login buttons in the top navbar (desktop) or bottom bar (mobile), or log in with:

| Role | Email | Password | Capabilities |
| --- | --- | --- | --- |
| **Citizen** | `citizen@nordex.in` | `password123` | Drop GPS pins, report floods (`EN`/`অসমীয়া`), upvote on ground, confirm aid receipt |
| **ASDMA / NGO Command** | `ngo@nordex.in` | `password123` | Locate nearest relief hubs, dispatch rescue units & ETAs, mark delivered, export SitRep |

### 2. End-to-End Incident, Hub Routing & SLA Lifecycle Test

1. **Report as Citizen:** Log in as **Citizen Account**, click **Use My GPS** (or tap anywhere on the map) to drop a pin, select a flood type, and attach a flood photo—Gemini AI will verify the image and plot it on the map.
2. **Test AI Spam Filter:** Submit a non-flood image (e.g., a selfie or indoor object) to verify that the AI blocks it and places it under the **AI Rejected** tab.
3. **Ground Confirmation & Nearest Hub:** Click **Confirm on Ground** on an active report to verify community upvoting, then click **Nearest Hub** to locate the closest staging depot and plot its dispatch vector on the map.
4. **Dispatch & Confirm Receipt:** Switch to **ASDMA NGO Command**, click **Dispatch Rescue** with unit quantities and target ETA, mark the incident **Delivered**, and switch back to **Citizen** to click **Confirm Aid Received** and update the live **SLA Rate** and **SitRep** CSV export.

### 3. Mobile & Offline Queue Test

1. Open the `https://<YOUR_WIFI_IP>:5173/` link on your phone on the same Wi-Fi network.
2. Lock a GPS pin on the map, then turn off **Wi-Fi / Mobile Data** on your phone **without refreshing the page** (an **Offline** badge appears in the header).
3. Submit a flood report with a photo—it will save locally to **IndexedDB** (`Queue (1)`).
4. Re-enable Wi-Fi and return to the browser tab to watch the queued report auto-sync to the server and appear on the live map.

```

---

### Commit & Push to GitHub

After saving `D:\nordex\README.md`, push it to `main`:

```powershell
cd D:\nordex
git add README.md
git commit -m "docs: update README with relief hubs, nearest-depot API, bilingual UI, and SitRep export"
git push origin main

```