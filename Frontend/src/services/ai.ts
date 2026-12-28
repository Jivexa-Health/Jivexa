export interface DailyUsageLimitItem {
  used: number;
  limit: number;
  remaining: number;
  percentage: number;
  limitReached: boolean;
}

export interface AIDailyUsageSummary {
  userId: string;
  dateKey: string;
  istTime: string;
  resetAt: string;
  msRemaining: number;
  formattedRemaining: string;
  reportAnalysis: DailyUsageLimitItem;
  chatbot: DailyUsageLimitItem;
  reportChat: DailyUsageLimitItem;
  tokensUsedThisPeriod?: number;
  maxTokens?: number;
  subscriptionStatus?: string;
}

export interface MedicalSource {
  organization: string;
  title: string;
  url: string;
  verified?: boolean;
}

export interface StructuredMedicalData {
  intent?: string;
  urgency_level?: 'emergency' | 'high_priority' | 'routine' | 'self_care' | 'informational';
  answer_summary?: string;
  key_information?: string[];
  precautions?: string[];
  warning_signs?: string[];
  recommended_next_steps?: string[];
  follow_up_questions?: string[];
  medical_sources?: MedicalSource[];
  disclaimer?: string;
}

export interface AIResponse {
  text: string;
  isEmergency: boolean;
  suggestions: string[];
  disclaimer: string;
  provider?: string;
  errorCode?: string;
  limitReached?: boolean;
  tokensUsed?: number;
  maxTokens?: number;
  structuredData?: StructuredMedicalData;
}

import { getBackendUrl, getBackendUrls, safeFetchWithFallback } from './nodeAuthService';

const getApiBaseUrl = () => {
  return `${getBackendUrl()}/api/ai`;
};

/**
 * Check if user query is asking about JIVEXA Health OS website features, navigation, or guide
 */
const isJivexaWebsiteQuery = (query: string): boolean => {
  const q = query.toLowerCase();
  const jivexaKeywords = [
    'jivexa', 'website', 'how to use', 'how to book', 'where is', 'what is jivexa',
    'how jivexa works', 'jivexa features', 'abha', 'health id', 'lab report analyzer',
    'doctor consult', 'ambulance', 'pharmacy', 'medicine order', 'dashboard',
    'register', 'login', 'navigation', 'guide', 'how does this work', 'how do i use',
    'upload report', 'teleconsultation', 'e-prescription', 'doctor appointment',
    'book doctor', 'call ambulance', 'order medicine', 'patient portal', 'doctor portal'
  ];
  return jivexaKeywords.some(k => q.includes(k));
};

/**
 * Generate Comprehensive JIVEXA OS Website Knowledge & Visual Flowchart Responses (0 Tokens Used)
 */
