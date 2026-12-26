# JIVEXA Health — Master Product Requirements Document (PRD) v1.0

| Document Attribute | Value |
|---|---|
| **Product Name** | JIVEXA Health |
| **Platform / System** | JIVEXA Health OS |
| **Founder & CEO** | Mayank Gangwar |
| **Tagline** | AI-Powered Health. Connected Care. |
| **Target Market** | India |
| **Product Stage** | Existing MVP / Production Validation |
| **Live Frontend URL** | https://jivexa-mvp.vercel.app/ |
| **Live Backend URL** | https://jivexa-main.onrender.com |
| **GitHub Organization** | `Jivexa-Health` |
| **Document Version** | `v1.0` |
| **Document Date** | 2026-12-02 |
| **Document Status** | Baseline Master Specification (Codebase-Verified) |

### Implementation Status Legend (Used Throughout This Document)

| Status Label | Definition |
|---|---|
| **Implemented** | Built in source code, wired across UI/API/persistence, and verified through repository inspection and existing tests. |
| **Partially Implemented** | UI, route, or database CRUD exists, but relies on hardcoded mock data, browser `localStorage` instead of backend persistence, feature-flag gating (`VITE_PATIENT_MVP_ONLY`), incomplete RBAC, or unwired helper modules. |
| **Planned** | Explicitly marked as upcoming (`COMING_SOON` / roadmap V3–V5) or absent from both frontend and backend runtime implementations. |
| **Unverified** | External runtime behaviors, credentials, third-party accreditations, or infrastructure states that cannot be conclusively proven from repository source inspection alone. |

---

## 1. Executive Summary

**JIVEXA Health OS** is an India-focused, AI-assisted connected healthcare operating system uniting patients, verified doctors, emergency responders, and centralized platform administrators around an identity-linked digital health record. Rather than operating as an isolated symptom checker or standalone appointment directory, JIVEXA integrates five connected capabilities:

1. **Unified Identity & Role Architecture:** Atomic account registration linking common credentials (`users`) with dedicated role profiles (`patients`, `doctors`) and automatic **JIVEXA Health ID (JHID)** issuance (`healthids`).
2. **Dual-Engine Medical AI & Diagnostics Assistance:** Two isolated Google Gemini (`gemini-2.5-flash` primary with single automatic quota fallback to `gemini-3.5-flash-lite`) conversational and report-analysis pipelines protected by clinical guardrails, drug-interaction screening, IST-midnight usage quotas, and deterministic biomarker scoring.
3. **Consent-Scoped Health Vault & Chronological Timeline:** Patient-owned AI medical report storage (`medicalreports`), encrypted-token Emergency JHID lookup, explicit per-appointment report sharing, and chronological event aggregation.
4. **End-to-End Connected Doctor Discovery & Consultation:** NMC/State Medical Council verification gating, GPS Haversine doctor discovery, slot-level atomic double-booking prevention (`appointments`), doctor consultation workflows, and prescription tracking (`prescriptions`).
5. **Centralized Platform Governance (`/admin`):** Session-isolated administrative portal (`admin_token` cookie + 5-role RBAC matrix) covering doctor credential review, user lifecycle control, metadata-only clinical record oversight, AI telemetry, audit logging, and operational settings.

**Current Reality Check:** Both the **Patient MVP**, **Doctor Portal**, and **Centralized Admin Panel** are actively implemented and deployed (`Frontend` on Vercel, `Backend` on Render with MongoDB Atlas). **Pharmacy Delivery (V3)** and **Ambulance Partner Fleet (V4)** contain partial backend CRUD and gated UI views behind `VITE_PATIENT_MVP_ONLY=true` (`COMING_SOON`), while **Hospital & Healthcare Ecosystem Admin (V5)** and **Live WebRTC Video Consultation** remain **Planned**.

---

## 2. Product Vision and Mission

* **Vision:** Build India's trusted, patient-controlled personal health operating system where every citizen carries a portable Digital Health ID, understands diagnostic reports in plain language, and connects instantaneously with verified clinicians through consent-driven data exchange.
* **Mission:** Eliminate fragmented paper records, unsafe self-diagnosis, and disconnected clinic workflows by combining deterministic medical data parsing, safety-guarded generative AI, verified physician onboarding, and verifiable emergency access into one cohesive platform.

---

## 3. Problem Statement

Healthcare delivery and personal health management in India face five structural frictions addressed by JIVEXA Health OS:

1. **Unstructured Diagnostic Reports:** Patients receive complex multi-page lab PDFs with varied reference units and struggle to understand abnormal biomarkers, ask informed follow-up questions, or track longitudinal changes.
2. **Unsafe Generic AI Advice:** Standard chatbots lack domain guardrails, allow off-topic/prompt-injection misuse, fail to surface India-specific emergency helplines (`112` / `108`), and do not enforce deterministic clinical safety floors.
3. **Fragmented Patient–Doctor Data Handoff:** Patients repeatedly carry physical files to clinics without granular digital control over which reports a consulting doctor may view.
4. **Unverified Healthcare Providers Online:** Discovering legitimately registered physicians near a patient's location requires strict credential validation (NMC / State Medical Council registration) prior to public listing.
5. **Critical Emergency Information Gap:** During road accidents or unconscious arrivals, emergency responders lack instant read-only access to life-saving patient attributes (blood group, allergies, chronic conditions, emergency contacts).

---

## 4. Target Users and Personas

| Persona | Primary Role Code | Core Goals | Key Pain Points Addressed | Module Access |
|---|---|---|---|---|
| **Primary Patient (Urban / Semi-Urban India)** | `PATIENT` | Decode lab PDFs, ask health questions safely (English/Hinglish), find nearby verified doctors, book slots, carry JHID | Confusing lab terms, repetitive uploads, lost medical history, unverified clinic listings | Full Patient Portal + JHID + AI Chatbot + AI Report Analyzer |
| **Verified Physician / Specialist** | `DOCTOR` | Complete NMC onboarding, manage clinic schedule/fees, review patient-shared reports before consultation, complete visits & prescribe | Manual appointment coordination, incomplete patient context prior to clinic visits | Doctor Dashboard, Consultation Workspace, Profile/Schedule Settings |
| **Emergency Responder / Hospital Triage** | Public / Unauthenticated Emergency Lookup | Retrieve Level-1 emergency patient profile rapidly using JHID or emergency token | No patient smartphone access or PIN during emergencies | `/health-id-lookup` (`GET /api/health-id/search`) |
| **Platform Super Admin / Operations Team** | `ADMIN` (`SUPER_ADMIN`, `VERIFICATION_ADMIN`, `SUPPORT_ADMIN`, `OPERATIONS_ADMIN`, `TECHNICAL_ADMIN`) | Verify NMC credentials, suspend malicious accounts, resolve tickets, monitor Gemini/Atlas health without accessing private patient diagnoses | Compliance risk from raw PHI exposure to admins, lack of verification governance | Centralized `/admin/*` Portal (isolated auth) |
| **Future Partner Personas (V3–V5)** | `PHARMACY`, `AMBULANCE_PARTNER`, Hospital Admin | Fulfill e-prescriptions & medicine deliveries; dispatch live ambulances | Currently blocked (`HTTP 403`) at registration (`COMING_SOON` V3/V4/V5) | Gated behind `VITE_PATIENT_MVP_ONLY=true` |

---

## 5. Product Objectives

| Objective ID | Objective | Target Outcome | Current Evidence in Codebase |
|---|---|---|---|
| **OBJ-01** | Deliver safe, accessible health literacy via AI | Deterministic biomarker extraction + guardrail-filtered Gemini chat with IST daily quota enforcement | Implemented (`aiController.js`, `aiService.js`, `healthGuardrail.js`, `clinicalAiEngine.js`) |
| **OBJ-02** | Establish verified Patient–Doctor connected care | Only admin-approved (`APPROVED`) doctors appear in GPS search; atomic slot lock prevents double-booking | Implemented (`doctorController.js`, `appointmentController.js`, `Appointment.js`) |
| **OBJ-03** | Enforce privacy-by-design & consent-first clinical sharing | Doctors see only patient-shared reports; admins see metadata/counts only; emergency lookup exposes strictly sanitized Level-1 fields | Implemented (`MedicalReport.js`, `adminController.js`, `healthIdController.js`) |
| **OBJ-04** | Operate cost-predictable, resilient cloud AI | Automatic single fallback on primary quota exhaustion + daily per-user limits + IST midnight reset | Implemented (`geminiFallbackExecutor.js`, `aiUsageService.js`, `AiDailyUsage.js`) |
| **OBJ-05** | Expand into connected care ecosystem (V3–V5) | Integrate live Pharmacy order fulfillment, GPS Ambulance dispatch, and Hospital Admin | **Partially Implemented / Planned** (API CRUD & gated UI skeletons exist; partner signups disabled) |

---

## 6. Existing Product Overview

### 6.1 Capability Inventory & Status Matrix

