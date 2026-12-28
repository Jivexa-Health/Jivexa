import { AIReportAnalysisResult, ReportParameter } from '../../types';
import { getBackendUrl, getBackendUrls } from '../nodeAuthService';

export type ReportProcessingStage =
  | 'UPLOADING_REPORT'
  | 'EXTRACTING_TEXT'
  | 'DETECTING_PARAMETERS'
  | 'AI_ANALYSIS_IN_PROGRESS'
  | 'VALIDATING_REFERENCE_RANGES'
  | 'SAVING_REPORT'
  | 'ANALYSIS_COMPLETED'
  | 'ANALYSIS_FAILED';

export type ReportProgressCallback = (
  stage: ReportProcessingStage,
  progressPercent: number,
  message: string
) => void;

export interface AnalyzeReportInput {
  fileName: string;
  fileType?: string;
  fileSize?: string;
  documentText?: string;
  fileBase64?: string;
  mimeType?: string;
  patientName?: string;
  onProgress?: ReportProgressCallback;
}

export interface ComputedReportStatistics {
  withinRange: ReportParameter[];
  aboveRange: ReportParameter[];
  belowRange: ReportParameter[];
  needsReview: ReportParameter[];
  verifiedResults: ReportParameter[];
  summaryCounts: {
    total: number;
    verifiedCount: number;
    inRange: number;
    inRangePercent: number;
    aboveRange: number;
    aboveRangePercent: number;
    belowRange: number;
    belowRangePercent: number;
    needsReview: number;
    needsReviewPercent: number;
  };
}

export const getSampleLabReports = (userName?: string) => {
  let activeName = userName || 'Patient';
  try {
    if (!userName && typeof localStorage !== 'undefined') {
      const activeUserJSON = localStorage.getItem('jivexa_session_user');
      if (activeUserJSON) {
        const u = JSON.parse(activeUserJSON);
        if (u?.name) activeName = u.name;
      }
    }
  } catch {}

  return [
    {
      id: 'sample_cbc_lipid',
      title: 'Complete Blood Count (CBC) & Lipid Profile',
      fileName: `${activeName.replace(/\s+/g, '_')}_CBC_Lipid_Panel.pdf`,
      fileSize: '1.4 MB',
      fileType: 'application/pdf',
      rawText: `
PATIENT LAB REPORT - METROPOLIS HEALTHCARE
Patient Name: ${activeName} | Date of Report: 05-Aug-2026 | Page 1 of 1

HAEMATOLOGY (CBC)
Hemoglobin: 11.2 g/dL (Reference Range: 13.0 - 17.5 g/dL) [LOW]
Total RBC Count: 4.8 mill/cumm (Reference Range: 4.3 - 5.9 mill/cumm) [NORMAL]
Total Leukocyte Count (WBC): 6,800 /cumm (Reference Range: 4,000 - 11,000 /cumm) [NORMAL]
Platelet Count: 240,000 /cumm (Reference Range: 150,000 - 450,000 /cumm) [NORMAL]
Packed Cell Volume (PCV): 38.5 % (Reference Range: 36.0 - 50.0 %) [NORMAL]
Erythrocyte Sedimentation Rate (ESR): 14 mm/hr (Reference Range: 0 - 20 mm/hr) [NORMAL]

LIPID PROFILE
Total Cholesterol: 245 mg/dL (Reference Range: < 200 mg/dL) [HIGH]
Triglycerides: 145 mg/dL (Reference Range: < 150 mg/dL) [NORMAL]
HDL Cholesterol: 38 mg/dL (Reference Range: > 40 mg/dL) [LOW]
LDL Cholesterol: 144 mg/dL (Reference Range: < 100 mg/dL) [HIGH]
      `
    },
    {
      id: 'sample_diabetes_thyroid',
      title: 'HbA1c Diabetes & Thyroid Profile (TSH)',
      fileName: `${activeName.replace(/\s+/g, '_')}_Diabetes_Thyroid_Screening.pdf`,
      fileSize: '980 KB',
      fileType: 'application/pdf',
      rawText: `
DIABETES & ENDOCRINE LAB REPORT - THYROCARE
Patient Name: ${activeName} | Date: 02-Aug-2026 | Page 1 of 1

GLUCOSE & HBA1C PANEL
Fasting Blood Sugar: 135 mg/dL (Reference Range: 70 - 99 mg/dL) [HIGH]
HbA1c (Glycated Hemoglobin): 6.8 % (Reference Range: < 5.7 %) [HIGH]

THYROID & RENAL PANEL
TSH (Thyroid Stimulating Hormone): 3.2 uIU/mL (Reference Range: 0.4 - 4.5 uIU/mL) [NORMAL]
Serum Creatinine: 0.9 mg/dL (Reference Range: 0.6 - 1.2 mg/dL) [NORMAL]
Blood Urea Nitrogen (BUN): 14 mg/dL (Reference Range: 7 - 20 mg/dL) [NORMAL]
Serum Calcium: 9.4 mg/dL (Reference Range: 8.5 - 10.5 mg/dL) [NORMAL]
      `
    }
  ];
};