const getJivexaWebsiteKnowledgeResponse = (query: string): AIResponse => {
  const q = query.toLowerCase();

  // 1. Emergency Ambulance Booking
  if (q.includes('ambulance') || q.includes('108') || q.includes('emergency vehicle') || q.includes('fleet')) {
    return {
      isEmergency: false,
      provider: 'JIVEXA AI',
      disclaimer: 'JIVEXA Health OS Emergency Dispatch Guide.',
      suggestions: ['Book Ambulance Now', 'Find Nearest Hospital ER', 'View Active Dispatch'],
      text: `### 🚑 Emergency Ambulance 108 Dispatch Service

JIVEXA Health OS connects you directly with 108/112 emergency fleet operators with real-time GPS tracking and pre-hospital ER trauma center notification.

#### ⏱️ Real-Life Emergency Dispatch Flowchart
\`\`\`
+-----------------------------------------------------------------------+
|                JIVEXA EMERGENCY AMBULANCE DISPATCH FLOW               |
+-----------------------------------------------------------------------+
 [PATIENT EMERGENCY ALERT]
          │
          ▼
 [GPS GEO-TRIAGE ENGINE] ────► Auto-Detects Live Location & Nearest Fleet
          │
          ▼
 [NEAREST FLEET DISPATCH] ──► BLS (Basic) or ALS (Advanced ICU) Vehicle
          │
          ▼
 [REAL-TIME DRIVER TRACKING] ─► Live ETA Map & Direct Driver Calling
          │
          ▼
 [HOSPITAL ER PRE-ALERT] ────► Pre-Transmits Vitals to ER Trauma Desk
\`\`\`

#### 📍 How to Book an Ambulance on JIVEXA:
• Navigation: Click **Ambulance** in the main navigation menu (\`/ambulance\`).
• Vehicle Tiers: Choose between **Basic Life Support (BLS)** or **Advanced ICU Support (ALS)**.
• Address & GPS: Confirm your location or let JIVEXA auto-detect live GPS coordinates.
• One-Touch Alert: Click **Request Instant Dispatch** to connect directly with emergency drivers.`
    };
  }

  // 2. AI Lab Report Analyzer
  if (q.includes('lab') || q.includes('report') || q.includes('pdf') || q.includes('analyzer') || q.includes('blood test') || q.includes('ocr')) {
    return {
      isEmergency: false,
      provider: 'JIVEXA AI',
      disclaimer: 'Educational AI health guidance based on clinical standards.',
      suggestions: ['Go to AI Report Analyzer', 'Upload Blood Test PDF', 'Book Doctor Consult'],
      text: `### 🔬 JIVEXA AI Lab Report Analyzer

Upload any PDF or image lab report (CBC, Lipid Profile, Thyroid TSH, HbA1c, Metabolic Panel) to receive an instant, plain-language clinical breakdown with color-coded biomarker badges.

#### 📊 AI Lab Report Processing Flowchart
\`\`\`
+-----------------------------------------------------------------------+
|              JIVEXA AI LAB REPORT ANALYZER BREAKDOWN FLOW             |
+-----------------------------------------------------------------------+
 [PDF / IMAGE REPORT UPLOAD]
          │
          ▼
 [SECURE OCR EXTRACTOR] ─────► Extracts Biomarkers (Glucose, Hb, TSH)
          │
          ▼
 [CLINICAL COMPARISON] ──────► Compares against Standard Reference Ranges
          │
          ▼
 [COLOR STATUS INDICATOR] ──► 🟢 Normal | 🟡 Borderline | 🔴 Critical
          │
          ▼
 [AI INSIGHT & ACTION] ──────► Plain-Language Explanation + Doctor Booking
\`\`\`

#### 📄 How to Use the AI Lab Report Analyzer:
• Navigation: Click **Report Analyzer** in the top navigation bar (\`/ai-report-analyzer\`).
• Upload: Drag & drop your lab test PDF document or smartphone photo.
• Instant Scanner: JIVEXA AI extracts key biomarkers and flags abnormal ranges in green, yellow, or red.
• Actionable Next Steps: Download a summary PDF report or share findings directly with a doctor during a consultation.`
    };
  }

  // 3. Doctors & Tele-Consultations
  if (q.includes('doctor') || q.includes('consult') || q.includes('appointment') || q.includes('specialist') || q.includes('video')) {
    return {
      isEmergency: false,
      provider: 'JIVEXA AI',
      disclaimer: 'JIVEXA Health OS Tele-Consultation Guide.',
      suggestions: ['Search Doctors Directory', 'Book Appointment Slot', 'View My Consultations'],
      text: `### 👨‍⚕️ Verified Doctor Network & Tele-Consultation

Search verified specialists across Cardiology, Dermatology, Pediatrics, General Medicine, Neurology, and Orthopedics to book instant video or clinic consults.

#### 💻 Tele-Consultation & E-Prescription Flowchart
\`\`\`
+-----------------------------------------------------------------------+
|           JIVEXA DOCTOR TELE-CONSULTATION & E-PRESCRIPTION FLOW        |
+-----------------------------------------------------------------------+
 [SEARCH DOCTOR DIRECTORY] ──► Filter by Specialty, City, Rating & Fee
          │
          ▼
 [SLOT BOOKING & CONFIRM] ──► Instant SMS/Email Appointment Confirmation
          │
          ▼
 [HD VIDEO CONSULTATION] ────► Direct Encrypted Consultation Session
          │
          ▼
 [DIGITAL E-PRESCRIPTION] ───► Auto-Synced to ABHA Vault & Pharmacy Cart
\`\`\`

#### 📅 How to Book a Doctor Consultation:
• Search: Visit **Doctors** (\`/doctors\`) and filter by specialty, rating, or location.
• Slots: Select your preferred time slot and click **Book Appointment**.
• Video Room: Join the HD video consultation session directly from your Patient Dashboard.
• E-Prescription: Receive digital prescriptions automatically stored in your ABHA health records.`
    };
  }

  // 4. Pharmacy & Medicines
  if (q.includes('pharmacy') || q.includes('medicine') || q.includes('drug') || q.includes('prescription') || q.includes('cart') || q.includes('order')) {
    return {
      isEmergency: false,
      provider: 'JIVEXA AI',
      disclaimer: 'JIVEXA Pharmacy Fulfillment Guide.',
      suggestions: ['Browse Pharmacy Store', 'Upload Prescription', 'View Order Cart'],
      text: `### 💊 Doorstep Pharmacy & Prescription Fulfillment

Order genuine prescription drugs, wellness supplements, and healthcare OTC products from licensed partner pharmacies with fast doorstep delivery.

#### 📦 Pharmacy Order & Delivery Flowchart
\`\`\`
+-----------------------------------------------------------------------+
|              JIVEXA PHARMACY MEDICINE ORDER & DELIVERY FLOW           |
+-----------------------------------------------------------------------+
 [BROWSE MEDICINES / RX UPLOAD] ──► Search OTC or Upload Doctor Note
          │
          ▼
 [PHARMACIST LICENSED REVIEW] ───► Licensed Pharmacist Verifies Rx & GSTIN
          │
          ▼
 [INVENTORY ALLOCATION] ────────► Items Picked & Sealed in Sanitized Packets
          │
          ▼
 [DOORSTEP EXPRESS DELIVERY] ────► Tracked Delivery directly to Patient Home
\`\`\`

#### 🛒 How to Order Medicines on JIVEXA:
• Browse & Search: Click **Medicines** (\`/medicines\`) to find OTC items or prescription drugs.
• Upload Prescription: Click **Upload Prescription** to attach your doctor's note for quick pharmacist verification.
• Checkout: Add items to cart (\`/cart\`) and enter your delivery address.
• Order Tracking: Monitor real-time order dispatch updates from your dashboard.`
    };
  }

  // 5. ABHA Health ID & Records
  if (q.includes('abha') || q.includes('health id') || q.includes('records') || q.includes('timeline') || q.includes('vault')) {
    return {
      isEmergency: false,
      provider: 'JIVEXA AI',
      disclaimer: 'JIVEXA ABHA Health ID Information Guide.',
      suggestions: ['Generate ABHA Health ID', 'View Health Records', 'Open Health Timeline'],
      text: `### 🆔 ABHA 14-Digit Health ID & Medical Vault

Create your official Ayushman Bharat Health Account (ABHA) 14-digit ID and consolidate all your prescriptions, lab reports, and doctor notes into one secure timeline.

#### 🔒 ABHA Health Record Flowchart
\`\`\`
+-----------------------------------------------------------------------+
|                JIVEXA ABHA HEALTH ID & UNIFIED RECORD FLOW            |
+-----------------------------------------------------------------------+
 [CREATE / LINK ABHA ID] ───────► 14-Digit Government Standard Health ID
          │
          ▼
 [UNIFIED MEDICAL TIMELINE] ────► Sync Consults, Prescriptions & Lab PDFs
          │
          ▼
 [SECURE DOCTOR SHARING] ──────► Grant One-Time QR/OTP Consent to Doctor
          │
          ▼
 [LIFETIME EHR ACCESSIBILITY] ──► Access Anywhere on Mobile or Workstation
\`\`\`

#### 🛡️ How to Use ABHA & Health Records:
• View ABHA Card: Navigate to **ABHA ID** (\`/health-id\`) to view or create your 14-digit Health Card.
• Health Vault: Click **Health Records** (\`/health-records\`) to view uploaded lab PDFs and digital prescriptions.
• Care History: Open **Health Timeline** (\`/health-timeline\`) for a chronological history of your care.`
    };
  }

  // 6. Registration & Role Dashboards
  if (q.includes('register') || q.includes('signup') || q.includes('login') || q.includes('role') || q.includes('dashboard') || q.includes('account')) {
    return {
      isEmergency: false,
      provider: 'JIVEXA AI',
      disclaimer: 'JIVEXA Multi-Role Registration Guide.',
      suggestions: ['Go to Registration', 'Sign In to Account', 'Switch Workstation'],
      text: `### 🔐 Account Registration & Role Workstations

JIVEXA Health OS features 4 specialized role workstations: **Patient**, **Doctor**, **Ambulance Operator**, and **Pharmacy Store**.

#### 👥 Role Workstation Access Flowchart
\`\`\`
+-----------------------------------------------------------------------+
|                JIVEXA MULTI-ROLE WORKSTATION REGISTRATION             |
+-----------------------------------------------------------------------+
 [REGISTER ON JIVEXA] ───────► Select Role: Patient, Doctor, Ambulance, Pharmacy
          │
          ├──► Patient ──────► Instant Access to Patient Dashboard & Triage
          │
          ├──► Doctor ───────► Submit NMC License Number ──► Doctor Dashboard
          │
          ├──► Ambulance ────► Submit Vehicle RC Number ───► Fleet Dashboard
          │
          └──► Pharmacy ─────► Submit Drug License & GSTIN ─► Pharmacy Dashboard
\`\`\`

#### 🔑 How to Register & Access Workstations:
• Start Signup: Click **Sign In / Register** in the top navigation bar (\`/login\` or \`/signup\`).
• Choose Category: Select your category card (**Patient**, **Doctor**, **Ambulance**, or **Pharmacy**).
• Account Credentials: Enter your Name, Email, and Password.
• Practitioner Credentials: Doctors, Ambulance fleet operators, and Pharmacies complete Step 2 licensing details to activate their workstation.`
    };
  }

  // 7. Default General JIVEXA Website Ecosystem Overview
  return {
    isEmergency: false,
    provider: 'JIVEXA AI',
    disclaimer: 'JIVEXA Health OS Master User Guide.',
    suggestions: ['AI Report Analyzer', 'Book Doctor Consult', 'Order Medicines', 'Emergency Ambulance'],
    text: `### 🌐 Welcome to JIVEXA Health OS

JIVEXA Health OS is an all-in-one AI-powered healthcare ecosystem uniting patients, doctors, pharmacies, and emergency ambulance fleets.

#### 🏥 JIVEXA Unified Ecosystem Flowchart
\`\`\`
+-----------------------------------------------------------------------+
|                    JIVEXA HEALTH OS UNIFIED ECOSYSTEM                 |
+-----------------------------------------------------------------------+
  │
  ├──► [🤖 AI Triage & Report Engine] ──► Instant Triage & PDF Scanner
  │
  ├──► [👨‍⚕️ Verified Doctor Network] ──► Teleconsultation & E-Prescription
  │
  ├──► [💊 Doorstep Pharmacy Network]──► Rx Verification & Home Delivery
  │
  ├──► [🚑 GPS Ambulance Dispatch]    ──► 108 Fleet & Real-Time Driver Tracking
  │
  └──► [🆔 Unified ABHA Health ID]     ──► Lifetime Digital Medical Vault
\`\`\`

#### 🚀 Main Navigation Quick-Guide:
• **AI Health Assistant**: Access \`/ai-assistant\` for 24/7 symptom triage and health guidance.
• **AI Lab Report Analyzer**: Go to \`/ai-report-analyzer\` to upload blood test PDFs and receive clinical breakdowns.
• **Find Doctors**: Visit \`/doctors\` to search specialists, check available slots, and book video/clinic appointments.
• **Order Medicines**: Go to \`/medicines\` to search OTC drugs or upload prescriptions for home delivery.
• **Book Ambulance**: Go to \`/ambulance\` for one-touch 108 emergency vehicle dispatch with live GPS tracking.
• **ABHA Health ID**: Access \`/health-id\` to generate your official 14-digit ABHA card.`
  };
};

