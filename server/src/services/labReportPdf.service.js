/**
 * Laboratory Report Digital PDF Generation Service
 * 
 * Generates ISO 32000-1 / PDF-1.4 compliant binary PDF documents for
 * clinical laboratory diagnostic investigations.
 * 
 * Features:
 * - Hospital branding & ISO accreditation letterhead
 * - Patient demographics & specimen chain-of-custody metadata
 * - Multi-parameter findings table with reference intervals & abnormal/critical flags
 * - Multi-page pagination support for extensive investigation panels
 * - Pathologist electronic sign-off certification
 */

const fs = require('fs');
const path = require('path');

// Standard A4 dimensions in PostScript points (72 points per inch)
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_LEFT = 40;
const MARGIN_RIGHT = 40;
const PRINTABLE_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 515.28

/**
 * Escapes PostScript literal string special characters
 */
function escapePdfText(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Format a Date object into human-readable UTC/local string
 */
function formatDateTime(dateVal) {
  if (!dateVal) return 'N/A';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return 'N/A';
  }
}

/**
 * Class representing a single PDF page stream
 */
class PdfPage {
  constructor(pageNumber) {
    this.pageNumber = pageNumber;
    this.stream = [];
  }

  addRaw(cmd) {
    this.stream.push(cmd);
  }

  // Draw rectangle: x, y (from bottom-left), w, h
  rect(x, y, w, h, stroke = true, fill = false, fillColor = null, strokeColor = null) {
    let cmd = '';
    if (fill && fillColor) {
      cmd += `${fillColor[0]} ${fillColor[1]} ${fillColor[2]} rg `;
    }
    if (stroke && strokeColor) {
      cmd += `${strokeColor[0]} ${strokeColor[1]} ${strokeColor[2]} RG `;
    }
    cmd += `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re `;
    if (fill && stroke) cmd += 'B';
    else if (fill) cmd += 'f';
    else if (stroke) cmd += 'S';
    this.stream.push(cmd);
  }

