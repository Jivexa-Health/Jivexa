/**
 * JIVEXA Medical Report Document Validator & Extractor
 *
 * Uses Mozilla PDF.js (pdfjs-dist) with coordinate-aware table reconstruction for digital PDFs,
 * magic-byte + corruption validation for PDF/JPG/PNG files, and base64 staging for scanned PDFs
 * and image reports analyzed via Gemini multimodal OCR on the backend.
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined' && pdfjsLib?.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export interface PDFExtractionResult {
  success: boolean;
  rawText: string;
  isScanned: boolean;
  pageCount: number;
  reportDate?: string;
  extractedParametersCount: number;
  secureFileUrl: string;
  fileBase64?: string;
  mimeType?: string;
  error?: string;
  errorCode?: string;
}

export type ExtractionProgressCallback = (progressPercent: number, statusMessage: string) => void;

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_INLINE_IMAGE_BYTES = 3.5 * 1024 * 1024; // 3.5 MB after smart resize
const MAX_INLINE_PDF_BYTES = 12 * 1024 * 1024; // 12 MB

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
};

const detectMagicMime = (bytes: Uint8Array): 'application/pdf' | 'image/png' | 'image/jpeg' | 'unknown' => {
  if (bytes.length >= 5) {
    const header = String.fromCharCode(...bytes.subarray(0, Math.min(32, bytes.length)));
    if (header.includes('%PDF-')) return 'application/pdf';
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  return 'unknown';
};

const validateImageDecodable = (file: File): Promise<boolean> => {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(true);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ok = img.naturalWidth > 0 && img.naturalHeight > 0;
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(false);
    };
    img.src = url;
  });
};

const compressOversizedImageIfNeeded = (file: File, fallbackMime: string, rawBuffer: ArrayBuffer): Promise<{ base64: string; mimeType: string }> => {
  if (file.size <= MAX_INLINE_IMAGE_BYTES || typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve({
      base64: arrayBufferToBase64(rawBuffer),
      mimeType: fallbackMime
    });
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 2200;
        let { naturalWidth: w, naturalHeight: h } = img;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve({ base64: arrayBufferToBase64(rawBuffer), mimeType: fallbackMime });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const base64 = dataUrl.split(',')[1] || arrayBufferToBase64(rawBuffer);
        URL.revokeObjectURL(url);
        resolve({ base64, mimeType: 'image/jpeg' });
      } catch {
        URL.revokeObjectURL(url);
        resolve({ base64: arrayBufferToBase64(rawBuffer), mimeType: fallbackMime });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ base64: arrayBufferToBase64(rawBuffer), mimeType: fallbackMime });
    };
    img.src = url;
  });
};

const reconstructPageLines = (items: any[]): string => {
  const positioned: Array<{ text: string; x: number; y: number }> = [];
  for (const item of items) {
    if (!item || typeof item.str !== 'string') continue;
    const str = item.str.replace(/\s+/g, ' ').trim();
    if (!str) continue;
    const tx = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
    positioned.push({
      text: str,
      x: Number(tx[4] || 0),
      y: Number(tx[5] || 0)
    });
  }

  if (positioned.length === 0) return '';

  // Sort top-to-bottom (higher PDF Y first), then left-to-right (lower X first)
  positioned.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: Array<{ y: number; cells: Array<{ x: number; text: string }> }> = [];
  for (const entry of positioned) {
    const existingRow = rows.find((r) => Math.abs(r.y - entry.y) <= 3.5);
    if (existingRow) {
      existingRow.cells.push({ x: entry.x, text: entry.text });
    } else {
      rows.push({ y: entry.y, cells: [{ x: entry.x, text: entry.text }] });
    }
  }

  return rows
    .map((row) =>
      row.cells
        .sort((a, b) => a.x - b.x)
        .map((c) => c.text)
        .join('  ')
    )
    .join('\n');
};

const extractTextWithPdfJs = async (
  buffer: ArrayBuffer,
  onProgress?: ExtractionProgressCallback
): Promise<{ text: string; pageCount: number }> => {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    useSystemFonts: true
  });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages || 1;
  const pagesToRead = Math.min(pageCount, 20);
  const pageTexts: string[] = [];

  for (let p = 1; p <= pagesToRead; p++) {
    onProgress?.(35 + Math.round((p / pagesToRead) * 35), `Extracting document text (page ${p} of ${pagesToRead})...`);
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageStr = reconstructPageLines(content.items || []);
    if (pageStr.trim()) {
      pageTexts.push(`--- Page ${p} ---\n${pageStr}`);
    }
  }

  return {
    text: pageTexts.join('\n\n').trim(),
    pageCount
  };
};

const detectDateFromExtractedText = (text: string): string => {
  if (!text) return '';
  const dateMatch = text.match(
    /(?:date\s*of\s*(?:collection|reporting|report)|report\s*date|collected\s*on|registered\s*on|sample\s*date|reg\.\s*date|receive\s*date)\s*[:=]?\s*([0-9]{1,2}[-\/\.][0-9]{1,2}[-\/\.][0-9]{2,4}|[0-9]{1,2}[-\/][a-zA-Z]{3,9}[-\/][0-9]{2,4}|[0-9]{1,2}\s+[a-zA-Z]{3,9}\s+[0-9]{2,4}|[0-9]{4}[-\/\.][0-9]{1,2}[-\/\.][0-9]{1,2})/i
  );
  return dateMatch ? dateMatch[1].trim() : '';
};

const countCandidateBiomarkers = (text: string): number => {
  if (!text) return 0;
  const matches = text.match(
    /(?:Hemoglobin|Haemoglobin|Leucocyte|Leukocyte|TLC|Neutrophils|Lymphocytes|Monocytes|Eosinophils|Basophils|Platelet|RBC|PCV|Hematocrit|MCV|MCH|MCHC|RDW|Glucose|Sugar|HbA1c|Cholesterol|Triglycerides|HDL|LDL|VLDL|Creatinine|Bilirubin|Urea|BUN|Uric\s*Acid|eGFR|SGOT|SGPT|ALT|AST|ALP|GGT|Albumin|Globulin|TSH|Free\s*T3|Free\s*T4|T3|T4|ESR|Calcium|Magnesium|Phosphorus|Sodium|Potassium|Chloride|Vitamin\s*D|Vitamin\s*B12|Ferritin|Iron|TIBC|Urine|WBC)/gi
  );
  return matches ? new Set(matches.map((m) => m.toLowerCase())).size : 0;
};

/**
 * Validate and extract text + optional binary payload from PDF, JPG, or PNG medical reports.
 */