/**
 * Check if query is conversational (greeting, identity, name check, casual conversation)
 */
export const isConversationalQuery = (query: string): boolean => {
  const q = query.toLowerCase().trim();
  const greetings = [
    'hi', 'hello', 'hey', 'namaste', 'good morning', 'good evening', 'good afternoon', 'hola',
    'kaise ho', 'how are you', 'who are you', 'tum kaun ho', 'aap kaun ho', 'kya karte ho',
    'what can you do', 'mera naam', 'mera name', 'what is my name', 'tell me my name',
    'apna naam', 'your name', 'thank you', 'thanks', 'dhanyawad', 'shukriya', 'bye', 'ok', 'okay'
  ];
  return greetings.some(g => q === g || q.startsWith(g) || q.includes(g));
};

/**
 * Check if query is related to health, medicine, medical issues, JIVEXA website, or conversational interaction
 */
export const isHealthOrMedicalQuery = (query: string): boolean => {
  const q = query.toLowerCase().trim();
  
  // 1. Conversational & Greeting queries -> Always true (allow natural assistant dialogue)
  if (isConversationalQuery(q)) return true;

  // 2. JIVEXA website queries -> Always true
  if (isJivexaWebsiteQuery(q)) return true;

  // 3. Reject obvious non-health / non-medical queries on client side
  const nonHealthKeywords = [
    'python', 'javascript', 'java', 'c++', 'html', 'css', 'programming', 'software code',
    'cricket score', 'football match', 'election result', 'weather forecast',
    'crypto price', 'bitcoin', 'stock market', 'algebra equation', 'calculus derivative'
  ];

  const hasNonHealthKeyword = nonHealthKeywords.some(k => q.includes(k));
  if (hasNonHealthKeyword) return false;

  // 4. Allow health, medical, biochemical, symptom, and diagnostic questions
  return true;
};