| Capability / Module | Implementation Status | Codebase Reality Summary |
|---|---|---|
| Patient Signup, Login, Profile, Session Management, Password Reset | **Implemented** (OTP & 2FA partial) | Full Express/MongoDB JWT + `httpOnly` cookie auth, `Session` revocation, `AuditLog`; `OTP_ENABLED=false` bypasses verification at launch; 2FA/Biometrics/Account Delete UI toggles are local-only |
| Doctor Signup, NMC Verification Queue, Profile & Schedule Management | **Implemented** | Atomic `users` + `doctors` creation, `PENDING` lock until admin approval, clinic coordinates, consultation modes, days & slots |
| Centralized Admin Portal (`/admin/*`) | **Implemented** | Dedicated `/admin/login`, `admin_token` cookie isolation, 5 RBAC sub-roles, doctor verify/reject/info-request, metrics, AI monitoring, security logs, settings |
| JIVEXA AI Health Chatbot (Chatbot A) | **Implemented** | SSE streaming chat backed by Gemini (`gemini-2.5-flash` → `gemini-3.5-flash-lite` quota fallback), 6-layer guardrail, clinical safety, 14-drug/allergy screening, persisted conversations (`bug`: `/chat` calls `checkAndIncrementReportChat` counter instead of `checkAndIncrementChatbot`) |
| AI Lab Report Analyzer & Report Chat (Chatbot B) | **Implemented** (Image OCR limited) | Pure-JS `pako`/CMap PDF parser, 27 biomarker rules, deterministic score formula (`< 3` biomarker completeness gate), SHA-256 deduplication, 3/day IST quota, saved to `medicalreports` + Chatbot B context lock. Image files only scan raw UTF-8 ASCII bytes (no vision OCR engine) |
| Digital Health ID (JHID) & Emergency Lookup | **Implemented** (+ Demo Seeds) | Auto-issued `JIV-YYYY-XXXXXX` & `emg_*` token in `healthids`, flippable digital pass, rate-limited & anti-enumeration-locked emergency lookup (`503` if MongoDB disconnected); includes 3 hardcoded demo lookup IDs |
| AI Report Vault & Sharing (`medicalreports`) | **Implemented** | Full MongoDB CRUD + doctor consent sharing/revocation (`sharedDoctors`) + appointment linking |
| Health Records Explorer (`/patient/health-records`) | **Partially Implemented** | UI exists, but saves document metadata exclusively to browser `localStorage` (`fileUrl: '#'`) without backend binary storage or MongoDB persistence |
| Patient Health Timeline (`/patient/timeline`) | **Implemented** | Aggregates profile, appointments, AI reports, local records, prescriptions, and orders chronologically |
| Doctor Discovery & Appointment Booking | **Implemented** | GPS/Haversine nearby search (`/api/doctors/nearby`), live slot filtering, atomic unique slot index, booking/cancel/accept/reject/complete, consent sharing |
| Doctor Consultation & Prescriptions | **Partially Implemented** | Appointment completion + DB prescription creation (`POST /api/prescriptions`) exist; however, `DoctorConsultation.tsx` displays hardcoded mock patient vitals/allergies in its left sidebar, and `POST /api/prescriptions` lacks an explicit `DOCTOR`-only role guard |
| Medicines & Pharmacy Orders (V3) | **Partially Implemented / Gated** | DB CRUD (`pharmacyorders`) exists; UI gated behind `VITE_PATIENT_MVP_ONLY=true`; uses hardcoded 5-product catalog, `Payment` is simulated client-side, `PHARMACY` signup returns `403` |
| Ambulance Emergency Fleet (V4) | **Partially Implemented / Gated** | DB CRUD (`ambulancerequests`) exists; UI gated behind `VITE_PATIENT_MVP_ONLY=true`; controller injects hardcoded mock ambulance/driver (`KA-01-EQ-9112`), `AMBULANCE_PARTNER` signup returns `403` |
| WebRTC Live Video Consultations | **Planned** | Referenced on Consultation badge/roadmap only; no WebRTC signaling, SDK, or media room implementation exists |
| Hospital & Healthcare Ecosystem Admin (V5) | **Planned** | Listed in `/api/health` `upcomingModules` (`COMING_SOON`); no module implemented |
| Frontend Automated Testing | **Planned / Absent** | `Frontend/tests/` contains `.gitkeep` placeholders only; verification relies on `tsc -b && vite build`, `oxlint`, and 24 backend Node test scripts |

### 6.2 Reconciliation Notice vs. Legacy Repository Documentation

During audit of pre-existing documentation (`README.md`, `Frontend/README.md`, `Frontend/docs/*.md`, `API_INTEGRATION_GUIDE.md`), several outdated claims were identified and corrected in this Master PRD:
* **Frontend Stack:** Codebase runs **React 19.2.8**, **Vite 8.2.0**, **TypeScript ~6.0.2**, **React Router DOM 7.18.2** (`BrowserRouter` + legacy hash redirect), and custom CSS variables—**not** React 18, `HashRouter`, or Tailwind CSS.
* **AI Provider Architecture:** Frontend holds **no** client-side Gemini, Groq, or OpenAI API keys (`VITE_GEMINI_API_KEY` / `VITE_GROQ_API_KEY` are unused); all inference routes securely through the Node/Express backend using Google Gemini.
* **Module Availability:** Doctor Portal and Admin Portal are **already built and active** (not purely planned), whereas `VITE_PATIENT_MVP_ONLY=true` specifically gates Pharmacy (V3) and Ambulance (V4) surfaces in the live frontend.

---

## 7. Patient Module Requirements

| Area | Implemented Behavior & Specifications | Status & Gaps |
|---|---|---|
| **Onboarding & Auth** | `/signup` (`POST /api/auth/register/patient`), `/login` (`POST /api/auth/login`), 6-step initial dashboard onboarding gate (`onboarded` flag persisted via `PUT /api/auth/profile`). Automatic creation of `User`, `Patient`, and `HealthId`. | **Implemented** (`Verify` renders `<Signup />`; `ForgotPassword` triggers OTP request without UI code/reset submission step) |
| **Patient Dashboard** | Personalized health greeting, GPS detection + BigDataCloud reverse geocoding, nearby verified doctors feed (`GET /api/doctors/nearby`), JHID card preview/QR modal, daily hydration/steps trackers. | **Implemented** (Hydration/steps persist in `localStorage` only; Emergency Mode & Consent summary cards are gated on `!isPatientMvpOnly()`) |
| **Profile & Settings** | Edit demographics, allergies, blood group, emergency contact, privacy & notification toggles (`PUT /api/auth/profile`), BMI calculator UI, 5MB base64 profile photo upload/delete (`POST/DELETE /api/auth/profile-photo`), password change, multi-device session revocation, security audit logs, JSON data export. | **Implemented** (Height/weight/insurance inputs initialize with defaults; 2FA toggle, Biometric toggle, and Account Deletion do not invoke backend endpoints) |
| **Doctor Discovery & Appointments** | Search verified (`APPROVED`) doctors by specialization, city, pincode, keyword, and GPS radius (1–100 km); book `In-Person` or `Video` slot (`select` → `review` → `confirmed`); manage Upcoming/Previous bookings; grant/revoke report sharing consent per appointment. | **Implemented** (Video mode books an appointment slot, without live WebRTC call execution) |
| **AI & Personal Records** | Direct access to JIVEXA Health AI (`/patient/ai-assistant`), AI Report Analyzer (`/patient/ai-report-analyzer`), Digital Health ID (`/patient/health-id`), Health Records (`/patient/health-records`), and Health Timeline (`/patient/timeline`). | **Implemented** (except `/patient/health-records`, which is local-only) |

---

## 8. Doctor Module Requirements

| Area | Implemented Behavior & Specifications | Status & Gaps |
|---|---|---|
| **Doctor Registration & Credential Capture** | Registered via `/signup?role=DOCTOR` (`POST /api/auth/register/doctor`), capturing name, email, phone, specialization, qualifications, NMC registration number, State Medical Council, experience years, clinic name/address/city/state/pincode, consultation fee, days, slots, and optional GPS coordinates. | **Implemented** (Account created with `verificationStatus: 'PENDING'`; hidden from patients until Admin approval) |
| **Doctor Dashboard (`/doctor/dashboard`)** | Accessible strictly to `DOCTOR` JWTs (`authorize('DOCTOR')`). Fetches `GET /api/doctor/dashboard`. Displays verification status banner (`PENDING`, `APPROVED`, `REJECTED`, `INFO_REQUESTED`), KPIs, and tabbed appointment queues (`Pending`, `Confirmed`, `History`, `SharedReports`). Allows `Confirm`, `Reject` (with reason), and `Complete`. | **Implemented** |
| **Consultation Workspace (`/doctor/consultation/:id`)** | Displays appointment context, patient-shared AI reports (`GET /api/appointments/:id` & `/api/doctor/patients/:patientId/shared-records`), consultation notes, structured prescription builder with preset templates (`POST /api/prescriptions`), and appointment completion (`PATCH /api/appointments/:id`). | **Partially Implemented** (Left-sidebar `patientDetails` in `Consultation.tsx` uses hardcoded fallback sample text instead of querying `Patient`/`HealthId`; `POST /api/prescriptions` missing `DOCTOR` role check; live Video badge is static) |
| **Doctor Profile & Schedule Settings (`/doctor/settings`)** | `GET /api/doctor/profile`, `PUT /api/doctor/profile`, profile photo upload/delete. Doctors can update clinic details, geo coordinates, fee, consultation modes, available weekdays, and time slots. | **Implemented** (Self-updating `verificationStatus` or `doctorVerification` is stripped/blocked; requires admin workflow) |

---

## 9. Admin Module Requirements

The Admin Portal is intentionally hidden from public navigation and accessible only via `/admin/login`.

| Feature / Page | Route & Backend API | RBAC Permission | Status |
|---|---|---|---|
| **Isolated Admin Auth & Session** | `/admin/login`, `POST /api/admin/auth/login`, `POST /api/admin/auth/logout`, `GET /api/admin/auth/me`, one-time `POST /api/admin/auth/setup` (`x-admin-setup-key`) | `ADMIN` role + `admin_token` `httpOnly` cookie; 8-attempt/15-min IP+email limiter + 5-attempt lockout | **Implemented** |
| **Admin Overview & Live Health** | `/admin/dashboard` (`GET /api/admin/overview`, `/api/admin/dashboard/stats`, `/api/admin/health`) | `overview:read` | **Implemented** (Displays 15 live KPI cards, honest `CONNECTED`/`DISCONNECTED` Atlas status, collection count, storage telemetry or `'Unavailable'`) |
| **Doctor Verification Queue** | `/admin/doctor-verification` (`GET /api/admin/doctors`, `/api/admin/doctors/pending`, `PATCH /api/admin/doctors/:id/verify`, `/approve`, `/reject`) | `doctors:read`, `doctors:verify` | **Implemented** (Supports `APPROVED`, `REJECTED` with mandatory reason, `INFO_REQUESTED` with audit history + user notification) |
| **Patient & Doctor Lifecycle** | `/admin/patients`, `/admin/doctors` (`PATCH .../status` `ACTIVE`/`SUSPENDED`, `GET .../:id`) | `patients:read`, `patients:status`, `doctors:read` | **Implemented** (Suspending blocks future protected API access with HTTP `403`) |
| **Appointment Oversight** | `/admin/appointments` (`GET /api/admin/appointments`, `PATCH /api/admin/appointments/:id/status`) | `appointments:read`, `appointments:write` | **Implemented** (Validates slot alignment on reschedule) |
| **Metadata-Only Clinical Oversight** | `/admin/health-records` (`GET /api/admin/health-records-oversight`, `GET /api/admin/reports`) | `health_records:read` | **Implemented** (Explicitly strips clinical summaries, biomarker values, and diagnoses—exposes consent metadata & alerts only) |
| **AI Monitoring Dashboard** | `/admin/ai-monitoring` (`GET /api/admin/ai-monitoring`) | `ai:read` | **Implemented** (Shows Chatbot A & Report Analyzer primary/fallback model status, latency, quota telemetry without leaking API keys) |
| **Support Tickets** | `/admin/support` (`GET/PATCH /api/admin/support/tickets`) | `support:read`, `support:write` | **Implemented** (Receives tickets from `/api/support/tickets`) |
| **Platform Notifications** | `/admin/notifications` (`GET/POST/PATCH/DELETE /api/admin/notifications`) | `notifications:read`, `notifications:write` | **Implemented** |
| **Analytics & Security Audit Logs** | `/admin/analytics`, `/admin/security-logs` | `analytics:read`, `security_logs:read` | **Implemented** |
| **Multi-Admin Governance (5 Roles)** | `/admin/roles` (`GET/POST/PATCH /api/admin/roles*`) | `SUPER_ADMIN` only for mutations | **Implemented** (`SUPER_ADMIN`, `VERIFICATION_ADMIN`, `SUPPORT_ADMIN`, `OPERATIONS_ADMIN`, `TECHNICAL_ADMIN`) |
| **System Operational Settings** | `/admin/settings` (`GET/PATCH /api/admin/settings`) | `settings:read`, `settings:write` | **Implemented** (`maintenanceMode`, `allowDoctorRegistration`, `allowPatientRegistration`, `requireNmcVerification`, `sessionTimeoutMinutes`) |

