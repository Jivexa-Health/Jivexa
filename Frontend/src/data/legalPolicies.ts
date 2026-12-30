/**
 * Jivexa Health — Platform-Specific Legal & Governance Policy Content
 *
 * Strictly scoped to currently launched platform capabilities:
 *  - Doctor discovery & appointment booking
 *  - Online doctor consultations (and clinic visits where selected)
 *  - AI-powered medical report analysis
 *  - AI health assistant
 *  - Digital health records & Jivexa Health ID (JHID)
 *  - Patient and doctor accounts
 *
 * Missing corporate, officer, registration, or commercial parameters are marked with
 * explicit `[PLACEHOLDER: ...]` tokens pending legal review.
 */

export type LegalPolicySlug =
  | 'terms'
  | 'privacy'
  | 'disclaimer'
  | 'refund-policy'
  | 'doctor-terms'
  | 'ai-policy'
  | 'grievance-policy'
  | 'data-deletion'
  | 'cookie-policy';

export interface PolicyCallout {
  variant: 'emerald' | 'amber' | 'danger';
  title: string;
  body: string;
}

export interface PolicyTable {
  headers: string[];
  rows: string[][];
}

export interface PolicySection {
  id: string;
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: PolicyTable;
  callout?: PolicyCallout;
}

export interface LegalPolicyDocument {
  slug: LegalPolicySlug;
  route: string;
  shortTitle: string;
  title: string;
  badge: string;
  subtitle: string;
  effectiveDate: string;
  lastUpdated: string;
  appliesTo: string;
  summaryCallout?: PolicyCallout;
  sections: PolicySection[];
}

export const BRAND_CONTACT = {
  brandName: 'Jivexa Health',
  website: 'https://jivexahealth.com',
  email: 'jivexahealth@gmail.com',
  legalEntityPlaceholder: '[PLACEHOLDER: Registered Legal Entity Name (e.g., Jivexa Health Pvt. Ltd.)]',
  registeredAddressPlaceholder: '[PLACEHOLDER: Registered Office Address in India]',
  registrationNumberPlaceholder: '[PLACEHOLDER: CIN / LLPIN / Business Registration Number]',
  grievanceOfficerPlaceholder: '[PLACEHOLDER: Name & Designation of Resident Grievance Officer in India]',
  grievancePhonePlaceholder: '[PLACEHOLDER: Grievance Contact Phone & Support Hours (IST)]',
  jurisdictionPlaceholder: '[PLACEHOLDER: Exclusive Court Jurisdiction (City, State, India)]',
  effectiveDatePlaceholder: '[PLACEHOLDER: Effective Date upon Legal Counsel Sign-Off]',
} as const;

