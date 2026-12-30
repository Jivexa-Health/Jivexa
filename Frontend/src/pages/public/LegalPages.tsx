import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import {
  BRAND_CONTACT,
  LEGAL_POLICY_BY_SLUG,
  LEGAL_POLICY_DOCUMENTS,
  LegalPolicyDocument,
  LegalPolicySlug,
  PolicyCallout,
} from '../../data/legalPolicies';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Cookie,
  Cpu,
  FileCheck2,
  FileText,
  Globe,
  Info,
  Lock,
  Mail,
  RefreshCw,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Trash2,
} from 'lucide-react';

const POLICY_ICONS: Record<LegalPolicySlug, React.ReactNode> = {
  terms: <FileText size={16} />,
  privacy: <Lock size={16} />,
  disclaimer: <ShieldAlert size={16} />,
  'refund-policy': <RefreshCw size={16} />,
  'doctor-terms': <Stethoscope size={16} />,
  'ai-policy': <Cpu size={16} />,
  'grievance-policy': <Scale size={16} />,
  'data-deletion': <Trash2 size={16} />,
  'cookie-policy': <Cookie size={16} />,
};

const POLICY_LABEL_BY_ROUTE: Record<string, string> = LEGAL_POLICY_DOCUMENTS.reduce(
  (acc, doc) => {
    acc[doc.route] = doc.shortTitle;
    return acc;
  },
  {} as Record<string, string>
);

const RICH_TOKEN_REGEX =
  /(\[PLACEHOLDER:[^\]]+\]|jivexahealth@gmail\.com|https:\/\/jivexahealth\.com|\(\/(?:terms|privacy|disclaimer|refund-policy|doctor-terms|ai-policy|grievance-policy|data-deletion|cookie-policy)\))/g;

function renderRichText(text: string): React.ReactNode {
  const parts = text.split(RICH_TOKEN_REGEX);
  return parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith('[PLACEHOLDER:') && part.endsWith(']')) {
      return (
        <span
          key={idx}
          style={{
            display: 'inline-block',
            backgroundColor: 'var(--gold-light)',
            color: 'var(--gold-deep)',
            border: '1px dashed var(--gold-border)',
            borderRadius: '6px',
            padding: '1px 7px',
            fontSize: '0.84em',
            fontWeight: 700,
            lineHeight: 1.45,
            margin: '0 2px',
          }}
        >
          {part}
        </span>
      );
    }

    if (part === 'jivexahealth@gmail.com') {
      return (
        <a
          key={idx}
          href="mailto:jivexahealth@gmail.com"
          style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
        >
          jivexahealth@gmail.com
        </a>
      );
    }

    if (part === 'https://jivexahealth.com') {
      return (
        <a
          key={idx}
          href="https://jivexahealth.com"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
        >
          https://jivexahealth.com
        </a>
      );
    }

    if (part.startsWith('(/') && part.endsWith(')')) {
      const route = part.slice(1, -1);
      const label = POLICY_LABEL_BY_ROUTE[route] || route;
      return (
        <React.Fragment key={idx}>
          {' ('}
          <Link
            to={route}
            style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
          >
            View {label}
          </Link>
          {')'}
        </React.Fragment>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const CalloutBox: React.FC<{ callout: PolicyCallout }> = ({ callout }) => {
  const palette =
    callout.variant === 'danger'
      ? {
          bg: 'var(--error-light)',
          border: 'rgba(239, 68, 68, 0.35)',
          color: 'var(--error)',
          icon: <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />,
        }
      : callout.variant === 'amber'
        ? {
            bg: 'var(--gold-light)',
            border: 'var(--gold-border)',
            color: 'var(--gold-deep)',
            icon: <Info size={18} style={{ flexShrink: 0, marginTop: '2px' }} />,
          }
        : {
            bg: 'var(--primary-light)',
            border: 'rgba(5, 150, 105, 0.3)',
            color: 'var(--primary-dark)',
            icon: <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: '2px' }} />,
          };

  return (
    <div
      role="note"
      style={{
        backgroundColor: palette.bg,
        border: `1px solid ${palette.border}`,
        borderRadius: '14px',
        padding: '16px 18px',
        display: 'flex',
        gap: '12px',
        alignItems: 'flex-start',
        color: palette.color,
      }}
    >
      {palette.icon}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
        <strong style={{ fontSize: '0.92rem', fontWeight: 800, color: palette.color }}>
          {callout.title}
        </strong>
        <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.65, color: 'var(--text-main)' }}>
          {renderRichText(callout.body)}
        </p>
      </div>
    </div>
  );
};