---

## 10. JIVEXA AI Requirements (General Health Assistant — Chatbot A)

* **Engine Isolation:** Uses `config.chatbotAi` (`GEMINI_CHATBOT_API_KEY || GEMINI_API_KEY`, `GEMINI_CHATBOT_MODEL || GEMINI_MODEL`, default `gemini-2.5-flash`), logically isolated from Report Analyzer (`config.reportAi`).
* **Quota Fallback Execution (`geminiFallbackExecutor.js`):**
  * Always invokes primary (`gemini-2.5-flash`) first, retrying transient 502/503/504/network timeouts up to `maxTransientRetries = 2`.
  * Switches **once** to `gemini-3.5-flash-lite` strictly when zero SSE chunks have been emitted and the error is a verified quota/rate-limit error (`429` / `RESOURCE_EXHAUSTED` / quota exceeded).
  * Never falls back on `400`, `401`, `403`, `404`, `5xx`, or missing API key (`AI_NOT_CONFIGURED`).
* **Clinical Intelligence Pipeline (`clinicalAiEngine.js`):**
  * **Instant Conversational & Emergency Fast-Paths:** Handles greetings/thanks (`buildInstantConversationalReply`) and emergency symptom triggers (`screenEmergency`) with **0** LLM calls.
  * **6-Layer Pre-Model Guardrail (`healthGuardrail.js`):** Blocks prompt-jailbreaks, programming questions, academic math, and off-topic prompts before consuming Gemini tokens; validates outputs against leaked code or system instructions.
  * **Pharmacology & Allergy Screening (`medicationEngine.js`):** Screens prompts against `DRUG_CATALOG` (14 common medications), 7 high-risk `DRUG_INTERACTION_RULES` pairs (e.g., `aspirin + warfarin`, `metformin + contrast`), and 3 allergy cross-reaction groups (`Penicillin/Beta-lactam`, `NSAID`, `Sulfa`), injecting structured alerts into the clinical prompt.
  * **Patient Context Hydration (`patientContextManager.js`):** Injects non-PII summary from `HealthId` (blood group, allergies, chronic conditions) and latest `MedicalReport` when authenticated and MongoDB is connected (60s TTL cache, max 200 entries).
  * **Output Safety & Structure (`medicalSafetyEngine.js`, `structuredResponseFormatter.js`):** Rewrites prescriptive dosing/diagnosis certainty into advisory educational guidance, enforces max 1 follow-up question (`0` for emergencies/greetings), appends India helpline numbers (`112`, `108`, `102`, `14416`, `1800-116-117`), and attaches standard medical disclaimer.
* **Streaming & Persistence:** Delivers real-time SSE chunks (`POST /api/ai/chat`) with 15s Gemini timeout; syncs conversation threads to MongoDB `conversations` (`GET/POST/DELETE /api/ai/conversations`).
* **Daily Quota Anomaly (Known Codebase Defect):** `AiDailyUsage` defines a dedicated `chatbotRequestsCount` (`DAILY_CHATBOT_LIMIT = 30`), whereas `handleChatRequest` (`aiController.js` line 127) currently calls `checkAndIncrementReportChat` instead of `checkAndIncrementChatbot`, causing Chatbot A to consume Report Chat quota (`20/day`) instead of Chatbot quota (`30/day`).

---

## 11. AI Report Analyzer Requirements (Diagnostic Parser & Chatbot B)

* **Report Text Extraction (`pdfParser.js`):**
  * **Server & Client Dual Extraction:** Custom zero-native-binary PDF extractor built on `pako` (`inflate` / `inflateRaw`), supporting ToUnicode CMap decoding (`beginbfchar`/`beginbfrange`), multi-page content stream (`Tj`/`TJ`/`Tf`/`T*`) parsing, and kerning/decimal repair.
  * **Image Upload Caveat (`Partially Implemented`):** Frontend accepts `.png`/`.jpg`/`.jpeg` uploads, and `Frontend/src/services/ai/pdfParser.ts` falls back to scanning raw ASCII bytes via regex rather than executing true optical character recognition (OCR) or multimodal Gemini vision extraction. Scanned/image-only lab sheets without embedded text fail text validation (`< 20` characters or non-medical rejection).
* **Deterministic Biomarker Extraction (`aiService.js`):**
  * `CLINICAL_PARAMETER_RULES` evaluates **27 clinical rules** across Hematology/CBC, Microbiology/Rapid tests, Lipid Profile, Diabetes/Metabolic, Thyroid, Kidney Function, Liver Function, and Electrolytes/Micronutrients.
  * `parseReferenceRange` prioritizes reference ranges printed directly on the user's lab sheet before using standard ranges.
* **Deterministic Health Score Formula (`calculateDeterministicHealthScore`):**
  * **Data Completeness Gate:** Requires `verifiedCount >= 3`; otherwise explicitly returns `healthScore: null` (`"Score Unavailable — More Verified Data Needed"`) instead of inventing a score.
  * **Formula:** `score = max(40, min(100, 100 - (outOfRangeCount * 14) - (needsReviewCount * 4)))`, mapped to `'Needs Review'` (`< 65`), `'Requires Attention'` (`< 85`), or `'Optimal'` (`>= 85`).
* **AI Interpretation & Anti-Hallucination:**
  * Uses `config.reportAi` (`GEMINI_REPORT_API_KEY || GEMINI_API_KEY`, primary `gemini-2.5-flash` with single 429 fallback to `gemini-3.5-flash-lite`, `maxTransientRetries: 0`, 15s timeout).
  * Rejects inputs `< 20` characters and non-medical documents; returns `aiStatus: 'AI_NOT_CONFIGURED'` cleanly if API key is missing.
* **Daily Quota & SHA-256 Deduplication (`aiUsageService.js`):**
  * Enforces `DAILY_REPORT_ANALYSIS_LIMIT` (default `3` per IST calendar day, resetting at `00:00:00 IST`).
  * Computes SHA-256 hash of normalized report text (`reportHashes`): duplicate submissions of an identical report on the same IST day do not consume a fresh slot; invalid/malformed reports trigger `releaseReportAnalysisReservation` to refund the reserved quota unit.
  * *(Note: Frontend `AIReportAnalyzer.tsx` also maintains a legacy client-side `localStorage` paywall modal trigger at 5 PDFs/24h alongside backend `429` enforcement).*
* **Report Assistant Chatbot (Chatbot B — `POST /api/ai/report-chat`):**
  * Authenticated route (`protect`), verified against `AiDailyUsage.reportChatRequestsCount` (`DAILY_REPORT_CHAT_LIMIT = 20/day`).
  * Context-locked strictly to the selected `MedicalReport` (`reportId` verified against `patientId` ownership), streaming educational explanations via SSE (20s timeout).

---

## 12. JHID Requirements (JIVEXA Digital Health ID)

* **Format & Auto-Provisioning:** Automatically provisioned on Patient signup (`identityRegistrationService.js`) and manageable via `POST /api/health-id` and `GET /api/health-id/me`. Format: `JIV-YYYY-XXXXXX` alongside a unique random 32-hex-char `emergencyAccessToken` (`emg_<hex>`).
* **Digital Card & QR UI (`/patient/health-id` & `/patient/jhid`):** Flippable front/back pass rendering patient name, JHID, blood group, DOB, gender, allergies, chronic conditions, copy-to-clipboard, print layout, interactive QR modal, and in-page Emergency Lookup simulator.
* **Public Emergency Lookup (`GET /api/health-id/search` & `/health-id-lookup`):**
  * Protected by `emergencyLookupSecurityGuard` (`healthIdSecurityMiddleware.js`): **30 requests / 10-minute sliding window** per IP, **4 consecutive failed misses trigger a 15-minute anti-enumeration lock**, capped in-memory ring audit buffer (200 entries) storing masked IDs (`maskHealthId`).
  * Supports lookup via JHID (`q`), `emg_*` token (`token` / `emgToken`), or QR payload JSON.
  * Returns strictly sanitized Level-1 fields (`formatEmergencyPatientResponse`): masked/name display, JHID, blood group, gender, age, allergies, chronic conditions, current medications, emergency contact—no login credentials, tokens, or diagnostic report vaults.
* **Operational Caveats Observed in Code:**
  * `createHealthId` and `getMyHealthId` explicitly fail with `HTTP 503` if MongoDB Atlas is disconnected (`isDatabaseConnected()`), rejecting `.local_db.json` fallback mode.
  * `healthIdController.js` defines 3 hardcoded `DEMO_HEALTH_IDS` (`JXV-STVAZREW-202608-F4A1B`, `PAT-202608-F4A1B`, `JIV-2026-685853`) checked in-memory *before* live MongoDB lookup (and seeded into MongoDB in non-production environments).
  * JHID is a JIVEXA platform identifier; no live external **ABDM / ABHA** government API integration exists.

---

## 13. Health Records and Report Vault

JIVEXA currently maintains **two distinct record mechanisms** plus an aggregator view:

1. **AI Report Vault (`medicalreports` collection — `Implemented`):**
   * Stores parsed structured reports (`_id: rep_*`, parameters, health score, completeness metrics, summaries, lifestyle guidance, disclaimer) uploaded through AI Report Analyzer or saved directly (`GET/POST/DELETE /api/ai/reports`).
   * Supports explicit per-doctor sharing (`POST /api/ai/reports/:id/share`, `DELETE /api/ai/reports/:id/share/:doctorId`) updating `sharedDoctors` array with `Pending Review` / `Reviewed` / `Discussed` status.
2. **Health Records Explorer (`/patient/health-records` — `Partially Implemented`):**
   * Provides filterable UI categories (`Lab Report`, `Prescription`, `Diagnostic Imaging`, `Discharge Summary`, `Vaccination`) and upload dialog.
   * **Persistence Gap:** Records are written exclusively to browser `localStorage` (`jivexa_db_records_${userId}`) with placeholder `fileUrl: '#'`. No backend `health_records` collection, binary object storage (S3/GCS/GridFS), or multi-device sync exists for raw document uploads here.