export const SAMPLE_LAB_REPORTS = getSampleLabReports();

const extractDateFromText = (text: string): string => {
  if (!text) return '';
  const dateMatch = text.match(
    /(?:date\s*of\s*(?:collection|reporting|report)|report\s*date|collected\s*on|registered\s*on|sample\s*date|date)\s*[:=]?\s*([0-9]{1,2}[-\/\.][0-9]{1,2}[-\/\.][0-9]{2,4}|[0-9]{1,2}\s+[a-zA-Z]{3,9}\s+[0-9]{2,4}|[0-9]{4}[-\/\.][0-9]{1,2}[-\/\.][0-9]{1,2})/i
  );
  return dateMatch ? dateMatch[1].trim() : '';
};

/**
 * Classifies a single parameter consistently into NORMAL / HIGH / LOW / NEEDS_REVIEW.
 */
export const classifyParameterBucket = (p: ReportParameter): 'within' | 'above' | 'below' | 'review' => {
  const flag = String(p.flag || '').toUpperCase();
  const status = String(p.status || '').toLowerCase();

  if (
    flag === 'NEEDS_REVIEW' ||
    flag === 'REVIEW' ||
    p.isVerified === false ||
    status.includes('review') ||
    status === 'attention'
  ) {
    return 'review';
  }
  if (flag === 'HIGH' || status.includes('above') || status === 'high' || status === 'critical high') {
    return 'above';
  }
  if (flag === 'LOW' || status.includes('below') || status === 'low' || status === 'critical low') {
    return 'below';
  }
  if (flag === 'NORMAL' || status.includes('within') || status === 'normal') {
    return 'within';
  }
  return 'review';
};

/**
 * Shared dynamic statistics calculator for Dashboard KPIs and Report Vault cards.
 */
export const computeReportStatistics = (
  input?: AIReportAnalysisResult | ReportParameter[] | null
): ComputedReportStatistics => {
  let params: ReportParameter[] = [];
  if (Array.isArray(input)) {
    params = input;
  } else if (input) {
    params =
      input.parameters && input.parameters.length > 0
        ? input.parameters
        : [
            ...(input.normalFindings || []),
            ...(input.abnormalFindings || []),
            ...(input.attentionParameters || []),
            ...(input.needsReview || [])
          ];
  }

  const withinRange: ReportParameter[] = [];
  const aboveRange: ReportParameter[] = [];
  const belowRange: ReportParameter[] = [];
  const needsReview: ReportParameter[] = [];
  const verifiedResults: ReportParameter[] = [];

  for (const p of params) {
    const bucket = classifyParameterBucket(p);
    if (bucket === 'review') {
      needsReview.push(p);
    } else if (bucket === 'above') {
      aboveRange.push(p);
      verifiedResults.push(p);
    } else if (bucket === 'below') {
      belowRange.push(p);
      verifiedResults.push(p);
    } else {
      withinRange.push(p);
      verifiedResults.push(p);
    }
  }

  const total = params.length;
  const verifiedCount = verifiedResults.length;

  return {
    withinRange,
    aboveRange,
    belowRange,
    needsReview,
    verifiedResults,
    summaryCounts: {
      total,
      verifiedCount,
      inRange: withinRange.length,
      inRangePercent: verifiedCount > 0 ? Math.round((withinRange.length / verifiedCount) * 100) : 0,
      aboveRange: aboveRange.length,
      aboveRangePercent: verifiedCount > 0 ? Math.round((aboveRange.length / verifiedCount) * 100) : 0,
      belowRange: belowRange.length,
      belowRangePercent: verifiedCount > 0 ? Math.round((belowRange.length / verifiedCount) * 100) : 0,
      needsReview: needsReview.length,
      needsReviewPercent: total > 0 ? Math.round((needsReview.length / total) * 100) : 0
    }
  };
};

/**
 * Recomputes summary counts and deterministic health score after manual parameter review.
 */