  // Draw horizontal line
  line(x1, y1, x2, y2, color = [0.85, 0.88, 0.92], lineWidth = 1) {
    this.stream.push(`${lineWidth} w ${color[0]} ${color[1]} ${color[2]} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  }

  // Text drawing helper
  drawText(text, x, y, options = {}) {
    const font = options.font || 'F1'; // F1 = Regular, F2 = Bold, F3 = Italic
    const size = options.size || 9;
    const color = options.color || [0.06, 0.09, 0.16]; // Default dark slate
    const escaped = escapePdfText(text);

    this.stream.push(
      `BT ${color[0]} ${color[1]} ${color[2]} rg /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escaped}) Tj ET`
    );
  }

  getStreamContent() {
    return this.stream.join('\n');
  }
}

/**
 * Generate full binary PDF buffer for a lab report
 */
function buildLabReportPdf(reportData) {
  const patient = reportData.patient || {};
  const doctor = reportData.doctor || {};
  const verifiedBy = reportData.verifiedBy || {};
  const processedBy = reportData.processedBy || {};
  const results = Array.isArray(reportData.results) ? reportData.results : [];

  const patientName = `${patient.firstName || ''} ${patient.lastName || ''}`.trim() || 'Walk-in Patient';
  const doctorName = doctor.firstName ? `Dr. ${doctor.firstName} ${doctor.lastName || ''}`.trim() : (reportData.department || 'Consultant Physician');
  const verifierName = verifiedBy.firstName ? `Dr. ${verifiedBy.firstName} ${verifiedBy.lastName || ''}`.trim() : (reportData.verifiedByName || 'Consultant Pathologist');
  const technologistName = processedBy.firstName ? `${processedBy.firstName} ${processedBy.lastName || ''}`.trim() : (reportData.assignedTechnicianName || 'Medical Laboratory Technologist');

  const reportId = reportData.reportNumber || reportData.requestId || 'LR-REP';
  const sampleId = reportData.sampleId || 'SMP-N/A';
  const testName = (reportData.testName || 'Laboratory Investigation').toUpperCase();
  const category = (reportData.category || 'General Diagnostics').toUpperCase();
  const version = reportData.version || 1;

  // Pagination planning:
  // First page can fit header (120pt), demographics (115pt), test banner (35pt), table header (24pt),
  // results rows (~20pt each), remarks (50pt), signatures (80pt), footer (30pt).
  // Printable height = ~760pt.
  // Overhead on Page 1: 120 + 115 + 35 + 24 + 50 + 80 + 30 = ~454pt.
  // Space for results on Page 1 = ~300pt (~15 parameters).
  // Subsequent pages have compact header (60pt) + table header (24pt) + footer (30pt) = 114pt overhead.
  // Space for results on subsequent pages = ~640pt (~32 parameters).

  const ROWS_PER_PAGE_1 = 14;
  const ROWS_PER_PAGE_SUBSEQUENT = 28;

  const pages = [];
  let currentResultIndex = 0;
  let pageNumber = 1;

  // Calculate total pages
  let remainingResults = Math.max(results.length, 1);
  let totalPages = 1;
  if (remainingResults > ROWS_PER_PAGE_1) {
    remainingResults -= ROWS_PER_PAGE_1;
    totalPages += Math.ceil(remainingResults / ROWS_PER_PAGE_SUBSEQUENT);
  }

  // --- PAGE BUILDER LOOP ---
  while (currentResultIndex < results.length || pageNumber === 1) {
    const page = new PdfPage(pageNumber);
    const isFirstPage = pageNumber === 1;
    const isLastPage = pageNumber === totalPages;

    let cursorY = PAGE_HEIGHT - 35;

    // 1. HOSPITAL LETTERHEAD
    if (isFirstPage) {
      // Top colored accent bar
      page.rect(0, PAGE_HEIGHT - 8, PAGE_WIDTH, 8, false, true, [0.031, 0.568, 0.698]); // Cyan #0891b2

      // Hospital Brand & Logo badge
      page.rect(MARGIN_LEFT, cursorY - 36, 42, 42, false, true, [0.031, 0.568, 0.698]);
      page.drawText('HMS', MARGIN_LEFT + 7, cursorY - 24, { font: 'F2', size: 14, color: [1, 1, 1] });

      // Hospital Title & Subtitle
      page.drawText('HMS CENTRAL DIAGNOSTIC HOSPITAL', MARGIN_LEFT + 52, cursorY - 8, {
        font: 'F2',
        size: 15,
        color: [0.059, 0.09, 0.165],
      });
      page.drawText('DEPARTMENT OF LABORATORY MEDICINE & CLINICAL PATHOLOGY', MARGIN_LEFT + 52, cursorY - 22, {
        font: 'F2',
        size: 8.5,
        color: [0.031, 0.568, 0.698],
      });
      page.drawText('ISO 15189:2022 Accredited Laboratory | Clinical Diagnostic Services | Ext. 4820', MARGIN_LEFT + 52, cursorY - 34, {
        font: 'F1',
        size: 7.5,
        color: [0.392, 0.455, 0.545],
      });

      // Right Header Badge (Official Diagnostic Report)
      page.rect(PAGE_WIDTH - MARGIN_RIGHT - 140, cursorY - 34, 140, 36, true, true, [0.96, 0.98, 0.99], [0.82, 0.88, 0.93]);
      page.drawText('OFFICIAL CLINICAL REPORT', PAGE_WIDTH - MARGIN_RIGHT - 130, cursorY - 14, {
        font: 'F2',
        size: 8,
        color: [0.031, 0.568, 0.698],
      });
      page.drawText(`VER: v${version}.0 | ${reportData.status || 'Verified'}`, PAGE_WIDTH - MARGIN_RIGHT - 130, cursorY - 27, {
        font: 'F1',
        size: 7.5,
        color: [0.2, 0.25, 0.33],
      });

      cursorY -= 48;
      page.line(MARGIN_LEFT, cursorY, PAGE_WIDTH - MARGIN_RIGHT, cursorY, [0.85, 0.88, 0.92], 1.2);
      cursorY -= 12;

      // 2. PATIENT & SPECIMEN DEMOGRAPHICS CARD
      const cardHeight = 78;
      page.rect(MARGIN_LEFT, cursorY - cardHeight, PRINTABLE_WIDTH, cardHeight, true, true, [0.98, 0.99, 1.0], [0.88, 0.91, 0.94]);

      // Demographic Columns
      const col1X = MARGIN_LEFT + 12;
      const col2X = MARGIN_LEFT + 265;
      let dY = cursorY - 15;

      // Row 1
      page.drawText('Patient Name:', col1X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(patientName, col1X + 68, dY, { font: 'F2', size: 9, color: [0.06, 0.09, 0.16] });

      page.drawText('Report ID:', col2X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(reportId, col2X + 65, dY, { font: 'F2', size: 8.5, color: [0.031, 0.568, 0.698] });

      // Row 2
      dY -= 14;
      const ageSex = `${patient.dateOfBirth ? Math.floor((Date.now() - new Date(patient.dateOfBirth).getTime()) / (365.25 * 24 * 3600 * 1000)) + ' Yrs' : 'N/A'} / ${patient.gender || 'N/A'}`;
      page.drawText('Age / Gender:', col1X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(ageSex, col1X + 68, dY, { font: 'F1', size: 8.5, color: [0.06, 0.09, 0.16] });

      page.drawText('Lab Order ID:', col2X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(reportData.requestId || 'N/A', col2X + 65, dY, { font: 'F1', size: 8.5, color: [0.06, 0.09, 0.16] });

      // Row 3
      dY -= 14;
      page.drawText('Ordering Doctor:', col1X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(doctorName, col1X + 68, dY, { font: 'F1', size: 8.5, color: [0.06, 0.09, 0.16] });

      page.drawText('Specimen ID:', col2X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(sampleId, col2X + 65, dY, { font: 'F2', size: 8.5, color: [0.06, 0.09, 0.16] });

      // Row 4
      dY -= 14;
      page.drawText('Specimen Type:', col1X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(reportData.sampleType || 'Blood (Whole)', col1X + 68, dY, { font: 'F1', size: 8.5, color: [0.06, 0.09, 0.16] });

      page.drawText('Collected At:', col2X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(formatDateTime(reportData.sampleCollectedAt || reportData.createdAt), col2X + 65, dY, { font: 'F1', size: 8, color: [0.06, 0.09, 0.16] });

      // Row 5
      dY -= 14;
      page.drawText('Department:', col1X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(reportData.department || 'Clinical Pathology', col1X + 68, dY, { font: 'F1', size: 8.5, color: [0.06, 0.09, 0.16] });

      page.drawText('Verified At:', col2X, dY, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
      page.drawText(formatDateTime(reportData.verifiedAt || Date.now()), col2X + 65, dY, { font: 'F1', size: 8, color: [0.06, 0.09, 0.16] });

      cursorY -= (cardHeight + 14);

      // 3. INVESTIGATION TITLE BANNER
      page.rect(MARGIN_LEFT, cursorY - 24, PRINTABLE_WIDTH, 24, false, true, [0.031, 0.568, 0.698]);
      page.drawText(`INVESTIGATION: ${testName}`, MARGIN_LEFT + 10, cursorY - 16, {
        font: 'F2',
        size: 9.5,
        color: [1, 1, 1],
      });
      page.drawText(`CATEGORY: ${category} | PRIORITY: ${(reportData.priority || 'ROUTINE').toUpperCase()}`, PAGE_WIDTH - MARGIN_RIGHT - 180, cursorY - 16, {
        font: 'F2',
        size: 8,
        color: [0.85, 0.95, 1],
      });
      cursorY -= 28;
    } else {
      // Compact header on subsequent pages
      page.rect(0, PAGE_HEIGHT - 6, PAGE_WIDTH, 6, false, true, [0.031, 0.568, 0.698]);
      page.drawText(`HMS CENTRAL DIAGNOSTIC HOSPITAL — ${reportId} — ${patientName} (${testName})`, MARGIN_LEFT, cursorY - 10, {
        font: 'F2',
        size: 8,
        color: [0.39, 0.45, 0.55],
      });
      page.line(MARGIN_LEFT, cursorY - 16, PAGE_WIDTH - MARGIN_RIGHT, cursorY - 16, [0.85, 0.88, 0.92], 1);
      cursorY -= 26;
    }

    // 4. FINDINGS TABLE HEADER
    page.rect(MARGIN_LEFT, cursorY - 20, PRINTABLE_WIDTH, 20, true, true, [0.93, 0.95, 0.98], [0.85, 0.88, 0.92]);
    page.drawText('TEST / PARAMETER', MARGIN_LEFT + 8, cursorY - 14, { font: 'F2', size: 8, color: [0.15, 0.23, 0.36] });
    page.drawText('RESULT VALUE', MARGIN_LEFT + 195, cursorY - 14, { font: 'F2', size: 8, color: [0.15, 0.23, 0.36] });
    page.drawText('UNIT', MARGIN_LEFT + 285, cursorY - 14, { font: 'F2', size: 8, color: [0.15, 0.23, 0.36] });
    page.drawText('REFERENCE INTERVAL', MARGIN_LEFT + 345, cursorY - 14, { font: 'F2', size: 8, color: [0.15, 0.23, 0.36] });
    page.drawText('FLAG / STATUS', MARGIN_LEFT + 450, cursorY - 14, { font: 'F2', size: 8, color: [0.15, 0.23, 0.36] });
    cursorY -= 20;

    // 5. FINDINGS TABLE ROWS
    const rowsCapacity = isFirstPage ? ROWS_PER_PAGE_1 : ROWS_PER_PAGE_SUBSEQUENT;
    let rowsRenderedOnPage = 0;

    if (results.length === 0 && isFirstPage) {
      page.drawText('No parameterized quantitative findings recorded for this investigation.', MARGIN_LEFT + 10, cursorY - 16, {
        font: 'F3',
        size: 8.5,
        color: [0.45, 0.5, 0.6],
      });
      cursorY -= 24;
    }

    while (currentResultIndex < results.length && rowsRenderedOnPage < rowsCapacity) {
      const resItem = results[currentResultIndex];
      const isAlt = rowsRenderedOnPage % 2 === 1;
      const rowHeight = 18;

      if (isAlt) {
        page.rect(MARGIN_LEFT, cursorY - rowHeight, PRINTABLE_WIDTH, rowHeight, false, true, [0.985, 0.99, 1.0]);
      }

      // Flag calculation
      const flag = resItem.flag || 'Normal';
      let flagColor = [0.15, 0.23, 0.36]; // Normal dark slate
      let flagBg = null;

      if (flag === 'Critical') {
        flagColor = [0.85, 0.15, 0.15]; // Red
        flagBg = [1.0, 0.9, 0.9];
      } else if (flag === 'High' || flag === 'Low' || flag === 'Abnormal') {
        flagColor = [0.8, 0.45, 0.05]; // Amber
        flagBg = [1.0, 0.96, 0.88];
      }

      // Draw Parameter Name
      page.drawText(resItem.parameter || 'Parameter', MARGIN_LEFT + 8, cursorY - 12, {
        font: 'F2',
        size: 8.5,
        color: [0.1, 0.15, 0.25],
      });

      // Draw Result Value
      page.drawText(String(resItem.result || '-'), MARGIN_LEFT + 195, cursorY - 12, {
        font: flag !== 'Normal' ? 'F2' : 'F1',
        size: 8.5,
        color: flagColor,
      });

      // Draw Unit
      page.drawText(resItem.unit || '-', MARGIN_LEFT + 285, cursorY - 12, {
        font: 'F1',
        size: 8,
        color: [0.35, 0.4, 0.48],
      });

      // Draw Reference Range
      page.drawText(resItem.referenceRange || 'Reference Interval N/A', MARGIN_LEFT + 345, cursorY - 12, {
        font: 'F1',
        size: 8,
        color: [0.35, 0.4, 0.48],
      });

      // Draw Status Flag Pill
      if (flagBg) {
        page.rect(MARGIN_LEFT + 448, cursorY - 15, 54, 12, true, true, flagBg, flagColor);
      }
      page.drawText(flag.toUpperCase(), MARGIN_LEFT + 452, cursorY - 12, {
        font: 'F2',
        size: 7.5,
        color: flagColor,
      });

      // Row separator line
      page.line(MARGIN_LEFT, cursorY - rowHeight, PAGE_WIDTH - MARGIN_RIGHT, cursorY - rowHeight, [0.92, 0.94, 0.96], 0.5);

      cursorY -= rowHeight;
      currentResultIndex++;
      rowsRenderedOnPage++;
    }

    // 6. IF LAST PAGE: REMARKS, CLINICAL NOTES, SIGNATURES
    if (isLastPage) {
      cursorY -= 12;

      // Remarks / Verification Notes
      const notes = reportData.verificationNotes || reportData.technicianNotes || 'All clinical test parameters conform to automated laboratory internal quality controls.';
      page.rect(MARGIN_LEFT, cursorY - 38, PRINTABLE_WIDTH, 38, true, true, [0.98, 0.99, 1.0], [0.88, 0.91, 0.95]);
      page.drawText('CLINICAL PATHOLOGIST REMARKS / INTERPRETATION:', MARGIN_LEFT + 8, cursorY - 12, {
        font: 'F2',
        size: 7.5,
        color: [0.031, 0.568, 0.698],
      });
      page.drawText(notes.substring(0, 150), MARGIN_LEFT + 8, cursorY - 26, {
        font: 'F1',
        size: 8,
        color: [0.15, 0.2, 0.3],
      });

      cursorY -= 48;

      // Electronic Sign-off Section
      const sigY = 90; // Fixed near bottom
      const sigCol1X = MARGIN_LEFT + 30;
      const sigCol2X = PAGE_WIDTH - MARGIN_RIGHT - 180;

      // Technologist signature line
      page.line(sigCol1X, sigY + 28, sigCol1X + 140, sigY + 28, [0.65, 0.7, 0.78], 1);
      page.drawText(technologistName, sigCol1X, sigY + 16, { font: 'F2', size: 8.5, color: [0.1, 0.15, 0.25] });
      page.drawText('Medical Laboratory Technologist', sigCol1X, sigY + 6, { font: 'F1', size: 7.5, color: [0.45, 0.5, 0.6] });

      // Pathologist signature line
      page.line(sigCol2X, sigY + 28, sigCol2X + 150, sigY + 28, [0.65, 0.7, 0.78], 1);
      page.drawText(verifierName, sigCol2X, sigY + 16, { font: 'F2', size: 8.5, color: [0.1, 0.15, 0.25] });
      page.drawText('Consultant Pathologist & Clinical Lead', sigCol2X, sigY + 6, { font: 'F1', size: 7.5, color: [0.45, 0.5, 0.6] });
      page.drawText('Electronic Signature Verified & Certified', sigCol2X, sigY - 4, { font: 'F2', size: 6.5, color: [0.031, 0.568, 0.698] });
    }

    // 7. FOOTER (Every Page)
    const footerY = 28;
    page.line(MARGIN_LEFT, footerY + 14, PAGE_WIDTH - MARGIN_RIGHT, footerY + 14, [0.85, 0.88, 0.92], 0.8);

    const generatedTimestamp = formatDateTime(reportData.generatedAt || Date.now());
    page.drawText(`Confidential Clinical Laboratory Report | Generated: ${generatedTimestamp} | HMS Health LIS`, MARGIN_LEFT, footerY + 4, {
      font: 'F1',
      size: 7,
      color: [0.45, 0.5, 0.6],
    });

    page.drawText(`Page ${pageNumber} of ${totalPages}`, PAGE_WIDTH - MARGIN_RIGHT - 55, footerY + 4, {
      font: 'F2',
      size: 7.5,
      color: [0.25, 0.3, 0.4],
    });

    pages.push(page);
    pageNumber++;
  }

  // --- ASSEMBLE PDF OBJECTS ---
  // Object IDs:
  // 1: Catalog
  // 2: Pages
  // 3 .. 2 + totalPages: Page objects
  // Font F1 (Helvetica)
  // Font F2 (Helvetica-Bold)
  // Font F3 (Helvetica-Oblique)
  // Page contents streams

  const objects = [];
  function registerObject(content) {
    objects.push(content);
    return objects.length;
  }

  const catalogId = 1;
  const pagesRootId = 2;
  const pageObjIds = [];
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(3 + i);
  }

  const fontF1Id = 3 + pages.length;
  const fontF2Id = fontF1Id + 1;
  const fontF3Id = fontF1Id + 2;

  const contentStreamIds = [];
  for (let i = 0; i < pages.length; i++) {
    contentStreamIds.push(fontF3Id + 1 + i);
  }

  // Build Objects
  const objList = [];

  // Obj 1: Catalog
  objList[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesRootId} 0 R >>`;