3. **Patient Health Timeline (`/patient/timeline` — `Implemented`):**
   * Read-only chronological feed combining account registration, Health ID creation, saved `MedicalReport` events, local `HealthRecord` items, `Appointments`, `Prescriptions`, and `PharmacyOrders`.

---

## 14. Appointment Management

* **Verified Doctor Gating:** Only doctors matching `isDoctorApproved` (`verificationStatus === 'APPROVED'` and `accountStatus !== 'SUSPENDED'`) are returned by `GET /api/doctors`, `/api/doctors/nearby`, and `/api/doctors/:id`, or permitted to receive bookings (`POST /api/appointments`).
* **Location & Slot Discovery:**
  * `GET /api/doctors/nearby` filters by Haversine spherical distance (`radius` clamped 1–100 km, default 25 km), city, pincode, specialization, and search string.
  * `GET /api/doctors/:id/slots?date=YYYY-MM-DD` validates date (`>=` today IST/local), matches doctor's configured `availableDays`, and marks slots occupied by active appointments (`Pending`, `Confirmed`, `Upcoming`, `In Consultation`) as unavailable.
* **Atomic Double-Booking Prevention:**
  * Enforced at MongoDB level by a partial unique index on `appointments`: `{ doctorId: 1, date: 1, time: 1 }` where `{ activeSlot: true }`, returning `HTTP 409 Conflict` on concurrent race collisions (and enforced deterministically in `mongoDbService.js` local fallback). Cancelled/Rejected slots set `activeSlot: false`, freeing the time slot immediately.
* **Lifecycle Transitions (`PATCH /api/appointments/:id` & `DELETE /api/appointments/:id`):**
  * Supports `Pending` → `Confirmed` (Doctor/Admin), `Pending`/`Confirmed` → `Rejected` (Doctor/Admin with reason), `Confirmed`/`In Consultation` → `Completed` (Doctor/Admin with `consultationSummary`), and `Cancelled` (Patient/Doctor/Admin).
* **Consent-Linked Report Sharing:** Patients may pass `sharedReportIds` during booking or modify sharing anytime via `PATCH /api/appointments/:id/consent` (`authorize('PATIENT')`), which verifies report ownership and syncs `MedicalReport.sharedDoctors`.

---

## 15. Complete User Journeys

### Journey 1: Patient Onboarding → AI Report Analysis → Consented Doctor Booking
1. Patient registers via `/signup` (`POST /api/auth/register/patient`), atomically creating `User` (`PAT-*`), `Patient` profile, and `HealthId` (`JIV-*`), then completes the 6-step onboarding modal.
2. Patient opens `/patient/ai-report-analyzer`, uploads a diagnostic lab PDF (`pdfParser`), and submits for analysis (`POST /api/ai/analyze-report`). Backend checks IST daily quota (`<= 3`, deduplicated via SHA-256), extracts up to 27 parameters, computes deterministic score (`null` if `< 3` verified biomarkers), runs Gemini interpretation (with 429 fallback to `gemini-3.5-flash-lite`), and saves to `medicalreports`.
3. Patient uses Chatbot B (`POST /api/ai/report-chat`) for plain-language parameter questions.
4. Patient navigates to `/patient/doctors`, discovers nearby verified specialists via GPS or city search, picks an open date/slot on `/patient/doctors/:doctorId`, selects specific reports to share (`sharedReportIds`), and confirms booking (`POST /api/appointments`).

### Journey 2: Doctor Registration → Admin Approval → Consultation & Prescription
1. Doctor registers at `/signup?role=DOCTOR` (`POST /api/auth/register/doctor`) submitting NMC number, State Medical Council, specialization, clinic address, fee, and optional GPS coordinates. Account starts in `PENDING` verification and is hidden from Patient search.
2. Admin logs in at `/admin/login`, reviews the application on `/admin/doctor-verification`, and clicks **Approve** (`PATCH /api/admin/doctors/:id/verify` or `/approve`). Audit log and `PlatformNotification` are written.
3. Doctor immediately becomes visible in Patient discovery, receives appointment requests in `/doctor/dashboard`, confirms the slot, opens `/doctor/consultation/:appointmentId` to inspect consented shared reports, issues a prescription (`POST /api/prescriptions`), and completes the visit.

### Journey 3: Emergency Responder JHID Lookup
1. Responder or clinician opens `/health-id-lookup` (unauthenticated public route) and enters a patient's `JIV-*` ID or scans an `emg_*` token QR.
2. `emergencyLookupSecurityGuard` enforces IP sliding-window limits and checks consecutive invalid tries (`>= 4` triggers 15-minute lockout).
3. On valid match, responder sees strictly Level-1 emergency facts (Blood Group, Allergies, Chronic Conditions, Current Medications, Emergency Contact) without needing patient login credentials.

### Journey 4: Admin Governance & Privacy-Preserving Oversight
1. Admin authenticates at `/admin/login` (`admin_token` `httpOnly` cookie isolated from patient/doctor sessions).
2. Admin monitors live Atlas connection, collection counts, Gemini primary/fallback status (`/admin/dashboard`, `/admin/ai-monitoring`), resolves support tickets (`/admin/support`), and audits `sharedDoctors` counts/alerts (`/admin/health-records`) without ever receiving raw patient medical report narratives or biomarker values.

---

## 16. Functional Requirements

