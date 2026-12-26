import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useHealthData, Medication } from '../../context/HealthDataContext';
import { getAppointmentByIdApi } from '../../services/clinicalService';
import { getSharedPatientRecordsApi } from '../../services/doctorService';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Toast } from '../../components/ui/Toast';
import { 
  Stethoscope, User, Heart, AlertTriangle, 
  Plus, Trash2, Clipboard, FileText, ArrowLeft, ShieldCheck, Search,
  Sparkles, CheckCircle2, Pill, Clock, Calendar, Check
} from 'lucide-react';

const PRODUCT_SUGGESTIONS = [
  'Paracetamol 500mg (Oral Tablet)',
  'Amoxicillin 250mg (Antibiotic Capsule)',
  'Cetirizine 10mg (Antihistamine Tablet)',
  'Metformin 500mg (Antidiabetic Tablet)',
  'Atorvastatin 10mg (Cholesterol Statins)',
  'Pantoprazole 40mg (Gastro Acid Reflux)',
  'Azithromycin 500mg (Antibiotic Tablet)',
  'Ibuprofen 400mg (Pain Relief Tablet)'
];

const DOSAGE_PRESETS = ['1 tablet', '2 tablets', '5 ml syrup', '1 capsule', '1 drop'];
const FREQUENCY_PRESETS = ['Once daily (OD)', 'Twice daily (BD)', 'Thrice daily (TDS)', 'At Bedtime (HS)', 'As Needed (PRN)'];
const DURATION_PRESETS = ['3 Days', '5 Days', '7 Days', '14 Days', '30 Days'];
const INSTRUCTION_PRESETS = ['Take after meals', 'Take on empty stomach (before breakfast)', 'Take with plenty of water'];