export const extractTextFromPDFOrImage = async (
  file: File,
  onProgress?: ExtractionProgressCallback
): Promise<PDFExtractionResult> => {
  let secureFileUrl = '';
  try {
    onProgress?.(10, 'Validating file format and integrity...');

    if (!file || file.size === 0) {
      return {
        success: false,
        rawText: '',
        isScanned: false,
        pageCount: 0,
        extractedParametersCount: 0,
        secureFileUrl: '',
        errorCode: 'EMPTY_FILE',
        error: 'The selected file is empty (0 bytes). Please choose a valid medical report.'
      };
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return {
        success: false,
        rawText: '',
        isScanned: false,
        pageCount: 0,
        extractedParametersCount: 0,
        secureFileUrl: '',
        errorCode: 'FILE_TOO_LARGE',
        error: 'File size exceeds 15 MB. Please compress the file or upload clear individual pages.'
      };
    }

    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    const mimeLower = (file.type || '').toLowerCase();
    const isPdfExt = extension === 'pdf' || mimeLower === 'application/pdf';
    const isJpgExt = extension === 'jpg' || extension === 'jpeg' || mimeLower === 'image/jpeg' || mimeLower === 'image/jpg';
    const isPngExt = extension === 'png' || mimeLower === 'image/png';

    if (!isPdfExt && !isJpgExt && !isPngExt) {
      return {
        success: false,
        rawText: '',
        isScanned: false,
        pageCount: 0,
        extractedParametersCount: 0,
        secureFileUrl: '',
        errorCode: 'UNSUPPORTED_FILE_FORMAT',
        error: `Unsupported file format (.${extension || mimeLower || 'unknown'}). Please upload a PDF, JPG, or PNG medical report.`
      };
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const magicMime = detectMagicMime(bytes);

    if (isPdfExt && magicMime !== 'application/pdf') {
      return {
        success: false,
        rawText: '',
        isScanned: false,
        pageCount: 0,
        extractedParametersCount: 0,
        secureFileUrl: '',
        errorCode: 'CORRUPTED_PDF',
        error: 'Corrupted or invalid PDF file: Missing %PDF signature. Please re-download the lab report PDF or upload a PNG/JPG screenshot.'
      };
    }

    if ((isPngExt && magicMime !== 'image/png') || (isJpgExt && magicMime !== 'image/jpeg')) {
      if (magicMime === 'unknown') {
        return {
          success: false,
          rawText: '',
          isScanned: false,
          pageCount: 0,
          extractedParametersCount: 0,
          secureFileUrl: '',
          errorCode: 'CORRUPTED_IMAGE',
          error: 'Corrupted or invalid image file. Please upload a valid JPG, PNG, or PDF report.'
        };
      }
    }

    secureFileUrl = URL.createObjectURL(file);

    if (magicMime === 'image/png' || magicMime === 'image/jpeg') {
      onProgress?.(35, 'Verifying image readability and preparing OCR payload...');
      const decodable = await validateImageDecodable(file);
      if (!decodable) {
        URL.revokeObjectURL(secureFileUrl);
        return {
          success: false,
          rawText: '',
          isScanned: true,
          pageCount: 1,
          extractedParametersCount: 0,
          secureFileUrl: '',
          errorCode: 'CORRUPTED_IMAGE',
          error: 'Unable to decode uploaded image. The file may be corrupted or truncated.'
        };
      }

      onProgress?.(60, 'Staging medical image for Gemini Vision OCR...');
      const prepared = await compressOversizedImageIfNeeded(file, magicMime, buffer);

      return {
        success: true,
        rawText: '',
        isScanned: true,
        pageCount: 1,
        extractedParametersCount: 0,
        secureFileUrl,
        fileBase64: prepared.base64,
        mimeType: prepared.mimeType
      };
    }

    // PDF path: run Mozilla PDF.js text extractor first, and include PDF binary when scanned or sparse
    onProgress?.(25, `Reading ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)...`);
    let extractedText = '';
    let pageCount = 1;
    let pdfParseFailed = false;
    let passwordProtected = false;

    try {
      const pdfRes = await extractTextWithPdfJs(buffer, onProgress);
      extractedText = pdfRes.text;
      pageCount = pdfRes.pageCount;
    } catch (pdfErr: any) {
      const msg = String(pdfErr?.message || pdfErr?.name || '').toLowerCase();
      if (msg.includes('password')) {
        passwordProtected = true;
      } else {
        pdfParseFailed = true;
      }
    }

    if (passwordProtected) {
      URL.revokeObjectURL(secureFileUrl);
      return {
        success: false,
        rawText: '',
        isScanned: false,
        pageCount: 0,
        extractedParametersCount: 0,
        secureFileUrl: '',
        errorCode: 'ENCRYPTED_PDF',
        error: 'This PDF is password-protected. Please unlock it or export an unencrypted copy and upload again.'
      };
    }

    const compactLen = extractedText.replace(/\s+/g, '').length;
    const isScanned = pdfParseFailed || compactLen < 60;

    if (pdfParseFailed && buffer.byteLength > MAX_INLINE_PDF_BYTES) {
      URL.revokeObjectURL(secureFileUrl);
      return {
        success: false,
        rawText: '',
        isScanned: true,
        pageCount: 0,
        extractedParametersCount: 0,
        secureFileUrl: '',
        errorCode: 'CORRUPTED_PDF',
        error: 'Unable to parse oversized or damaged PDF file. Please upload a smaller PDF or JPG/PNG scan.'
      };
    }

    // Attach PDF base64 when PDF is scanned, sparse (<300 chars), or failed client text extraction so backend Gemini PDF vision reads it directly
    let fileBase64: string | undefined;
    if ((isScanned || compactLen < 300) && buffer.byteLength <= MAX_INLINE_PDF_BYTES) {
      onProgress?.(78, isScanned ? 'Scanned PDF detected — preparing multimodal OCR upload...' : 'Staging PDF for clinical table extraction...');
      fileBase64 = arrayBufferToBase64(buffer);
    }

    return {
      success: true,
      rawText: extractedText,
      isScanned,
      pageCount,
      reportDate: detectDateFromExtractedText(extractedText),
      extractedParametersCount: countCandidateBiomarkers(extractedText),
      secureFileUrl,
      fileBase64,
      mimeType: 'application/pdf'
    };
  } catch (err: any) {
    if (secureFileUrl) URL.revokeObjectURL(secureFileUrl);
    return {
      success: false,
      rawText: '',
      isScanned: false,
      pageCount: 0,
      extractedParametersCount: 0,
      secureFileUrl: '',
      errorCode: 'OCR_EXTRACTION_FAILED',
      error: err?.message || 'Document could not be parsed cleanly. Please try another PDF, JPG, or PNG file.'
    };
  }
};