export const recomputeReportScores = (parameters: ReportParameter[]) => {
  const stats = computeReportStatistics(parameters);
  const { summaryCounts, aboveRange, belowRange, needsReview, withinRange } = stats;
  const expectedPanelBreadth = Math.max(8, summaryCounts.total);
  const completenessPercent = Math.min(100, Math.round((summaryCounts.verifiedCount / expectedPanelBreadth) * 100));

  const dataCompleteness = {
    analyzed: summaryCounts.verifiedCount,
    expected: expectedPanelBreadth,
    percentage: completenessPercent,
    statusText: `${completenessPercent}% Data Completeness (${summaryCounts.verifiedCount} of ${expectedPanelBreadth} panel biomarkers verified)`
  };

  if (summaryCounts.verifiedCount < 3) {
    return {
      healthScore: null,
      scoreStatus: 'Score Unavailable — More Verified Data Needed',
      scoreFormula: 'Calculation requires at least 3 verified clinical parameters to establish a reliable baseline.',
      scoreMethodology:
        'To prevent clinical misinterpretation, Jivexa Health OS requires a minimum of 3 verified laboratory parameters before computing an informational index.',
      dataCompleteness,
      summaryCounts
    };
  }

  const outOfRangeCount = aboveRange.length + belowRange.length;
  const deductions = outOfRangeCount * 14 + needsReview.length * 4;
  const healthScore = Math.max(40, Math.min(100, 100 - deductions));

  let scoreStatus = 'Optimal';
  if (healthScore < 65) scoreStatus = 'Needs Review';
  else if (healthScore < 85) scoreStatus = 'Requires Attention';

  const scoreFormula = `Base (100) - (${outOfRangeCount} Deviations × 14) - (${needsReview.length} Uncertain × 4) = ${healthScore}/100`;
  const scoreMethodology = `Informational Biomarker Index: Computed deterministically from ${summaryCounts.verifiedCount} verified laboratory parameters evaluated against laboratory reference intervals. ${withinRange.length} of ${summaryCounts.verifiedCount} parameters are within target range (${summaryCounts.inRangePercent}%).`;

  return {
    healthScore,
    scoreStatus,
    scoreFormula,
    scoreMethodology,
    dataCompleteness,
    summaryCounts
  };
};

const normalizeBackendResult = (
  data: any,
  fileName: string,
  detectedDate: string
): AIReportAnalysisResult => {
  const parameters: ReportParameter[] = Array.isArray(data.parameters) ? data.parameters : [];
  const stats = computeReportStatistics(parameters);

  const failed =
    data.isValidReport === false ||
    data.processingStatus === 'ANALYSIS_FAILED' ||
    data.aiStatus === 'AI_TEMPORARILY_UNAVAILABLE' ||
    data.aiStatus === 'AI_ERROR';

  return {
    id: data.reportId || data.id || `rep_${Date.now()}`,
    reportId: data.reportId || data.id || `rep_${Date.now()}`,
    reportTitle: data.reportTitle || fileName,
    reportDate: data.reportDate || detectedDate,
    isValidReport: data.isValidReport !== false && !failed,
    invalidReason: data.invalidReason || '',
    processingStatus: failed ? 'ANALYSIS_FAILED' : (data.processingStatus || 'ANALYSIS_COMPLETED'),
    uploadedAt: data.uploadedAt,
    completedAt: data.completedAt,
    fileHash: data.fileHash,
    savedToVault: Boolean(data.savedToVault),
    error: failed ? (data.error || data.invalidReason || data.summary || 'Analysis failed') : undefined,
    errorCode: data.errorCode,
    retryable: Boolean(data.retryable),
    healthScore: typeof data.healthScore === 'number' ? data.healthScore : null,
    scoreStatus: data.scoreStatus || (failed ? 'Analysis Failed' : 'Analysis Complete'),
    scoreFormula: data.scoreFormula || '',
    scoreMethodology: data.scoreMethodology || '',
    dataCompleteness: data.dataCompleteness,
    summaryCounts: data.summaryCounts || stats.summaryCounts,
    aiStatus: data.aiStatus || 'AI_NOT_CONFIGURED',
    extractionStatus: data.extractionStatus || (failed ? 'REPORT_EXTRACTION_FAILED' : 'REPORT_EXTRACTION_COMPLETE'),
    summary: data.summary || '',
    parameters,
    normalFindings: Array.isArray(data.normalFindings) ? data.normalFindings : stats.withinRange,
    abnormalFindings: Array.isArray(data.abnormalFindings)
      ? data.abnormalFindings
      : [...stats.aboveRange, ...stats.belowRange],
    attentionParameters: Array.isArray(data.attentionParameters) ? data.attentionParameters : stats.needsReview,
    withinRange: Array.isArray(data.withinRange) ? data.withinRange : stats.withinRange,
    aboveRange: Array.isArray(data.aboveRange) ? data.aboveRange : stats.aboveRange,
    belowRange: Array.isArray(data.belowRange) ? data.belowRange : stats.belowRange,
    needsReview: Array.isArray(data.needsReview) ? data.needsReview : stats.needsReview,
    verifiedResults: Array.isArray(data.verifiedResults) ? data.verifiedResults : stats.verifiedResults,
    possibleFactors: Array.isArray(data.possibleFactors) ? data.possibleFactors : [],
    questionsForDoctor: Array.isArray(data.questionsForDoctor) ? data.questionsForDoctor : [],
    lifestyleSuggestions: Array.isArray(data.lifestyleRecommendations)
      ? data.lifestyleRecommendations
      : Array.isArray(data.lifestyleSuggestions)
      ? data.lifestyleSuggestions
      : [],
    disclaimer:
      data.disclaimer ||
      'Extracted laboratory parameters reflect values detected from your document. AI explanations are educational only and not a medical diagnosis.',
    analyzedAt: data.analyzedAt || new Date().toISOString(),
    dailyUsage: data.dailyUsage,
    metadata: data.metadata
  };
};

