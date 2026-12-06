# Nordex — Real-Time Crowdsourced Flood Reporting & NGO Coordination System

Nordex is a full-stack geospatial disaster response platform built with the MERN stack, Socket.io, MongoDB `2dsphere` spatial indexing, and Google Gemini multimodal AI. It transforms real-time citizen photo and text reports into verified flood incidents and dispatches NGO rescue units across Assam.

## Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, Leaflet / Mapbox, Socket.io Client
- **Backend:** Node.js, Express.js, Socket.io
- **Database:** MongoDB Atlas (`2dsphere` geospatial indexing with `$geoIntersects` and `$near`)
- **AI & Media:** Google Gemini API (multimodal verification & severity scoring), ImageKit CDN

---

## Prerequisites
- [Node.js](https://nodejs.org/) (v20+ recommended)
- [Git](https://git-scm.com/)
- API keys for **MongoDB Atlas**, **Google Gemini**, and **ImageKit**

---

## Local Setup & Installation

### 1. Clone the repository
```bash
git clone [https://github.com/YOUR-USERNAME/nordex.git](https://github.com/YOUR-USERNAME/nordex.git)
cd nordex

Create a .env file inside the server/ folder and add the following environment variables:

PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_jwt_secret_key
GEMINI_API_KEY=your_google_gemini_api_key
IMAGEKIT_PUBLIC_KEY=your_imagekit_public_key
IMAGEKIT_PRIVATE_KEY=your_imagekit_private_key
IMAGEKIT_URL_ENDPOINT=your_imagekit_url_endpoint
CLIENT_URL=http://localhost:5173