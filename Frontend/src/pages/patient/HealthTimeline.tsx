import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useHealthData } from '../../context/HealthDataContext';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { 
  Activity, Calendar, FileText, ShoppingBag, 
  UserPlus, CheckCircle, ArrowDown, ArrowUp 
} from 'lucide-react';

interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  type: 'account' | 'record' | 'appointment' | 'prescription' | 'order';
}

export const PatientHealthTimeline: React.FC = () => {
  const { user } = useAuth();
  const { appointments, healthRecords, prescriptions, orders, medicalReports, patientProfile } = useHealthData();
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [typeFilter, setTypeFilter] = useState<'all' | 'appointment' | 'record' | 'prescription' | 'order'>('all');

  // Format date using user's local timezone and browser locale
  const formatTimelineDate = (dateString: string): string => {
    if (!dateString) return 'Date unavailable';
    const parsed = new Date(dateString);
    if (isNaN(parsed.getTime())) {
      return dateString;
    }
    return parsed.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  const timelineEvents: TimelineEvent[] = [];

  // 1. Account Creation Event (Dynamic from user.createdAt / created_at)
  const accountCreatedDate = user?.createdAt || (user as any)?.created_at;
  if (accountCreatedDate) {
    timelineEvents.push({
      id: 'evt_acc',
      date: accountCreatedDate,
      title: 'Account Created',
      description: 'Welcome to Jivexa Health OS. Secure health vault initialized.',
      icon: <UserPlus size={16} />,
      color: 'var(--primary)',
      bgColor: 'var(--primary-light)',
      type: 'account'
    });
  }

  // 2. Health Profile Configured Event (Dynamic from patientProfile configuredAt / updatedAt / user)
  if (user?.onboarded) {
    const profileDate = 
      patientProfile?.configuredAt || 
      patientProfile?.updatedAt || 
      user?.updatedAt || 
      accountCreatedDate || 
      new Date().toISOString();

    timelineEvents.push({
      id: 'evt_onb',
      date: profileDate,
      title: 'Health Profile Configured',
      description: 'Completed onboarding metrics: Blood Group, Allergies, and emergency details logged.',
      icon: <CheckCircle size={16} />,
      color: 'var(--secondary)',
      bgColor: 'var(--secondary-light)',
      type: 'account'
    });
  }

  // 3. AI Health Reports & Document Uploads
  if (medicalReports && medicalReports.length > 0) {
    medicalReports
      .filter((r) => r.patientId === user?.id || !r.patientId)
      .forEach((rep) => {
        const repDate = rep.uploadedAt || rep.analysis?.analyzedAt || new Date().toISOString();
        const scoreText = rep.analysis?.healthScore !== undefined ? ` • Health Score: ${rep.analysis.healthScore}/100` : '';
        const statusText = rep.analysis?.scoreStatus ? ` (${rep.analysis.scoreStatus})` : '';
        timelineEvents.push({
          id: `evt_ai_rep_${rep.id}`,
          date: repDate,
          title: `AI Health Report Analysis: "${rep.fileName}"`,
          description: `Category: Medical Report • ${rep.fileSize || 'Uploaded'}${scoreText}${statusText}`,
          icon: <FileText size={16} />,
          color: 'var(--primary)',
          bgColor: 'var(--primary-light)',
          type: 'record'
        });
      });
  }

  // 4. Manual Health Vault Records
  healthRecords
    .filter((r) => r.patientId === user?.id)
    .forEach((rec) => {
      timelineEvents.push({
        id: `evt_rec_${rec.id}`,
        date: rec.date,
        title: `Uploaded document: "${rec.name}"`,
        description: `Category: ${rec.type} • File: ${rec.fileName}`,
        icon: <FileText size={16} />,
        color: 'var(--info)',
        bgColor: 'var(--info-light)',
        type: 'record'
      });
    });

  // 5. Doctor Consultations
  appointments
    .filter((a) => a.patientId === user?.id)
    .forEach((appt) => {
      let desc = `Practitioner: ${appt.doctorName} (${appt.doctorSpecialty}) • Time: ${appt.time}`;
      if (appt.status === 'Completed' && appt.consultationSummary) {
        desc += ` • Summary: "${appt.consultationSummary}"`;
      }
      timelineEvents.push({
        id: `evt_appt_${appt.id}`,
        date: appt.date,
        title: `Doctor consultation: ${appt.status}`,
        description: desc,
        icon: <Calendar size={16} />,
        color: appt.status === 'Cancelled' ? 'var(--error)' : 'var(--primary)',
        bgColor: appt.status === 'Cancelled' ? 'var(--error-light)' : 'var(--primary-light)',
        type: 'appointment'
      });
    });

  // 6. Digital Prescriptions
  prescriptions
    .filter((p) => p.patientId === user?.id)
    .forEach((pres) => {
      const medNames = pres.medications.map((m) => m.name).join(', ');
      timelineEvents.push({
        id: `evt_pres_${pres.id}`,
        date: pres.date,
        title: `Digital Prescription issued`,
        description: `Doctor: ${pres.doctorName} • Prescribed: ${medNames}`,
        icon: <Activity size={16} />,
        color: 'var(--secondary)',
        bgColor: 'var(--secondary-light)',
        type: 'prescription'
      });
    });

  // 7. Pharmacy Orders
  orders
    .filter((o) => o.patientId === user?.id)
    .forEach((ord) => {
      const itemsText = ord.items.map((i) => `${i.name} (x${i.quantity})`).join(', ');
      timelineEvents.push({
        id: `evt_ord_${ord.id}`,
        date: ord.date,
        title: `Pharmacy Order: ${ord.status}`,
        description: `Items: ${itemsText} • Total price paid: ₹${ord.totalPrice}`,
        icon: <ShoppingBag size={16} />,
        color: ord.status === 'Completed' ? 'var(--secondary)' : 'var(--warning)',
        bgColor: ord.status === 'Completed' ? 'var(--secondary-light)' : 'var(--warning-light)',
        type: 'order'
      });
    });

  const sortedEvents = [...timelineEvents].sort((a, b) => {
    const dateA = new Date(a.date).getTime() || 0;
    const dateB = new Date(b.date).getTime() || 0;
    return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
  });

  const filteredEvents = sortedEvents.filter((evt) => {
    if (typeFilter === 'all') return true;
    return evt.type === typeFilter;
  });

  const typeCounts = {
    all: sortedEvents.length,
    appointment: sortedEvents.filter((e) => e.type === 'appointment').length,
    record: sortedEvents.filter((e) => e.type === 'record').length,
    prescription: sortedEvents.filter((e) => e.type === 'prescription').length,
    order: sortedEvents.filter((e) => e.type === 'order').length
  };

  const TYPE_LABELS: Record<TimelineEvent['type'], string> = {
    account: 'Account',
    appointment: 'Consultation',
    record: 'Document / Lab',
    prescription: 'Prescription',
    order: 'Pharmacy Order'
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }} className="animate-fade-in">
      
      {/* CLINICAL TIMELINE HERO BANNER */}
      <div
        className="saas-card gold-hairline-top"
        style={{
          borderRadius: '18px',
          padding: '24px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '14px',
            backgroundColor: 'var(--primary-light)',
            border: '1px solid var(--gold-border)',
            color: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Activity size={26} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.02em' }}>
                My Medical Health Timeline
              </h1>
              <span className="gold-accent-pill" style={{ fontSize: '0.7rem' }}>
                Chronological Vault
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: '6px', marginBottom: 0 }}>
              A verified chronological audit trail of your consultations, diagnostic reports, prescriptions, and orders.
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
        >
          {sortOrder === 'desc' ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
          Sort: {sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}
        </Button>
      </div>

      {/* FILTER BAR */}
      <div className="saas-card" style={{ borderRadius: '16px', padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div className="tab-pill-group" style={{ flexWrap: 'wrap' }}>
          {(
            [
              { id: 'all', label: 'All Activity' },
              { id: 'appointment', label: 'Consultations' },
              { id: 'record', label: 'Documents & Labs' },
              { id: 'prescription', label: 'Prescriptions' },
              { id: 'order', label: 'Pharmacy Orders' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`tab-pill-btn ${typeFilter === tab.id ? 'active' : ''}`}
              onClick={() => setTypeFilter(tab.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <span>{tab.label}</span>
              <span className="tabular-nums" style={{ fontSize: '0.72rem', opacity: 0.8 }}>
                ({typeCounts[tab.id]})
              </span>
            </button>
          ))}
        </div>
        <span className="tabular-nums" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          Showing {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'}
        </span>
      </div>

      {filteredEvents.length === 0 ? (
        <Card style={{ padding: '56px 24px', textAlign: 'center', borderRadius: '18px' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '16px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
            <Activity size={28} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            No timeline events in this category
          </h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '6px', marginBottom: 0 }}>
            Events appear automatically when you book consultations, upload health records, or analyze diagnostic reports.
          </p>
        </Card>
      ) : (
        <div style={{ position: 'relative', paddingLeft: '36px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{
            position: 'absolute',
            left: '16px',
            top: '16px',
            bottom: '16px',
            width: '2px',
            backgroundColor: 'var(--border)'
          }} />

          {filteredEvents.map((evt) => (
            <div key={evt.id} style={{ position: 'relative', animation: 'fadeIn 0.25s ease' }}>
              <div style={{
                position: 'absolute',
                left: '-20px',
                top: '14px',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: evt.bgColor,
                color: evt.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid var(--surface)',
                boxShadow: 'var(--shadow-sm)',
                transform: 'translateX(-50%)',
                zIndex: 10
              }}>
                {evt.icon}
              </div>

              <Card hoverable style={{ padding: '18px 22px', borderRadius: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      padding: '3px 9px',
                      borderRadius: '9999px',
                      backgroundColor: evt.bgColor,
                      color: evt.color
                    }}>
                      {TYPE_LABELS[evt.type]}
                    </span>
                    <h4 style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>{evt.title}</h4>
                  </div>
                  <span className="tabular-nums" style={{ fontSize: '0.78rem', color: 'var(--text-light)', fontWeight: 600 }}>
                    {formatTimelineDate(evt.date)}
                  </span>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.6', margin: 0 }}>
                  {evt.description}
                </p>
              </Card>
            </div>
          ))}
        </div>
      )}

    </div>
  );
};