export const DoctorConsultation: React.FC = () => {
  const { appointmentId } = useParams<{ appointmentId: string }>();
  const { appointments, completeConsultation } = useHealthData();
  const navigate = useNavigate();

  const appt = appointments.find((a) => a.id === appointmentId);
  const patientId = appt?.patientId || '';

  const [summary, setSummary] = useState('');
  const [meds, setMeds] = useState<Medication[]>([
    { name: '', dosage: '1 tablet', frequency: 'Once daily (OD)', duration: '5 Days', instructions: 'Take after meals' }
  ]);
  const [notes, setNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  
  const [patientDetails, setPatientDetails] = useState<any>(null);
  const [loadingPatient, setLoadingPatient] = useState(false);

  const [focusedMedIdx, setFocusedMedIdx] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const [sharedBackendDocs, setSharedBackendDocs] = useState<any[]>([]);

  useEffect(() => {
    if (!appointmentId && !patientId) return;
    let mounted = true;
    setLoadingPatient(true);

    Promise.all([
      appointmentId ? getAppointmentByIdApi(appointmentId).catch(() => null) : Promise.resolve(null),
      patientId ? getSharedPatientRecordsApi(patientId).catch(() => null) : Promise.resolve(null)
    ]).then(([apptRes, sharedRes]) => {
      if (!mounted) return;
      const apptData = (apptRes as any)?.appointment || appt;
      const fetchedReports = (sharedRes as any)?.reports || (apptRes as any)?.sharedReports || [];
      setSharedBackendDocs(fetchedReports);
      setPatientDetails({
        bloodGroup: apptData?.patientBloodGroup || 'Not Shared',
        allergies: apptData?.patientAllergies || 'Not Shared',
        conditions: apptData?.reason || 'No chronic conditions shared',
        emergencyContact: apptData?.patientPhone || 'Protected'
      });
      setLoadingPatient(false);
    });

    return () => {
      mounted = false;
    };
  }, [appointmentId, patientId]);

  const sharedDocs = sharedBackendDocs;

  const handleAddMedicine = () => {
    setMeds([...meds, { name: '', dosage: '1 tablet', frequency: 'Once daily (OD)', duration: '5 Days', instructions: 'Take after meals' }]);
  };

  const handleRemoveMedicine = (idx: number) => {
    const updated = meds.filter((_, i) => i !== idx);
    setMeds(updated);
  };

  const handleMedChange = (idx: number, field: keyof Medication, val: string) => {
    const updated = [...meds];
    updated[idx] = { ...updated[idx], [field]: val };
    setMeds(updated);
  };

  const handleQuickAddMed = (drugName: string) => {
    const emptyIdx = meds.findIndex(m => !m.name.trim());
    if (emptyIdx !== -1) {
      handleMedChange(emptyIdx, 'name', drugName);
    } else {
      setMeds([...meds, { name: drugName, dosage: '1 tablet', frequency: 'Once daily (OD)', duration: '5 Days', instructions: 'Take after meals' }]);
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent, status: 'Draft' | 'Issued' = 'Issued') => {
    e.preventDefault();
    if (!appt) return;
    
    if (!summary.trim()) {
      setErrorMsg('Please enter a clinical consultation summary diagnosis.');
      window.scrollTo(0, 0);
      return;
    }

    const validMeds = meds.filter((m) => m.name.trim() !== '');

    setErrorMsg('');
    setIsSubmitting(true);

    try {
      await completeConsultation(
        appt.id, 
        summary, 
        validMeds, 
        notes, 
        followUpDate || undefined, 
        status
      );

      setToastMsg(
        status === 'Draft' 
          ? 'Consultation progress saved as Draft.' 
          : 'Consultation completed and digital prescription issued successfully.'
      );
      
      setTimeout(() => {
        navigate('/doctor/dashboard');
      }, 1200);

    } catch (e) {
      setErrorMsg('An error occurred during submission.');
      setIsSubmitting(false);
    }
  };

  if (!appt) {
    return (
      <div style={{ textAlign: 'center', padding: '60px' }}>
        <h3>Appointment record not found.</h3>
        <Button onClick={() => navigate('/doctor/dashboard')} style={{ marginTop: '14px', borderRadius: '12px' }}>Return to Dashboard</Button>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '24px' }} className="animate-fade-in">
      
      {toastMsg && <Toast message={toastMsg} onClose={() => setToastMsg('')} />}

      {/* WORKSTATION HEADER */}
      <div className="saas-card gold-hairline-top" style={{
        padding: '24px 28px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button 
            onClick={() => navigate('/doctor/dashboard')}
            aria-label="Back to dashboard"
            style={{
              backgroundColor: 'var(--surface-raised)',
              border: '1px solid var(--border)',
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-main)',
              flexShrink: 0
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.38rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                Consultation Workstation: {appt.patientName}
              </h1>
              <span style={{
                backgroundColor: 'var(--primary-light)',
                border: '1px solid rgba(5, 150, 105, 0.25)',
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: '9999px',
                color: 'var(--primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <Stethoscope size={12} /> Active Session
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: '4px', marginBottom: 0 }}>
              Patient ID: <strong style={{ color: 'var(--text-main)' }}>{appt.patientId}</strong> • Date: <strong style={{ color: 'var(--text-main)' }}>{appt.date}</strong> • Time Slot: <strong style={{ color: 'var(--text-main)' }}>{appt.time}</strong>
            </p>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '24px' }} className="grid-2-mobile tablet-stack-grid">
        
        {/* LEFT COLUMN: PATIENT CLINICAL DETAILS & SHARED RECORDS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--primary)' }}><User size={20} /><span style={{ fontWeight: 800 }}>Patient Clinical Details</span></div>}>
            {loadingPatient ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-light)', padding: '12px 0' }}>Loading patient clinical file...</div>
            ) : patientDetails ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.88rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
                  <span style={{ color: 'var(--text-light)' }}>Blood Group</span>
                  <span style={{ fontWeight: 800, color: '#0f766e' }}>{patientDetails.bloodGroup}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
                  <span style={{ color: 'var(--text-light)' }}>Allergies Log</span>
                  <span style={{ fontWeight: 800, color: 'var(--error)' }}>{patientDetails.allergies}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
                  <span style={{ color: 'var(--text-light)' }}>Chronic Conditions</span>
                  <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>{patientDetails.conditions}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ color: 'var(--text-light)' }}>Emergency Contact</span>
                  <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>{patientDetails.emergencyContact}</span>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-light)', padding: '12px 0' }}>Patient details record loaded.</div>
            )}
          </Card>

          <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--primary)' }}><FileText size={20} /><span style={{ fontWeight: 800 }}>Shared Health Records</span></div>}>
            {sharedDocs.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textAlign: 'center', padding: '16px 0' }}>
                No records shared by patient for this session.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {sharedDocs.map((doc) => (
                  <div key={doc.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '12px', border: '1px solid var(--border)', backgroundColor: 'var(--surface-raised)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <FileText size={18} style={{ color: 'var(--primary)' }} />
                      <div>
                        <strong style={{ fontSize: '0.85rem', display: 'block' }}>{doc.name}</strong>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{doc.date} • {doc.type}</span>
                      </div>
                    </div>
                    {doc.fileUrl && (
                      <a href={doc.fileUrl} target="_blank" rel="noreferrer" style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 700, textDecoration: 'none' }}>
                        View ↗
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

        </div>

        {/* RIGHT COLUMN: CONSULTATION SUMMARY & PRESCRIPTION COMPOSER */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          <form onSubmit={(e) => handleCompleteSubmit(e, 'Issued')} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {errorMsg && (
              <div style={{ backgroundColor: 'var(--error-light)', border: '1px solid var(--error)', padding: '12px 16px', borderRadius: '14px', color: 'var(--error)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertTriangle size={18} />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* CONSULTATION SUMMARY */}
            <Card title={<div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--primary)' }}><Clipboard size={20} /><span style={{ fontWeight: 750, fontSize: '1.05rem', color: 'var(--text-main)' }}>Clinical Consultation Summary & Diagnosis</span></div>}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '0.84rem', fontWeight: 650, color: 'var(--text-main)' }}>Diagnosis & Clinical Assessment Notes *</label>
                <textarea
                  className="input-textarea"
                  rows={4}
                  placeholder="Record summary of diagnosis, physical examinations, and patient advice."
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  disabled={isSubmitting}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--text-main)',
                    fontFamily: 'var(--font-sans)',
                    fontSize: '0.9rem',
                    outline: 'none',
                    width: '100%',
                    resize: 'vertical'
                  }}
                  required
                />
              </div>
            </Card>

            {/* PRESCRIPTION COMPOSER */}
            <Card 
              title={<div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--primary)' }}><Pill size={20} /><span style={{ fontWeight: 750, fontSize: '1.05rem', color: 'var(--text-main)' }}>Prescription Composer & Drug Catalog</span></div>}
              headerAction={
                <Button type="button" variant="outline" size="sm" onClick={handleAddMedicine}>
                  <Plus size={14} />
                  Add Medicine Line
                </Button>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                
                {/* QUICK DRUG SEARCH BADGES */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', backgroundColor: 'var(--primary-light)', padding: '14px 16px', borderRadius: '12px', border: '1px solid rgba(5, 150, 105, 0.2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    <Sparkles size={14} /> 1-Click Common Drug Autofill
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
                    {PRODUCT_SUGGESTIONS.slice(0, 6).map((drug) => (
                      <button
                        key={drug}
                        type="button"
                        onClick={() => handleQuickAddMed(drug)}
                        style={{
                          backgroundColor: 'var(--surface)',
                          color: 'var(--primary)',
                          border: '1px solid rgba(5, 150, 105, 0.3)',
                          borderRadius: '9999px',
                          padding: '5px 12px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        + {drug.split(' ')[0]} {drug.split(' ')[1]}
                      </button>
                    ))}
                  </div>
                </div>

                {meds.map((med, idx) => (
                  <div 
                    key={idx}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: '14px',
                      padding: '18px',
                      backgroundColor: 'var(--surface-raised)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '14px',
                      position: 'relative'
                    }}
                  >
                    {meds.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMedicine(idx)}
                        style={{
                          position: 'absolute',
                          top: '14px',
                          right: '14px',
                          background: 'var(--error-light)',
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          borderRadius: '8px',
                          padding: '6px',
                          color: 'var(--error)',
                          cursor: 'pointer',
                          zIndex: 10
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '14px', position: 'relative' }} className="grid-2-mobile tablet-grid-2">
                      
                      <div style={{ position: 'relative' }}>
                        <Input 
                          label="Medicine Name *"
                          placeholder="e.g. Paracetamol 500mg"
                          value={med.name}
                          onFocus={() => setFocusedMedIdx(idx)}
                          onBlur={() => setTimeout(() => setFocusedMedIdx(null), 200)}
                          onChange={(e) => handleMedChange(idx, 'name', e.target.value)}
                          required
                          disabled={isSubmitting}
                        />
                        {focusedMedIdx === idx && (
                          <div style={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            right: 0,
                            backgroundColor: 'var(--surface)',
                            border: '1px solid var(--border)',
                            borderRadius: '12px',
                            boxShadow: 'var(--shadow-lg)',
                            zIndex: 100,
                            maxHeight: '200px',
                            overflowY: 'auto',
                            marginTop: '4px'
                          }}>
                            {PRODUCT_SUGGESTIONS.filter(name => 
                              name.toLowerCase().includes(med.name.toLowerCase())
                            ).map((name) => (
                              <div
                                key={name}
                                onMouseDown={() => handleMedChange(idx, 'name', name)}
                                style={{
                                  padding: '10px 14px',
                                  fontSize: '0.84rem',
                                  cursor: 'pointer',
                                  color: 'var(--text-main)',
                                  borderBottom: '1px solid var(--border)'
                                }}
                                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--primary-light)'}
                                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                              >
                                <Pill size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '6px', color: 'var(--primary)' }} />
                                <strong>{name}</strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <Input 
                          label="Dosage *"
                          placeholder="1 tablet"
                          value={med.dosage}
                          onChange={(e) => handleMedChange(idx, 'dosage', e.target.value)}
                          disabled={isSubmitting}
                        />
                        <div style={{ display: 'flex', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }}>
                          {DOSAGE_PRESETS.slice(0, 2).map((d) => (
                            <span key={d} onClick={() => handleMedChange(idx, 'dosage', d)} style={{ fontSize: '0.68rem', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', padding: '2px 7px', borderRadius: '6px', cursor: 'pointer', color: 'var(--text-muted)' }}>
                              {d}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <Input 
                          label="Frequency *"
                          placeholder="Once daily"
                          value={med.frequency}
                          onChange={(e) => handleMedChange(idx, 'frequency', e.target.value)}
                          disabled={isSubmitting}
                        />
                        <div style={{ display: 'flex', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }}>
                          {FREQUENCY_PRESETS.slice(0, 2).map((f) => (
                            <span key={f} onClick={() => handleMedChange(idx, 'frequency', f)} style={{ fontSize: '0.68rem', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', padding: '2px 7px', borderRadius: '6px', cursor: 'pointer', color: 'var(--text-muted)' }}>
                              {f.split(' ')[0]}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <Input 
                          label="Duration *"
                          placeholder="5 Days"
                          value={med.duration}
                          onChange={(e) => handleMedChange(idx, 'duration', e.target.value)}
                          disabled={isSubmitting}
                        />
                        <div style={{ display: 'flex', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }}>
                          {DURATION_PRESETS.slice(0, 2).map((dur) => (
                            <span key={dur} onClick={() => handleMedChange(idx, 'duration', dur)} style={{ fontSize: '0.68rem', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', padding: '2px 7px', borderRadius: '6px', cursor: 'pointer', color: 'var(--text-muted)' }}>
                              {dur}
                            </span>
                          ))}
                        </div>
                      </div>

                    </div>

                    <Input 
                      label="Special Instructions (Optional)"
                      placeholder="e.g. Take after meals with lukewarm water"
                      value={med.instructions}
                      onChange={(e) => handleMedChange(idx, 'instructions', e.target.value)}
                      disabled={isSubmitting}
                    />
                  </div>
                ))}

                <Input 
                  label="Follow-Up Appointment Date (Optional)"
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  disabled={isSubmitting}
                />

                <Input 
                  label="Prescription Footnotes (General Clinical Advice)"
                  placeholder="e.g. Avoid cold beverages, get adequate rest, follow up if fever persists"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>
            </Card>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', flexWrap: 'wrap' }}>
              <Button type="button" variant="outline" onClick={() => navigate('/doctor/dashboard')} disabled={isSubmitting}>
                Discard
              </Button>
              <Button 
                type="button" 
                variant="outline"
                onClick={(e) => handleCompleteSubmit(e, 'Draft')} 
                disabled={isSubmitting}
              >
                Save as Draft
              </Button>
              <Button 
                type="button" 
                onClick={(e) => handleCompleteSubmit(e, 'Issued')} 
                isLoading={isSubmitting}
                size="lg"
              >
                Issue Digital Prescription
              </Button>
            </div>

          </form>

        </div>

      </div>

      <div className="saas-card" style={{ display: 'flex', gap: '12px', alignItems: 'center', padding: '16px 20px', borderLeft: '3px solid var(--gold)' }}>
        <ShieldCheck size={20} style={{ color: 'var(--primary)', flexShrink: 0 }} />
        <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
          <strong style={{ color: 'var(--text-main)' }}>Prescription Integrity Standard:</strong> Completing this session signs the prescription digitally with your clinical credentials and dispatches the record to the patient and database securely.
        </span>
      </div>

    </div>
  );
};