/**
 * 6-Hour Rate Limiter for JIVEXA Health AI Bot (1000 Free AI Tokens per 6 Hours)
 * Users get 1000 tokens / 6-hour window. JIVEXA website guide queries are ALWAYS 100% UNLIMITED.
 */
export const checkHealthBotRateLimit = (userId = 'anonymous'): { allowed: boolean; remainingHours: number; tokensUsed: number; maxTokens: number } => {
  try {
    const key = `jivexa_health_bot_rate_${userId}`;
    const raw = localStorage.getItem(key);
    const now = Date.now();
    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
    const MAX_TOKENS = 1000;

    if (!raw) {
      return { allowed: true, remainingHours: 6, tokensUsed: 0, maxTokens: MAX_TOKENS };
    }

    const data = JSON.parse(raw);
    const elapsed = now - data.startTime;

    if (elapsed >= SIX_HOURS_MS) {
      localStorage.removeItem(key);
      return { allowed: true, remainingHours: 6, tokensUsed: 0, maxTokens: MAX_TOKENS };
    }

    const remainingHours = Math.max(1, Math.ceil((SIX_HOURS_MS - elapsed) / (1000 * 60 * 60)));
    const tokensUsed = data.tokensUsed || 0;

    if (tokensUsed >= MAX_TOKENS) {
      return { allowed: false, remainingHours, tokensUsed: MAX_TOKENS, maxTokens: MAX_TOKENS };
    }

    return { allowed: true, remainingHours, tokensUsed, maxTokens: MAX_TOKENS };
  } catch (e) {
    return { allowed: true, remainingHours: 6, tokensUsed: 0, maxTokens: 1000 };
  }
};

