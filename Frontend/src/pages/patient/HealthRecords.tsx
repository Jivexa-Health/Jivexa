import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useHealthData, HealthRecord } from '../../context/HealthDataContext';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import { Toast } from '../../components/ui/Toast';
import { 
  FileText, Plus, Search, Trash2, Download,
  ShieldCheck, Sparkles, AlertCircle
} from 'lucide-react';

export const HealthRecordsExplorer: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { healthRecords, uploadHealthRecord, deleteHealthRecord } = useHealthData();
  
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('All');
  
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [newDoc, setNewDoc] = useState({ name: '', type: 'Lab Report' as HealthRecord['type'], fileName: '' });
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<HealthRecord | null>(null);
  
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const patientRecs = healthRecords.filter((r) => !user?.id || r.patientId === user?.id);
  
  const filteredRecs = patientRecs.filter((rec) => {
    const matchesSearch = rec.name.toLowerCase().includes(search.toLowerCase()) || 
                          rec.fileName.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filterType === 'All' || rec.type === filterType;
    return matchesSearch && matchesFilter;
  });

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDoc.name || !newDoc.fileName) {
      setErrorMsg('Please complete all document details.');
      return;
    }

    setErrorMsg('');
    setIsUploading(true);
    setUploadProgress(15);

    const progressTimer = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 90) {
          clearInterval(progressTimer);
          return 90;
        }
        return prev + 25;
      });
    }, 200);

    try {
      const res = await uploadHealthRecord(
        newDoc.name,
        newDoc.type,
        newDoc.fileName,
        '1.2 MB'
      );
      
      clearInterval(progressTimer);
      setUploadProgress(100);
      setTimeout(() => {
        setIsUploading(false);
        setIsUploadOpen(false);
        setNewDoc({ name: '', type: 'Lab Report', fileName: '' });
        setToastMsg('Health document uploaded and encrypted in your Vault.');
      }, 300);
    } catch (e) {
      clearInterval(progressTimer);
      setIsUploading(false);
      setErrorMsg('Failed to upload document.');
    }
  };

  const handleDownload = (recName: string) => {
    setToastMsg(`Downloading document: "${recName}"`);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteHealthRecord(deleteTarget.id);
    setDeleteTarget(null);
    setToastMsg('Document removed from Health Vault.');
  };

  const typesOptions = [
    { value: 'Lab Report', label: 'Lab Report (Blood work, CBC, Scans)' },
    { value: 'Prescription', label: 'Prescription & Clinical Dosage' },
    { value: 'Vaccination', label: 'Vaccination Record' },
    { value: 'Other', label: 'Other Healthcare Reports' }
  ];

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      
      {/* CLINICAL VAULT HERO BANNER */}
      <div
        className="saas-card gold-hairline-top animate-fade-in"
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
            <FileText size={26} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.02em' }}>
                My Health Records Vault
              </h1>
              <span className="gold-accent-pill" style={{ fontSize: '0.7rem' }}>
                Encrypted Storage
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: '6px', marginBottom: 0 }}>
              Securely store, organize, and analyze your lab reports, prescriptions, and clinical scans.
            </p>
          </div>
        </div>

        <Button onClick={() => setIsUploadOpen(true)}>
          <Plus size={16} />
          Upload New Document
        </Button>
      </div>

      {/* SEARCH BAR & FILTER PILLS CARD */}
      <Card style={{ borderRadius: '20px', padding: '18px 24px' }}>
        <div style={{ display: 'flex', gap: '20px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, position: 'relative', minWidth: '260px' }}>
            <Input 
              placeholder="Search records by name, keyword, or filename..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ height: '42px', fontSize: '0.88rem', paddingLeft: '36px', borderRadius: '12px' }}
              icon={<Search size={16} style={{ color: 'var(--text-light)' }} />}
            />
          </div>
          
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-light)', textTransform: 'uppercase', marginRight: '4px' }}>Filter:</span>
            {['All', 'Lab Report', 'Prescription', 'Vaccination', 'Other'].map((tag) => {
              const count = tag === 'All' 
                ? patientRecs.length 
                : patientRecs.filter(r => r.type === tag).length;
              return (
                <button
                  key={tag}
                  onClick={() => setFilterType(tag)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '9999px',
                    border: '1px solid',
                    borderColor: filterType === tag ? 'var(--primary)' : 'var(--border)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    backgroundColor: filterType === tag ? 'var(--primary-light)' : 'var(--surface)',
                    color: filterType === tag ? 'var(--primary)' : 'var(--text-muted)',
                    transition: 'all 0.18s ease',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <span>{tag === 'All' ? 'All Documents' : tag}</span>
                  <span style={{
                    fontSize: '0.72rem',
                    backgroundColor: filterType === tag ? 'var(--primary)' : 'var(--surface-raised)',
                    color: filterType === tag ? 'white' : 'var(--text-muted)',
                    padding: '1px 7px',
                    borderRadius: '10px'
                  }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* DOCUMENT CARDS GRID */}
      {filteredRecs.length === 0 ? (
        <Card style={{ padding: '64px 24px', textAlign: 'center', borderRadius: '20px' }}>
          <div style={{ width: '72px', height: '72px', borderRadius: '50%', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto' }}>
            <FileText size={36} />
          </div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>No health records match your filter</h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '6px', maxWidth: '420px', margin: '6px auto 16px auto' }}>
            No documents found matching "{search}". Click "Upload New Document" to add files to your Vault.
          </p>
          <Button onClick={() => setIsUploadOpen(true)}>
            <Plus size={16} />
            Upload Document Now
          </Button>
        </Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '20px' }}>
          {filteredRecs.map((rec) => (
            <Card 
              key={rec.id}
              hoverable
              style={{
                borderRadius: '18px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '22px'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '14px', backgroundColor: rec.type === 'Prescription' ? 'var(--secondary-light)' : 'var(--primary-light)', color: rec.type === 'Prescription' ? 'var(--secondary)' : 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <FileText size={22} />
                  </div>
                  <span style={{ 
                    fontSize: '0.72rem', 
                    fontWeight: 800, 
                    color: rec.type === 'Prescription' ? 'var(--secondary)' : 'var(--primary)',
                    backgroundColor: rec.type === 'Prescription' ? 'var(--secondary-light)' : 'var(--primary-light)',
                    padding: '4px 10px',
                    borderRadius: '9999px',
                    textTransform: 'uppercase'
                  }}>
                    {rec.type}
                  </span>
                </div>

                <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: '1.4', marginBottom: '8px' }}>
                  {rec.name}
                </h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <span>File: <strong>{rec.fileName}</strong></span>
                  <span className="tabular-nums">Size: {rec.fileSize} • Uploaded: {rec.date}</span>
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '16px', marginTop: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => navigate('/patient/ai-report-analyzer')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    color: 'var(--primary)',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer'
                  }}
                >
                  <Sparkles size={14} />
                  <span>Analyze with AI</span>
                </button>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button 
                    type="button"
                    onClick={() => handleDownload(rec.name)}
                    style={{ backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)', borderRadius: '10px', padding: '7px 10px', cursor: 'pointer', color: 'var(--text-main)' }}
                    title="Download File"
                  >
                    <Download size={15} />
                  </button>

                  <button 
                    type="button"
                    onClick={() => setDeleteTarget(rec)}
                    style={{ backgroundColor: 'var(--danger-light)', border: '1px solid var(--danger)', borderRadius: '10px', padding: '7px 10px', cursor: 'pointer', color: 'var(--danger)' }}
                    title="Delete File"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* UPLOAD DOCUMENT MODAL */}
      <Modal isOpen={isUploadOpen} onClose={() => setIsUploadOpen(false)} title="Upload Health Document to Vault">
        <form onSubmit={handleUploadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {errorMsg && (
            <div style={{ backgroundColor: 'var(--error-light)', border: '1.5px solid var(--error)', padding: '12px', borderRadius: '12px', color: 'var(--error)', fontSize: '0.85rem', fontWeight: 600 }}>
              {errorMsg}
            </div>
          )}

          <Input 
            label="Document Title *" 
            placeholder="e.g. Complete Blood Count Report (Aug 2026)" 
            value={newDoc.name}
            onChange={(e) => setNewDoc({ ...newDoc, name: e.target.value })}
            required
            disabled={isUploading}
          />

          <Select 
            label="Document Category"
            options={typesOptions}
            value={newDoc.type}
            onChange={(val) => setNewDoc({ ...newDoc, type: val as HealthRecord['type'] })}
            disabled={isUploading}
          />

          <Input 
            label="Select Document File (PDF / Image) *" 
            type="file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setNewDoc({ ...newDoc, fileName: file.name });
              }
            }}
            required
            disabled={isUploading}
            helperText="Supported formats: PDF, JPG, JPEG, PNG (up to 25MB)."
          />

          {isUploading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 700 }}>
                <span style={{ color: 'var(--primary)' }}>Encrypting & Uploading to Vault...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div style={{ height: '8px', backgroundColor: 'var(--border)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{ width: `${uploadProgress}%`, height: '100%', backgroundColor: 'var(--primary)', transition: 'width 0.2s ease' }} />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px' }}>
            <Button type="button" variant="outline" onClick={() => setIsUploadOpen(false)} disabled={isUploading} style={{ borderRadius: '12px' }}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isUploading} style={{ borderRadius: '12px', backgroundColor: 'var(--primary)' }}>
              Confirm & Save to Vault
            </Button>
          </div>
        </form>
      </Modal>

      {/* DELETE CONFIRMATION MODAL */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove Document from Vault"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: '1.6', margin: 0 }}>
            Are you sure you want to permanently remove <strong style={{ color: 'var(--text-main)' }}>{deleteTarget?.name}</strong> from your encrypted Health Vault? This action cannot be undone.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Keep Document
            </Button>
            <Button type="button" variant="danger" onClick={confirmDelete}>
              Remove Document
            </Button>
          </div>
        </div>
      </Modal>

      {/* STORAGE ENCRYPTION SECURITY NOTICE */}
      <div className="saas-card" style={{ display: 'flex', gap: '14px', alignItems: 'center', backgroundColor: 'var(--primary-light)', padding: '18px 24px', borderRadius: '18px', border: '1px solid var(--border-brand)' }}>
        <ShieldCheck size={24} style={{ color: 'var(--primary)', flexShrink: 0 }} />
        <span style={{ fontSize: '0.82rem', color: 'var(--text-main)', lineHeight: '1.5' }}>
          <strong>Security Notice:</strong> All uploaded medical documents are protected in transit via TLS 1.3 and stored with database encryption at rest. Practitioners can inspect reports only when you explicitly authorize medical appointments or click share.
        </span>
      </div>

      {toastMsg && (
        <Toast message={toastMsg} onClose={() => setToastMsg('')} />
      )}
    </div>
  );
};