  // Obj 2: Pages root
  const kidsStr = pageObjIds.map((id) => `${id} 0 R`).join(' ');
  objList[pagesRootId - 1] = `<< /Type /Pages /Kids [${kidsStr}] /Count ${pages.length} >>`;

  // Page objects
  for (let i = 0; i < pages.length; i++) {
    const pageId = pageObjIds[i];
    const streamId = contentStreamIds[i];
    objList[pageId - 1] = `<< /Type /Page /Parent ${pagesRootId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontF1Id} 0 R /F2 ${fontF2Id} 0 R /F3 ${fontF3Id} 0 R >> >> /Contents ${streamId} 0 R >>`;
  }

  // Fonts
  objList[fontF1Id - 1] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;
  objList[fontF2Id - 1] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>`;
  objList[fontF3Id - 1] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>`;

  // Content streams
  for (let i = 0; i < pages.length; i++) {
    const streamId = contentStreamIds[i];
    const rawContent = pages[i].getStreamContent();
    const byteLength = Buffer.byteLength(rawContent, 'latin1');
    objList[streamId - 1] = `<< /Length ${byteLength} >>\nstream\n${rawContent}\nendstream`;
  }

  // Assemble PDF document with valid Cross-Reference Table
  let pdfString = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const xrefOffsets = [0];