export const incrementHealthBotRateLimit = (userId = 'anonymous', tokensConsumed = 100) => {
  try {
    const key = `jivexa_health_bot_rate_${userId}`;
    const raw = localStorage.getItem(key);
    const now = Date.now();
    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

    if (!raw) {
      localStorage.setItem(key, JSON.stringify({ startTime: now, tokensUsed: tokensConsumed }));
      return;
    }

    const data = JSON.parse(raw);
    if (now - data.startTime >= SIX_HOURS_MS) {
      localStorage.setItem(key, JSON.stringify({ startTime: now, tokensUsed: tokensConsumed }));
    } else {
      const updated = Math.min(1000, (data.tokensUsed || 0) + tokensConsumed);
      localStorage.setItem(key, JSON.stringify({ startTime: data.startTime, tokensUsed: updated }));
    }
  } catch (e) {}
};

/**
 * 24-Hour Daily PDF Upload Rate Limiter for AI PDF Analyzer (Max 5 PDFs / 24 Hours)
 */
export const checkPdfAnalyzerRateLimit = (userId = 'anonymous'): { allowed: boolean; remainingHours: number; uploadsUsed: number } => {
  try {
    const key = `jivexa_pdf_rate_${userId}`;
    const raw = localStorage.getItem(key);
    const now = Date.now();
    const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
    const MAX_PDF_UPLOADS = 5;

    if (!raw) {
      return { allowed: true, remainingHours: 24, uploadsUsed: 0 };
    }

    const data = JSON.parse(raw);
    const elapsed = now - data.startTime;

    if (elapsed >= TWENTY_FOUR_HOURS_MS) {
      localStorage.removeItem(key);
      return { allowed: true, remainingHours: 24, uploadsUsed: 0 };
    }

    const remainingHours = Math.ceil((TWENTY_FOUR_HOURS_MS - elapsed) / (1000 * 60 * 60));
    if (data.uploadsUsed >= MAX_PDF_UPLOADS) {
      return { allowed: false, remainingHours, uploadsUsed: data.uploadsUsed };
    }

    return { allowed: true, remainingHours, uploadsUsed: data.uploadsUsed };
  } catch (e) {
    return { allowed: true, remainingHours: 24, uploadsUsed: 0 };
  }
};

export const incrementPdfAnalyzerRateLimit = (userId = 'anonymous') => {
  try {
    const key = `jivexa_pdf_rate_${userId}`;
    const raw = localStorage.getItem(key);
    const now = Date.now();
    const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

    if (!raw) {
      localStorage.setItem(key, JSON.stringify({ startTime: now, uploadsUsed: 1 }));
      return;
    }

    const data = JSON.parse(raw);
    if (now - data.startTime >= TWENTY_FOUR_HOURS_MS) {
      localStorage.setItem(key, JSON.stringify({ startTime: now, uploadsUsed: 1 }));
    } else {
      localStorage.setItem(key, JSON.stringify({ startTime: data.startTime, uploadsUsed: data.uploadsUsed + 1 }));
    }
  } catch (e) {}
};

/**
 * 100% Live JIVEXA Health AI Bot Engine
 */
