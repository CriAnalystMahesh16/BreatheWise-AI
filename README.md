# 🌍 BreatheWise AI

### Breathe Smarter. Protect Your Family. Live Sustainably.

**An AI-powered Hyper-Local Air Quality & Respiratory Health Copilot that transforms real-time pollution telemetry into personalized, accessible, and actionable daily protection plans.**

---

### 🚀 Submission Links & Creator

* 👤 **Creator & Author**: **Mahesh Waghmode**
* 🌐 **Live Deployed Application**: [https://breathewise-ai-2026.web.app](https://breathewise-ai-2026.web.app)
* 💻 **Public GitHub Repository**: [https://github.com/CriAnalystMahesh16/BreatheWise-AI](https://github.com/CriAnalystMahesh16/BreatheWise-AI)

### 🛠️ Built With

![Google Gemini](https://img.shields.io/badge/AI-Google%20Gemini%201.5%20Flash-4285F4?logo=google)
![Google Air Quality API](https://img.shields.io/badge/Maps-Air%20Quality%20API-34A853?logo=googlemaps)
![React](https://img.shields.io/badge/Frontend-React%2018-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/Language-Strict%20TypeScript-3178C6?logo=typescript)
![Firebase](https://img.shields.io/badge/Cloud-Firebase%20Hosting%20%26%20Firestore-FFCA28?logo=firebase)
![Vitest](https://img.shields.io/badge/Testing-62%2F62%20Passing-22C55E?logo=vitest)

---

## 📌 Table of Contents

1. [Chosen Vertical](#-chosen-vertical)
2. [Problem Statement](#-problem-statement)
3. [Approach and Logic](#-approach-and-logic)
4. [How the Solution Works](#-how-the-solution-works)
5. [Google Services Ecosystem](#-google-services-ecosystem)
6. [Assumptions Made](#-assumptions-made)
7. [Key Features](#-key-features)
8. [System Architecture](#-system-architecture)
9. [Evaluation Focus Areas](#-evaluation-focus-areas)
10. [Installation and Setup](#-installation-and-setup)
11. [Project Structure](#-project-structure)

---

## 🎯 Chosen Vertical

**Environmental Sustainability & Preventive Respiratory Healthcare (CleanTech / HealthTech)**

Urban air pollution disproportionately affects vulnerable populations—including individuals with asthma, COPD, cardiovascular conditions, children, outdoor athletes, and the elderly. BreatheWise AI operates at the intersection of **Environmental Telemetry** and **Preventive Respiratory Health**, converting raw atmospheric pollutant data into personalized, non-diagnostic safety actions.

---

## 🚨 Problem Statement

**Challenge — Urban Air Quality Assistant**

Generic city-wide AQI dashboards show single numbers without context. Families and commuters struggle to answer practical daily questions:
- *Is it safe to go for a morning run at 6:30 AM, or should I wait until noon?*
- *How much $PM_{2.5}$ am I actually inhaling during a 45-minute brisk walk versus wearing an N95 mask?*
- *My locality isn't listed by name—what is the air quality at my 6-digit Indian postal PIN code?*
- *How can I interpret air quality safely if I have visual color-perception impairments?*

---

## 🧠 Approach and Logic

### 1. Multi-Tier Location & Pan-India PIN Code Resolution
* **Timezone-Aware Geolocation**: Automatically detects browser timezone (`Asia/Kolkata` / IST) to default Indian users to Indian metropolitan baselines (Pune / New Delhi) instead of falling back to San Francisco.
* **6-Digit Indian PIN Code Engine**: Recognizes `^[1-9][0-9]{5}$` queries, queries OpenStreetMap Nominatim / Google Geocoding APIs, and falls back deterministically to a complete Pan-India Postal Circle prefix dictionary (`11` through `85` covering all 28 states and 8 union territories) and 150+ offline cities.

### 2. Physiological Inhalation Exposure Logic (`ExposureCalculator`)
Instead of showing static $\mu g/m^3$ concentrations alone, BreatheWise AI computes personal respiratory intake mass using human minute-ventilation physiology:
$$\text{Inhaled Dose } (\mu g) = PM_{2.5} \times \frac{\text{Ventilation (L/min)} \times \text{Minutes}}{1000}$$
* **Resting**: $8\text{ L/min}$ | **Brisk Walk**: $22\text{ L/min}$ | **Vigorous Run**: $55\text{ L/min}$
* **Protective Modeling**: Compares unprotected outdoor intake against **Indoor HEPA Filtration** (-55% penetration) and **Fitted N95 Respirators** (-88% particulate filtration).

### 3. Gemini 1.5 Flash Synthesis & Clinical Guardrails
* Structured prompts inject the user's health profile (`asthma`, `copd`, `allergies`, `heart_disease`, `sensitivityLevel`) and live pollutant breakdown into **Google Gemini 1.5 Flash** (`@google/genai`) to produce hourly activity windows (`OPTIMAL`, `ACCEPTABLE`, `RESTRICTED`).
* **Deterministic Clinical Filter (`healthFilter.ts`)**: Post-processes all AI outputs to strip diagnostic/prescriptive claims and triggers immediate emergency warnings when respiratory distress keywords (e.g., *chest pain*, *cannot breathe*, *wheezing*) are detected.

### 4. Zero-Crash Autonomous Client Fallback
* When deployed on static hosting without a reverse-proxied backend, `/api/*` requests return SPA HTML (`<!doctype html>`).
* `clientApi.ts` inspects `Content-Type: application/json` before parsing and seamlessly falls back to `clientFallbackService.ts` for AQI calculation, 24-hour trends, PIN resolution, and safety plans—guaranteeing **100% uptime and zero JSON parse crashes**.

---

## ⚙️ How the Solution Works

1. **Location Input**: User allows browser geolocation, picks a quick-jump city, or searches any city / 6-digit PIN code (e.g., `411001`, `110001`, `Mumbai`).
2. **Telemetry & Caching**: Backend queries **Google Maps Air Quality API** (or calibrated fallback model) and caches coordinate results in an in-memory **15-minute TTL cache** (`cacheService.ts`) using coordinate rounding to minimize API calls.
3. **Visual & Accessible Display**:
   * `AQIGauge` renders the Universal AQI with multi-modal cues (numerical score, severity label, distinct icon symbol, and WCAG 2.2 AA contrast colors).
   * `PollutantCard` displays $PM_{2.5}, PM_{10}, O_3, NO_2, SO_2, CO$ concentrations.
   * `ExposureCalculator` models personal inhalation dosage across activity intensities.
   * `ForecastTimeline` renders a 24-hour chart with a one-click **WCAG Accessible HTML Table** toggle.
4. **AI Health Guidance**:
   * `PersonalizedPlanView` generates a 4-window daily schedule tailored to the user's `ProfileModal` configuration.
   * `ChatAssistant` provides interactive Q&A with live respiratory distress triage.

---

## ☁️ Google Services Ecosystem

BreatheWise AI is built natively on **6 Google Cloud, AI, Maps, and Firebase services**, with transparent live-vs-fallback disclosure:

| Google Service | Purpose in BreatheWise AI | Implementation File |
| :--- | :--- | :--- |
| **Google Gemini 1.5 Flash** (`@google/genai`) | Synthesizes user health profiles with live pollutant telemetry to generate structured 4-window daily plans and powers the conversational respiratory copilot. | [`server/src/services/geminiService.ts`](file:///d:/Breathai/server/src/services/geminiService.ts) |
| **Google Maps Air Quality API** (`airquality.googleapis.com/v1`) | Fetches hyper-local Universal AQI, 6 pollutant concentrations ($PM_{2.5}, PM_{10}, O_3, NO_2, SO_2, CO$), health advisories, and 24-hour forecasts. | [`server/src/services/googleAirQualityService.ts`](file:///d:/Breathai/server/src/services/googleAirQualityService.ts) |
| **Google Maps Geocoding API** (`maps.googleapis.com`) | Resolves city names, landmarks, and 6-digit Indian PIN codes to precise geographic coordinates with reverse geocoding support. | [`server/src/services/googleGeocodingService.ts`](file:///d:/Breathai/server/src/services/googleGeocodingService.ts) |
| **Google Firebase Hosting** | Serves the production React 18 SPA over global CDN with enterprise HTTP security headers (strict CSP, HSTS, `X-Frame-Options: DENY`). | [`firebase.json`](file:///d:/Breathai/firebase.json) |
| **Google Cloud Firestore** | Secures user respiratory profiles, saved monitoring locations, and saved Gemini daily plans using owner-only security rules. | [`firestore.rules`](file:///d:/Breathai/firestore.rules) |
| **Google Cloud Run** | Multi-stage Docker container packaging the Express + TypeScript API server for serverless auto-scaling deployment. | [`Dockerfile`](file:///d:/Breathai/Dockerfile) |

---

## 📋 Assumptions Made

1. **Non-Diagnostic Scope**: The application is designed strictly as an informational environmental decision-support tool and is not a clinical medical device; users experiencing acute distress are directed to emergency services (`911` / `112`).
2. **Physiological Averages**: Inhalation dose modeling assumes standardized adult minute ventilation baselines ($8$, $22$, and $55\text{ L/min}$), ~55% indoor HEPA reduction, and ~88% N95 filtration efficiency.
3. **Static Hosting Fallback**: When the frontend runs on static Firebase Hosting (`breathewise-ai-2026.web.app`) without a live Node.js Cloud Run backend attached, the autonomous client engine simulates calibrated regional baselines and explicitly labels the telemetry source as **Calibrated Simulation** so users are never misled.
4. **Local Health Profile Storage**: Health profiles are stored solely in browser `localStorage` (and owner-isolated Firestore rules when authenticated) to protect medical privacy without requiring mandatory sign-up.
5. **Postal Circle Coordinate Approximation**: When offline without Google Geocoding / Nominatim connectivity, 6-digit Indian PIN codes map to their 2-digit postal circle centroid (`11–85`), accurate at the city/district air-shed level.

---

## ✨ Key Features

- **Real-Time AQI & 6-Pollutant Breakdown** ($PM_{2.5}, PM_{10}, O_3, NO_2, SO_2, CO$)
- **Personal Respiratory Inhalation Estimator** (Rest vs. Brisk Walk vs. Run; Unprotected vs. HEPA vs. N95)
- **Pan-India Geolocation & 6-Digit PIN Code Search** (All 28 States & 8 UTs)
- **Gemini 1.5 Flash Personalized Daily Planner & Conversational Copilot**
- **24-Hour Forecast Timeline** with Peak Pollution Warnings & Accessible Table Mode
- **Dark / Light Theme**, **ErrorBoundary Recovery**, and **Zero-Crash Offline Resilience**

---

## 🏗️ System Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                     React 18 + Vite Client                         │
│  AQIGauge • PollutantCard • ExposureCalculator • ForecastTimeline  │
│  InteractiveAirMap • PersonalizedPlanView • ChatAssistant          │
│                                                                    │
│  clientApi.ts (Safe JSON Content-Type Guard + Offline Fallback)    │
└───────────────────────────────┬────────────────────────────────────┘
                                │ HTTPS / REST JSON
┌───────────────────────────────▼────────────────────────────────────┐
│                  Express + TypeScript Backend                      │
│  Rate Limiter • Helmet • Input Sanitizer (XSS/Prototype Pollution) │
│  15-Min TTL Geo-Rounded Cache • Health Safety Filter               │
├────────────────────────────────────────────────────────────────────┤
│   Google Maps Air Quality API  │  Google Gemini 1.5 Flash SDK      │
│   Google Geocoding / Nominatim │  Firebase Hosting & Firestore     │
└────────────────────────────────────────────────────────────────────┘
```

---

## 🏆 Evaluation Focus Areas

| Area | Implementation Highlights | Verification |
| :--- | :--- | :--- |
| **Code Quality** | Clean 2-tier monorepo (`client/` + `server/`), separated data modules (`indianLocations.ts`), React `ErrorBoundary`, `.prettierrc`, strict TypeScript (`noImplicitAny`, `strictNullChecks`, **0 `any` types**). | `npm run typecheck` (0 errors)<br>`npm run lint` (0 warnings) |
| **Security** | Server-side API key isolation, strict CSP (without `script-src 'unsafe-inline'`), HSTS, `X-Frame-Options: DENY`, `trust proxy`, prototype pollution & NoSQL operator sanitization, hardened `firestore.rules`. | [`securityHardening.test.ts`](file:///d:/Breathai/server/tests/securityHardening.test.ts)<br>[`sanitizer.test.ts`](file:///d:/Breathai/server/tests/sanitizer.test.ts) |
| **Efficiency** | In-memory 15-minute TTL cache with coordinate rounding, debounced search inputs, tree-shaken ~71.6 kB gzipped production JS bundle. | [`cacheService.test.ts`](file:///d:/Breathai/server/tests/cacheService.test.ts) |
| **Testing** | Comprehensive unit, integration, API resilience, safety, and UI component tests across client and server. | **62 / 62 tests passing**<br>(15 test files via `npm test`) |
| **Accessibility** | WCAG 2.2 AA compliant: proper `<h1>` ➔ `<h2>` ➔ `<h3>` hierarchy, skip-to-content link, `8.2:1` high-contrast badges, never color alone, ARIA landmarks, and forecast `<table>` toggle. | [`accessibilityAndContrast.test.ts`](file:///d:/Breathai/client/src/test/accessibilityAndContrast.test.ts) |
| **Problem Alignment** | Directly solves urban respiratory safety with Google Maps Air Quality, Gemini 1.5 Flash daily schedules, Indian PIN lookup, and personal inhalation modeling. | Live at [breathewise-ai-2026.web.app](https://breathewise-ai-2026.web.app) |

---

## 💻 Installation and Setup

### 1. Clone the Repository
```bash
git clone https://github.com/CriAnalystMahesh16/BreatheWise-AI.git
cd BreatheWise-AI
```

### 2. Install Dependencies
```bash
npm install --prefix client && npm install --prefix server
```

### 3. Configure Environment Variables
```bash
cp .env.example .env
```
Add your `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY` inside `.env` (never commit `.env`).

### 4. Verify & Run
```bash
npm run typecheck   # Strict TypeScript checks across client & server
npm run lint        # ESLint audit (0 errors, 0 warnings)
npm test            # Runs all 62 automated unit & UI tests
npm run build       # Builds optimized production client & server bundles
npm run dev         # Starts local Vite dev server (http://localhost:5173)
npm start           # Starts Node.js Express backend (http://localhost:8080)
```

---

## 📁 Project Structure

```text
BreatheWise-AI/
├── client/                         # React 18 + Vite + Tailwind CSS Frontend
│   ├── index.html                  # Accessible HTML entry with skip-to-content link
│   └── src/
│       ├── api/clientApi.ts        # Safe JSON fetch wrapper with offline fallback
│       ├── components/             # Modular UI (AQIGauge, ExposureCalculator, ForecastTimeline, ChatAssistant, ErrorBoundary)
│       ├── data/indianLocations.ts # Pan-India city & postal circle dataset
│       ├── hooks/                  # useAirQuality, useGeolocation, useHealthProfile
│       ├── services/               # clientFallbackService.ts (autonomous offline engine)
│       ├── test/                   # 8 Vitest UI & unit test suites (19 tests)
│       └── utils/                  # aqiUtils.ts, exposureCalculator.ts
├── server/                         # Node.js + Express + TypeScript Backend
│   └── src/
│       ├── config/                 # Environment validation
│       ├── controllers/            # airQuality, gemini, geocode, health controllers
│       ├── data/indianLocations.ts # All-India 2-digit postal circles (11-85) & 150+ cities
│       ├── middleware/             # Rate limiter, Zod request validator, error handler
│       ├── services/               # Google Air Quality, Gemini 1.5 Flash, Geocoding, TTL Cache
│       └── utils/                  # AQI calculator, clinical health filter, XSS/NoSQL sanitizer
│   └── tests/                      # 7 Vitest backend test suites (43 tests)
├── Dockerfile                      # Multi-stage Cloud Run production container
├── firebase.json                   # Firebase Hosting with strict CSP & security headers
├── firestore.rules                 # Owner-isolated Cloud Firestore security rules
├── tsconfig.json                   # Monorepo TypeScript project references
└── .prettierrc                     # Consistent code formatting rules
```

---

### 🌐 Links & Creator

* **Creator**: **Mahesh Waghmode**
* **Live Application**: [https://breathewise-ai-2026.web.app](https://breathewise-ai-2026.web.app)
* **GitHub Repository**: [https://github.com/CriAnalystMahesh16/BreatheWise-AI](https://github.com/CriAnalystMahesh16/BreatheWise-AI)
* **License**: MIT