| ID | Priority | Module | Requirement Description | Acceptance Criteria | Status |
|---|---|---|---|---|---|
| **FR-001** | P0 | Auth / Identity | Register Patient account atomically across `users`, `patients`, and `healthids` (`PAT-*`, `JIV-*`). | Valid signup returns `HTTP 201`, JWT + cookie, unique `PAT-*` & `JIV-*`; profile failure rolls back user row. | **Implemented** |
| **FR-002** | P0 | Auth / Identity | Register Doctor account atomically across `users` and `doctors` (`DOC-*`) in `PENDING` verification state. | `POST /api/auth/register/doctor` creates `DOCTOR` with `verificationStatus='PENDING'`; excluded from public search until approved. | **Implemented** |
| **FR-003** | P0 | Auth / Security | Enforce password hashing (`bcrypt`), 5-attempt / 15-min brute-force account lockout, and active `Session` tracking/revocation. | Revoked session JWT returns `HTTP 401 SESSION_REVOKED`; 5 bad logins return `HTTP 423`. | **Implemented** |
| **FR-004** | P1 | Auth / OTP | Support 6-digit timed email OTP verification (`10 min` expiry, `5` attempts, `60s` resend cooldown) controlled by `OTP_ENABLED`. | When `OTP_ENABLED=true`, OTP hash is validated against purpose scope (`signup_verification`, etc.); verification link renders when SMTP unconfigured. | **Partially Implemented** (`OTP_ENABLED=false` bypasses check; email body sends static verify URL rather than OTP digits; `Verify` UI renders `<Signup />`) |
| **FR-005** | P0 | Auth / RBAC | Block public signup for `ADMIN`, `PHARMACY`, and `AMBULANCE_PARTNER`; isolate `admin_token` cookie on `/api/admin`. | `/api/auth/signup` with `role=ADMIN` returns `HTTP 403`; `PHARMACY`/`AMBULANCE_PARTNER` returns `HTTP 403 COMING_SOON`. | **Implemented** |
| **FR-006** | P0 | Patient Portal | Complete 6-step patient onboarding & edit demographics, allergies, blood group, photo (`<=5MB`), privacy settings. | Onboarding updates persist to DB (`PUT /api/auth/profile`); invalid photo payload >5MB returns `400`/`413`. | **Implemented** |
| **FR-007** | P1 | Patient Settings | Provide password change, active session revocation (single/others), security audit view, JSON export, 2FA, biometrics, and account deletion. | Password change & session revocation hit MongoDB cleanly; 2FA/biometric toggles & Delete Account only manipulate client state/logout. | **Partially Implemented** |
| **FR-008** | P0 | JHID | Issue unique `JIV-YYYY-XXXXXX` ID & `emg_*` token and display flippable pass with QR modal. | Authenticated `GET /api/health-id/me` returns patient's JHID & emergency profile when MongoDB is connected. | **Implemented** |
| **FR-009** | P0 | JHID Security | Expose unauthenticated emergency lookup (`/api/health-id/search`) with rate limit (30/10m), 4-miss lockout (15m), and Level-1 field sanitization. | Response excludes passwords, JWTs, report histories; 4 invalid misses trigger `HTTP 429`. | **Implemented** |
| **FR-010** | P2 | JHID | Isolate demo Health IDs strictly from production lookup paths. | Production database lookups should not intercept requests with in-memory `DEMO_HEALTH_IDS`. | **Partially Implemented** (Controller checks 3 demo IDs before Mongo query) |
| **FR-011** | P0 | JIVEXA AI (A) | Stream conversational medical education responses over SSE (`POST /api/ai/chat`) isolated from report chatbot key. | Returns `text/event-stream` chunks + final `done: true` event; conversational greetings & emergencies bypass Gemini API call. | **Implemented** |
| **FR-012** | P0 | AI Guardrails | Enforce 6-layer pre-model guardrail blocking jailbreaks, coding, math, and off-topic queries while supporting EN/Hindi/Hinglish medical follow-ups. | Off-topic queries return domain refusal with `0` Gemini calls; `validateAiOutput` blocks leaked code/prompts. | **Implemented** |
| **FR-013** | P0 | AI Safety & Drugs | Screen queries against 14-drug catalog, 7 high-risk interaction pairs, 3 allergy classes, and inject India helplines (`112`/`108`/`14416`). | High-risk drug combinations trigger warning context; max `1` follow-up question (`0` on emergency). | **Implemented** |
| **FR-014** | P0 | AI Fallback | Retry primary `gemini-2.5-flash` on transient errors (`maxRetries=2`) and switch once to `gemini-3.5-flash-lite` ONLY on pre-stream `429`/quota exhaustion. | Never falls back on `400`/`401`/`403`/`5xx` or mid-stream; masks API keys in logs/telemetry. | **Implemented** |
| **FR-015** | P0 | AI Quotas | Track and enforce per-user daily limits resetting at `00:00 IST` in `AiDailyUsage` (`3` analyses, `30` chatbot, `20` report-chat). | Exceeding daily allowance returns `HTTP 429` with IST reset timestamp; identical report SHA-256 deduplicates; failed extraction refunds slot. | **Partially Implemented** (`/api/ai/chat` calls `checkAndIncrementReportChat` instead of `checkAndIncrementChatbot`) |
| **FR-016** | P0 | Report Analyzer | Parse multi-page FlateDecode PDFs using pure-JS `pako` + CMap decoding without native binary dependencies. | Extracts text from multi-page lab PDFs cleanly and repairs numeric/decimal kerning artifacts. | **Implemented** |
| **FR-017** | P1 | Report Analyzer | Extract text accurately from uploaded `.png`/`.jpg` scanned diagnostic report images. | Image uploads extract legible biomarker text via real OCR or vision AI rather than raw UTF-8 byte regex scan. | **Partially Implemented** (Frontend `pdfParser.ts` scans ASCII bytes only) |
| **FR-018** | P0 | Report Analyzer | Extract up to 27 biomarkers, respect lab reference ranges, and calculate deterministic health score with `< 3` biomarker completeness floor. | `< 3` verified parameters returns `healthScore: null`; `>= 3` returns `max(40, min(100, 100 - 14*outOfRange - 4*needsReview))`. | **Implemented** |
| **FR-019** | P0 | Report Analyzer | Provide context-locked Report Chat (`POST /api/ai/report-chat`) scoped strictly to an authenticated patient's saved `MedicalReport`. | Rejects cross-user `reportId` (`403`/`404`) and unauthenticated callers (`401`). | **Implemented** |
| **FR-020** | P1 | AI Safety | Sanitize and verify external medical citation domains against trusted registry (`who.int`, `icmr.gov.in`, `mohfw.gov.in`, etc.). | Only verified URLs (max 2) are returned; fabricated PMIDs/URLs stripped. | **Partially Implemented** (`medicalSourceVerifier.js` built/tested in isolation, not wired into `clinicalAiEngine.js`) |
| **FR-021** | P0 | Report Vault | Create, list, view, and delete structured AI reports (`medicalreports`) with per-doctor sharing & revocation. | Owner can share/revoke `doctorId`; non-owners blocked (`403`). | **Implemented** |
| **FR-022** | P1 | Health Records | Upload, persist, and retrieve general patient health documents (prescriptions, imaging, discharge summaries) in cloud database/storage. | Documents persist across browsers/devices in MongoDB rather than single-browser `localStorage` (`fileUrl: '#'`). | **Partially Implemented** (Frontend `localStorage` only) |
| **FR-023** | P1 | Health Timeline | Display unified chronological timeline of appointments, lab analyses, prescriptions, profile events, and orders. | `/patient/timeline` renders merged reverse-chronological timeline dynamically. | **Implemented** |
| **FR-024** | P0 | Doctor Discovery | Discover `APPROVED` doctors via GPS Haversine distance (`1–100 km`), city, pincode, specialty, and live date-slot availability. | Pending/rejected/suspended doctors never appear in `GET /api/doctors*`; booked slots show disabled. | **Implemented** |
| **FR-025** | P0 | Appointments | Book appointments atomically, preventing double-booking of the same doctor/date/time across concurrent requests. | Partial unique index `{ doctorId, date, time }` (`activeSlot: true`) returns `HTTP 409` on concurrent duplicate booking. | **Implemented** |
| **FR-026** | P0 | Appointments | Allow patients to grant/revoke `sharedReportIds` on an appointment (`PATCH /api/appointments/:id/consent`) and manage status transitions. | Doctors view only reports linked in `sharedReportIds` or `sharedDoctors`; cancellation frees `activeSlot=false`. | **Implemented** |
| **FR-027** | P0 | Doctor Portal | Provide Doctor Dashboard (Pending/Confirmed/History/SharedReports tabs), Accept/Reject/Complete workflows, and profile/schedule editor. | Doctor cannot modify own `verificationStatus`; status changes generate audit logs. | **Implemented** |
| **FR-028** | P1 | Prescriptions | Issue structured consultation prescriptions (`POST /api/prescriptions`) backed by MongoDB & dynamically populated patient clinical context. | Enforce `authorize('DOCTOR', 'ADMIN')` on creation and bind real `Patient`/`HealthId` allergies/blood group in `Consultation.tsx`. | **Partially Implemented** (`POST` lacks `DOCTOR` guard; left sidebar in `Consultation.tsx` uses hardcoded demo fields) |
| **FR-029** | P0 | Admin Portal | Authenticate Admins at `/admin/login` with dedicated cookie/JWT, IP+email rate limit, and enforce 5-role RBAC matrix (`SUPER_ADMIN` etc.). | Non-admin JWT rejected with `HTTP 403`; `VERIFICATION_ADMIN` blocked from `/api/admin/ai-monitoring`. | **Implemented** |
| **FR-030** | P0 | Admin Doctor Ops | Review pending doctor applications (`/api/admin/doctors/pending`) and execute `APPROVED`, `REJECTED` (reason required), or `INFO_REQUESTED`. | Approval flips `User` + `Doctor` atomically to `APPROVED`, logs audit entry, and creates user notification. | **Implemented** |
| **FR-031** | P0 | Admin Oversight | View live DB health, collection counts, storage telemetry, AI fallback status, analytics, support tickets, notifications, and settings. | Returns `DISCONNECTED` and `'Unavailable'` honestly if Atlas is unreachable; `/reports` & `/health-records-oversight` exclude raw medical text. | **Implemented** |
| **FR-032** | P1 | Admin Ops Tooling | Execute audited read-only database backups and confirmation-gated selective cleanup of Patient/Doctor records (`clean-reset-patients-doctors.js`). | Backup JSON verified on persistent disk (`collections` + `indexes`) prior to gated `--confirm-db=test` execution; `ADMIN` & `systemsettings` remain untouched. | **Implemented** |
| **FR-033** | P0 | Support & Notices | Enable Patients/Doctors to submit support tickets (`/api/support/tickets`) and receive Admin responses + platform broadcasts. | Tickets persist in `supporttickets`; maintenance announcements broadcast via `platformnotifications`. | **Implemented** |
| **FR-034** | P2 | Pharmacy (V3) | Enable partner pharmacy signup, catalog management, prescription fulfillment, and online checkout. | Real partner accounts, live inventory pricing, and payment gateway webhook verification. | **Partially Implemented / Gated** (`COMING_SOON` when `VITE_PATIENT_MVP_ONLY=true`; hardcoded catalog + simulated `payment.ts`) |
| **FR-035** | P2 | Ambulance (V4) | Enable emergency ambulance dispatch with real driver assignment, fleet tracking, and live GPS updates. | Real `AMBULANCE_PARTNER` dispatching without hardcoded mock vehicle/driver defaults. | **Partially Implemented / Gated** (`COMING_SOON` in MVP; controller uses hardcoded `amb_1` mock driver/vehicle) |
| **FR-036** | P3 | Telehealth | Support integrated encrypted WebRTC live video consultations between Doctor and Patient for `Video` bookings. | Doctor and Patient join live video/audio room from `/doctor/consultation/:id` and `/patient/appointments`. | **Planned** (Badge/UI label only) |
| **FR-037** | P3 | Hospital Ecosystem (V5) | Provide multi-doctor hospital & clinic group administration (`Hospital & Healthcare Ecosystem Admin`). | Hospital admin role manages roster of clinics, doctors, and shared diagnostics. | **Planned** |

---

## 17. Non-Functional Requirements

| ID | Category | Priority | Requirement & Measurable Target | Verification Method / Codebase Evidence | Status |
|---|---|---|---|---|---|
| **NFR-001** | Performance (AI) | P0 | Stream Chatbot A tokens cleanly with `15s` Gemini request timeout (`GEMINI_TIMEOUT_MS=15000`); instant replies (`0` LLM calls) for greetings/emergencies; `20s` timeout for Report Chat. | Code inspection (`clinicalAiEngine.js`, `aiService.js`); `test-clinical-intelligence-33.js` | **Implemented** |
| **NFR-002** | Performance (DB) | P0 | Fast MongoDB connection probing (`serverSelectionTimeoutMS=5000`, `connectTimeoutMS=10000`) and 60s in-memory patient clinical context TTL cache (`MAX_CACHE_ENTRIES=200`). | Code inspection (`db.js`, `patientContextManager.js`) | **Implemented** |
| **NFR-003** | Reliability / Fallback | P0 | Automatic single quota fallback (`gemini-2.5-flash` → `gemini-3.5-flash-lite`) without client retries on pre-stream `429` errors. | `test-gemini-fallback.js`, `test-model-connection.js` | **Implemented** |
| **NFR-004** | Availability | P1 | Transparent local resilient fallback store (`.local_db.json` with 250ms debounce) for non-critical dev continuity, while never reporting fake healthy DB telemetry when MongoDB is disconnected. | `mongoDbService.js`, `adminController.js`, `test-admin-panel.js` | **Implemented** |
| **NFR-005** | Security (Auth & Crypto) | P0 | Hash passwords with `bcryptjs` (cost factor `12`; `10` for OTPs), sign JWTs (`7d` expiry) via custom `JWT_SECRET`, and separate `token` vs `admin_token` `httpOnly` cookies (`SameSite`/`Secure`). | `User.js`, `otpService.js`, `authController.js`, `adminController.js` | **Implemented** (Warning fallback secret exists in `env.js` if `JWT_SECRET` env var omitted) |
| **NFR-006** | Security (Input & HTTP) | P0 | Enforce 10MB JSON body limit, strip `$` operators and `__proto__`/`constructor`/`prototype` keys on `req.body`/`req.query`, set `nosniff`, `DENY`, `strict-origin-when-cross-origin`, and strict CORS origin whitelist. | `server.js` (`sanitizeObjectKeys`), `test_adversarial_security_audit.js` | **Implemented** (`req.params` sanitization & `protect` on `/api/ai/metrics` remain improvement targets) |
| **NFR-007** | Security (Abuse Control) | P0 | Rate-limit Admin login (`8/15m` per IP+email), JHID emergency lookup (`30/10m`, 4-miss lockout), and AI requests (`10/min` per IP/user). | `adminController.js`, `healthIdSecurityMiddleware.js`, `aiController.js` | **Implemented** (In-memory limits reset per Render instance; standard `/api/auth/login` relies on per-account lock rather than IP limiter) |
| **NFR-008** | Privacy & Data Minimization | P0 | Never expose raw lab summaries, parameters, passwords, API keys, or DB credentials in Admin oversight, Emergency lookup, telemetry, or logs. | `getHealthRecordsOversight`, `listMedicalReportsMetadataAdmin`, `sanitizeApiErrorMessage`, `config.db.getMaskedUri()` | **Implemented** |
| **NFR-009** | Integrity & Concurrency | P0 | Prevent duplicate bookings via DB partial unique index; enforce atomic registration across User+Profile collections with compensating rollback on non-replica clusters. | `Appointment.js`, `identityRegistrationService.js`, `test-connected-workflow.js`, `test-unified-identity.js` | **Implemented** |
| **NFR-010** | Maintainability | P1 | Enforce TypeScript strict build (`tsc -b && vite build`), `oxlint` (`0` errors policy), and modular separation (`routes/`, `controllers/`, `services/`, `models/`). | `Frontend/package.json` (`build`, `lint`) | **Implemented** |
| **NFR-011** | Observability | P1 | Persist security/clinical events (`AuditLog`) and track AI telemetry (`getGeminiFallbackTelemetry`, per-user token/model counts in `AiDailyUsage`). | `auditService.js`, `AiDailyUsage.js`, `AdminSecurityLogs.tsx`, `AdminAiMonitoring.tsx` | **Implemented** |
| **NFR-012** | Cost Control | P0 | Zero-token fast-path filtering (`healthGuardrail.js` off-topic rejection) + strict daily IST quotas (`3` reports, `30` chat, `20` report chat). | `aiUsageService.js`, `test-ai-daily-usage.js`, `test-guardrail.js` | **Implemented** |
| **NFR-013** | Automated Frontend QA | P1 | Achieve automated unit/integration/E2E test coverage across critical Frontend flows (`Signup`, `AIReportAnalyzer`, `DoctorDiscovery`, `AdminLogin`). | `Frontend/tests/` currently empty (`.gitkeep` only) | **Planned / Gap** |