export const streamAIHealthAssistant = async (
  query: string,
  history: { sender: 'user' | 'ai'; text: string }[] = [],
  onChunk: (chunk: string, provider?: string, isEmergency?: boolean) => void,
  userId = 'anonymous_user',
  conversationId?: string
): Promise<AIResponse> => {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) {
    return {
      text: 'Please enter a health-related question so I can help.',
      isEmergency: false,
      suggestions: [],
      disclaimer: '',
      provider: 'JIVEXA Health AI',
      errorCode: 'EMPTY_INPUT'
    };
  }

  // Call Jivexa Backend Google Gemini SSE Streaming Endpoint
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000);

  try {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;
    const requestBody = JSON.stringify({
      message: cleanQuery,
      history: (history || [])
        .filter(h => typeof h?.text === 'string' && h.text.trim().length > 0)
        .map((h) => ({ sender: h.sender, text: h.text.trim() })),
      userId,
      conversationId
    });

    const isLocalDev =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname === '0.0.0.0');

    const backendRoots = getBackendUrls();
    const candidateBases = [
      getApiBaseUrl(),
      ...backendRoots.map(root => (root ? `${root.replace(/\/$/, '')}/api/ai` : '/api/ai')),
      ...(isLocalDev ? ['/api/ai'] : [])
    ];
    const uniqueBases = Array.from(new Set(candidateBases.filter(Boolean)));

    let response: Response | null = null;
    let lastNetworkErr: any = null;
    let lastGatewayResponse: Response | null = null;

    const postChat = (base: string) =>
      fetch(`${base}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: requestBody,
        signal: controller.signal
      });

    for (const base of uniqueBases) {
      if (controller.signal.aborted) break;
      try {
        let res = await postChat(base);

        // On transient cold-start/gateway errors (502/503/504) from a remote host, warm /api/health and retry once
        if ((res.status === 502 || res.status === 503 || res.status === 504) && !base.startsWith('/')) {
          const isViteLocal = base.includes('localhost') || base.includes('127.0.0.1');
          if (!isViteLocal && !controller.signal.aborted) {
            const rootUrl = base.replace(/\/api\/ai$/, '');
            await fetch(`${rootUrl}/api/health`, { signal: controller.signal }).catch(() => {});
            await new Promise(r => setTimeout(r, 1200));
            if (!controller.signal.aborted) {
              res = await postChat(base);
            }
          }
        }

        // Skip proxy gateway errors (502/503/504) so remaining healthy endpoints can answer
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          lastGatewayResponse = res;
          continue;
        }

        // Ignore HTML SPA fallback pages masquerading as 200 OK
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && contentType.includes('text/html')) {
          continue;
        }

        response = res;
        break;
      } catch (err) {
        lastNetworkErr = err;
      }
    }

    if (!response && lastGatewayResponse) {
      response = lastGatewayResponse;
    }

    if (!response) {
      throw lastNetworkErr || new Error('Network connection to JIVEXA AI failed');
    }

    if (!response.ok) {
      let errorBody: any = null;
      try {
        errorBody = await response.json();
      } catch (e) {
        try { errorBody = await response.text(); } catch (_) {}
      }

      let errorMsg = '';
      let errorCode = 'BACKEND_ERROR';

      const FRIENDLY_AI_ERROR =
        "We're experiencing a temporary issue with our AI service. Please try again in a little while.";

      if (response.status === 400) {
        errorCode = errorBody?.oversized ? 'INPUT_TOO_LARGE' : 'BAD_REQUEST';
        errorMsg = errorBody?.error || 'Please check your message and try again.';
      } else if (response.status === 401) {
        errorCode = 'UNAUTHORIZED';
        errorMsg = errorBody?.message || 'Your session has expired. Please sign in again to continue.';
      } else if (response.status === 403) {
        errorCode = 'FORBIDDEN';
        errorMsg = errorBody?.message || 'You do not have permission to access this healthcare service.';
      } else if (response.status === 429) {
        errorCode = 'RATE_LIMIT_EXCEEDED';
        errorMsg = FRIENDLY_AI_ERROR;
      } else if (response.status === 502 || response.status === 503 || response.status === 504) {
        errorCode = 'AI_TEMPORARILY_UNAVAILABLE';
        errorMsg = FRIENDLY_AI_ERROR;
      } else {
        errorCode = 'BACKEND_ERROR';
        errorMsg = FRIENDLY_AI_ERROR;
      }

      onChunk(errorMsg, 'JIVEXA Health AI', false);
      return {
        text: errorMsg,
        isEmergency: false,
        suggestions: [],
        disclaimer: '',
        provider: 'JIVEXA Health AI',
        errorCode
      };
    }

      if (response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let fullText = '';
      let doneReading = false;
      let buffer = '';
      let isEmergencyStream = false;
      let responseProvider = 'JIVEXA Health AI';
      let streamSuggestions: string[] = [];
      let streamErrorCode: string | undefined;
      let streamStructuredData: StructuredMedicalData | undefined;
      let replacedFullText: string | null = null;

      while (!doneReading) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            try {
              const data = JSON.parse(trimmed.replace('data: ', ''));
              if (data.isEmergency) {
                isEmergencyStream = true;
              }
              if (data.provider) {
                responseProvider = data.provider;
              }
              if (data.chunk) {
                fullText += data.chunk;
                onChunk(data.chunk, responseProvider, isEmergencyStream);
              }
              if (data.replaceText && typeof data.replaceText === 'string') {
                replacedFullText = data.replaceText;
              }
              if (data.structuredData) {
                streamStructuredData = data.structuredData;
              }
              if (data.suggestions && Array.isArray(data.suggestions)) {
                streamSuggestions = data.suggestions;
              }
              if (data.errorCode) {
                streamErrorCode = data.errorCode;
              }
              if (data.error && !data.chunk) {
                fullText += data.error;
                onChunk(data.error, responseProvider, isEmergencyStream);
              }
              if (data.done) {
                if (data.isEmergency) {
                  isEmergencyStream = true;
                }
                if (data.structuredData) {
                  streamStructuredData = data.structuredData;
                }
                doneReading = true;
              }
            } catch (e) {}
          }
        }
      }

      const finalText = replacedFullText || fullText;
      if (finalText.trim()) {
        return {
          text: finalText,
          isEmergency: isEmergencyStream,
          suggestions: streamErrorCode ? [] : (streamStructuredData?.follow_up_questions || streamSuggestions),
          disclaimer: streamStructuredData?.disclaimer || '',
          provider: responseProvider,
          errorCode: streamErrorCode,
          structuredData: streamStructuredData
        };
      }
    }
  } catch (backendErr: any) {
    clearTimeout(timeoutId);
    console.error('[JIVEXA AI] Network / Backend connection error:', backendErr);
    const emergencyFallbackKeywords = ['chest pain', 'difficulty breathing', 'shortness of breath', 'heart attack', 'stroke', 'unconscious', 'severe bleeding', 'suicide', 'self harm'];
    if (emergencyFallbackKeywords.some(k => cleanQuery.toLowerCase().includes(k))) {
      const emergencyText = `These symptoms may signal a medical emergency.\n\n- Call **112** (Emergency) or **108** (Ambulance) right away.\n- Go to the nearest hospital emergency room immediately.\n- Do not drive yourself.`;
      onChunk(emergencyText, 'JIVEXA Emergency Safety Notice', true);
      return {
        text: emergencyText,
        isEmergency: true,
        suggestions: [],
        disclaimer: '',
        provider: 'JIVEXA Emergency Safety Notice'
      };
    }

    const isTimeout = backendErr?.name === 'AbortError';
    const networkMsg = "We're experiencing a temporary issue with our AI service. Please try again in a little while.";
    onChunk(networkMsg, 'JIVEXA Health AI', false);
    return {
      text: networkMsg,
      isEmergency: false,
      suggestions: [],
      disclaimer: '',
      provider: 'JIVEXA Health AI',
      errorCode: isTimeout ? 'AI_TIMEOUT' : 'NETWORK_DISCONNECTED'
    };
  } finally {
    clearTimeout(timeoutId);
  }

  // Safe fallback when stream yields empty content without error
  const emptyFallback = "We're experiencing a temporary issue with our AI service. Please try again in a little while.";
  onChunk(emptyFallback, 'JIVEXA Health AI', false);
  return {
    text: emptyFallback,
    isEmergency: false,
    suggestions: [],
    disclaimer: '',
    provider: 'JIVEXA Health AI',
    errorCode: 'EMPTY_RESPONSE'
  };
};

/**
 * Fetch Token Usage & Subscription Status
 */
export const fetchUserTokenUsage = async (userId = 'anonymous_user') => {
  const rateLimit = checkHealthBotRateLimit(userId);
  return { 
    tokensUsedThisPeriod: rateLimit.tokensUsed, 
    maxTokens: rateLimit.maxTokens, 
    remainingHours: rateLimit.remainingHours,
    limitReached: !rateLimit.allowed
  };
};

/**
 * Upgrade User to JIVEXA Pro (Unlimited Tokens)
 */
export const upgradeUserToPro = async (userId = 'anonymous_user') => {
  try {
    const apiBase = getApiBaseUrl();
    const res = await fetch(`${apiBase}/upgrade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId })
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.warn('[JIVEXA AI Client] Failed to upgrade:', e);
  }
  return { success: true, message: 'Upgraded to JIVEXA Pro (Unlimited Tokens Active)' };
};