const buildFailureResult = ({
  fileName,
  detectedDate,
  message,
  errorCode,
  retryable = true,
  dailyUsage
}: {
  fileName: string;
  detectedDate: string;
  message: string;
  errorCode: string;
  retryable?: boolean;
  dailyUsage?: any;
}): AIReportAnalysisResult => ({
  id: `rep_err_${Date.now()}`,
  reportId: `rep_err_${Date.now()}`,
  reportTitle: fileName,
  reportDate: detectedDate,
  isValidReport: false,
  invalidReason: message,
  processingStatus: 'ANALYSIS_FAILED',
  error: message,
  errorCode,
  retryable,
  savedToVault: false,
  healthScore: null,
  scoreStatus: errorCode === 'DAILY_REPORT_LIMIT_EXCEEDED' ? 'Daily Limit Reached' : 'Analysis Failed',
  extractionStatus: 'REPORT_EXTRACTION_FAILED',
  aiStatus: 'AI_TEMPORARILY_UNAVAILABLE',
  summary: message,
  parameters: [],
  normalFindings: [],
  abnormalFindings: [],
  attentionParameters: [],
  withinRange: [],
  aboveRange: [],
  belowRange: [],
  needsReview: [],
  verifiedResults: [],
  possibleFactors: [],
  questionsForDoctor: [],
  lifestyleSuggestions: [],
  disclaimer: 'No fabricated values generated. Please retry with a clear medical report.',
  analyzedAt: new Date().toISOString(),
  dailyUsage
});

const readSseReportStream = async (
  res: Response,
  fileName: string,
  detectedDate: string,
  onProgress?: ReportProgressCallback
): Promise<AIReportAnalysisResult> => {
  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body unavailable');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: AIReportAnalysisResult | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr) continue;
      try {
        const evt = JSON.parse(payloadStr);
        if (evt.type === 'progress' && evt.stage) {
          onProgress?.(evt.stage as ReportProcessingStage, Number(evt.progress || 50), evt.message || '');
        } else if (evt.type === 'complete' && evt.result) {
          finalResult = normalizeBackendResult(evt.result, fileName, detectedDate);
        } else if (evt.type === 'error') {
          if (evt.result) {
            finalResult = normalizeBackendResult(
              {
                ...evt.result,
                isValidReport: false,
                processingStatus: 'ANALYSIS_FAILED',
                error: evt.error || evt.result.invalidReason || evt.result.error,
                errorCode: evt.errorCode || evt.result.errorCode,
                retryable: evt.retryable ?? evt.result.retryable ?? true
              },
              fileName,
              detectedDate
            );
          } else {
            finalResult = buildFailureResult({
              fileName,
              detectedDate,
              message: evt.error || 'Report analysis failed.',
              errorCode: evt.errorCode || 'ANALYSIS_FAILED',
              retryable: evt.retryable !== false
            });
          }
        }
      } catch {
        // Ignore malformed partial frame lines
      }
    }
  }

  if (!finalResult) {
    return buildFailureResult({
      fileName,
      detectedDate,
      message: 'Connection interrupted before analysis finished. Please retry.',
      errorCode: 'NETWORK_INTERRUPTED',
      retryable: true
    });
  }

  return finalResult;
};

/**
 * Real-Time Backend Medical Report Analyzer with SSE streaming & cold-start retry.
 * Never fabricates or falls back to fake local results in production.
 */
