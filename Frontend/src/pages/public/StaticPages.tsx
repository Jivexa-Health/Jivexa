import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import {
  Shield, BookOpen, Clock, Users, HelpCircle, Check, Mail, MapPin,
  Sparkles, Stethoscope, Pill, Activity, ArrowRight, ChevronDown, ChevronUp, Lock,
  FileText, Calendar, CheckCircle2, ShieldCheck, ClipboardCheck, Globe
} from 'lucide-react';

// --- ABOUT PAGE ---
export const About: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: 'var(--background)', overflowX: 'hidden' }} className="animate-fade-in">
      {/* 1. Executive Hero Section */}
      <section
        style={{
          padding: '84px 0 68px 0',
          background: 'radial-gradient(ellipse at 50% -10%, rgba(5, 150, 105, 0.09) 0%, var(--background) 68%)',
          borderBottom: '1px solid var(--border)'
        }}
      >
        <div className="container" style={{ textAlign: 'center', maxWidth: '880px', margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px', padding: '0 24px' }}>
          <div className="gold-accent-pill" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            <Sparkles size={13} />
            <span>THE CONNECTED HEALTHCARE OPERATING SYSTEM</span>
          </div>

          <h1 style={{ fontSize: 'clamp(2.2rem, 4vw, 3.25rem)', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.035em', lineHeight: '1.12', margin: 0 }}>
            Healthcare, <span style={{ color: 'var(--primary)' }}>Connected &amp; Intelligent</span>.
          </h1>

          <p style={{ color: 'var(--text-muted)', fontSize: '1.12rem', lineHeight: '1.65', maxWidth: '680px', margin: 0 }}>
            Jivexa Health unifies Patients, Verified Doctors, and Clinical Operations into one consent-governed platform with AI diagnostics interpretation and Digital Health IDs.
          </p>

          {/* Metrics Strip */}
          <div
            className="saas-card gold-hairline-top grid-2-mobile tablet-grid-2"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '16px',
              width: '100%',
              maxWidth: '800px',
              marginTop: '14px',
              padding: '22px'
            }}
          >
            {[
              { stat: '24 / 7', label: 'AI Health Guidance', color: 'var(--primary)' },
              { stat: 'JHID', label: 'Unified Health ID', color: 'var(--secondary)' },
              { stat: 'Consent', label: 'Privacy Architecture', color: 'var(--primary-dark)' },
              { stat: 'Verified', label: 'Doctor Directory', color: 'var(--gold)' }
            ].map((item, idx) => (
              <div
                key={item.label}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  textAlign: 'center',
                  borderLeft: idx > 0 ? '1px solid var(--border)' : 'none',
                  paddingLeft: idx > 0 ? '8px' : '0'
                }}
              >
                <span className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 800, color: item.color }}>{item.stat}</span>
                <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{item.label}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '12px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <Button size="lg" onClick={() => navigate('/signup')}>
              Get Started <ArrowRight size={16} />
            </Button>
            <Button variant="outline" size="lg" onClick={() => navigate('/how-it-works')}>
              See How It Works
            </Button>
          </div>
        </div>
      </section>

      {/* 2. Core Platform Pillars */}
      <section style={{ padding: '76px 0', backgroundColor: 'var(--surface)' }}>
        <div className="container" style={{ maxWidth: '1140px', margin: '0 auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: '44px' }}>
          <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--primary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Core Architecture</span>
            <h2 style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Engineered for Clinical Clarity</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '1rem', lineHeight: '1.6', margin: 0 }}>
              Built to remove fragmented records, opaque lab jargon, and disconnected appointment workflows.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }} className="grid-3-mobile">
            {[
              { icon: <Sparkles size={22} />, bg: 'var(--primary-light)', color: 'var(--primary)', title: 'AI Lab Report Analyzer', desc: 'Parses uploaded diagnostic PDFs and lab images, compares biomarkers against reference ranges, and answers follow-up questions in context.' },
              { icon: <ShieldCheck size={22} />, bg: 'var(--secondary-light)', color: 'var(--secondary)', title: 'Digital Health ID (JHID)', desc: 'Every registered patient receives a permanent JIVEXA Health Identifier with emergency QR verification and explicit consent toggles.' },
              { icon: <Stethoscope size={22} />, bg: 'var(--gold-light)', color: 'var(--gold-deep)', title: 'Verified Doctor Discovery', desc: 'Every medical practitioner undergoes registration review and admin verification before appearing in patient search and booking.' },
              { icon: <Calendar size={22} />, bg: 'var(--primary-light)', color: 'var(--primary)', title: 'Connected Consultations', desc: 'Real-time slot scheduling with atomic double-booking protection, synced across Patient Appointments and the Doctor Dashboard.' },
              { icon: <FileText size={22} />, bg: 'var(--secondary-light)', color: 'var(--secondary)', title: 'Encrypted Health Vault', desc: 'Centralize prescriptions, diagnostic reports, allergies, and longitudinal timelines while keeping medical documents private by default.' },
              { icon: <Lock size={22} />, bg: 'var(--primary-light)', color: 'var(--primary)', title: 'Role-Based Access Control', desc: 'Strict backend JWT authorization isolates Patient, Doctor, and Administrative capabilities with auditable security logging.' }
            ].map((item) => (
              <Card key={item.title} hoverable style={{ backgroundColor: 'var(--surface-raised)', padding: '26px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ width: '44px', height: '44px', borderRadius: '11px', backgroundColor: item.bg, color: item.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {item.icon}
                </div>
                <h3 style={{ fontSize: '1.12rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>{item.title}</h3>
                <p style={{ fontSize: '0.89rem', color: 'var(--text-muted)', lineHeight: '1.6', margin: 0 }}>{item.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 3. CTA Banner */}
      <section style={{ padding: '72px 0', background: 'var(--gradient-brand)', color: '#ffffff', textAlign: 'center', borderTop: '1px solid rgba(251, 191, 36, 0.25)' }}>
        <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', maxWidth: '700px', margin: '0 auto', padding: '0 24px' }}>
          <span style={{ fontSize: '0.74rem', color: '#fef3c7', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em' }}>JIVEXA HEALTH • AI-POWERED HEALTH. CONNECTED CARE.</span>
          <h2 style={{ fontSize: 'clamp(1.85rem, 3.5vw, 2.45rem)', fontWeight: 800, lineHeight: 1.15, color: '#ffffff', margin: 0 }}>
            Start Managing Care in One Connected System
          </h2>
          <p style={{ color: '#ecfdf5', fontSize: '1.05rem', lineHeight: '1.6', margin: 0 }}>
            Create your Patient Health Vault or register your Medical Practice in under a minute at jivexahealth.com.
          </p>
          <div style={{ display: 'flex', gap: '12px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <Button size="lg" onClick={() => navigate('/signup')} style={{ backgroundColor: '#ffffff', color: '#065f46' }}>
              Create Free Account <ArrowRight size={17} />
            </Button>
            <Button variant="outline" size="lg" onClick={() => navigate('/for-doctors')} style={{ backgroundColor: 'rgba(255,255,255,0.14)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.35)' }}>
              For Doctors
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};

// --- HOW IT WORKS PAGE ---
export const HowItWorks: React.FC = () => {
  const navigate = useNavigate();

  const stages = [
    {
      num: '01',
      badge: 'Patient Onboarding & JHID',
      title: 'Create Your Unified Profile & Digital Health ID',
      desc: 'Register once with a unique verified email to generate your permanent JIVEXA Health ID (JHID), store blood group and allergies, and manage consent preferences.',
      points: ['One unified account across roles', 'Instant QR-ready Emergency Health ID', 'Consent-gated profile privacy'],
      color: 'var(--primary)'
    },
    {
      num: '02',
      badge: 'AI Clinical Intelligence',
      title: 'Upload Lab Reports & Ask Health Questions 24/7',
      desc: 'Upload PDF lab reports or diagnostic images into the AI Report Analyzer for parameter breakdowns and reference-interval checks, then continue conversations in context.',
      points: ['Structured biomarker scorecards', 'Context-aware Report Assistant chat', '24/7 JIVEXA Health AI Assistant'],
      color: 'var(--secondary)'
    },
    {
      num: '03',
      badge: 'Verified Care Delivery',
      title: 'Discover Admin-Verified Doctors & Book Slots',
      desc: 'Search approved doctors by specialization, city, or GPS radius, review qualifications and clinic fees, and reserve verified appointment slots without double booking.',
      points: ['Admin-verified practitioner credentials', 'Real-time slot availability', 'Optional consent-based report sharing'],
      color: 'var(--gold)'
    },
    {
      num: '04',
      badge: 'Doctor Consultation & Continuity',
      title: 'Structured Consultations & Digital Prescriptions',
      desc: 'Doctors manage incoming requests, review shared patient summaries, issue digital prescriptions, and record follow-up notes directly onto your Health Timeline.',
      points: ['Synced Patient & Doctor dashboards', 'Digital prescriptions & summaries', 'Chronological Health Timeline'],
      color: 'var(--primary-dark)'
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: 'var(--background)', overflowX: 'hidden' }} className="animate-fade-in">
      <section style={{ padding: '80px 0 56px 0', borderBottom: '1px solid var(--border)', textAlign: 'center', background: 'radial-gradient(ellipse at 50% -15%, rgba(5, 150, 105, 0.08) 0%, var(--background) 70%)' }}>
        <div className="container" style={{ maxWidth: '820px', margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', padding: '0 24px' }}>
          <span className="gold-accent-pill" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Platform Workflow</span>
          <h1 style={{ fontSize: 'clamp(2.1rem, 3.8vw, 2.95rem)', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            How JIVEXA Connects <span style={{ color: 'var(--primary)' }}>Every Care Step</span>
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.08rem', lineHeight: '1.6', margin: 0 }}>
            From instant AI diagnostic literacy to verified doctor consultations and longitudinal digital records.
          </p>
        </div>
      </section>

      <section style={{ padding: '72px 0', backgroundColor: 'var(--surface)' }}>
        <div className="container" style={{ maxWidth: '960px', margin: '0 auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {stages.map((s) => (
            <Card key={s.num} hoverable className="gold-hairline-top" style={{ padding: '28px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '68px 1fr', gap: '22px', alignItems: 'flex-start' }} className="grid-1-mobile">
                <div className="tabular-nums" style={{ width: '60px', height: '60px', borderRadius: '14px', backgroundColor: s.color, color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem', fontWeight: 800 }}>
                  {s.num}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--primary)' }}>{s.badge}</span>
                  <h2 style={{ fontSize: '1.32rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>{s.title}</h2>
                  <p style={{ color: 'var(--text-muted)', lineHeight: '1.6', fontSize: '0.96rem', margin: 0 }}>{s.desc}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px' }}>
                    {s.points.map((pt) => (
                      <span key={pt} style={{ fontSize: '0.78rem', fontWeight: 650, color: 'var(--text-main)', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', padding: '5px 11px', borderRadius: '9999px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircle2 size={13} style={{ color: 'var(--primary)' }} /> {pt}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          ))}

          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginTop: '16px', flexWrap: 'wrap' }}>
            <Button size="lg" onClick={() => navigate('/signup')}>Create Free Account <ArrowRight size={16} /></Button>
            <Button variant="outline" size="lg" onClick={() => navigate('/health-id-lookup')}>Try Health ID Lookup</Button>
          </div>
        </div>
      </section>
    </div>
  );
};

// --- FOR DOCTORS PAGE (Full SaaS Landing Layout) ---
export const ForDoctors: React.FC = () => {
  const navigate = useNavigate();

  const capabilities = [
    { icon: <BadgeCheckIcon />, title: 'Verified Practitioner Credentialing', desc: 'Submit NMC/State Medical Council registration, qualifications, and clinic location for structured admin verification.' },
    { icon: <Calendar size={20} />, title: 'Flexible Days & Slot Scheduler', desc: 'Configure practice days, custom consultation slots, clinic fees, and video or in-person availability in seconds.' },
    { icon: <ClipboardCheck size={20} />, title: 'Appointment Request Workflow', desc: 'Accept, reject with documented reasons, or mark appointments completed with automatic status sync to patients.' },
    { icon: <FileText size={20} />, title: 'Consented Patient Records', desc: 'Review medical reports explicitly shared by patients during appointment booking without violating record privacy.' },
    { icon: <Pill size={20} />, title: 'Digital Prescription Composer', desc: 'Issue structured consultation summaries and digital prescriptions with quick medication presets and follow-up dates.' },
    { icon: <MapPin size={20} />, title: 'Location-Aware Patient Discovery', desc: 'Once approved, appear accurately in Patient Find Doctor search filtered by specialization, city, and radius.' }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: 'var(--background)', overflowX: 'hidden' }} className="animate-fade-in">
      {/* Hero */}
      <section style={{ padding: '80px 0 64px 0', borderBottom: '1px solid var(--border)', background: 'radial-gradient(ellipse at 50% -15%, rgba(5, 150, 105, 0.09) 0%, var(--background) 70%)' }}>
        <div className="container" style={{ maxWidth: '1080px', margin: '0 auto', padding: '0 24px', display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: '40px', alignItems: 'center' }} >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }} className="grid-1-mobile">
            <span className="gold-accent-pill" style={{ width: 'fit-content', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <Stethoscope size={13} /> JIVEXA Clinical Workspace
            </span>
            <h1 style={{ fontSize: 'clamp(2.1rem, 3.8vw, 2.95rem)', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.12, margin: 0 }}>
              Empowering Doctors with <span style={{ color: 'var(--primary)' }}>Modern Practice Infrastructure</span>
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', lineHeight: 1.65, margin: 0 }}>
              Manage your verified medical profile, publish real-time appointment slots, review consented lab reports, and run structured digital consultations in one hospital-grade SaaS workspace.
            </p>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '4px' }}>
              <Button size="lg" onClick={() => navigate('/signup?role=DOCTOR')}>
                Register as Doctor <ArrowRight size={16} />
              </Button>
              <Button variant="outline" size="lg" onClick={() => navigate('/login')}>
                Practitioner Sign In
              </Button>
            </div>
          </div>

          <Card className="gold-hairline-top" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase' }}>Doctor Onboarding Flow</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>3 Steps to Go Live</div>
                </div>
                <span className="gold-accent-pill" style={{ fontSize: '0.68rem' }}>NMC Verified</span>
              </div>
              {[
                { step: '1', title: 'Register Medical Credentials', sub: 'NMC / State Council ID, specialization & clinic' },
                { step: '2', title: 'Admin Credential Verification', sub: 'Reviewed & approved with full audit trail' },
                { step: '3', title: 'Receive Patient Bookings', sub: 'Appear in Find Doctor & manage slots live' }
              ].map((row) => (
                <div key={row.step} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                  <div style={{ width: '30px', height: '30px', borderRadius: '8px', background: 'var(--gradient-brand)', color: 'white', fontWeight: 800, fontSize: '0.82rem', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{row.step}</div>
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 750, color: 'var(--text-main)' }}>{row.title}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{row.sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section style={{ padding: '72px 0', backgroundColor: 'var(--surface)' }}>
        <div className="container" style={{ maxWidth: '1120px', margin: '0 auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: '36px' }}>
          <div style={{ textAlign: 'center', maxWidth: '620px', margin: '0 auto' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--primary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Doctor Portal Features</span>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--text-main)', margin: '8px 0 0 0' }}>Everything Your Practice Needs</h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }} className="grid-3-mobile">
            {capabilities.map((c) => (
              <Card key={c.title} hoverable style={{ backgroundColor: 'var(--surface-raised)', padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {c.icon}
                </div>
                <h3 style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>{c.title}</h3>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>{c.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

const BadgeCheckIcon = () => <ShieldCheck size={20} />;

// --- FOR PHARMACIES PAGE ---
export const ForPharmacies: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div style={{ padding: '72px 24px', backgroundColor: 'var(--background)' }} className="animate-fade-in">
      <div className="container" style={{ maxWidth: '1040px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '36px' }}>
        <Card className="gold-hairline-top" style={{ padding: '44px 32px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
          <span className="gold-accent-pill" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <Pill size={13} /> Pharmacy Fulfillment Network
          </span>
          <h1 style={{ fontSize: 'clamp(2rem, 3.8vw, 2.75rem)', fontWeight: 800, color: 'var(--text-main)', margin: 0, maxWidth: '720px' }}>
            Streamline Digital Prescriptions &amp; Medicine Fulfillment
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', maxWidth: '640px', margin: 0, lineHeight: 1.6 }}>
            Connect licensed pharmacies to Jivexa Health digital prescriptions with structured verification, inventory tracking, and transparent order fulfillment.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '6px' }}>
            <Button size="lg" onClick={() => navigate('/contact')}>Partner Inquiry</Button>
            <Button variant="outline" size="lg" onClick={() => navigate('/login')}>Sign In</Button>
          </div>
        </Card>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }} className="grid-3-mobile">
          {[
            { icon: <FileText size={20} />, title: 'Verified E-Rx Intake', desc: 'Receive legible, standardized doctor-issued digital prescriptions linked cleanly to consultation records.' },
            { icon: <Activity size={20} />, title: 'Order Status Tracking', desc: 'Keep patients informed through structured verification, packing, dispatch, and fulfillment statuses.' },
            { icon: <Shield size={20} />, title: 'Compliance Ready', desc: 'Maintains license audit records and consent-respecting access without exposing unrelated patient data.' }
          ].map((item) => (
            <Card key={item.title} hoverable style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{item.icon}</div>
              <h3 style={{ fontSize: '1.06rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>{item.title}</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>{item.desc}</p>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

// --- FAQS PAGE ---
export const FAQs: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const navigate = useNavigate();

  const faqItems = [
    {
      cat: 'Platform Overview',
      q: 'What is JIVEXA Health OS?',
      a: 'JIVEXA Health OS is an integrated digital health platform connecting Patients, Verified Doctors, and Administrators into one unified system with AI health guidance, lab report analysis, and Digital Health IDs.'
    },
    {
      cat: 'AI Services',
      q: 'How do JIVEXA Health AI Bot and Report Analyzer work?',
      a: 'Our AI assistant helps explain lab biomarkers, reference intervals, medication instructions, and symptom questions with structured clarity. Daily usage limits apply per user and reset automatically at 12:00 AM IST.'
    },
    {
      cat: 'Privacy & Consent',
      q: 'Are my health records private and secure?',
      a: 'Yes. Patient medical reports remain private by default. Doctors only view reports that you explicitly consent to share, and sensitive actions are protected by backend role-based access control.'
    },
    {
      cat: 'Doctors & Appointments',
      q: 'How are doctors verified on Jivexa Health?',
      a: 'Doctors register with their NMC/medical council registration number, qualifications, and clinic information. Only doctors reviewed and approved by an authorized Administrator appear in Patient Find Doctor search.'
    },
    {
      cat: 'Health Identity',
      q: 'What is my JIVEXA Health ID (JHID)?',
      a: 'Every patient receives a unique Digital Health Identifier (JHID) with a scannable QR badge and optional emergency-lookup controls for rapid verification when enabled.'
    }
  ];

  return (
    <div style={{ padding: '72px 0', backgroundColor: 'var(--background)' }} className="animate-fade-in">
      <div className="container" style={{ maxWidth: '840px', margin: '0 auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
          <span className="gold-accent-pill" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            <HelpCircle size={13} /> Help Center
          </span>
          <h1 style={{ fontSize: 'clamp(1.9rem, 3.5vw, 2.5rem)', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Frequently Asked Questions</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1rem', margin: 0 }}>Clear answers about JIVEXA accounts, AI tools, doctor verification, and patient privacy.</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {faqItems.map((item, idx) => (
            <div
              key={idx}
              onClick={() => setOpenIndex(openIndex === idx ? null : idx)}
              className="saas-card"
              style={{
                borderColor: openIndex === idx ? 'rgba(5, 150, 105, 0.38)' : 'var(--border)',
                borderRadius: '14px',
                padding: '20px 24px',
                backgroundColor: openIndex === idx ? 'var(--surface-raised)' : 'var(--surface)',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <span style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: '4px' }}>{item.cat}</span>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 750, color: 'var(--text-main)', margin: 0 }}>{item.q}</h3>
                </div>
                {openIndex === idx ? <ChevronUp size={20} style={{ color: 'var(--primary)', flexShrink: 0 }} /> : <ChevronDown size={20} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />}
              </div>
              {openIndex === idx && (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.94rem', lineHeight: '1.65', margin: '12px 0 0 0' }}>
                  {item.a}
                </p>
              )}
            </div>
          ))}
        </div>

        <Card className="gold-hairline-top" style={{ padding: '24px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>Still have questions?</h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>Reach our support operations team directly via jivexahealth.com.</p>
          </div>
          <Button onClick={() => navigate('/contact')}>Contact Support <ArrowRight size={15} /></Button>
        </Card>
      </div>
    </div>
  );
};

export const FAQ = FAQs;

// --- CONTACT PAGE ---
export const Contact: React.FC = () => {
  const [submitted, setSubmitted] = useState(false);

  return (
    <div style={{ padding: '72px 0', backgroundColor: 'var(--background)' }} className="animate-fade-in">
      <div className="container" style={{ maxWidth: '980px', margin: '0 auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
          <span className="gold-accent-pill" style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Contact Us</span>
          <h1 style={{ fontSize: 'clamp(1.9rem, 3.5vw, 2.5rem)', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Connect with JIVEXA Support</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.02rem', margin: 0 }}>Questions about patient records, doctor credentialing, or platform feedback.</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.45fr', gap: '24px', alignItems: 'start' }} className="grid-1-mobile">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <Card style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>Direct Channels</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Mail size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>Support Email</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>support@jivexahealth.com</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: 'var(--secondary-light)', color: 'var(--secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Globe size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>Official Domain</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>jivexahealth.com</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: 'var(--gold-light)', color: 'var(--gold-deep)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Clock size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>Response Window</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Mon–Sat · Within 24 hours</div>
                </div>
              </div>
            </Card>
          </div>

          <Card className="gold-hairline-top" style={{ padding: '28px 30px' }}>
            {submitted ? (
              <div style={{ textAlign: 'center', padding: '36px 0', display: 'flex', flexDirection: 'column', gap: '14px', alignItems: 'center' }}>
                <div style={{ width: '54px', height: '54px', borderRadius: '50%', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Check size={26} />
                </div>
                <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Message Received</h3>
                <p style={{ color: 'var(--text-muted)', margin: 0 }}>Thank you for reaching out. Our team will respond shortly.</p>
                <Button variant="outline" size="sm" onClick={() => setSubmitted(false)} style={{ marginTop: '6px' }}>Send Another Inquiry</Button>
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); setSubmitted(true); }} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <Input label="Full Name" placeholder="Dr. / Mr. / Ms. Full Name" required />
                <Input label="Email Address" type="email" placeholder="name@jivexahealth.com" required />
                <div>
                  <label style={{ fontSize: '0.84rem', fontWeight: 650, color: 'var(--text-main)', marginBottom: '6px', display: 'block' }}>Message</label>
                  <textarea
                    className="input-textarea"
                    rows={4}
                    placeholder="How can we help you?"
                    required
                    style={{ width: '100%', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', color: 'var(--text-main)', fontFamily: 'inherit', fontSize: '0.92rem', outline: 'none' }}
                  />
                </div>
                <Button type="submit" size="lg">Send Message</Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

// --- HEALTH RESOURCES PAGE ---
export const Resources: React.FC = () => {
  const resources = [
    { icon: <ShieldCheck size={20} />, tag: 'Identity', title: 'Understanding Your JIVEXA Health ID', desc: 'Learn how JHID secures your emergency profile and how to toggle instant emergency sharing.', to: '/health-id-lookup', cta: 'Open Health ID Lookup' },
    { icon: <Sparkles size={20} />, tag: 'Diagnostics AI', title: 'Preparing Lab PDFs for AI Analysis', desc: 'Best practices for uploading clear digital blood panels, lipid tests, and diagnostic reports.', to: '/how-it-works', cta: 'Explore Workflow' },
    { icon: <Users size={20} />, tag: 'Practitioners', title: 'Doctor Verification Standards', desc: 'How medical council credentials are checked by administrators before patients discover your clinic.', to: '/for-doctors', cta: 'For Doctors Guide' },
    { icon: <BookOpen size={20} />, tag: 'Support', title: 'Platform FAQs & Privacy Controls', desc: 'Detailed answers about consent logs, data isolation, and daily AI usage allowances.', to: '/faq', cta: 'Browse FAQs' }
  ];

  return (
    <div style={{ padding: '72px 24px', backgroundColor: 'var(--background)' }} className="animate-fade-in">
      <div className="container" style={{ maxWidth: '1040px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '32px' }}>
        <div className="saas-card gold-hairline-top" style={{ padding: '40px 32px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <span className="gold-accent-pill" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            <BookOpen size={13} /> Clinical &amp; Platform Documentation
          </span>
          <h1 style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.55rem)', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>JIVEXA Health Resources &amp; Guides</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.02rem', maxWidth: '640px', margin: 0, lineHeight: 1.6 }}>
            Explore practical guides for Digital Health IDs, AI diagnostic understanding, patient consent controls, and practitioner onboarding.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '20px' }} className="grid-2-mobile">
          {resources.map((r) => (
            <Card key={r.title} hoverable style={{ padding: '26px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{r.icon}</div>
                  <span style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--primary)', backgroundColor: 'var(--primary-light)', padding: '3px 9px', borderRadius: '9999px' }}>{r.tag}</span>
                </div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>{r.title}</h2>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>{r.desc}</p>
              </div>
              <Link to={r.to} style={{ fontSize: '0.86rem', fontWeight: 750, color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                {r.cta} <ArrowRight size={14} />
              </Link>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

// --- LEGAL & GOVERNANCE PAGES ---
const LegalDocLayout: React.FC<{ badge: string; title: string; subtitle: string; sections: { heading: string; body: string }[] }> = ({
  badge,
  title,
  subtitle,
  sections
}) => (
  <div style={{ padding: '72px 24px', backgroundColor: 'var(--background)' }} className="animate-fade-in">
    <div className="container" style={{ maxWidth: '860px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <Card className="gold-hairline-top" style={{ padding: '36px 32px' }}>
        <span className="gold-accent-pill" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '12px' }}>
          <Shield size={12} /> {badge}
        </span>
        <h1 style={{ fontSize: 'clamp(1.8rem, 3.2vw, 2.3rem)', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 8px 0' }}>{title}</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.96rem', lineHeight: 1.6, margin: 0 }}>{subtitle}</p>
      </Card>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {sections.map((s) => (
          <Card key={s.heading} style={{ padding: '24px 28px' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 8px 0' }}>{s.heading}</h2>
            <p style={{ fontSize: '0.93rem', color: 'var(--text-muted)', lineHeight: 1.7, margin: 0 }}>{s.body}</p>
          </Card>
        ))}
      </div>
    </div>
  </div>
);

export const PrivacyPolicy: React.FC = () => (
  <LegalDocLayout
    badge="Data Governance • jivexahealth.com"
    title="Privacy Policy"
    subtitle="How Jivexa Health OS protects patient identities, diagnostic reports, appointment histories, and explicit medical consent."
    sections={[
      { heading: '1. Patient Data Isolation & Encryption', body: 'Patient records, lab reports, and health profiles are strictly isolated per authenticated user. Sensitive medical documents remain private by default and are never disclosed publicly.' },
      { heading: '2. Explicit Consent Controls', body: 'Verified doctors may access shared patient reports only when the patient grants consent or shares reports during consultation booking. Patients can revoke access permissions at any time.' },
      { heading: '3. Audit Logging & Account Security', body: 'Passwords are hashed securely, sessions use authenticated JWT validation, and sensitive administrative and health-record actions are logged for security traceability.' }
    ]}
  />
);

export const Terms: React.FC = () => (
  <LegalDocLayout
    badge="Platform Terms • jivexahealth.com"
    title="Terms & Conditions"
    subtitle="Terms governing patient accounts, verified medical practitioners, appointment bookings, and AI support tools on Jivexa Health."
    sections={[
      { heading: '1. Unified Account & Truthful Credentials', body: 'Each email registers a single unified JIVEXA account. Healthcare practitioners must provide accurate medical council registration numbers and qualifications subject to administrator verification.' },
      { heading: '2. Acceptable Platform Use', body: 'Users agree not to attempt unauthorized access to another user’s medical records, bypass daily AI usage limits, or misrepresent clinical credentials.' },
      { heading: '3. Service Availability', body: 'Jivexa Health continuously maintains appointment scheduling, health vaulting, and AI tools; certain future ecosystem services are clearly marked as upcoming roadmap modules.' }
    ]}
  />
);

export const Disclaimer: React.FC = () => (
  <LegalDocLayout
    badge="Clinical Safety Notice • jivexahealth.com"
    title="Medical Disclaimer"
    subtitle="Important clinical boundaries regarding JIVEXA Health AI Assistant, AI Report Analyzer, and informational health guides."
    sections={[
      { heading: '1. Informational Support Only', body: 'JIVEXA Health AI Assistant and AI Medical Report Analyzer provide informational support to help users understand medical terminology and lab reference ranges. They do not establish a clinical diagnosis or replace licensed physician judgment.' },
      { heading: '2. Emergency Guidance', body: 'In case of sudden chest pain, severe breathing difficulty, neurological symptoms, trauma, or any life-threatening medical emergency, contact local emergency medical services or visit the nearest hospital immediately.' },
      { heading: '3. Practitioner Verification Scope', body: 'Consultation appointments connect you with practitioners verified against submitted registration details; clinical advice during appointments remains the sole responsibility of the consulting doctor.' }
    ]}
  />
);