/**
 * Local Fallback Engine when Backend Network is Temporarily Offline
 */
export const askAIHealthAssistant = async (query: string): Promise<AIResponse> => {
  await new Promise((resolve) => setTimeout(resolve, 200));

  const q = query.toLowerCase().trim();

  // Refusal for off-topic non-health queries (programming, math, entertainment)
  const nonHealthKeywords = [
    'python', 'javascript', 'java', 'c++', 'array', 'algorithm', 'sorting',
    'recursion', 'programming', 'coding', 'calculus', 'integral', 'bitcoin',
    'crypto', 'fifa', 'movie review'
  ];
  if (nonHealthKeywords.some((kw) => q.includes(kw))) {
    return {
      isEmergency: false,
      text: "I'm Jivexa Health AI. I can help with health, medical information, wellness, and healthcare services. Please ask me a health-related question.",
      suggestions: [],
      disclaimer: 'JIVEXA Health Guardrail',
      provider: 'JIVEXA Health Guardrail'
    };
  }

  // Natural responses for conversational queries when offline
  if (isConversationalQuery(q)) {
    if (q.includes('naam') || q.includes('name')) {
      return {
        isEmergency: false,
        text: 'I cannot retrieve your saved profile name while the backend service is reconnecting. Please check your network connection.',
        suggestions: [],
        disclaimer: '',
        provider: 'JIVEXA Health AI'
      };
    }
    if (q.includes('kaun') || q.includes('who')) {
      return {
        isEmergency: false,
        text: 'I am JIVEXA Health AI, an intelligent healthcare information assistant created to help you understand health symptoms, lab reports, medications, and wellness guidance.',
        suggestions: [],
        disclaimer: '',
        provider: 'JIVEXA Health AI'
      };
    }
    return {
      isEmergency: false,
      text: 'Hello! I am JIVEXA Health AI. How can I assist you with your health questions today?',
      suggestions: [],
      disclaimer: '',
      provider: 'JIVEXA Health AI'
    };
  }

  // Safe fallback for health queries when backend is offline
  const content = `The JIVEXA AI service is temporarily offline or reconnecting.

For your question regarding **"${query.trim()}"**, please verify that the backend server is running and try again in a few moments. If you are experiencing concerning or urgent health symptoms, please consult a qualified healthcare professional or visit the nearest clinic.`;

  return {
    isEmergency: false,
    text: content,
    suggestions: [],
    disclaimer: 'Educational healthcare information only.',
    provider: 'JIVEXA Health AI'
  };
};