---

## 18. Technical Architecture Overview

```
+-------------------------------------------------------------------------+
|                    CLIENT TIER (Vercel — Global CDN)                    |
|  https://jivexa-mvp.vercel.app/                                         |
|  React 19.2.8 + TypeScript ~6.0.2 + Vite 8.2.0 + React Router DOM 7.18  |
|  Styling: Custom CSS Design Tokens (variables.css / global.css)         |
|  PDF Pre-Parse: Pure-JS pako FlateDecode / CMap                         |
+------------------------------------+------------------------------------+
                                     | HTTPS REST + SSE + Credentials Cookies
                                     v
+-------------------------------------------------------------------------+
|                  APPLICATION TIER (Render Web Service)                  |
|  https://jivexa-main.onrender.com                                       |
|  Node.js + Express 4.22.2 (backend/src/server.js)                       |
|  Security: CORS Allowlist, Sanitizer, JWT + Isolated Admin Cookie RBAC  |
|  AI Orchestration: Clinical Engine, Guardrail, Medication Rules,        |
|    27-Biomarker Deterministic Extractor, IST Usage Tracker              |
+------------------+-----------------------------------+------------------+
                   |                                   |
    Mongoose 9.13.1| (MongoDB Wire / TLS)              | @google/generative-ai ^0.24.1
                   v                                   v
+--------------------------------------+  +-------------------------------+
|       DATA TIER (MongoDB Atlas)      |  |    EXTERNAL AI & SERVICES     |
|  Cluster: *.tvtkwsq.mongodb.net      |  |  - Google Gemini API:         |
|  Active Production DB: `test`        |  |    Primary: gemini-2.5-flash  |
|  16 Collections, 62 Indexes          |  |    Fallback: gemini-3.5-      |
|  Fallback (Dev/Offline):             |  |      flash-lite (429 only)    |
|    `.local_db.json` (git-ignored)    |  |  - BigDataCloud Geocode API   |
|  Persistent Backups: `backend/backup`|  |    (Client reverse-geocode)   |
+--------------------------------------+  |  - Nodemailer SMTP (optional) |
                                          +-------------------------------+
```

* **Frontend Architecture:** SPA served via `vercel.json` catch-all rewrite (`/(.*) -> /index.html`). State managed via 4 React Contexts (`ThemeContext`, `AuthContext`, `HealthDataContext`, `CartContext`). Supports local Vite proxy (`/api -> http://127.0.0.1:4000`) and resilient multi-URL candidate fallback (`safeFetchWithFallback`).
* **Backend Architecture:** Modular layered Express monolith (`server.js` → `routes/` → `middleware/` → `controllers/` → `services/` → `models/`).
* **Environment Management:** All secrets (`MONGO_URI`, `JWT_SECRET`, `GEMINI_CHATBOT_API_KEY`, `GEMINI_REPORT_API_KEY`, `GEMINI_API_KEY`, `ADMIN_SETUP_KEY`, SMTP credentials) reside strictly in backend environment variables (Render Dashboard / git-ignored `.env`), never embedded in `Frontend/.env.*` or client bundles.

---

## 19. API and Integration Requirements

### 19.1 Verified Backend API Route Groups

| Prefix | Router File | Auth Requirement | Primary Purpose |
|---|---|---|---|
| `/api/health`, `/` | `server.js` | Public | Live Atlas ping, OTP flag status, active/upcoming MVP capabilities |
| `/api/auth`, `/user` | `authRoutes.js` | Public (login/signup/OTP) + `protect` (profile/sessions/audit/photo) | Unified login/signup, patient/doctor signup, profile CRUD, sessions |
| `/api/doctors` | `doctorRoutes.js` | Public | Approved doctor list, Haversine GPS nearby search, detail, open slots |
| `/api/doctor` | `doctorAuthRoutes.js` | `protect`, `authorize('DOCTOR')` | Own doctor profile, doctor dashboard, patient-shared records |
| `/api/appointments` | `appointmentRoutes.js` | `protect` (+ `PATIENT` on `/consent`) | Booking, listing, status updates, consent sync, cancellation |
| `/api/prescriptions` | `prescriptionRoutes.js` | `protect` *(missing `DOCTOR` gate on POST)* | Issue/list/view/update prescriptions |
| `/api/health-id` | `healthIdRoutes.js` | `protect` (`/` & `/me`); `emergencyLookupSecurityGuard` (`/search`) | JHID creation, card retrieval, anti-enumeration emergency lookup |
| `/api/ai` | `aiRoutes.js` | `optionalProtect` (`/chat`, `/analyze-report`, `/usage`, `/upgrade`), `protect` (`/report-chat`, `/conversations*`, `/reports*`), *Open* (`/metrics`) | SSE Chatbot A & B, PDF lab analyzer, report vault & sharing, conversations |
| `/api/support` | `supportRoutes.js` | `protect` | User support ticket submission and history |
| `/api/admin` | `adminRoutes.js` | Public (`/auth/setup`, `/auth/login`) + `protect`, `authorize('ADMIN')` + `authorizeAdminPermission` | Dedicated admin auth, 5-role RBAC, full platform & doctor verification operations |
| `/api/pharmacy` | `pharmacyRoutes.js` | `protect` | Order CRUD *(MVP feature-gated on frontend; hardcoded partner defaults)* |
| `/api/ambulance` | `ambulanceRoutes.js` | `protect` | Request CRUD *(MVP feature-gated on frontend; mock dispatch defaults)* |

### 19.2 External Integrations Matrix

| Integration | Direction / Usage | Status | Notes |
|---|---|---|---|
| **Google Gemini (`@google/generative-ai`)** | Backend → Google AI API | **Implemented** | Dual engine isolation (`chatbotAi` & `reportAi`), streaming & non-streaming, quota fallback |
| **MongoDB Atlas (Mongoose `9.13.1`)** | Backend ↔ Atlas Cluster | **Implemented** | Live production DB `test`; Render outbound CIDRs allowlisted in Atlas Network Access |
| **Vercel SPA Hosting** | GitHub → Vercel CDN | **Implemented** | Serves `Frontend/dist` at `https://jivexa-mvp.vercel.app/` |
| **Render Web Service Hosting** | GitHub → Render Node Runtime | **Implemented** | Serves `backend/src/server.js` at `https://jivexa-main.onrender.com` |
| **BigDataCloud Reverse Geocoding** | Frontend → `api.bigdatacloud.net` | **Implemented** | Converts browser geolocation coords to city/locality string in Patient Dashboard |
| **Nodemailer SMTP** | Backend → SMTP Server | **Unverified / Fallback** | Falls back to `CONSOLE_LOGS_ONLY` if `SMTP_USER`/`SMTP_PASS` unconfigured in environment |
| **Payment Gateway (Razorpay/Stripe)** | Checkout / Pro Upgrade | **Planned / Mocked** | `Frontend/src/services/payment.ts` is simulated; `/api/ai/upgrade` mutates memory only |
| **ABDM / ABHA Sandbox / Live API** | Government Health ID Sync | **Planned** | JHID is proprietary (`JIV-*`), not connected to NHA ABDM APIs |

---

## 20. Database and Data Management Requirements

### 20.1 Complete MongoDB Collection Architecture (16 Collections in `test`)

| Collection | Mongoose Model | Role Ownership & Key Relationships | Key Indexes Preserved |
|---|---|---|---|
| `users` | `User` | Unified auth root (`_id`, `role`, `roleId`, `email`, `adminRole`, `doctorVerification`, `professionalDetails`) | `email` (unique), `role`, `roleId`, `isActive`, `healthId`, `professionalDetails.location` (`2dsphere`, sparse) |
| `patients` | `Patient` | Dedicated Patient profile (`userId` → `users._id` unique, `patientId`, `healthId`, demographics, allergies, emergency contacts) | `_id`, `userId` (unique), `patientId`, `healthId` |
| `doctors` | `Doctor` | Dedicated Doctor profile (`userId` → `users._id` unique, `doctorId`, NMC/council, `verificationStatus`, clinic geo, slots, fee) | `_id`, `userId` (unique), `doctorId`, `specialization` |
| `healthids` | `HealthId` | Portable Emergency ID (`userId` → `users._id`, `healthId` unique `JIV-*`, `emergencyAccessToken` `emg_*`) | `healthId` (unique), `userId`, `emergencyAccessToken` (4 indexes) |
| `appointments` | `Appointment` | Patient–Doctor bookings (`patientId`, `doctorId`, `date`, `time`, `activeSlot`, `status`, `sharedReportIds`) | Partial unique `{ doctorId: 1, date: 1, time: 1 }` (`activeSlot: true`), `patientId`, `doctorId`, `date`, `status` (6 indexes) |
| `medicalreports` | `MedicalReport` | Parsed lab reports (`patientId`, `parameters`, `healthScore`, `summaryCounts`, `sharedDoctors[]`) | `_id`, `patientId`, plus schema indexes (4 indexes) |
| `prescriptions` | `Prescription` | Issued consultation medications (`patientId`, `doctorId`, `appointmentId`, `medications[]`) | `patientId`, `doctorId` (3 indexes) |
| `conversations` | `Conversation` | Chatbot A threads (`userId`, `title`, `messages[]`, `lastUpdated`) | `userId`, `lastUpdated` (3 indexes) |
| `aidailyusages` | `AiDailyUsage` | IST daily AI usage & SHA-256 `reportHashes` (`userId`, `dateKey`) | Unique compound `{ userId: 1, dateKey: 1 }` (4 indexes) |
| `sessions` | `Session` | Multi-device JWT sessions (`sessionId` unique, `userId`, `device`, `ip`, `isRevoked`, `expiresAt`) | `sessionId` (unique), TTL on `expiresAt` (`expires: 0`), `{ userId, isRevoked, lastActive }` (6 indexes) |
| `auditlogs` | `AuditLog` | Security & operational audit trail (`actorId`, `actorRole`, `action`, `targetType`, `targetId`, `details`, `ip`) | `actorId`, `action`, `targetId`, `{ actorId: 1, createdAt: -1 }` (5 indexes) |
| `supporttickets` | `SupportTicket` | User help requests (`ticketNumber`, `userId`, `userRole`, `category`, `priority`, `status`, `adminResponse`) | `ticketNumber`, `userId`, `userRole`, `status` (5 indexes) |
| `platformnotifications` | `PlatformNotification` | System broadcasts & user notices (`type`, `targetAudience`, `targetUserId`) | `type`, `targetAudience`, `targetUserId` (4 indexes) |
| `ambulancerequests` | `AmbulanceRequest` | Emergency dispatch requests (`patientId`, `ambulanceId`, coordinates, status) | `patientId`, `ambulanceId` (3 indexes) |
| `pharmacyorders` | `PharmacyOrder` | Medicine orders (`patientId`, `pharmacyId`, `items[]`, `prescriptionId`, status) | `patientId`, `pharmacyId` (3 indexes) |
| `systemsettings` | `SystemSetting` | Global singleton platform flags (`_id: 'global_platform_settings'`, `maintenanceMode`, registration toggles, `requireNmcVerification`) | `_id` (1 index) |