export const processAndAnalyzeReport = async (
  inputOrFileName: string | AnalyzeReportInput,
  rawContentText?: string
): Promise<AIReportAnalysisResult> => {
  const opts: AnalyzeReportInput =
    typeof inputOrFileName === 'string'
      ? { fileName: inputOrFileName, documentText: rawContentText || '' }
      : inputOrFileName;

  const fileName = opts.fileName || 'Medical_Report.pdf';
  const textToAnalyze = (opts.documentText || '').trim();
  const detectedDate = extractDateFromText(textToAnalyze);
  const onProgress = opts.onProgress;

  const candidateUrls = getBackendUrls();
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('jivexa_node_jwt_token') : null;

  let lastErrorMsg = 'Unable to connect to the analysis server. Please check your internet connection and try again.';
  let lastErrorCode = 'NETWORK_ERROR';

  for (const baseUrl of candidateUrls) {
    const cleanBase = baseUrl ? baseUrl.replace(/\/$/, '') : '';
    const url = cleanBase ? `${cleanBase}/api/ai/analyze-report` : '/api/ai/analyze-report';

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 75000);

      try {
        if (attempt > 0) {
          onProgress?.('UPLOADING_REPORT', 18, 'Waking cloud AI analysis engine and retrying...');
          await new Promise((r) => setTimeout(r, 1200));
        } else {
          onProgress?.('UPLOADING_REPORT', 15, 'Sending document securely to JIVEXA AI engine...');
        }

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream, application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          credentials: 'include',
          signal: controller.signal,
          body: JSON.stringify({
            fileName,
            fileType: opts.fileType || opts.mimeType || '',
            fileSize: opts.fileSize || '',
            documentText: textToAnalyze,
            fileBase64: opts.fileBase64 || '',
            mimeType: opts.mimeType || '',
            patientName: opts.patientName,
            stream: true
          })
        });

        clearTimeout(timeoutId);

        // Cold-start gateway responses (502/503/504): retry once before giving up
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          lastErrorMsg = `Analysis server temporarily unavailable (HTTP ${res.status}).`;
          lastErrorCode = 'BACKEND_UNAVAILABLE';
          continue;
        }

        if (res.status === 429) {
          const errData = await res.json().catch(() => ({}));
          onProgress?.('ANALYSIS_FAILED', 100, 'Daily limit reached.');
          return buildFailureResult({
            fileName,
            detectedDate,
            message: errData.error || 'Daily report analysis limit reached (3/3). Your allowance resets at 12:00 AM IST.',
            errorCode: 'DAILY_REPORT_LIMIT_EXCEEDED',
            retryable: false,
            dailyUsage: errData.dailyUsage
          });
        }

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('text/event-stream')) {
          const streamResult = await readSseReportStream(res, fileName, detectedDate, onProgress);
          if (streamResult.processingStatus === 'ANALYSIS_FAILED' || streamResult.isValidReport === false) {
            onProgress?.('ANALYSIS_FAILED', 100, streamResult.error || 'Analysis failed.');
          } else {
            onProgress?.('ANALYSIS_COMPLETED', 100, 'Analysis complete.');
          }
          return streamResult;
        }

        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          onProgress?.('ANALYSIS_FAILED', 100, data?.error || 'Analysis request failed.');
          return buildFailureResult({
            fileName,
            detectedDate,
            message: data?.error || `Server error (${res.status}) while analyzing medical report.`,
            errorCode: data?.errorCode || 'SERVER_ERROR',
            retryable: res.status >= 500,
            dailyUsage: data?.dailyUsage
          });
        }

        const normalized = normalizeBackendResult(data, fileName, detectedDate);
        if (normalized.processingStatus === 'ANALYSIS_FAILED' || normalized.isValidReport === false) {
          onProgress?.('ANALYSIS_FAILED', 100, normalized.error || normalized.invalidReason || 'Analysis failed.');
        } else {
          onProgress?.('ANALYSIS_COMPLETED', 100, 'Analysis complete.');
        }
        return normalized;
      } catch (err: any) {
        clearTimeout(timeoutId);
        if (err?.name === 'AbortError') {
          lastErrorMsg = 'Medical report analysis timed out waiting for the server. Please retry.';
          lastErrorCode = 'AI_TIMEOUT';
          break;
        }
        lastErrorMsg = err?.message || 'Network interruption during report analysis.';
        lastErrorCode = 'NETWORK_INTERRUPTED';
      }
    }
  }

  onProgress?.('ANALYSIS_FAILED', 100, lastErrorMsg);
  return buildFailureResult({
    fileName,
    detectedDate,
    message: lastErrorMsg,
    errorCode: lastErrorCode,
    retryable: true
  });
};