export const LEGAL_POLICY_DOCUMENTS: LegalPolicyDocument[] = [
  // =========================================================================
  // 1. TERMS & CONDITIONS
  // =========================================================================
  {
    slug: 'terms',
    route: '/terms',
    shortTitle: 'Terms & Conditions',
    title: 'Terms & Conditions',
    badge: 'Platform Terms • jivexahealth.com',
    subtitle:
      'Governing patient and doctor accounts, verified doctor discovery, appointment booking, online consultations, AI educational tools, and digital health records on Jivexa Health.',
    effectiveDate: 'December 30, 2026',
    lastUpdated: 'December 30, 2026',
    appliesTo: 'All visitors, Patients, and Registered Medical Practitioners',
    summaryCallout: {
      variant: 'amber',
      title: 'Important Platform & Emergency Notice',
      body:
        'Jivexa Health is a healthcare technology platform, not a hospital, clinic, or emergency medical service. In a medical emergency, call 112 / 108 / 102 or visit the nearest hospital immediately. AI tools on Jivexa provide informational insights only and are not medical diagnoses.',
    },
    sections: [
      {
        id: 'scope-and-entity',
        heading: '1. Platform Operator & Scope of Launched Services',
        paragraphs: [
          `These Terms & Conditions ("Terms") constitute a binding electronic agreement between you ("User", "Patient", or "Doctor") and ${BRAND_CONTACT.brandName} (accessible at ${BRAND_CONTACT.website}, contact email: ${BRAND_CONTACT.email}) governing your access to and use of the Jivexa Health platform ("Platform").`,
          'These Terms apply exclusively to the services currently active on Jivexa Health:',
        ],
        bullets: [
          'Doctor Discovery & Appointment Booking: Searching verified doctors by specialization, city, or location radius, viewing consultation modes and fees, and booking available time slots.',
          'Online Doctor Consultations: Video consultations (and in-person clinic visits where chosen by the patient), consultation summaries, and digital prescriptions issued directly by verified doctors.',
          'AI-Powered Medical Report Analysis: Automated text extraction and educational biomarker explanations for uploaded diagnostic PDFs or lab images, plus report-scoped AI follow-up chat.',
          'AI Health Assistant: 24/7 conversational AI informational guidance for general health literacy and preparation for doctor visits.',
          'Digital Health Records & Health ID (JHID): Personal encrypted health vault for medical reports, prescriptions, allergies, conditions, and a platform-issued JIVEXA Health ID (JHID) with optional emergency summary lookup.',
          'Patient & Doctor Accounts: Unified email-verified accounts supporting Patient and/or Doctor roles, session management, and administrator credential verification for Doctors.',
        ],
      },
      {
        id: 'unlaunched-modules',
        heading: '2. Exclusion of Unlaunched Roadmap Services',
        paragraphs: [
          'Any future ecosystem capabilities referenced in product previews or roadmaps—such as medicine ordering, pharmacy fulfillment, or ambulance dispatch—are not currently launched or active on Jivexa Health. These Terms do not create obligations or warranties for unlaunched modules. Separate terms will be published before any additional service goes live.',
        ],
      },
      {
        id: 'eligibility-and-accounts',
        heading: '3. Account Eligibility, OTP Verification & Unified Identity',
        paragraphs: [
          'To register an account on Jivexa Health, you must be at least 18 years of age and competent to enter into a binding contract under the Indian Contract Act, 1872. Minors (individuals under 18 years of age) may only have health data managed by a parent or lawful guardian providing verifiable consent in accordance with the Digital Personal Data Protection Act, 2023 ("DPDP Act").',
        ],
        bullets: [
          'One Email, One Account: Each email address registers a single unified JIVEXA account. Users verified as both a Patient and an approved Doctor may switch active workspace views under that unified identity.',
          'Pre-Signup Verification & Security: Registration requires email One-Time Password (OTP) verification and a strong password. Optional email Two-Factor Authentication (2FA) and active device session revocation are available in Account Settings.',
          'Account Confidentiality: You are responsible for maintaining the confidentiality of your credentials and immediately reporting unauthorized access to jivexahealth@gmail.com.',
          'Truthful Information: You agree to provide accurate, current, and complete registration and profile information and update it promptly if it changes.',
        ],
      },
      {
        id: 'patient-responsibilities',
        heading: '4. Patient Responsibilities',
        bullets: [
          'Provide accurate medical history, allergies, current medications, and consultation reasons when booking appointments or using digital health records.',
          'Understand that AI Health Assistant responses and AI Report Analyzer outputs are educational aids—never self-medicate, alter prescribed dosages, or delay professional care based solely on AI output.',
          'Upload only authentic medical reports belonging to you (or an individual for whom you hold lawful parental/guardian authorization). Do not upload third-party personal data without authorization.',
          'Manage sharing consent responsibly: medical reports in your vault remain private by default unless you explicitly select them to share with a doctor during booking or from My Appointments.',
          'Attend confirmed online or in-person consultations on time and review our Refund & Cancellation Policy (/refund-policy) before cancelling or rescheduling a booking.',
        ],
      },
      {
        id: 'doctor-responsibilities',
        heading: '5. Doctor Responsibilities & Independent Clinical Relationship',
        paragraphs: [
          'Healthcare practitioners registering on Jivexa Health are also bound by the Doctor Terms & Conditions (/doctor-terms). Jivexa Health operates strictly as a technology facilitator and does not practice medicine or employ consulting doctors.',
        ],
        bullets: [
          'Doctors must hold valid, active registration with the National Medical Commission (NMC) or a State Medical Council and pass Jivexa administrative credential verification before appearing in Patient search.',
          'Clinical consultations, diagnoses, medical advice, and digital prescriptions are provided independently by the consulting Doctor in compliance with the Telemedicine Practice Guidelines, 2020 and applicable medical ethics regulations.',
        ],
      },
      {
        id: 'acceptable-use',
        heading: '6. Acceptable Platform Use & IT Rules Due Diligence',
        paragraphs: [
          'In accordance with due-diligence obligations applicable to digital platforms under the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 ("IT Intermediary Rules, 2021"), you agree not to host, display, upload, modify, publish, transmit, store, update, or share any information that:',
        ],
        bullets: [
          'Belongs to another person without lawful right or authorization, or violates patient privacy or medical confidentiality.',
          'Is false, misleading, defamatory, obscene, invasive of privacy, harassing, or impersonates a Registered Medical Practitioner or another individual.',
          'Infringes any patent, trademark, copyright, or proprietary rights, or contains software viruses, malicious scripts, or automated scraping payloads.',
          'Attempts to bypass daily AI usage limits (resetting at 12:00 AM IST), probe or breach access controls, or inject adversarial prompts into AI endpoints.',
          'Threatens the unity, integrity, defence, security, or sovereignty of India, public order, or violates any applicable law in force.',
        ],
      },
      {
        id: 'fees-cancellations-ip',
        heading: '7. Consultation Fees, Cancellations, Refunds & Intellectual Property',
        paragraphs: [
          'Doctors configure and display their own consultation fees (in INR) on their profiles. Appointment cancellations, no-shows, technical consultation disruptions, and fee refunds are governed strictly by our Refund & Cancellation Policy (/refund-policy), including 100% refund on doctor cancellation, tiered patient cancellation refunds calculated from payment confirmation (100% within 1 hour, 90% after 1 hour up to 5 hours, 50% after 5 hours), 50% refund on appointment-day cancellations (overriding time-based tiers) and patient no-shows, and 100% refund or free rescheduling for verified technical failures.',
          'All Jivexa Health software, interface designs, trademarks, logos, AI safety pipelines, and documentation are owned by or licensed to Jivexa Health. You retain ownership of the personal health records and reports you upload, while granting Jivexa Health a limited, revocable license to process and display them strictly to deliver the services you request.',
        ],
      },
      {
        id: 'liability-and-termination',
        heading: '8. Disclaimers, Limitation of Liability & Account Suspension',
        paragraphs: [
          'To the maximum extent permitted by applicable Indian law, Jivexa Health provides the platform on an "as is" and "as available" basis and disclaims liability for clinical decisions made by independent doctors, inaccuracies in patient-supplied data or OCR/AI report parsing, or network/device failures outside our control. Jivexa Health’s aggregate liability arising out of or relating to platform services shall not exceed the consultation or platform fees actually paid by you through Jivexa Health during the preceding three (3) months for the specific service giving rise to the claim, without limiting any non-waivable rights available to consumers under Indian law.',
          'We may suspend or terminate access to accounts that submit falsified medical credentials, violate these Terms, abuse AI quotas, or trigger lawful takedown or security requirements, subject to notice and grievance review where appropriate.',
        ],
      },
      {
        id: 'governing-law',
        heading: '9. Governing Law, Dispute Resolution & Contact',
        paragraphs: [
          'These Terms are governed by and construed in accordance with the laws of India. Any disputes arising out of or in connection with these Terms shall be subject to the jurisdiction of competent courts in India in accordance with applicable law.',
          `For support, legal notices, or policy questions, contact ${BRAND_CONTACT.email} or review our Grievance Redressal Policy (/grievance-policy).`,
        ],
      },
    ],
  },

  // =========================================================================
  // 2. PRIVACY POLICY
  // =========================================================================
  {
    slug: 'privacy',
    route: '/privacy',
    shortTitle: 'Privacy Policy',
    title: 'Privacy Policy',
    badge: 'Data Protection • jivexahealth.com',
    subtitle:
      'Explaining how Jivexa Health collects, uses, stores, secures, and shares personal and health data across accounts, appointments, Digital Health IDs, and AI tools.',
    effectiveDate: BRAND_CONTACT.effectiveDatePlaceholder,
    lastUpdated: 'December 30, 2026 (Draft for Legal Review)',
    appliesTo: 'Patients, Doctors, and Website Visitors',
    summaryCallout: {
      variant: 'emerald',
      title: 'Private by Default & Per-Report Consent',
      body:
        'Your uploaded medical reports and Digital Health Vault are private by default. Doctors can only view lab reports that you explicitly select and consent to share during booking or from My Appointments. Jivexa Health does not sell your personal or health data.',
    },
    sections: [
      {
        id: 'legal-framework',
        heading: '1. Legal Entity & Applicable Indian Data Protection Laws',
        paragraphs: [
          `This Privacy Policy explains how ${BRAND_CONTACT.brandName} (${BRAND_CONTACT.legalEntityPlaceholder}, ${BRAND_CONTACT.registeredAddressPlaceholder}) handles personal data and health information on ${BRAND_CONTACT.website}.`,
          'Our privacy practices are structured around the following verified Indian statutory frameworks (subject to ongoing legal counsel review):',
        ],
        bullets: [
          'Information Technology Act, 2000 (Section 43A) & IT (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011 ("SPDI Rules"): Medical records, health history, and physiological conditions constitute Sensitive Personal Data or Information (SPDI). Under India’s phased transition schedule, Section 43A and the SPDI Rules remain operative until May 13, 2027.',
          'Digital Personal Data Protection Act, 2023 ("DPDP Act") & DPDP Rules, 2025: Notified on November 13, 2025 with phased commencement (Data Protection Board institutional provisions in November 2025, Consent Manager framework on November 13, 2026, and full substantive Data Fiduciary obligations, breach notification duties, and repeal of Section 43A effective May 13, 2027). Jivexa is aligning notice, free/specific/informed consent, consent withdrawal, and erasure workflows with DPDP standards.',
          'IT (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 & Telemedicine Practice Guidelines, 2020: Requiring published privacy policies, resident Grievance Officer redressal, and strict confidentiality for teleconsultation records.',
        ],
      },
      {
        id: 'data-collected',
        heading: '2. Personal & Health Data We Collect',
        paragraphs: [
          'We collect only data necessary to provide our currently launched features:',
        ],
        table: {
          headers: ['Platform Feature', 'Data Collected', 'Purpose of Processing'],
          rows: [
            [
              'Patient & Doctor Accounts',
              'Full name, email address, phone number, hashed password, role(s), DOB/age, gender, address, optional profile photo.',
              'Account creation, OTP verification, 2FA login security, role-based access control, and profile management.',
            ],
            [
              'Doctor Onboarding & Verification',
              'Medical qualifications, specialization, NMC / State Medical Council registration number, clinic name/address/coordinates, consultation fee, days/slots, verification audit history.',
              'Admin credential verification, listing approved doctors in Patient search, and live appointment slot availability.',
            ],
            [
              'Digital Health Records & Health ID (JHID)',
              'Generated JHID (JIV-YYYY-XXXXXX), blood group, allergies, chronic conditions, emergency contact, uploaded health records, digital prescriptions.',
              'Maintaining your personal Health Vault, generating your QR emergency summary, and user-toggled emergency lookup.',
            ],
            [
              'Appointments & Online Consultations',
              'Booking date/time, consultation mode (In-Person or Video), consultation reason, cancellation/rejection reason, explicitly shared report IDs, doctor summaries.',
              'Scheduling slots without double-booking, facilitating consultations, and recording consented clinical summaries.',
            ],
            [
              'AI Health Assistant & AI Report Analyzer',
              'Chat prompts, conversation history, uploaded lab report PDFs/images, extracted biomarker values, daily usage counts (resetting at 12:00 AM IST).',
              'Providing educational explanations, structured biomarker breakdowns, report Q&A, safety guardrails, and daily quota enforcement.',
            ],
            [
              'Security & Session Management',
              'Device browser/OS metadata, IP address, approximate city/location, active session IDs, consent/security audit logs, essential cookies/localStorage.',
              'Detecting unauthorized logins, enabling "Log Out All Other Devices", and maintaining audit trails.',
            ],
          ],
        },
      },
      {
        id: 'consent-and-sharing',
        heading: '3. Explicit Consent, Health ID Controls & How Data Is Shared',
        bullets: [
          'Unselected Registration Consent: Account registration requires affirmative, unchecked consent boxes confirming acceptance of our Terms, Privacy Policy, and clinical/AI notices. You may withdraw consent later via Account Settings or our Data Deletion Policy (/data-deletion), subject to legal retention obligations.',
          'Doctor Access Only via Patient Consent: When you book an appointment, your private lab reports are NOT shared automatically. You choose specific reports to share, and you can review or update shared reports from My Appointments.',
          'JHID Emergency Lookup Control: In Account Settings (Privacy & Data Management), you control the "Allow JHID Emergency Lookup" toggle, which governs whether emergency responders or users querying your JHID / emergency QR token can view your emergency summary (blood group, allergies, chronic conditions, emergency contact). Lab reports and private chats are never exposed in JHID emergency lookup.',
          'No Commercial Sale of Health Data: We never sell, rent, or trade patient health records or personal data to advertisers, insurers, or data brokers.',
        ],
      },
      {
        id: 'service-providers',
        heading: '4. Third-Party Service Providers & Data Processors',
        paragraphs: [
          'To operate Jivexa Health reliably, limited data is processed by technical infrastructure providers acting under confidentiality and security obligations:',
        ],
        bullets: [
          'AI Inference Processing (Google Gemini API): Chat prompts and extracted report text/images submitted to AI features are transmitted securely to Google Gemini models solely to generate educational responses and structured biomarker analyses. [PLACEHOLDER: Confirm enterprise API zero-training / retention terms with legal & engineering review].',
          'Transactional Email Delivery (Brevo / SMTP): Your email address and name are used to dispatch 6-digit OTP verification codes, password reset instructions, and appointment alerts.',
          'Cloud & Database Infrastructure: Application servers and MongoDB Atlas cloud database store account, appointment, and health record data. [PLACEHOLDER: Confirm primary database hosting region (India vs cross-border) and Data Processing Agreements].',
          'Payment Gateways (if/when online fee checkout is enabled): [PLACEHOLDER: Specify integrated payment gateway partner and PCI-DSS compliance disclosure once live payment collection is active].',
          'Legal Disclosures: We may disclose limited information when required by a binding court order, statutory authority, or lawful government notice under Indian law.',
        ],
      },
      {
        id: 'security-safeguards',
        heading: '5. Security Safeguards & Certification Transparency',
        paragraphs: [
          'We implement layered technical and organizational safeguards including bcrypt password hashing, signed JWT session tokens, HTTP-only authentication cookies, role-based access control (separating Patient, Doctor, and Admin endpoints), TLS/HTTPS encryption in transit, rate limiting, and audit logging.',
          'Transparency Notice: Security and regulatory compliance are ongoing engineering responsibilities. Jivexa Health does not currently claim ISO/IEC 27001 certification, HIPAA compliance certification, or ABDM/regulatory approval unless separately audited and formally announced. [PLACEHOLDER: Update upon completion of third-party security audit / ISO 27001 certification].',
        ],
      },
      {
        id: 'retention-and-rights',
        heading: '6. Data Retention, Your Rights & Children’s Privacy',
        bullets: [
          'Right to Access & Export: You can view your health profile, medical reports, prescriptions, and audit logs in your dashboard and download a JSON backup from Account Settings → Export Data.',
          'Right to Correction & Erasure: You can edit profile details in your dashboard, delete individual medical reports, or request full account erasure under our Data Deletion Policy (/data-deletion).',
          'Children’s Data: Accounts for individuals under 18 years of age require verifiable parent/guardian consent, and Jivexa does not engage in behavioral tracking or targeted advertising directed at children.',
          'Retention Windows: Active account data is retained while your account remains open; post-deletion exceptions for clinical prescription retention or fraud/audit logs are detailed in our Data Deletion Policy. [PLACEHOLDER: Finalize retention schedule after legal counsel review].',
        ],
      },
      {
        id: 'privacy-contact',
        heading: '7. Grievance Officer & Privacy Contact',
        paragraphs: [
          `For privacy inquiries, consent withdrawal, or complaints, email ${BRAND_CONTACT.email} or consult our Grievance Redressal Policy (/grievance-policy). Resident Grievance Officer details: ${BRAND_CONTACT.grievanceOfficerPlaceholder}, Address: ${BRAND_CONTACT.registeredAddressPlaceholder}.`,
        ],
      },
    ],
  },

  // =========================================================================
  // 3. MEDICAL DISCLAIMER
  // =========================================================================
  {
    slug: 'disclaimer',
    route: '/disclaimer',
    shortTitle: 'Medical Disclaimer',
    title: 'Medical Disclaimer',
    badge: 'Clinical Safety Notice • jivexahealth.com',
    subtitle:
      'Essential clinical safety boundaries covering non-emergency status, AI educational guidance, independent doctor consultations, and JHID emergency summaries.',
    effectiveDate: BRAND_CONTACT.effectiveDatePlaceholder,
    lastUpdated: 'December 30, 2026 (Draft for Legal Review)',
    appliesTo: 'All Platform Content, AI Tools, JHID & Consultation Bookings',
    summaryCallout: {
      variant: 'danger',
      title: 'NOT AN EMERGENCY MEDICAL SERVICE',
      body:
        'Do NOT use Jivexa Health, the AI Health Assistant, or appointment booking for medical emergencies. If you experience chest pain, severe breathing difficulty, sudden weakness/numbness, heavy bleeding, severe allergic reaction, trauma, or thoughts of self-harm, call 112 / 108 / 102 or go to the nearest hospital emergency room immediately.',
    },
    sections: [
      {
        id: 'no-medical-advice',
        heading: '1. Platform Information Is Not Medical Advice or Diagnosis',
        paragraphs: [
          'All content presented on Jivexa Health—including AI Health Assistant answers, AI Medical Report Analyzer breakdowns, Health Scores, biomarker flags, and resource articles—is provided strictly for general informational and educational purposes.',
          'Nothing generated by the platform establishes a diagnosis, predicts medical outcomes, prescribes medication, or substitutes for a physical examination and clinical judgment by a qualified Registered Medical Practitioner.',
        ],
      },
      {
        id: 'ai-limitations',
        heading: '2. AI Health Assistant & Report Analyzer Safety Boundaries',
        bullets: [
          'Not Diagnostic Tools: AI-generated summaries, reference-range comparisons, and lifestyle suggestions are not medical diagnoses or treatment plans.',
          'Verification Against Original Reports: Automated PDF/image parsing and optical character recognition (OCR) can misread low-quality scans, skewed tables, or unit variations. Always verify every numeric value and reference interval against your original laboratory report.',
          'Incomplete Clinical Context: AI tools cannot examine you physically, verify vital signs directly, or replace longitudinal physician evaluation.',
        ],
      },
      {
        id: 'independent-doctors',
        heading: '3. Doctor Verification & Independent Clinical Responsibility',
        paragraphs: [
          'Jivexa Health verifies submitted practitioner registration details (such as NMC / State Medical Council registration numbers and qualifications) via administrative review before enabling doctor visibility in Find Doctor. However, Jivexa Health does not practice medicine, supervise clinical consultations, or guarantee clinical outcomes.',
          'During online video or in-person consultations, the consulting doctor is solely responsible for clinical evaluation, diagnosis, prescription legality under the Telemedicine Practice Guidelines, 2020, and follow-up care.',
        ],
      },
      {
        id: 'jhid-emergency-card',
        heading: '4. JIVEXA Health ID (JHID) Emergency Summary Notice',
        paragraphs: [
          'The JHID Emergency Summary displays critical information entered or maintained by the patient (such as blood group, allergies, chronic conditions, and emergency contacts) when emergency lookup is enabled. Jivexa Health cannot independently verify the medical accuracy or real-time currency of self-entered patient fields.',
        ],
      },
      {
        id: 'no-doctor-patient-relationship',
        heading: '5. No Doctor–Patient Relationship from Platform Browsing or AI Use',
        paragraphs: [
          'Browsing Jivexa Health, creating a Patient account, generating a JHID, or interacting with Jivexa AI does not create a doctor–patient relationship. A clinical relationship arises solely between you and a verified Registered Medical Practitioner during an accepted medical consultation.',
        ],
      },
    ],
  },

  // =========================================================================
  // 4. REFUND & CANCELLATION POLICY
  // =========================================================================
  {
    slug: 'refund-policy',
    route: '/refund-policy',
    shortTitle: 'Refund & Cancellation Policy',
    title: 'Refund & Cancellation Policy',
    badge: 'Appointments & Fees • jivexahealth.com',
    subtitle:
      'Clear refund tiers and cancellation rules for doctor appointments and online consultations on Jivexa Health.',
    effectiveDate: 'December 30, 2026',
    lastUpdated: 'December 30, 2026',
    appliesTo: 'Doctor Discovery, Appointment Bookings & Online/Clinic Consultations',
    summaryCallout: {
      variant: 'emerald',
      title: 'How Refund Windows & Appointment-Day Priority Work',
      body:
        'Patient cancellation time tiers (within 1 hour, 1–5 hours, and after 5 hours) are calculated from the timestamp of payment confirmation. For any patient-initiated cancellation occurring on the scheduled appointment date, the appointment-day rule (50% refund) overrides time-based rules.',
    },
    sections: [
      {
        id: 'scope-and-payment-mode',
        heading: '1. Scope & Consultation Fee Responsibilities',
        paragraphs: [
          'This Refund & Cancellation Policy governs appointments and consultations booked through Jivexa Health. Unlaunched roadmap modules (such as pharmacy orders or ambulance dispatch) are not covered by this policy.',
          'Each verified doctor sets and displays their consultation fee (in INR) on their profile prior to booking. Refunds described in this policy apply to confirmed consultation fee payments made in connection with a booked appointment.',
        ],
        bullets: [
          'Free Platform Services: Patient account registration, JIVEXA Health ID (JHID) generation, Health Vault storage, and daily free-tier AI Health Assistant / AI Report Analyzer usage carry no consultation fee.',
          'Completed Consultations: Once a doctor consultation has been completed and clinical advice or a digital prescription has been rendered, the consultation fee is non-refundable except in verified cases of duplicate payment or verified technical failure.',
        ],
      },
      {
        id: 'cancellation-refund-matrix',
        heading: '2. Refund & Cancellation Schedule',
        paragraphs: [
          'Refund eligibility is determined by who initiated the cancellation, when it occurred relative to payment confirmation and the scheduled appointment date, and whether the session experienced a verified technical failure:',
        ],
        table: {
          headers: ['Scenario', 'Condition / Calculation Basis', 'Refund Entitlement'],
          rows: [
            [
              'Doctor Cancellation',
              'Doctor cancels a Confirmed appointment or rejects a Pending paid booking.',
              '100% refund',
            ],
            [
              'Patient Cancellation — Within 1 Hour',
              'Patient cancels within 1 hour of payment confirmation (and NOT on the appointment date).',
              '100% refund',
            ],
            [
              'Patient Cancellation — After 1 Hour & Up to 5 Hours',
              'Patient cancels more than 1 hour and up to 5 hours after payment confirmation (and NOT on the appointment date).',
              '90% refund',
            ],
            [
              'Patient Cancellation — After 5 Hours',
              'Patient cancels more than 5 hours after payment confirmation.',
              '50% refund',
            ],
            [
              'Appointment-Day Cancellation (Patient)',
              'Patient cancels on the scheduled calendar date of the appointment (overrides all time-based rules above).',
              '50% refund',
            ],
            [
              'Patient No-Show',
              'Patient fails to join or attend the confirmed online or in-person appointment.',
              '50% refund',
            ],
            [
              'Verified Technical Failure',
              'Verified platform or audio/video connectivity failure prevents the online consultation from taking place.',
              '100% refund or free rescheduling',
            ],
          ],
        },
        callout: {
          variant: 'amber',
          title: 'Priority Rule for Same-Day / Appointment-Day Bookings',
          body:
            'Time windows are measured from payment confirmation, except that appointment-day rules always take priority for patient cancellations. If a patient cancels on the calendar date of the appointment—even within 1 hour or within 5 hours of payment confirmation—the appointment-day cancellation rate of 50% refund applies. Doctor cancellations always receive a 100% refund.',
        },
      },
      {
        id: 'how-to-cancel',
        heading: '3. How to Cancel or Report Technical Failure',
        bullets: [
          'Cancel via Dashboard: Sign in to your Patient account, open My Appointments, choose the Pending or Confirmed appointment, and confirm cancellation. Your booked slot is released immediately.',
          'Doctor Cancellations: If a doctor cannot honor a Confirmed appointment, they must cancel or reject promptly with a documented reason so the patient receives a 100% refund without penalty.',
          `Report Technical Issues or No-Show Disputes: Email ${BRAND_CONTACT.email} promptly with your Booking ID, scheduled slot date/time, and details of the technical disruption or billing concern so our support team can verify and process either a 100% refund or free rescheduling.`,
        ],
      },
      {
        id: 'refund-processing-timeline',
        heading: '4. Refund Processing & Grievance Escalation',
        bullets: [
          'Refund Method & Timelines: Approved refunds are returned to the original payment source in accordance with standard banking, card, or UPI processing timelines (typically 5–7 business days from approval).',
          'Direct-to-Clinic Settlements: Where a consultation fee was paid directly to a doctor or clinic outside online prepayment, refund settlement is coordinated directly with that clinic, with Jivexa Support assisting on unresolved requests.',
          `Dispute & Grievance Escalation: For duplicate charges, technical failure reviews, or delayed refunds, email ${BRAND_CONTACT.email} or file a grievance under our Grievance Redressal Policy (/grievance-policy).`,
        ],
      },
    ],
  },

  // =========================================================================
  // 5. DOCTOR TERMS & CONDITIONS
  // =========================================================================
  {
    slug: 'doctor-terms',
    route: '/doctor-terms',
    shortTitle: 'Doctor Terms & Conditions',
    title: 'Doctor Terms & Conditions',
    badge: 'Practitioner Agreement • jivexahealth.com',
    subtitle:
      'Terms governing Registered Medical Practitioners who register, undergo credential verification, manage schedules, and conduct consultations on Jivexa Health.',
    effectiveDate: BRAND_CONTACT.effectiveDatePlaceholder,
    lastUpdated: 'December 30, 2026 (Draft for Legal Review)',
    appliesTo: 'Doctors & Registered Medical Practitioners (RMPs)',
    summaryCallout: {
      variant: 'emerald',
      title: 'Verification Required Before Patient Discovery',
      body:
        'All Doctor accounts start with Pending Verification status and remain hidden from Patient Find Doctor search until an authorized Jivexa Administrator verifies submitted NMC / State Medical Council credentials.',
    },
    sections: [
      {
        id: 'credentialing-and-verification',
        heading: '1. Registration, Credentialing & Verification Standards',
        bullets: [
          'Active Registration: Only qualified medical practitioners holding active, unencumbered registration with the National Medical Commission (NMC) or a State Medical Council in India may register as a Doctor.',
          'Truthful Submissions: You must submit accurate medical qualifications, specialization, NMC / State Council registration number, clinic name, address, phone number, and consultation fee.',
          'Admin Verification Gate: Accounts remain in PENDING_VERIFICATION status until reviewed and approved by Jivexa Administration. Admin approval confirms alignment with submitted registration records for directory listing and does not constitute employment, medical licensing, or statutory endorsement.',
          'Ongoing Accuracy: You must immediately notify Jivexa Health at jivexahealth@gmail.com if your medical registration is suspended, revoked, restricted, or expired.',
        ],
      },
      {
        id: 'telemedicine-compliance',
        heading: '2. Telemedicine Practice Guidelines & Clinical Compliance',
        paragraphs: [
          'When offering online video consultations or digital prescriptions via Jivexa Health, you represent and warrant that you will comply with all applicable Indian medical laws and ethical codes, including the Telemedicine Practice Guidelines, 2020 (Appendix 5 to the Indian Medical Council (Professional Conduct, Etiquette and Ethics) Regulations, 2002; noting the 2023 NMC RMP Regulations remain in abeyance).',
        ],
        bullets: [
          'Practitioner Identification & Consent: Display your name, qualification, and registration number accurately, and obtain/confirm patient consent as required for teleconsultation.',
          'Clinical Appropriateness & Emergencies: Exercise independent professional judgment to determine whether a patient’s condition is suitable for online consultation or requires immediate in-person physical examination or emergency hospital referral.',
          'Prescription Restrictions: Adhere strictly to drug-list restrictions under the Telemedicine Practice Guidelines (List O, List A, List B, and Prohibited medications including Schedule X / narcotics and restricted psychotropics).',
          'Sole Clinical Liability: You bear full and independent professional, ethical, and legal responsibility for every consultation, diagnosis, clinical summary, and digital prescription you issue.',
        ],
      },
      {
        id: 'independent-contractor',
        heading: '3. Independent Practitioner Relationship',
        paragraphs: [
          'Doctors operate on Jivexa Health as independent medical practitioners. Nothing in these Doctor Terms creates an employer–employee relationship, partnership, joint venture, hospital–staff relationship, or agency between you and Jivexa Health. You are responsible for maintaining appropriate professional indemnity insurance and tax compliance ([PLACEHOLDER: Specify any minimum professional indemnity insurance requirement if mandated]).',
        ],
      },
      {
        id: 'schedules-appointments-fees',
        heading: '4. Schedules, Appointment Handling & Fee Settlement',
        bullets: [
          'Accurate Availability: Maintain up-to-date practice days, time slots, consultation modes (In-Person / Video), and consultation fees (₹) in Doctor Profile & Schedule Settings.',
          'Timely Responses: Review Pending appointment requests promptly—accepting, or rejecting with a clear reason—and honor Confirmed slots without arbitrary last-minute cancellations.',
          'Consultation Fees & Payouts: [PLACEHOLDER: Define platform commission/service fee %, payout settlement cycle to Doctor bank account, TDS/GST invoicing, and chargeback allocation once online payment gateway settlement is live].',
        ],
      },
      {
        id: 'patient-data-and-ai',
        heading: '5. Patient Privacy, Consented Records & AI Boundaries',
        bullets: [
          'Consent-Scoped Record Access: You may inspect only patient medical reports and health summaries explicitly shared with you by the patient for a booked consultation.',
          'Confidentiality & Retention: Treat all patient data, consultation notes, and prescriptions as strictly confidential in accordance with medical ethics, the IT SPDI Rules 2011, and the DPDP Act 2023. Maintain required clinical records for statutory retention periods.',
          'No Secondary Use: You may not export, sell, or use patient contact details or health records for unauthorized third-party marketing.',
          'Independent Clinical Review of AI Outputs: Where a patient shares AI-analyzed report summaries, you must independently verify primary clinical findings and original lab reports and never rely solely on automated AI output.',
        ],
      },
      {
        id: 'suspension-and-termination',
        heading: '6. Audit, Suspension & Revocation of Practitioner Access',
        paragraphs: [
          'Jivexa Health reserves the right to request additional verification documents, temporarily hide your profile, or suspend/revoke your Doctor role for falsified credentials, non-compliance with Telemedicine Practice Guidelines, excessive unexcused cancellations, unethical conduct, or unresolved patient grievances.',
        ],
      },
    ],
  },

  // =========================================================================
  // 6. AI USAGE & DISCLAIMER POLICY
  // =========================================================================
  {
    slug: 'ai-policy',
    route: '/ai-policy',
    shortTitle: 'AI Usage & Disclaimer Policy',
    title: 'AI Usage & Disclaimer Policy',
    badge: 'Responsible Clinical AI • jivexahealth.com',
    subtitle:
      'Transparency on how the JIVEXA Health AI Assistant and AI Medical Report Analyzer work, their non-diagnostic limitations, daily usage limits, and data handling.',
    effectiveDate: BRAND_CONTACT.effectiveDatePlaceholder,
    lastUpdated: 'December 30, 2026 (Draft for Legal Review)',
    appliesTo: 'AI Health Assistant, AI Medical Report Analyzer & Report Chat',
    summaryCallout: {
      variant: 'danger',
      title: 'AI Results Are NOT Medical Diagnoses',
      body:
        'Outputs from JIVEXA Health AI Assistant and AI Report Analyzer are informational and educational only. They are not medical diagnoses, prescriptions, or substitutes for evaluation by a qualified doctor.',
    },
    sections: [
      {
        id: 'ai-features-covered',
        heading: '1. Active AI Capabilities Covered by This Policy',
        bullets: [
          'AI Health Assistant: An interactive health literacy assistant for general symptom questions, wellness guidance, and preparing questions for doctor consultations.',
          'AI Medical Report Analyzer & Report Chat: Extracts text and biomarker parameters from uploaded lab PDFs or diagnostic images, compares numeric values against standard reference ranges, computes a deterministic informational Biomarker Index / Health Score when sufficient verified data exists, and answers follow-up questions in the context of that report.',
        ],
      },
      {
        id: 'non-diagnostic-nature',
        heading: '2. Non-Diagnostic Boundaries & Clinical Limitations',
        bullets: [
          'Educational Aid Only: AI explanations simplify medical terminology and highlight biomarkers outside printed reference ranges; they do not diagnose diseases or prescribe treatments.',
          'OCR & Probabilistic Model Risks: AI language models and optical character recognition (OCR) can misread blurry scans, handwritten notes, multi-column lab tables, or non-standard units, and may occasionally generate incomplete or imperfect summaries.',
          'Mandatory Verification: Always compare AI-extracted parameters against your original laboratory report and consult a verified doctor before acting on any finding.',
          'Not for Emergencies: Although Jivexa includes automated safety guardrails that flag urgent red-flag phrases, you must NEVER rely on AI for emergency triage. Call 112 / 108 / 102 or go to the nearest emergency hospital immediately.',
        ],
      },
      {
        id: 'ai-data-handling',
        heading: '3. How Your Prompts & Lab Reports Are Processed',
        paragraphs: [
          'When you submit a message to the AI Health Assistant or upload a report to the AI Medical Report Analyzer:',
        ],
        bullets: [
          'Authenticated Isolation: Saved AI conversations and analyzed medical reports are tied strictly to your authenticated account and remain private unless you explicitly share a report with a doctor.',
          'External AI Inference: Prompts, extracted document text, or report images are transmitted over encrypted HTTPS to configured Google Gemini AI endpoints strictly to generate your response or analysis. [PLACEHOLDER: Confirm enterprise Gemini API data-retention / zero-training configuration and DPA status with engineering & legal counsel].',
          'Data Minimization Tip: Avoid including unnecessary identifiers (such as Aadhaar numbers, financial details, or unrelated third-party personal data) in free-text AI chat prompts.',
        ],
      },
      {
        id: 'daily-quotas-and-acceptable-use',
        heading: '4. Fair-Use Daily AI Quotas & Prohibited AI Use',
        paragraphs: [
          'To ensure platform reliability and clinical safety, default daily AI usage allowances apply per user and reset automatically at 12:00 AM IST (subject to system configuration):',
        ],
        table: {
          headers: ['AI Module', 'Default Daily Allowance', 'Reset Schedule'],
          rows: [
            ['AI Medical Report Analyzer', '3 unique report analyses / day', '12:00 AM IST daily'],
            ['AI Health Assistant Chat', '30 messages / day', '12:00 AM IST daily'],
            ['Report-Context Follow-Up Chat', '20 messages / day', '12:00 AM IST daily'],
          ],
        },
      },
      {
        id: 'prohibited-ai-conduct',
        heading: '5. Prohibited AI Misuse',
        bullets: [
          'Using automated scripts, bots, or multiple accounts to bypass daily AI usage quotas.',
          'Submitting prompt-injection attacks, attempting to extract system instructions, or inducing unsafe medical/medication outputs.',
          'Uploading third-party medical records without lawful consent, or presenting Jivexa AI outputs as certified medical advice to third parties.',
        ],
      },
    ],
  },

  // =========================================================================
  // 7. GRIEVANCE REDRESSAL POLICY
  // =========================================================================
  {
    slug: 'grievance-policy',
    route: '/grievance-policy',
    shortTitle: 'Grievance Redressal Policy',
    title: 'Grievance Redressal Policy',
    badge: 'Statutory Redressal • jivexahealth.com',
    subtitle:
      'Transparent mechanism for reporting privacy concerns, data rights requests, doctor conduct issues, payment/refund disputes, and unlawful content takedowns.',
    effectiveDate: BRAND_CONTACT.effectiveDatePlaceholder,
    lastUpdated: 'December 30, 2026 (Draft for Legal Review)',
    appliesTo: 'All Users, Patients, Doctors & Affected Third Parties',
    summaryCallout: {
      variant: 'amber',
      title: 'Placeholders Requiring Grievance Officer Designation',
      body:
        'Before public commercial launch under the IT Intermediary Rules, 2021 and DPDP Act, 2023, Jivexa Health must designate and publish the name, Indian office address, and phone number of a resident Grievance Officer.',
    },
    sections: [
      {
        id: 'statutory-basis',
        heading: '1. Regulatory Alignment & Scope',
        paragraphs: [
          'This Grievance Redressal Policy is structured in alignment with:',
        ],
        bullets: [
          'Rule 3(2) of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.',
          'Section 13 of the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025 (Data Principal grievance redressal prior to Data Protection Board escalation).',
          'Consumer Protection Act, 2019 & Consumer Protection (E-Commerce) Rules, 2020 (to the extent applicable to online appointment or fee facilitation).',
        ],
      },
      {
        id: 'grievance-officer',
        heading: '2. Designated Grievance Officer Details',
        table: {
          headers: ['Particular', 'Official Details / Pending Legal Placeholder'],
          rows: [
            ['Platform Name & Website', `${BRAND_CONTACT.brandName} (${BRAND_CONTACT.website})`],
            ['Grievance & Support Email', BRAND_CONTACT.email],
            ['Grievance Officer Name', BRAND_CONTACT.grievanceOfficerPlaceholder],
            ['Registered / Office Address', BRAND_CONTACT.registeredAddressPlaceholder],
            ['Contact Phone & Hours', BRAND_CONTACT.grievancePhonePlaceholder],
          ],
        },
      },
      {
        id: 'how-to-submit',
        heading: '3. How to File a Grievance or Support Complaint',
        bullets: [
          `Email Submission: Send an email to ${BRAND_CONTACT.email} with subject line "[Grievance] - <Category> - <Registered Email / Booking ID>".`,
          'In-App Support Ticket: Authenticated users may also submit a Support Ticket routed to Support Administration with priority and tracking status.',
          'Required Information: Include your full name, registered email, date of incident, relevant Appointment ID / Report ID / Doctor name, clear description of the issue, and any supporting screenshots or order/legal documents.',
        ],
      },
      {
        id: 'redressal-timelines',
        heading: '4. Acknowledgment & Resolution Timelines',
        table: {
          headers: ['Complaint / Order Type', 'Target SLA (Verified Statutory Rules)', 'Notes'],
          rows: [
            [
              'General, Privacy, Appointment & Refund Grievances',
              'Acknowledge within 24 hours; resolve within 15 days of receipt',
              'Aligned with Rule 3(2)(a) of the IT Intermediary Rules, 2021. [PLACEHOLDER: Confirm DPDP Rules grievance SLA compliance for May 2027 Phase 3].',
            ],
            [
              'Lawful Takedown Orders (Court / Appropriate Government)',
              'Action within 36 hours of actual knowledge / order receipt',
              'Aligned with Rule 3(1)(d) of the IT Intermediary Rules, 2021.',
            ],
            [
              'Non-Consensual Intimate / Impersonation Imagery (Rule 3(2)(b))',
              'Disable access within 24 hours of verified complaint',
              'Aligned with Rule 3(2)(b) of the IT Intermediary Rules, 2021.',
            ],
          ],
        },
      },
      {
        id: 'escalation',
        heading: '5. Internal Escalation & External Statutory Remedies',
        paragraphs: [
          `If you are unsatisfied with the resolution provided, you may request an internal escalation review by replying to your ticket thread or emailing ${BRAND_CONTACT.email} with subject "[Escalation] - <Ticket/Reference ID>" ([PLACEHOLDER: Insert Senior Escalation Officer / DPO contact if applicable]).`,
          'Depending on the nature of the grievance, you may also exercise statutory remedies before the Data Protection Board of India (for DPDP Act data protection complaints once fully operational), the National Medical Commission / relevant State Medical Council (for clinical misconduct), or consumer dispute redressal commissions under Indian law.',
        ],
      },
    ],
  },

  // =========================================================================
  // 8. DATA DELETION POLICY
  // =========================================================================
  {
    slug: 'data-deletion',
    route: '/data-deletion',
    shortTitle: 'Data Deletion Policy',
    title: 'Data Deletion Policy',
    badge: 'Erasure & Retention • jivexahealth.com',
    subtitle:
      'Step-by-step instructions to export your health backup, delete medical reports or AI chats, and request permanent account and personal data erasure.',
    effectiveDate: BRAND_CONTACT.effectiveDatePlaceholder,
    lastUpdated: 'December 30, 2026 (Draft for Legal Review)',
    appliesTo: 'Patient Accounts, Doctor Accounts & Health Vault Data',
    summaryCallout: {
      variant: 'emerald',
      title: 'Export Your Records Before Deleting Your Account',
      body:
        'Account deletion is permanent and irreversible. Before submitting an account deletion request, download a copy of your health profile, prescriptions, and record summaries using Account Settings → Export Data.',
    },
    sections: [
      {
        id: 'erasure-rights',
        heading: '1. Your Right to Consent Withdrawal & Data Erasure',
        paragraphs: [
          'Under the Digital Personal Data Protection Act, 2023 (Section 6 consent withdrawal and Section 12 right to erasure) and applicable IT SPDI Rules, 2011, you may request deletion of your personal data when it is no longer necessary for the specified purpose or upon withdrawing consent, subject to statutory retention obligations under Indian law.',
        ],
      },
      {
        id: 'granular-deletion',
        heading: '2. Deleting Specific Records Without Closing Your Account',
        bullets: [
          'Medical Reports: Open AI Report Analyzer → History (or Health Records Vault) and select Delete on any report you wish to remove permanently from your vault.',
          'AI Health Assistant Conversations: Delete individual chat threads or clear your conversation history inside the JIVEXA Health AI Assistant.',
          'Revoking Doctor Report Sharing: Manage or review appointment report sharing from My Appointments or disable Emergency Lookup in Account Settings.',
          'Revoking Active Sessions: Log out remotely from all other browsers/devices via Account Settings → Active Login Sessions → Log Out All Other Devices.',
        ],
      },
      {
        id: 'full-account-deletion',
        heading: '3. How to Request Full Account & Data Deletion',
        bullets: [
          `Verified Email Request (Recommended): Send an email from your registered email address to ${BRAND_CONTACT.email} with subject "Account & Data Deletion Request — [Your Registered Email / User ID]".`,
          'In-App Settings Closure Initiation: Navigate to Account Settings → Privacy & Data Management → Close JIVEXA Account and confirm the closure prompt. (Note: For your security, verified confirmation or administrative verification may be required to complete full server-side erasure across all linked records).',
          'Identity Verification: To prevent unauthorized deletion of medical accounts, we verify requests via your registered email address / OTP confirmation before executing permanent deletion.',
          'Processing Timeline: Verified deletion requests are processed within [PLACEHOLDER: e.g., 7–30 calendar days] from confirmation.',
        ],
      },
      {
        id: 'deleted-vs-retained',
        heading: '4. What Is Deleted vs. Narrow Legal Retention Exceptions',
        table: {
          headers: ['Data Category', 'Action on Verified Account Deletion', 'Retention Exception / Legal Basis'],
          rows: [
            [
              'Account Credentials, OTPs & Active Sessions',
              'Permanently deleted and sessions invalidated immediately.',
              'None.',
            ],
            [
              'Patient / Doctor Profile & JIVEXA Health ID (JHID)',
              'Permanently deleted; JHID emergency lookup becomes inactive.',
              'None, unless active fraud investigation is pending.',
            ],
            [
              'Uploaded Lab Reports & AI Chat History',
              'Permanently deleted from user vault & active storage.',
              '[PLACEHOLDER: Confirm automated backup purge window, e.g., X days for encrypted database snapshots].',
            ],
            [
              'Doctor Consultation Summaries & Prescriptions',
              'Removed from user access; doctor/clinical retention rules may apply.',
              'Medical practitioners may be legally required to retain clinical records/prescriptions under Indian medical regulations ([PLACEHOLDER: e.g., 3 years under IMC guidelines]).',
            ],
            [
              'Payment Invoices / Security Audit Logs',
              'Personal identifiers minimized or decoupled where legally permitted.',
              'Retained solely for statutory tax/accounting compliance or legal defense ([PLACEHOLDER: Define statutory retention years]).',
            ],
          ],
        },
      },
      {
        id: 'deletion-contact',
        heading: '5. Questions or Unresolved Deletion Requests',
        paragraphs: [
          `If your deletion request is delayed or you require confirmation of erasure, email ${BRAND_CONTACT.email} or escalate through our Grievance Redressal Policy (/grievance-policy).`,
        ],
      },
    ],
  },

  // =========================================================================
  // 9. COOKIE POLICY
  // =========================================================================
  {
    slug: 'cookie-policy',
    route: '/cookie-policy',
    shortTitle: 'Cookie Policy',
    title: 'Cookie & Browser Storage Policy',
    badge: 'Session & Storage Notice • jivexahealth.com',
    subtitle:
      'Transparent disclosure of strictly necessary authentication cookies and browser storage used by Jivexa Health—with zero third-party advertising trackers.',
    effectiveDate: BRAND_CONTACT.effectiveDatePlaceholder,
    lastUpdated: 'December 30, 2026 (Draft for Legal Review)',
    appliesTo: 'All Visitors, Patients, Doctors & Administrators on jivexahealth.com',
    summaryCallout: {
      variant: 'emerald',
      title: 'Strictly Necessary Storage Only — No Ad Trackers',
      body:
        'Jivexa Health uses only strictly necessary HTTP-only session cookies and essential browser storage (localStorage / sessionStorage) to keep your login secure and preserve UI preferences. We do NOT deploy third-party advertising or cross-site tracking cookies.',
    },
    sections: [
      {
        id: 'why-applicable',
        heading: '1. Why This Policy Applies',
        paragraphs: [
          'Cookies are small text files placed on your browser by web servers, while Web Storage (localStorage and sessionStorage) stores key-value state locally in your browser. Even when a website does not serve targeted advertisements, clear disclosure of authentication cookies and local browser storage supports user transparency under Indian privacy standards.',
        ],
      },
      {
        id: 'cookies-and-storage-inventory',
        heading: '2. Cookies & Browser Storage Currently Used on Jivexa Health',
        table: {
          headers: ['Name / Key Pattern', 'Mechanism', 'Purpose', 'Duration'],
          rows: [
            [
              'token',
              'HTTP-only Cookie (Backend API)',
              'Strictly necessary JWT session cookie authenticating Patient and Doctor API requests securely.',
              'Up to 7 days or until logout / revocation',
            ],
            [
              'admin_token',
              'HTTP-only Cookie (Backend API)',
              'Strictly necessary isolated session cookie used solely for authorized Administrative Portal sessions.',
              'Session / configured admin expiry or logout',
            ],
            [
              'jivexa_node_jwt_token & jivexa_session_user',
              'localStorage',
              'Maintains authenticated session continuity and user role context across page reloads; cleared on logout.',
              'Until logout or browser storage cleared',
            ],
            [
              'jivexa_theme & jivexa_splash_shown',
              'localStorage / sessionStorage',
              'Remembers Light/Dark mode theme preference and prevents re-showing the splash screen during a tab session.',
              'Persistent (theme) / Tab session (splash)',
            ],
            [
              'jivexa_chats_*, jivexa_db_*, jivexa_profile_*',
              'localStorage',
              'User-scoped local cache for responsive dashboard loading of AI conversations, appointments, and profile snapshots.',
              'Until cleared by user or browser reset',
            ],
          ],
        },
      },
      {
        id: 'no-tracking-cookies',
        heading: '3. Third-Party Analytics & Advertising Cookies',
        paragraphs: [
          'Jivexa Health does NOT currently embed third-party advertising pixels, cross-site behavioral tracking cookies, or marketing retargeting networks.',
          'If Jivexa introduces optional analytics or third-party preference cookies in the future, we will update this Cookie Policy prior to deployment and provide an explicit consent banner allowing you to opt in or decline non-essential cookies.',
        ],
      },
      {
        id: 'managing-cookies',
        heading: '4. Managing or Disabling Cookies & Browser Storage',
        bullets: [
          'Browser Settings: You can view, block, or delete cookies and site data at any time through your browser settings (Chrome, Safari, Firefox, Edge).',
          'Impact of Blocking Essential Storage: Disabling strictly necessary cookies (such as the HTTP-only authentication cookie) or clearing localStorage may sign you out and prevent access to authenticated Patient or Doctor dashboards.',
          'Shared Devices: Always click Logout after using Jivexa Health on a shared or public computer so local session tokens and cached dashboard items are cleared.',
        ],
      },
      {
        id: 'cookie-contact',
        heading: '5. Contact Us',
        paragraphs: [
          `For questions about cookies or browser storage on Jivexa Health, contact ${BRAND_CONTACT.email}.`,
        ],
      },
    ],
  },
];

export const LEGAL_POLICY_BY_SLUG: Record<LegalPolicySlug, LegalPolicyDocument> = LEGAL_POLICY_DOCUMENTS.reduce(
  (acc, doc) => {
    acc[doc.slug] = doc;
    return acc;
  },
  {} as Record<LegalPolicySlug, LegalPolicyDocument>
);