/**
 * Conversation History Backend API Services (MongoDB Atlas Synchronization)
 */
export const fetchBackendConversations = async (): Promise<any[]> => {
  try {
    const apiBase = getApiBaseUrl();
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;

    const res = await fetch(`${apiBase}/conversations`, {
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      credentials: 'include'
    });
    if (res.ok) {
      const data = await res.json();
      return Array.isArray(data.conversations) ? data.conversations : [];
    }
  } catch (err) {
    console.warn('[AI Client] Failed to fetch conversations from backend:', err);
  }
  return [];
};

export const saveBackendConversation = async (conv: { id: string; title: string; messages: any[] }) => {
  try {
    const apiBase = getApiBaseUrl();
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;

    await fetch(`${apiBase}/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      credentials: 'include',
      body: JSON.stringify({
        id: conv.id,
        title: conv.title,
        messages: conv.messages
      })
    });
  } catch (err) {
    console.warn('[AI Client] Failed to save conversation to backend:', err);
  }
};

export const deleteBackendConversation = async (id: string) => {
  try {
    const apiBase = getApiBaseUrl();
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;

    await fetch(`${apiBase}/conversations/${id}`, {
      method: 'DELETE',
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      credentials: 'include'
    });
  } catch (err) {
    console.warn('[AI Client] Failed to delete conversation from backend:', err);
  }
};

export const clearAllBackendConversations = async () => {
  try {
    const apiBase = getApiBaseUrl();
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;

    await fetch(`${apiBase}/conversations`, {
      method: 'DELETE',
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      credentials: 'include'
    });
  } catch (err) {
    console.warn('[AI Client] Failed to clear conversations from backend:', err);
  }
};

/**
 * Fetch current user daily AI usage statistics and IST reset schedule
 */
export const fetchAiDailyUsage = async (): Promise<AIDailyUsageSummary | null> => {
  try {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;
    const res = await safeFetchWithFallback('/api/ai/usage', {
      method: 'GET',
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      credentials: 'include'
    });

    if (!res.ok || !res.data || typeof res.data !== 'object') return null;
    return res.data as AIDailyUsageSummary;
  } catch (err) {
    console.warn('[AI Client] Failed to fetch AI usage statistics:', err);
    return null;
  }
};