### 20.2 Data Management, Backup & Cleanup Controls

* **Ephemeral vs. Persistent Backup Rule:** Render container storage is ephemeral; production backups (`backend/backup/*.json`, git-ignored) must always be generated and validated on persistent external/local storage before any administrative data maintenance.
* **Selective Clean Reset Controls (`backend/scripts/clean-reset-patients-doctors.js`):** Supports read-only audit + full snapshot backup (`collections` + `indexes`), verifies JSON/count integrity, and gates selective deletion behind `--execute-clean-reset --confirm-db=<dbName> --backup-file=<path>`, strictly preserving `ADMIN` users, `systemsettings`, admin sessions/audit logs, system announcements, and all 62 database indexes.

---

## 21. Security and Privacy Requirements

### Implemented Controls
* Password hashing via `bcryptjs`; 5-attempt / 15-min lockout on user and admin login.
* Isolated `admin_token` cookie checked exclusively on `/api/admin` routes, preventing Patient/Doctor browser cookies from leaking into Admin sessions.
* Active session revocation stored in MongoDB (`sessions`) and validated in `protect` middleware.
* Role guards (`authorize`) and 5-role granular admin permissions (`authorizeAdminPermission`).
* Request sanitization stripping Mongo `$` operators and prototype pollution keys on `req.body` / `req.query`, plus security HTTP headers (`nosniff`, `DENY`, `XSS-Protection`, `strict-origin-when-cross-origin`).
* Strict API error scrubbing (`sanitizeApiErrorMessage`) removing `AIza*`, `AQ.*`, `key=`, and `Bearer` substrings.
* Zero raw medical payload exposure inside Admin `/health-records-oversight` and `/reports` endpoints.

### Identified Security Gaps & Remediation Backlog (Codebase-Verified)
1. **`GET /api/ai/metrics` Unprotected:** Exposes fallback/request telemetry publicly without `protect` or `authorize('ADMIN')` (`aiRoutes.js`), unlike `/api/admin/ai-monitoring` which is secured.
2. **`POST /api/prescriptions` Weak RBAC:** Lacks `authorize('DOCTOR', 'ADMIN')` middleware, allowing any authenticated user to call the endpoint.
3. **`POST /api/auth/logout` Without `protect`:** Does not resolve `req.currentSessionId` from JWT unless caller passes `sessionId` in request body.
4. **`req.params` Not Sanitized:** `sanitizeObjectKeys` filters `req.body` and `req.query` only.
5. **Default Fallback `JWT_SECRET` in Code:** `env.js` keeps a static development fallback secret string if `JWT_SECRET` is omitted from environment variables (production must always supply a custom high-entropy `JWT_SECRET`).
6. **UI-Only Security Toggles:** 2FA, Biometric Lock, and Account Deletion in `PatientSettings.tsx` lack backend enforcement endpoints.

---

## 22. Healthcare Data Consent Requirements

* **Consent-Scoped Doctor Sharing:** Patient reports in `medicalreports` are private by default (`patientId === req.user._id`). Doctors only gain read access when explicitly named in `report.sharedDoctors` (`POST /api/ai/reports/:id/share`) or linked via `appointment.sharedReportIds` (`POST /api/appointments` or `PATCH /api/appointments/:id/consent`). Patients can revoke consent anytime (`DELETE /api/ai/reports/:id/share/:doctorId` or appointment consent update).
* **Verification Gate Before Doctor Data Access:** Pending/rejected/suspended doctors cannot receive patient bookings or access patient data.
* **Emergency Level-1 Exception Handling:** Public JHID emergency lookup strictly returns sanitized life-safety metadata (`Blood Group`, `Allergies`, `Chronic Conditions`, `Current Medications`, `Emergency Contact`), isolating full lab PDFs, chat conversations, and credentials.
* **Admin Clinical Blindness:** Admin oversight endpoints return counts, consent timestamps, doctor names, and alert flags only—explicitly excluding biomarker tables, extracted lab values, and clinical interpretations.
* **Regulatory Certification Boundary:** JIVEXA Health does **not** currently hold external HIPAA, ISO 27001, SOC 2, or NHA ABDM compliance certifications; no unverified regulatory compliance claims are made in this specification.

---

## 23. AI Safety and Reliability Requirements

* **Strict Non-Diagnostic Positioning:** Mandatory educational disclaimer attached to every lab report and clinical AI response (*not a medical diagnosis or substitute for physician evaluation*).
* **Deterministic Grounding & Zero-Fabrication Guardrails:**
  * Report scoring uses deterministic math (`CLINICAL_PARAMETER_RULES` + `calculateDeterministicHealthScore`), never LLM guesses.
  * Reports with `< 3` verified biomarkers intentionally return `healthScore: null`.
  * Missing AI keys return `AI_NOT_CONFIGURED` rather than synthetic mock clinical answers.
* **Domain & Emergency Isolation:** Off-topic prompts are refused before hitting Gemini (`healthGuardrail.js`); emergency keywords immediately trigger India helplines (`112`, `108`, `102`, `14416`, `1800-116-117`) without waiting for LLM latency.
* **Medication Interaction Guard:** High-risk drug combinations and common cross-reactive allergy patterns inject explicit safety warnings into AI clinical context.
* **Quota Fallback Predictability:** Quota exhaustion seamlessly shifts pre-stream calls from `gemini-2.5-flash` to `gemini-3.5-flash-lite` without silent corruption or mixed-model half-streamed sentences.
* **Known AI Pipeline Gap:** `medicalSourceVerifier.js` (trusted medical domain allowlist) and `reportInterpretationEngine.js` (critical threshold enrichment) are built and unit-tested (`test_suite_phase6.js`) but remain unwired from the active `clinicalAiEngine.js` runtime (`medical_sources: []`).

---

## 24. Testing and Quality Assurance

| Layer | Existing Tooling & Suites | Verification Coverage | Gaps |
|---|---|---|---|
| **Backend Automated Suites (24 Scripts)** | `test-admin-panel.js` (54 assertions), `test-connected-workflow.js` (39 assertions), `test-patient-doctor-mvp.js` (42 assertions), `test-nearby-doctors.js` (41 assertions), `test-unified-identity.js` (14 scenarios), `test-ai-daily-usage.js`, `test-gemini-fallback.js`, `test-clinical-intelligence-33.js`, `test-guardrail.js`, `test_suite_phase6.js`, `test_adversarial_security_audit.js`, `test_independent_report_verification.js`, `test_jhid_anti_enumeration.js`, `test_jhid_security_and_flow.js`, `test_report_vault_security.js`, `test-dual-chatbots.js`, `test-gemini-connection-and-suggestions.js`, `test-gemini-suite.js`, `test-backend-suite.js`, `test-health-id-suite.js`, `test-medical-ai-suite.js`, `test-model-connection.js`, `test-report-analyzer-scoring.js`, `test-sessions-suite.js` | Covers Auth, RBAC, Admin, Workflows, GPS, Unified Identity, Quotas, Gemini Fallback, Guardrails, Adversarial Pen-Tests, JHID Anti-Enumeration, Report Vault Security, Scoring | Uses isolated local/mock stores for several integration tests alongside targeted Atlas verification; no unified CI GitHub Actions runner observed blocking PRs |
| **Frontend Static Checks** | `npm run build` (`tsc -b && vite build`), `npm run lint` (`oxlint`) | Verified TypeScript compilation and zero lint errors | No automated unit, integration, or Playwright/Vitest E2E test suites exist (`Frontend/tests/` empty) |

---

## 25. Production Readiness Criteria

To transition JIVEXA Health OS from **MVP / Production Validation** to **General Availability (GA)**, the following gating criteria apply:

| Gate | Requirement | Current State |
|---|---|---|
| **G-01** | Fix `/api/ai/chat` daily counter bug (`checkAndIncrementChatbot` vs `checkAndIncrementReportChat`) | **Open Defect** |
| **G-02** | Secure `GET /api/ai/metrics` with `protect + authorize('ADMIN')` and restrict `POST /api/prescriptions` to `DOCTOR`/`ADMIN` | **Open Security Gap** |
| **G-03** | Enforce real `Patient`/`HealthId` loading in `DoctorConsultation.tsx` sidebar (remove mock text) & bind `POST /api/auth/logout` session extraction | **Open Integrity Gap** |
| **G-04** | Configure production SMTP (`SMTP_HOST`/`USER`/`PASS`) and enable `OTP_ENABLED=true` if email verification is required at signup | **Unverified / Launch Disabled** |
| **G-05** | Migrate AI/auth in-memory rate limiters & `upgradeUserPro` state from RAM maps to MongoDB/Redis for multi-instance Render scaling | **Open Scaling Gap** |
| **G-06** | Add cloud binary storage + true multimodal/OCR extraction for scanned lab images and general Health Records | **Partial (`localStorage` / ASCII byte fallback)** |
| **G-07** | Implement automated Frontend E2E tests (Playwright) covering critical Patient/Doctor/Admin flows and wire `medicalSourceVerifier.js` | **Open QA Gap** |
| **G-08** | Enforce persistent MongoDB Atlas backups & Render dedicated/region CIDR allowlisting (`MONGO_URI` pointing to validated production cluster) | **Operational Process Established** |