  for (let i = 0; i < objList.length; i++) {
    const currentOffset = Buffer.byteLength(pdfString, 'latin1');
    xrefOffsets.push(currentOffset);
    pdfString += `${i + 1} 0 obj\n${objList[i]}\nendobj\n`;
  }

  const startxrefOffset = Buffer.byteLength(pdfString, 'latin1');
  pdfString += `xref\n0 ${objList.length + 1}\n`;
  pdfString += '0000000000 65535 f \n';
  for (let i = 1; i <= objList.length; i++) {
    pdfString += `${String(xrefOffsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdfString += `trailer\n<< /Size ${objList.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${startxrefOffset}\n%%EOF\n`;

  return Buffer.from(pdfString, 'latin1');
}

/**
 * Save report PDF to secure disk directory and return file metadata
 */
async function saveReportPdfToDisk(reportId, reportData, version = 1) {
  const os = require('os');
  const uploadDir = process.env.VERCEL
    ? path.join(os.tmpdir(), 'hms-uploads', 'reports')
    : path.join(__dirname, '../../uploads/reports');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const sanitizedId = String(reportId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `LabReport-${sanitizedId}-v${version}.pdf`;
  const filePath = path.join(uploadDir, filename);

  const pdfBuffer = buildLabReportPdf(reportData);
  fs.writeFileSync(filePath, pdfBuffer);

  return {
    filename,
    filePath,
    fileSize: pdfBuffer.length,
    documentUrl: `/api/v1/lab/reports/${reportId}/download`,
    buffer: pdfBuffer,
  };
}

module.exports = {
  buildLabReportPdf,
  saveReportPdfToDisk,
};