export const LegalDocumentPage: React.FC<{ policy: LegalPolicyDocument }> = ({ policy }) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const hasPlaceholders = JSON.stringify(policy).includes('[PLACEHOLDER:');

  return (
    <div
      style={{
        padding: '44px 0 72px 0',
        backgroundColor: 'var(--background)',
        minHeight: 'calc(100vh - var(--header-height))',
      }}
      className="animate-fade-in"
    >
      <div className="container" style={{ maxWidth: '1160px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
            fontWeight: 600,
          }}
        >
          <Link to="/" style={{ color: 'var(--text-muted)' }}>
            Home
          </Link>
          <ChevronRight size={14} aria-hidden="true" />
          <Link to="/legal" style={{ color: 'var(--text-muted)' }}>
            Legal &amp; Policies
          </Link>
          <ChevronRight size={14} aria-hidden="true" />
          <span style={{ color: 'var(--primary)', fontWeight: 750 }}>{policy.shortTitle}</span>
        </nav>

        {/* Policy Hero Header */}
        <Card className="gold-hairline-top" style={{ padding: '32px 32px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <span className="gold-accent-pill" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                <Shield size={12} /> {policy.badge}
              </span>
              <span
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 750,
                  color: 'var(--primary-dark)',
                  backgroundColor: 'var(--primary-light)',
                  border: '1px solid rgba(5, 150, 105, 0.24)',
                  padding: '4px 11px',
                  borderRadius: '9999px',
                }}
              >
                {policy.lastUpdated}
              </span>
            </div>

            <h1 style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.4rem)', fontWeight: 850, color: 'var(--text-main)', margin: 0 }}>
              {policy.title}
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.98rem', lineHeight: 1.65, margin: 0, maxWidth: '780px' }}>
              {policy.subtitle}
            </p>

            {/* Metadata Strip */}
            <div
              className="grid-2-mobile"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                gap: '12px',
                marginTop: '6px',
                padding: '14px 16px',
                borderRadius: '12px',
                backgroundColor: 'var(--surface-raised)',
                border: '1px solid var(--border)',
                fontSize: '0.8rem',
              }}
            >
              <div>
                <div style={{ color: 'var(--text-light)', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  Brand &amp; Platform
                </div>
                <div style={{ color: 'var(--text-main)', fontWeight: 750, marginTop: '2px' }}>
                  {BRAND_CONTACT.brandName}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-light)', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  Website
                </div>
                <div style={{ marginTop: '2px', fontWeight: 700 }}>
                  <a href={BRAND_CONTACT.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)' }}>
                    jivexahealth.com
                  </a>
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-light)', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  Legal &amp; Support Email
                </div>
                <div style={{ marginTop: '2px', fontWeight: 700 }}>
                  <a href={`mailto:${BRAND_CONTACT.email}`} style={{ color: 'var(--primary)' }}>
                    {BRAND_CONTACT.email}
                  </a>
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-light)', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  Applies To
                </div>
                <div style={{ color: 'var(--text-main)', fontWeight: 650, marginTop: '2px' }}>
                  {policy.appliesTo}
                </div>
              </div>
            </div>

            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <strong>Effective Date:</strong> {renderRichText(policy.effectiveDate)}
            </div>
          </div>
        </Card>

        {policy.summaryCallout && <CalloutBox callout={policy.summaryCallout} />}

        {/* Mobile Policy Switcher */}
        <div className="legal-mobile-switcher" style={{ display: 'none' }}>
          <Card style={{ padding: '14px 16px' }}>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-expanded={mobileNavOpen}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                color: 'var(--text-main)',
                fontWeight: 800,
                fontSize: '0.92rem',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <BookOpen size={16} style={{ color: 'var(--primary)' }} />
                Browse All Legal Policies ({LEGAL_POLICY_DOCUMENTS.length})
              </span>
              {mobileNavOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
            {mobileNavOpen && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '6px', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                {LEGAL_POLICY_DOCUMENTS.map((item) => {
                  const active = item.slug === policy.slug;
                  return (
                    <Link
                      key={item.slug}
                      to={item.route}
                      onClick={() => setMobileNavOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '9px',
                        padding: '9px 12px',
                        borderRadius: '10px',
                        backgroundColor: active ? 'var(--primary-light)' : 'transparent',
                        color: active ? 'var(--primary-dark)' : 'var(--text-main)',
                        fontWeight: active ? 750 : 600,
                        fontSize: '0.86rem',
                      }}
                    >
                      <span style={{ color: active ? 'var(--primary)' : 'var(--text-muted)', display: 'flex' }}>
                        {POLICY_ICONS[item.slug]}
                      </span>
                      <span>{item.shortTitle}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Two-Column Content Grid */}
        <div
          className="legal-layout-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: '280px minmax(0, 1fr)',
            gap: '24px',
            alignItems: 'start',
          }}
        >
          {/* Sticky Desktop Sidebar */}
          <aside className="legal-sidebar-desktop" style={{ position: 'sticky', top: 'calc(var(--header-height) + 20px)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Card style={{ padding: '18px 16px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '10px' }}>
                Legal &amp; Policies
              </div>
              <nav aria-label="All legal policies" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {LEGAL_POLICY_DOCUMENTS.map((item) => {
                  const active = item.slug === policy.slug;
                  return (
                    <Link
                      key={item.slug}
                      to={item.route}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '9px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        backgroundColor: active ? 'var(--primary-light)' : 'transparent',
                        borderLeft: active ? '3px solid var(--primary)' : '3px solid transparent',
                        color: active ? 'var(--primary-dark)' : 'var(--text-muted)',
                        fontWeight: active ? 750 : 600,
                        fontSize: '0.84rem',
                        transition: 'background-color 0.15s ease, color 0.15s ease',
                      }}
                    >
                      <span style={{ color: active ? 'var(--primary)' : 'inherit', display: 'flex', flexShrink: 0 }}>
                        {POLICY_ICONS[item.slug]}
                      </span>
                      <span>{item.shortTitle}</span>
                    </Link>
                  );
                })}
              </nav>
            </Card>

            <Card style={{ padding: '18px 16px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '10px' }}>
                On This Page
              </div>
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.8rem' }}>
                {policy.sections.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      style={{ color: 'var(--text-muted)', fontWeight: 600, lineHeight: 1.4, display: 'block' }}
                    >
                      {sec.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          </aside>

          {/* Main Legal Sections */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
            {policy.sections.map((section) => (
              <section key={section.id} id={section.id} style={{ scrollMarginTop: 'calc(var(--header-height) + 24px)' }}>
                <Card style={{ padding: '24px 28px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h2 style={{ fontSize: '1.14rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                      {section.heading}
                    </h2>

                    {section.paragraphs?.map((p, idx) => (
                      <p key={idx} style={{ fontSize: '0.93rem', color: 'var(--text-muted)', lineHeight: 1.72, margin: 0 }}>
                        {renderRichText(p)}
                      </p>
                    ))}

                    {section.bullets && section.bullets.length > 0 && (
                      <ul
                        style={{
                          margin: '2px 0 0 0',
                          paddingLeft: '20px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                        }}
                      >
                        {section.bullets.map((b, idx) => (
                          <li key={idx} style={{ fontSize: '0.92rem', color: 'var(--text-muted)', lineHeight: 1.68 }}>
                            {renderRichText(b)}
                          </li>
                        ))}
                      </ul>
                    )}

                    {section.table && (
                      <div className="saas-table-wrap" style={{ marginTop: '4px' }}>
                        <table className="saas-table">
                          <thead>
                            <tr>
                              {section.table.headers.map((h) => (
                                <th key={h}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {section.table.rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    style={{
                                      fontWeight: cIdx === 0 ? 700 : 400,
                                      color: cIdx === 0 ? 'var(--text-main)' : 'var(--text-muted)',
                                      lineHeight: 1.6,
                                    }}
                                  >
                                    {renderRichText(cell)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {section.callout && <CalloutBox callout={section.callout} />}
                  </div>
                </Card>
              </section>
            ))}

            {/* Bottom Legal Support & Contact Card */}
            <Card
              className="gold-hairline-top"
              style={{
                padding: '24px 28px',
                background: 'var(--gradient-brand-soft)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary-dark)', fontWeight: 800, fontSize: '0.96rem' }}>
                  <FileCheck2 size={18} style={{ color: 'var(--primary)' }} />
                  <span>{hasPlaceholders ? 'Legal Review Status & Contact Information' : 'Policy Support & Contact Information'}</span>
                </div>
                {hasPlaceholders ? (
                  <p style={{ margin: 0, fontSize: '0.87rem', color: 'var(--text-muted)', lineHeight: 1.65 }}>
                    Items marked with{' '}
                    <span
                      style={{
                        display: 'inline-block',
                        backgroundColor: 'var(--gold-light)',
                        color: 'var(--gold-deep)',
                        border: '1px dashed var(--gold-border)',
                        borderRadius: '6px',
                        padding: '0 6px',
                        fontSize: '0.82em',
                        fontWeight: 700,
                      }}
                    >
                      [PLACEHOLDER: ...]
                    </span>{' '}
                    require official corporate details, officer designations, or legal counsel sign-off prior to commercial enforcement.
                  </p>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.87rem', color: 'var(--text-muted)', lineHeight: 1.65 }}>
                    For questions regarding this policy, consultation cancellations, or platform support, reach Jivexa Health using the official channels below.
                  </p>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '4px', fontSize: '0.85rem', fontWeight: 700 }}>
                  <a href={`mailto:${BRAND_CONTACT.email}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--primary-dark)' }}>
                    <Mail size={15} /> {BRAND_CONTACT.email}
                  </a>
                  <a href={BRAND_CONTACT.website} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--primary-dark)' }}>
                    <Globe size={15} /> jivexahealth.com
                  </a>
                  <Link to="/grievance-policy" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--primary)' }}>
                    Grievance Redressal <ArrowRight size={14} />
                  </Link>
                  <Link to="/data-deletion" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--primary)' }}>
                    Data Deletion <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 960px) {
          .legal-layout-grid {
            grid-template-columns: 1fr !important;
          }
          .legal-sidebar-desktop {
            display: none !important;
          }
          .legal-mobile-switcher {
            display: block !important;
          }
        }
      `}</style>
    </div>
  );
};

// --- LEGAL HUB PAGE (/legal) ---
export const LegalHub: React.FC = () => (
  <div style={{ padding: '56px 0 72px 0', backgroundColor: 'var(--background)' }} className="animate-fade-in">
    <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <Card className="gold-hairline-top" style={{ padding: '36px 32px', textAlign: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <span className="gold-accent-pill" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            <Shield size={13} /> Jivexa Health Governance Center
          </span>
          <h1 style={{ fontSize: 'clamp(1.9rem, 3.4vw, 2.55rem)', fontWeight: 850, color: 'var(--text-main)', margin: 0 }}>
            Legal &amp; Policies
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '1rem', maxWidth: '680px', lineHeight: 1.65, margin: 0 }}>
            Platform-specific policies for Jivexa Health covering Doctor Discovery &amp; Appointments, Online Consultations, AI Medical Report Analysis, AI Health Assistant, Digital Health Records &amp; JHID, and Patient/Doctor Accounts.
          </p>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', justifyContent: 'center', fontSize: '0.84rem', fontWeight: 700, marginTop: '4px' }}>
            <a href={`mailto:${BRAND_CONTACT.email}`} style={{ color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Mail size={15} /> {BRAND_CONTACT.email}
            </a>
            <a href={BRAND_CONTACT.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Globe size={15} /> https://jivexahealth.com
            </a>
          </div>
        </div>
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '18px' }} className="grid-3-mobile">
        {LEGAL_POLICY_DOCUMENTS.map((doc) => (
          <Card key={doc.slug} hoverable style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {POLICY_ICONS[doc.slug]}
              </div>
              <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                {doc.title}
              </h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>
                {doc.subtitle}
              </p>
            </div>
            <Link
              to={doc.route}
              style={{
                fontSize: '0.86rem',
                fontWeight: 750,
                color: 'var(--primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              Read Policy <ArrowRight size={14} />
            </Link>
          </Card>
        ))}
      </div>
    </div>
  </div>
);

// --- INDIVIDUAL EXPORTED LEGAL PAGES ---
export const Terms: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG.terms} />;
export const PrivacyPolicy: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG.privacy} />;
export const Disclaimer: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG.disclaimer} />;
export const RefundPolicy: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG['refund-policy']} />;
export const DoctorTerms: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG['doctor-terms']} />;
export const AiUsagePolicy: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG['ai-policy']} />;
export const GrievancePolicy: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG['grievance-policy']} />;
export const DataDeletionPolicy: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG['data-deletion']} />;
export const CookiePolicy: React.FC = () => <LegalDocumentPage policy={LEGAL_POLICY_BY_SLUG['cookie-policy']} />;