---

## 26. Business Model and Monetization *(PROPOSED — NOT IMPLEMENTED)*

> **Important Disclosure:** Everything in this section represents **proposed commercial architecture** for investor/partner alignment. Aside from an in-memory `tokenUsageService` quota counter (`10,000` tokens free tier), an unauthenticated demo endpoint `POST /api/ai/upgrade`, and a simulated `payment.ts` helper, **no commercial billing, subscriptions, Razorpay/Stripe checkout, or revenue recognition is currently implemented.**

| Proposed Revenue Stream | Target Persona | Proposed Offering | Codebase Readiness |
|---|---|---|---|
| **B2C Freemium / JIVEXA Plus** | Patients | Higher daily AI Report Analyzer & Chatbot quotas, multi-member family vault, longitudinal biomarker tracking | Proposed (`AiDailyUsage` quota system can parameterize tier limits cleanly) |
| **Doctor SaaS & Discovery Boost** | Verified Doctors & Clinics | Clinic scheduling workspace, verified badge, automated follow-up analytics, optional featured directory placement | Proposed (Core Doctor portal & `slotDurationMinutes`/fees already exist) |
| **Consultation Convenience / Platform Fee** | Patients / Clinics | Booking platform fee or payment collection split for `In-Person` and future `Video` teleconsultations | Proposed (`consultationFee` modeled; real payment gateway required) |
| **Ecosystem Transaction Commission (V3–V4)** | Partner Pharmacies & Ambulance Fleets | Order fulfillment commission on prescriptions (`pharmacyorders`) and emergency dispatch coordination (`ambulancerequests`) | Proposed / Planned (`COMING_SOON` V3/V4) |

---

## 27. Product KPIs and Success Metrics

| Category | Metric | Source / Tracking Status | Proposed Target Benchmark (90-Day Post-Launch) |
|---|---|---|---|
| **Acquisition & Activation** | Registered Patients, Completed Onboarding Rate, JHID Generation Rate | **Tracked** (`users`, `patients`, `healthids`, `GET /api/admin/analytics`) | `>= 80%` onboarding completion; `100%` JHID provisioning |
| **Doctor Supply & Trust** | Verified Approved Doctors vs. Pending Queue, Median Verification SLA | **Tracked** (`doctors.verificationStatus`, `doctorVerification.verifiedAt`) | `< 24h` verification turnaround for valid NMC applicants |
| **Clinical Engagement** | Reports Analyzed/Day, Chatbot Queries/Day, Appointment Booking & Completion Rate | **Tracked** (`AiDailyUsage`, `medicalreports`, `appointments`) | `>= 25%` report-to-appointment conversion; `< 5%` booking failures |
| **AI Reliability & Safety** | Primary vs. Fallback Model Ratio, Pre-Model Guardrail Block Rate, AI Error/Timeout Rate | **Tracked** (`getGeminiFallbackTelemetry`, `/api/admin/ai-monitoring`) | `>= 99%` AI availability across primary + fallback; `0` secret/prompt leaks |
| **Platform Health** | MongoDB Atlas Uptime, API `5xx` Error Rate, Mean DB Query Latency | **Tracked** (`/api/health`, `/api/admin/health`) | `>= 99.5%` uptime during active hours |

---

## 28. Release and Launch Strategy

| Phase | Target Scope | Activation Flags / Configuration | Exit Criteria |
|---|---|---|---|
| **Phase 1: Controlled Production Validation (Current)** | Patient MVP + Verified Doctor Portal + Centralized Admin Governance | `VITE_PATIENT_MVP_ONLY=true`, `OTP_ENABLED=false` | Clean production `test` DB reset verified, live registrations tested, Admin workflows active |
| **Phase 2: Hardening & Clinical Trust GA** | Resolve P0/P1 codebase gaps (chatbot quota counter bug, `/api/ai/metrics` & prescription RBAC, true OCR & cloud file vault, SMTP + OTP verification) | `OTP_ENABLED=true`, real SMTP + S3/Object Storage | Security audit re-passed; Frontend E2E suite green |
| **Phase 3: Telehealth & Monetization** | Integrated WebRTC Video Consultations + Razorpay/Stripe consultation & subscription payments | Payment webhooks + `Room`/signaling infra | Successful paid consultation settlement & live video test |
| **Phase 4: Connected Care Ecosystem (V3–V5)** | Enable Partner Pharmacy Marketplace (V3), Live GPS Ambulance Dispatch (V4), and Hospital Group Admin (V5) | `VITE_PATIENT_MVP_ONLY=false`, partner onboarding workflows active | End-to-end fulfillment tests across Pharmacy & Ambulance partners |

---

## 29. Risks and Dependencies

| Risk / Dependency | Category | Severity | Mitigation Strategy |
|---|---|---|---|
| **Gemini API Quota Exhaustion / Provider Outage** | External Dependency | High | Automated `gemini-2.5-flash` → `gemini-3.5-flash-lite` quota fallback + IST daily per-user caps + deterministic lab extraction usable independently |
| **Clinical Hallucination / Unsafe Medical Advice** | Clinical / Legal | Critical | 6-layer guardrail, deterministic biomarker scoring (`>= 3` floor), India helpline escalation, drug-interaction alerts, explicit non-diagnostic disclaimers |
| **Scanned Lab PDFs / Image-Only Reports Failing Extraction** | Product UX | High | Implement true multimodal Gemini Vision or OCR extraction pipeline for image/scan uploads instead of client UTF-8 text scanning |
| **Unauthenticated `/api/ai/metrics` & Weak `POST /api/prescriptions` RBAC** | Security | High | Immediately apply `protect + authorize('ADMIN')` and `authorize('DOCTOR', 'ADMIN')` middleware guards |
| **In-Memory Rate Limiters & `tokenUsageService` Reset on Render Redeploy** | Scalability | Medium | Migrate counters and upgrade state to MongoDB/Redis |
| **Single-Region Free/Starter Hosting Cold Starts & Ephemeral Disk** | Infrastructure | Medium | Keep persistent DB backups off-Render; monitor `/api/health`; avoid local `.local_db.json` reliance in multi-replica production |
| **Dynamic ISP IP Rotation Breaking Admin DB CLI Scripts** | Operations | Low | Run production DB scripts from Render Shell (if paid persistent/export-safe) or temporary allowlisted CIDR with cleanup |

---

## 30. Future Roadmap

1. **Immediate Hardening Patch (v1.1):** Fix `/api/ai/chat` daily usage counter (`checkAndIncrementChatbot`), lock `GET /api/ai/metrics` to Admins and `POST /api/prescriptions` to Doctors, hydrate real patient allergies/blood group inside `DoctorConsultation.tsx`, wire `medicalSourceVerifier.js` & `reportInterpretationEngine.js`, and wire `protect` on `/api/auth/logout`.
2. **Cloud Document Vault & Multimodal OCR (v1.2):** Upgrade `/patient/health-records` from browser `localStorage` to cloud object storage + MongoDB metadata, and add real Vision/OCR support for scanned lab images.
3. **Production OTP, 2FA, Account Deletion & Payment Gateway (v1.3):** Configure live SMTP delivery (`OTP_ENABLED=true`), implement backend-verified 2FA & self-service account erasure, and integrate Razorpay/Stripe.
4. **Live WebRTC Telehealth Consultations (v2.0):** Enable encrypted real-time video visits inside Doctor Consultation and Patient Appointments.
5. **Ecosystem Expansion (V3–V5):** Launch Pharmacy Delivery (`V3`), Ambulance Emergency Fleet (`V4`), Hospital Group Admin (`V5`), wearable vitals sync, and official **ABDM / ABHA** sandbox integration.

---

## 31. Out-of-Scope Features (For JIVEXA v1.0 Baseline)

The following items are explicitly **out of scope** for the current JIVEXA Health OS v1.0 MVP release:
* Definitive medical diagnosis, automated prescription authoring by AI, or autonomous clinical triage overriding emergency services.
* Official government ABHA / NHA Health Information Exchange live API synchronization.
* Real-time WebRTC video/audio streaming consultations.
* Live payment processing, insurance claim adjudication, or GST invoicing.
* Live third-party Pharmacy inventory sync (V3), real GPS ambulance fleet dispatch (V4), and multi-hospital tenant administration (V5).
* Native iOS / Android mobile apps or wearable Bluetooth/HealthKit SDK sync.

---

## 32. Glossary

| Term / Acronym | Definition |
|---|---|
| **ABDM / ABHA** | Ayushman Bharat Digital Mission / Ayushman Bharat Health Account (Government of India digital health framework; planned future alignment, not integrated in v1.0). |
| **Chatbot A / JIVEXA AI** | General conversational healthcare education assistant (`POST /api/ai/chat`), using `GEMINI_CHATBOT_API_KEY`. |
| **Chatbot B / Report Chat** | Context-locked assistant explaining a specific `MedicalReport` (`POST /api/ai/report-chat`), using `GEMINI_REPORT_API_KEY`. |
| **Deterministic Health Score** | Algorithmic `40–100` biomarker wellness index computed strictly from verified extracted parameters (`null` when `< 3` biomarkers verified). |
| **IST** | India Standard Time (`UTC+05:30`), used for midnight AI daily quota rollover. |
| **JHID** | JIVEXA Health ID (`JIV-YYYY-XXXXXX`), issued automatically to patients alongside a random `emg_*` emergency lookup token. |
| **MVP Mode (`VITE_PATIENT_MVP_ONLY`)** | Frontend feature gate controlling visibility of upcoming V3 Pharmacy & V4 Ambulance modules while keeping Patient, Doctor, and Admin modules active. |
| **NMC** | National Medical Commission (India medical practitioner registration authority verified during Doctor onboarding). |
| **RBAC** | Role-Based Access Control across `PATIENT`, `DOCTOR`, `ADMIN` (5 admin sub-roles), `PHARMACY`, and `AMBULANCE_PARTNER`. |
| **SSE** | Server-Sent Events (`text/event-stream`), used for incremental token streaming on AI endpoints. |

---

## 33. Document Version History

| Version | Date | Author | Summary of Changes |
|---|---|---|---|
| **v1.0** | 2026-12-02 | Product & Architecture Documentation Team (Audited from Repository) | Initial Master PRD consolidating actual implemented Patient, Doctor, Admin, JHID, AI Chatbot, Report Analyzer, Security, Database, API, QA, and Roadmap specifications across `D:\Jivexa`, reconciling legacy doc drift. |
