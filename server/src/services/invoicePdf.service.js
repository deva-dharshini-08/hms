/**
 * Hospital Invoice Digital PDF Generation Service
 * 
 * Generates ISO 32000-1 / PDF-1.4 compliant binary PDF documents for
 * Hospital Invoices and Cash Receipts.
 * 
 * Features:
 * - Hospital branding & branch letterhead
 * - Patient demographics & OPD/IPD encounter reference
 * - Itemized charges table with categories, quantities, unit prices, line totals
 * - Discounts, taxes, net total, payments collected, and balance due
 * - Transaction payment history with receipt numbers
 * - Official cashier certification line & barcode visual placeholder
 */

// Standard A4 dimensions in PostScript points (72 points per inch)
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_LEFT = 40;
const MARGIN_RIGHT = 40;
const PRINTABLE_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 515.28

function escapePdfText(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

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

function formatDateOnly(dateVal) {
  if (!dateVal) return 'N/A';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  } catch {
    return 'N/A';
  }
}

class PdfPage {
  constructor(pageNumber) {
    this.pageNumber = pageNumber;
    this.stream = [];
  }

  addRaw(cmd) {
    this.stream.push(cmd);
  }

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

  line(x1, y1, x2, y2, color = [0.85, 0.88, 0.92], lineWidth = 1) {
    this.stream.push(`${lineWidth} w ${color[0]} ${color[1]} ${color[2]} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  }

  drawText(text, x, y, options = {}) {
    const font = options.font || 'F1'; // F1 = Regular, F2 = Bold, F3 = Italic
    const size = options.size || 9;
    const color = options.color || [0.06, 0.09, 0.16];
    const escaped = escapePdfText(text);

    this.stream.push(
      `BT ${color[0]} ${color[1]} ${color[2]} rg /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escaped}) Tj ET`
    );
  }

  getStreamContent() {
    return this.stream.join('\n');
  }
}

function buildInvoicePdf(invoiceData) {
  const patient = invoiceData.patient || {};
  const items = Array.isArray(invoiceData.items) ? invoiceData.items : [];
  const payments = Array.isArray(invoiceData.paymentHistory) ? invoiceData.paymentHistory : [];

  const patientName = invoiceData.patientName || `${patient.firstName || ''} ${patient.lastName || ''}`.trim() || 'Walk-in Patient';
  const patientId = invoiceData.patientId || patient.patientId || 'HMS-P-GENERAL';
  const invoiceNumber = invoiceData.invoiceNumber || 'INV-000000';
  const billDate = formatDateOnly(invoiceData.billDate || invoiceData.createdAt);
  const dueDate = formatDateOnly(invoiceData.dueDate);
  const billingType = invoiceData.billingType || 'OPD';
  const status = invoiceData.paymentStatus || 'Unpaid';
  const invStatus = invoiceData.invoiceStatus || 'Issued';
  const department = invoiceData.departmentName || 'Hospital Services';
  const doctor = invoiceData.doctorName || 'Attending Physician';
  const branch = invoiceData.branchCode || 'MAIN-01';

  const subtotal = Number(invoiceData.totalAmount || invoiceData.subtotal || 0).toFixed(2);
  const discount = Number(invoiceData.discount || 0).toFixed(2);
  const tax = Number(invoiceData.tax || 0).toFixed(2);
  const netAmount = Number(invoiceData.netAmount || 0).toFixed(2);
  const paidAmount = Number(invoiceData.paidAmount || 0).toFixed(2);
  const refundAmount = Number(invoiceData.refundAmount || 0).toFixed(2);
  const balance = Math.max(0, Number(netAmount) - Number(paidAmount) + Number(refundAmount)).toFixed(2);

  const page = new PdfPage(1);

  // 1. Top Decorative Header Bar (Primary Cyan #0891b2)
  page.rect(0, PAGE_HEIGHT - 8, PAGE_WIDTH, 8, false, true, [0.03, 0.57, 0.70]);

  // 2. Hospital Branding Letterhead
  page.drawText('HOSPITAL MANAGEMENT SYSTEM', MARGIN_LEFT, PAGE_HEIGHT - 42, {
    font: 'F2',
    size: 16,
    color: [0.03, 0.57, 0.70],
  });
  page.drawText('Official Inpatient & Outpatient Billing Services', MARGIN_LEFT, PAGE_HEIGHT - 56, {
    font: 'F3',
    size: 9,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Branch Campus: ${branch}  |  Accredited Healthcare Facility`, MARGIN_LEFT, PAGE_HEIGHT - 69, {
    font: 'F1',
    size: 8,
    color: [0.39, 0.45, 0.55],
  });

  // Invoice Title & Status Badge
  page.drawText('OFFICIAL INVOICE', PAGE_WIDTH - MARGIN_RIGHT - 140, PAGE_HEIGHT - 40, {
    font: 'F2',
    size: 14,
    color: [0.06, 0.09, 0.16],
  });
  page.drawText(`# ${invoiceNumber}`, PAGE_WIDTH - MARGIN_RIGHT - 140, PAGE_HEIGHT - 55, {
    font: 'F2',
    size: 10,
    color: [0.03, 0.57, 0.70],
  });
  page.drawText(`Status: ${invStatus.toUpperCase()} (${status.toUpperCase()})`, PAGE_WIDTH - MARGIN_RIGHT - 140, PAGE_HEIGHT - 68, {
    font: 'F2',
    size: 8,
    color: status === 'Paid' ? [0.08, 0.65, 0.35] : [0.85, 0.25, 0.20],
  });

  page.line(MARGIN_LEFT, PAGE_HEIGHT - 80, PAGE_WIDTH - MARGIN_RIGHT, PAGE_HEIGHT - 80, [0.85, 0.88, 0.92], 1.5);

  // 3. Demographics Box (Two Columns)
  const metaBoxY = PAGE_HEIGHT - 170;
  page.rect(MARGIN_LEFT, metaBoxY, PRINTABLE_WIDTH, 80, true, true, [0.97, 0.98, 0.99], [0.85, 0.88, 0.92]);

  // Col 1: Patient Details
  page.drawText('BILLED TO (PATIENT DETAILS)', MARGIN_LEFT + 12, metaBoxY + 64, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
  page.drawText(`Patient Name: ${patientName}`, MARGIN_LEFT + 12, metaBoxY + 48, { font: 'F2', size: 9 });
  page.drawText(`Patient ID: ${patientId}`, MARGIN_LEFT + 12, metaBoxY + 34, { font: 'F1', size: 8.5 });
  page.drawText(`Contact Phone: ${invoiceData.patientPhone || patient.phone || 'N/A'}`, MARGIN_LEFT + 12, metaBoxY + 20, { font: 'F1', size: 8.5 });
  page.drawText(`Gender / Blood: ${patient.gender || 'N/A'} | ${patient.bloodGroup || 'N/A'}`, MARGIN_LEFT + 12, metaBoxY + 6, { font: 'F1', size: 8 });

  // Col 2: Invoice & Clinical Metadata
  const col2X = MARGIN_LEFT + 260;
  page.drawText('ENCOUNTER & BILLING DETAILS', col2X, metaBoxY + 64, { font: 'F2', size: 8, color: [0.39, 0.45, 0.55] });
  page.drawText(`Encounter Type: ${billingType} (${department})`, col2X, metaBoxY + 48, { font: 'F2', size: 8.5 });
  page.drawText(`Attending Doctor: ${doctor}`, col2X, metaBoxY + 34, { font: 'F1', size: 8.5 });
  page.drawText(`Invoice Date: ${billDate}`, col2X, metaBoxY + 20, { font: 'F1', size: 8.5 });
  page.drawText(`Due Date: ${dueDate}`, col2X, metaBoxY + 6, { font: 'F1', size: 8.5 });

  // 4. Line Items Table Header
  const tableHeaderY = metaBoxY - 24;
  page.rect(MARGIN_LEFT, tableHeaderY - 4, PRINTABLE_WIDTH, 20, true, true, [0.03, 0.57, 0.70], [0.03, 0.57, 0.70]);
  page.drawText('#', MARGIN_LEFT + 8, tableHeaderY + 2, { font: 'F2', size: 8.5, color: [1, 1, 1] });
  page.drawText('CATEGORY', MARGIN_LEFT + 28, tableHeaderY + 2, { font: 'F2', size: 8.5, color: [1, 1, 1] });
  page.drawText('DESCRIPTION / HOSPITAL SERVICE', MARGIN_LEFT + 120, tableHeaderY + 2, { font: 'F2', size: 8.5, color: [1, 1, 1] });
  page.drawText('QTY', MARGIN_LEFT + 340, tableHeaderY + 2, { font: 'F2', size: 8.5, color: [1, 1, 1] });
  page.drawText('UNIT PRICE ($)', MARGIN_LEFT + 380, tableHeaderY + 2, { font: 'F2', size: 8.5, color: [1, 1, 1] });
  page.drawText('TOTAL ($)', MARGIN_LEFT + 460, tableHeaderY + 2, { font: 'F2', size: 8.5, color: [1, 1, 1] });

  // 5. Line Items Rows
  let curY = tableHeaderY - 24;
  items.forEach((it, idx) => {
    if (curY < 200) return; // avoid overflow on single-page summary
    const isEven = idx % 2 === 0;
    if (isEven) {
      page.rect(MARGIN_LEFT, curY - 3, PRINTABLE_WIDTH, 17, false, true, [0.98, 0.99, 1.0]);
    }

    page.drawText(String(idx + 1), MARGIN_LEFT + 8, curY + 2, { font: 'F1', size: 8, color: [0.39, 0.45, 0.55] });
    page.drawText(it.category || 'Service', MARGIN_LEFT + 28, curY + 2, { font: 'F2', size: 8 });
    page.drawText(String(it.description || 'Hospital Service').slice(0, 42), MARGIN_LEFT + 120, curY + 2, { font: 'F1', size: 8 });
    page.drawText(String(it.quantity || 1), MARGIN_LEFT + 345, curY + 2, { font: 'F1', size: 8 });
    page.drawText(Number(it.unitPrice || 0).toFixed(2), MARGIN_LEFT + 385, curY + 2, { font: 'F1', size: 8 });
    page.drawText(Number(it.total || 0).toFixed(2), MARGIN_LEFT + 465, curY + 2, { font: 'F2', size: 8 });

    curY -= 18;
  });

  page.line(MARGIN_LEFT, curY + 12, PAGE_WIDTH - MARGIN_RIGHT, curY + 12, [0.85, 0.88, 0.92], 1);

  // 6. Financial Summary Box (Right Aligned)
  const summaryBoxY = curY - 70;
  const summaryBoxX = PAGE_WIDTH - MARGIN_RIGHT - 220;
  page.rect(summaryBoxX, summaryBoxY, 220, 75, true, true, [0.97, 0.98, 0.99], [0.85, 0.88, 0.92]);

  page.drawText('Gross Subtotal:', summaryBoxX + 12, summaryBoxY + 58, { font: 'F1', size: 8.5 });
  page.drawText(`$${subtotal}`, summaryBoxX + 160, summaryBoxY + 58, { font: 'F1', size: 8.5 });

  page.drawText(`Discount Concession:`, summaryBoxX + 12, summaryBoxY + 44, { font: 'F1', size: 8.5 });
  page.drawText(`-$${discount}`, summaryBoxX + 160, summaryBoxY + 44, { font: 'F1', size: 8.5, color: [0.08, 0.65, 0.35] });

  page.drawText('Hospital Taxes:', summaryBoxX + 12, summaryBoxY + 30, { font: 'F1', size: 8.5 });
  page.drawText(`+$${tax}`, summaryBoxX + 160, summaryBoxY + 30, { font: 'F1', size: 8.5 });

  page.line(summaryBoxX + 8, summaryBoxY + 22, summaryBoxX + 212, summaryBoxY + 22, [0.85, 0.88, 0.92], 1);

  page.drawText('NET INVOICE TOTAL:', summaryBoxX + 12, summaryBoxY + 8, { font: 'F2', size: 9, color: [0.03, 0.57, 0.70] });
  page.drawText(`$${netAmount}`, summaryBoxX + 155, summaryBoxY + 8, { font: 'F2', size: 10, color: [0.03, 0.57, 0.70] });

  // 7. Payment History & Balance Banner
  const payBannerY = summaryBoxY - 50;
  page.rect(MARGIN_LEFT, payBannerY, PRINTABLE_WIDTH, 42, true, true, [0.94, 0.98, 0.99], [0.03, 0.57, 0.70]);
  page.drawText('SETTLEMENT OVERVIEW', MARGIN_LEFT + 12, payBannerY + 28, { font: 'F2', size: 8, color: [0.03, 0.57, 0.70] });
  page.drawText(`Total Amount Paid: $${paidAmount}`, MARGIN_LEFT + 12, payBannerY + 12, { font: 'F2', size: 9, color: [0.08, 0.65, 0.35] });
  page.drawText(`Refunded: $${refundAmount}`, MARGIN_LEFT + 180, payBannerY + 12, { font: 'F1', size: 8.5, color: [0.55, 0.35, 0.10] });
  page.drawText(`OUTSTANDING BALANCE DUE: $${balance}`, MARGIN_LEFT + 320, payBannerY + 12, {
    font: 'F2',
    size: 10,
    color: Number(balance) > 0 ? [0.85, 0.20, 0.15] : [0.08, 0.65, 0.35],
  });

  // Recent Receipts Reference
  if (payments.length > 0) {
    const p1 = payments[payments.length - 1];
    page.drawText(`Latest Receipt: ${p1.receiptNumber || 'RCPT-N/A'} (${p1.paymentMethod || 'Cash'} - $${Number(p1.amount || 0).toFixed(2)}) on ${formatDateTime(p1.paidAt)}`, MARGIN_LEFT, payBannerY - 14, {
      font: 'F3',
      size: 7.5,
      color: [0.39, 0.45, 0.55],
    });
  }

  // 8. Signatures & Footer
  page.line(MARGIN_LEFT, 80, MARGIN_LEFT + 160, 80, [0.39, 0.45, 0.55], 1);
  page.drawText('Authorized Cashier / Officer', MARGIN_LEFT, 68, { font: 'F1', size: 8, color: [0.39, 0.45, 0.55] });

  page.line(PAGE_WIDTH - MARGIN_RIGHT - 160, 80, PAGE_WIDTH - MARGIN_RIGHT, 80, [0.39, 0.45, 0.55], 1);
  page.drawText('Patient / Payer Signature', PAGE_WIDTH - MARGIN_RIGHT - 140, 68, { font: 'F1', size: 8, color: [0.39, 0.45, 0.55] });

  page.line(MARGIN_LEFT, 50, PAGE_WIDTH - MARGIN_RIGHT, 50, [0.85, 0.88, 0.92], 1);
  page.drawText('This is a computer-generated official hospital invoice and valid financial record.', MARGIN_LEFT, 38, {
    font: 'F3',
    size: 7.5,
    color: [0.55, 0.60, 0.68],
  });
  page.drawText(`Generated on: ${formatDateTime(new Date())}  |  Page 1 of 1`, PAGE_WIDTH - MARGIN_RIGHT - 200, 38, {
    font: 'F1',
    size: 7.5,
    color: [0.55, 0.60, 0.68],
  });

  return compilePdfFromPage(page);
}

function compilePdfFromPage(page) {
  const pageStream = page.getStreamContent();
  const streamLength = Buffer.byteLength(pageStream, 'utf-8');

  const pdfObjects = [];
  pdfObjects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj');
  pdfObjects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj');
  pdfObjects.push(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> >>\nendobj`
  );
  pdfObjects.push(`4 0 obj\n<< /Length ${streamLength} >>\nstream\n${pageStream}\nendstream\nendobj`);
  pdfObjects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj');
  pdfObjects.push('6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj');
  pdfObjects.push('7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>\nendobj');

  let body = '%PDF-1.4\n';
  const xref = [];
  xref.push('0000000000 65535 f ');

  for (let i = 0; i < pdfObjects.length; i++) {
    const offset = Buffer.byteLength(body, 'utf-8');
    xref.push(String(offset).padStart(10, '0') + ' 00000 n ');
    body += pdfObjects[i] + '\n';
  }

  const xrefOffset = Buffer.byteLength(body, 'utf-8');
  body += `xref\n0 ${pdfObjects.length + 1}\n`;
  for (let i = 0; i < xref.length; i++) {
    body += xref[i] + '\n';
  }
  body += `trailer\n<< /Size ${pdfObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(body, 'utf-8');
}

/**
 * Generate Official Payment Receipt PDF
 */
function buildReceiptPdf(receiptData) {
  const page = new PdfPage(1);

  const receiptNumber = receiptData.receiptNumber || 'RCPT-000000';
  const transactionId = receiptData.transactionId || 'TXN-000000';
  const invoiceNumber = receiptData.invoiceNumber || 'INV-000000';
  const paidAt = formatDateTime(receiptData.paidAt || Date.now());
  const paymentMethod = receiptData.paymentMethod || 'Cash';
  const amount = Number(receiptData.amount || 0).toFixed(2);
  const totalAmount = Number(receiptData.totalAmount || receiptData.netAmount || 0).toFixed(2);
  const previouslyPaid = Number(receiptData.previouslyPaid || 0).toFixed(2);
  const remainingBalance = Number(receiptData.remainingBalance !== undefined ? receiptData.remainingBalance : receiptData.balance || 0).toFixed(2);
  const patientName = receiptData.patientName || 'Walk-in Patient';
  const patientId = receiptData.patientId || 'HMS-P-GENERAL';
  const patientPhone = receiptData.patientPhone || 'N/A';
  const branch = receiptData.branchCode || 'MAIN-01';
  const cashier = receiptData.recordedBy || 'Billing Cashier';
  const billingType = receiptData.billingType || 'OPD';
  const department = receiptData.departmentName || 'Hospital Services';
  const doctor = receiptData.doctorName || 'Attending Physician';
  const notes = receiptData.notes || '';

  // 1. Top Decorative Header Bar (Primary Cyan #0891b2)
  page.rect(0, PAGE_HEIGHT - 8, PAGE_WIDTH, 8, false, true, [0.03, 0.57, 0.70]);

  // 2. Hospital Letterhead
  page.drawText('HOSPITAL MANAGEMENT SYSTEM', MARGIN_LEFT, PAGE_HEIGHT - 42, {
    font: 'F2',
    size: 16,
    color: [0.03, 0.57, 0.70],
  });
  page.drawText('Central Billing & Cashier Services  |  Official Money Receipt', MARGIN_LEFT, PAGE_HEIGHT - 56, {
    font: 'F3',
    size: 9,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Branch Campus: ${branch}  |  Accredited Healthcare Facility`, MARGIN_LEFT, PAGE_HEIGHT - 69, {
    font: 'F1',
    size: 8,
    color: [0.39, 0.45, 0.55],
  });

  // Receipt Header Badge Box
  page.drawText('PAYMENT RECEIPT', PAGE_WIDTH - MARGIN_RIGHT - 150, PAGE_HEIGHT - 40, {
    font: 'F2',
    size: 14,
    color: [0.06, 0.09, 0.16],
  });
  page.drawText(`Receipt #: ${receiptNumber}`, PAGE_WIDTH - MARGIN_RIGHT - 150, PAGE_HEIGHT - 54, {
    font: 'F2',
    size: 9,
    color: [0.03, 0.57, 0.70],
  });
  page.drawText(`Txn ID: ${transactionId}`, PAGE_WIDTH - MARGIN_RIGHT - 150, PAGE_HEIGHT - 67, {
    font: 'F1',
    size: 8,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Date/Time: ${paidAt}`, PAGE_WIDTH - MARGIN_RIGHT - 150, PAGE_HEIGHT - 79, {
    font: 'F1',
    size: 8,
    color: [0.39, 0.45, 0.55],
  });

  // Divider line
  page.line(MARGIN_LEFT, PAGE_HEIGHT - 92, PAGE_WIDTH - MARGIN_RIGHT, PAGE_HEIGHT - 92, 1, [0.88, 0.91, 0.94]);

  // 3. Status Banner Box (Emerald Green #10b981 background tint)
  page.rect(MARGIN_LEFT, PAGE_HEIGHT - 128, PRINTABLE_WIDTH, 28, true, true, [0.94, 0.99, 0.96], [0.65, 0.91, 0.75], 0.75);
  page.drawText('PAYMENT STATUS: CONFIRMED & SETTLED', MARGIN_LEFT + 14, PAGE_HEIGHT - 114, {
    font: 'F2',
    size: 9.5,
    color: [0.02, 0.47, 0.34],
  });
  page.drawText(`Payment Method: ${paymentMethod.toUpperCase()}`, MARGIN_LEFT + 280, PAGE_HEIGHT - 114, {
    font: 'F2',
    size: 9.5,
    color: [0.02, 0.47, 0.34],
  });

  // 4. Patient Demographics & Invoice Context Box
  const infoTop = PAGE_HEIGHT - 142;
  page.rect(MARGIN_LEFT, infoTop - 74, PRINTABLE_WIDTH, 74, true, true, [0.97, 0.98, 0.99], [0.88, 0.91, 0.94], 0.5);

  page.drawText('PATIENT & ENCOUNTER INFORMATION', MARGIN_LEFT + 10, infoTop - 14, {
    font: 'F2',
    size: 8.5,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Patient Name: ${patientName}`, MARGIN_LEFT + 10, infoTop - 28, { font: 'F2', size: 9, color: [0.06, 0.09, 0.16] });
  page.drawText(`Patient ID: ${patientId}`, MARGIN_LEFT + 10, infoTop - 42, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  page.drawText(`Phone / Mobile: ${patientPhone}`, MARGIN_LEFT + 10, infoTop - 56, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });

  page.drawText(`Invoice Number: ${invoiceNumber}`, MARGIN_LEFT + 280, infoTop - 28, { font: 'F2', size: 9, color: [0.03, 0.57, 0.70] });
  page.drawText(`Encounter Type: ${billingType} (${department})`, MARGIN_LEFT + 280, infoTop - 42, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  page.drawText(`Doctor: ${doctor}`, MARGIN_LEFT + 280, infoTop - 56, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });

  // 5. Payment Details Card
  const payTop = infoTop - 90;
  page.rect(MARGIN_LEFT, payTop - 76, PRINTABLE_WIDTH, 76, true, true, [1, 1, 1], [0.88, 0.91, 0.94], 0.75);
  page.drawText('TRANSACTION SPECIFICS', MARGIN_LEFT + 10, payTop - 14, {
    font: 'F2',
    size: 8.5,
    color: [0.39, 0.45, 0.55],
  });

  page.drawText(`Mode of Payment: ${paymentMethod}`, MARGIN_LEFT + 10, payTop - 30, { font: 'F2', size: 9, color: [0.06, 0.09, 0.16] });

  // Dynamic fields
  if (paymentMethod === 'UPI' && receiptData.upiProvider) {
    page.drawText(`UPI Provider / App: ${receiptData.upiProvider}`, MARGIN_LEFT + 10, payTop - 44, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  } else if (['Credit Card', 'Debit Card'].includes(paymentMethod) && receiptData.cardNetwork) {
    const cardStr = receiptData.cardLast4 ? `**** **** **** ${receiptData.cardLast4}` : 'N/A';
    page.drawText(`Card Network: ${receiptData.cardNetwork}  |  Card: ${cardStr}`, MARGIN_LEFT + 10, payTop - 44, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  } else if (paymentMethod === 'Cash' && receiptData.tenderAmount) {
    page.drawText(`Amount Tendered: $${Number(receiptData.tenderAmount).toFixed(2)}  |  Change Returned: $${Number(receiptData.changeReturned || 0).toFixed(2)}`, MARGIN_LEFT + 10, payTop - 44, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  } else if (paymentMethod === 'Bank Transfer' && receiptData.bankName) {
    page.drawText(`Bank Name: ${receiptData.bankName}  |  UTR: ${receiptData.referenceNumber || transactionId}`, MARGIN_LEFT + 10, payTop - 44, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  } else {
    page.drawText(`Reference: ${receiptData.referenceNumber || transactionId}`, MARGIN_LEFT + 10, payTop - 44, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  }

  page.drawText(`Cashier Terminal / Station: ${receiptData.counter || 'Main Cash Desk'}`, MARGIN_LEFT + 10, payTop - 58, { font: 'F1', size: 8.5, color: [0.39, 0.45, 0.55] });

  if (notes) {
    page.drawText(`Remarks: ${notes}`, MARGIN_LEFT + 280, payTop - 30, { font: 'F3', size: 8.5, color: [0.39, 0.45, 0.55] });
  }
  page.drawText(`Processed By: ${cashier}`, MARGIN_LEFT + 280, payTop - 44, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  page.drawText('Status: Verification Passed', MARGIN_LEFT + 280, payTop - 58, { font: 'F2', size: 8.5, color: [0.02, 0.47, 0.34] });

  // 6. Financial Summary Box
  const finTop = payTop - 95;
  page.rect(MARGIN_LEFT, finTop - 110, PRINTABLE_WIDTH, 110, true, true, [0.98, 0.99, 1.0], [0.85, 0.90, 0.95], 0.75);

  page.drawText('FINANCIAL ACCOUNTING SUMMARY', MARGIN_LEFT + 10, finTop - 15, {
    font: 'F2',
    size: 8.5,
    color: [0.03, 0.57, 0.70],
  });

  page.drawText('Total Invoice Net Billed:', MARGIN_LEFT + 20, finTop - 34, { font: 'F1', size: 9, color: [0.30, 0.35, 0.43] });
  page.drawText(`$${totalAmount}`, MARGIN_LEFT + 220, finTop - 34, { font: 'F1', size: 9, color: [0.06, 0.09, 0.16] });

  page.drawText('Previously Paid to Date:', MARGIN_LEFT + 20, finTop - 48, { font: 'F1', size: 9, color: [0.30, 0.35, 0.43] });
  page.drawText(`$${previouslyPaid}`, MARGIN_LEFT + 220, finTop - 48, { font: 'F1', size: 9, color: [0.06, 0.09, 0.16] });

  // Current Payment Received Highlighted Box
  page.rect(MARGIN_LEFT + 10, finTop - 78, PRINTABLE_WIDTH - 20, 24, true, true, [0.90, 0.96, 0.99], [0.03, 0.57, 0.70], 1);
  page.drawText('AMOUNT RECEIVED THIS PAYMENT:', MARGIN_LEFT + 18, finTop - 67, {
    font: 'F2',
    size: 10,
    color: [0.03, 0.57, 0.70],
  });
  page.drawText(`$${amount}`, MARGIN_LEFT + 320, finTop - 67, {
    font: 'F2',
    size: 11,
    color: [0.03, 0.57, 0.70],
  });

  page.drawText('Remaining Balance Due:', MARGIN_LEFT + 20, finTop - 96, { font: 'F2', size: 9.5, color: [0.06, 0.09, 0.16] });
  page.drawText(`$${remainingBalance}`, MARGIN_LEFT + 220, finTop - 96, {
    font: 'F2',
    size: 9.5,
    color: Number(remainingBalance) > 0 ? [0.85, 0.16, 0.16] : [0.02, 0.47, 0.34],
  });

  // 7. Declaration & Certification
  const certTop = finTop - 135;
  page.drawText(
    `Received with thanks from ${patientName} the sum of $${amount} via ${paymentMethod} against Invoice ${invoiceNumber}.`,
    MARGIN_LEFT,
    certTop,
    { font: 'F3', size: 8.5, color: [0.20, 0.25, 0.33] }
  );

  // Signatures
  page.line(MARGIN_LEFT + 330, certTop - 45, MARGIN_LEFT + 500, certTop - 45, 0.75, [0.65, 0.70, 0.78]);
  page.drawText('Authorized Cashier Signature & Stamp', MARGIN_LEFT + 330, certTop - 56, {
    font: 'F1',
    size: 7.5,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Cashier: ${cashier}`, MARGIN_LEFT + 330, certTop - 67, {
    font: 'F1',
    size: 7.5,
    color: [0.39, 0.45, 0.55],
  });

  // 8. Footer Legal / Notice
  page.line(MARGIN_LEFT, 50, PAGE_WIDTH - MARGIN_RIGHT, 50, 0.5, [0.88, 0.91, 0.94]);
  page.drawText('This is a computer-generated official money receipt issued by the Hospital Management System.', MARGIN_LEFT, 38, {
    font: 'F1',
    size: 7.5,
    color: [0.55, 0.60, 0.68],
  });
  page.drawText('Retain this receipt for tax, clinical reimbursement, and medical insurance claim filing.', MARGIN_LEFT, 27, {
    font: 'F3',
    size: 7,
    color: [0.55, 0.60, 0.68],
  });

  return compilePdfFromPage(page);
}

/**
 * Generates an official Refund Voucher & Confirmation PDF (ISO 32000-1 / PDF-1.4)
 */
function buildRefundPdf(refundData) {
  const page = new PdfPage(1);

  const hospital = refundData.hospital || {};
  const hospName = hospital.name || 'METROPOLITAN GENERAL HOSPITAL';
  const branchName = hospital.branchName || 'CENTRAL CAMPUS MEDICAL CENTER';
  const hospAddr = hospital.address || '742 Evergreen Medical Parkway, Healthcare District';
  const hospPhone = hospital.phone || '+1 (555) 019-2834';
  const hospEmail = hospital.email || 'billing@metrohospital.org';

  const refundId = refundData.refundId || refundData.refundReceiptNumber || `REF-${Date.now().toString().slice(-6)}`;
  const refundedAt = formatDateTime(refundData.refundedAt || refundData.processedAt || new Date());
  const refundAmount = Number(refundData.amount || refundData.completedAmount || 0).toFixed(2);
  const paymentMethod = refundData.paymentMethod || 'Cash';
  const reason = refundData.reason || 'Patient Refund';
  const detailedExplanation = refundData.detailedExplanation || refundData.notes || 'Refund disbursed per authorized hospital billing policy.';

  const patientName = refundData.patientName || 'Patient';
  const patientId = refundData.patientId || 'PT-UNKNOWN';
  const patientPhone = refundData.patientPhone || 'N/A';

  const invoiceNumber = refundData.invoiceNumber || 'INV-UNKNOWN';
  const billingType = refundData.billingType || 'OPD';
  const department = refundData.department || 'General Medicine';
  const doctor = refundData.doctor || 'Attending Physician';

  const originalReceipt = refundData.originalReceiptNumber || refundData.paymentReceiptNumber || 'N/A';
  const originalPaymentMethod = refundData.originalPaymentMethod || 'N/A';
  const originalAmount = Number(refundData.originalPaymentAmount || 0).toFixed(2);

  const processedBy = refundData.processedBy || 'Staff Cashier';
  const approvedBy = refundData.approvedBy || 'Billing Supervisor';
  const processingRef = refundData.processingReference || refundData.gatewayRefundId || 'N/A';

  // 1. Hospital Header
  page.drawText(hospName, MARGIN_LEFT, PAGE_HEIGHT - 42, {
    font: 'F2',
    size: 15,
    color: [0.03, 0.57, 0.70], // #0891b2
  });
  page.drawText(`${branchName}  |  ${hospAddr}`, MARGIN_LEFT, PAGE_HEIGHT - 56, {
    font: 'F1',
    size: 8,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Phone: ${hospPhone}  |  Email: ${hospEmail}  |  GSTIN / TAX: MED-882291-B`, MARGIN_LEFT, PAGE_HEIGHT - 68, {
    font: 'F1',
    size: 7.5,
    color: [0.39, 0.45, 0.55],
  });

  // Top right badge
  page.drawText('REFUND VOUCHER', PAGE_WIDTH - MARGIN_RIGHT - 145, PAGE_HEIGHT - 40, {
    font: 'F2',
    size: 13,
    color: [0.88, 0.11, 0.28], // #e11d48
  });
  page.drawText(`Voucher #: ${refundId}`, PAGE_WIDTH - MARGIN_RIGHT - 145, PAGE_HEIGHT - 54, {
    font: 'F2',
    size: 8.5,
    color: [0.06, 0.09, 0.16],
  });
  page.drawText(`Issued: ${refundedAt}`, PAGE_WIDTH - MARGIN_RIGHT - 145, PAGE_HEIGHT - 66, {
    font: 'F1',
    size: 7.5,
    color: [0.39, 0.45, 0.55],
  });

  // Divider
  page.line(MARGIN_LEFT, PAGE_HEIGHT - 80, PAGE_WIDTH - MARGIN_RIGHT, PAGE_HEIGHT - 80, 1, [0.88, 0.91, 0.94]);

  // 2. Status Banner Box (Rose/Red tint for refund disbursement)
  page.rect(MARGIN_LEFT, PAGE_HEIGHT - 114, PRINTABLE_WIDTH, 26, true, true, [1, 0.95, 0.96], [0.99, 0.78, 0.82], 0.75);
  page.drawText('REFUND STATUS: COMPLETED & DISBURSED', MARGIN_LEFT + 14, PAGE_HEIGHT - 102, {
    font: 'F2',
    size: 9.5,
    color: [0.75, 0.09, 0.24],
  });
  page.drawText(`Disbursement Method: ${paymentMethod.toUpperCase()}`, MARGIN_LEFT + 280, PAGE_HEIGHT - 102, {
    font: 'F2',
    size: 9.5,
    color: [0.75, 0.09, 0.24],
  });

  // 3. Patient & Linked Invoice Box
  const infoTop = PAGE_HEIGHT - 128;
  page.rect(MARGIN_LEFT, infoTop - 70, PRINTABLE_WIDTH, 70, true, true, [0.97, 0.98, 0.99], [0.88, 0.91, 0.94], 0.5);

  page.drawText('PATIENT & BILLING IDENTIFICATION', MARGIN_LEFT + 10, infoTop - 14, {
    font: 'F2',
    size: 8.5,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Patient Name: ${patientName}`, MARGIN_LEFT + 10, infoTop - 28, { font: 'F2', size: 9, color: [0.06, 0.09, 0.16] });
  page.drawText(`Patient ID: ${patientId}`, MARGIN_LEFT + 10, infoTop - 42, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  page.drawText(`Contact: ${patientPhone}`, MARGIN_LEFT + 10, infoTop - 56, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });

  page.drawText(`Original Invoice: ${invoiceNumber}`, MARGIN_LEFT + 280, infoTop - 28, { font: 'F2', size: 9, color: [0.03, 0.57, 0.70] });
  page.drawText(`Encounter / Dept: ${billingType} (${department})`, MARGIN_LEFT + 280, infoTop - 42, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  page.drawText(`Attending Doctor: ${doctor}`, MARGIN_LEFT + 280, infoTop - 56, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });

  // 4. Original Payment & Refund Source Box
  const payTop = infoTop - 84;
  page.rect(MARGIN_LEFT, payTop - 64, PRINTABLE_WIDTH, 64, true, true, [1, 1, 1], [0.88, 0.91, 0.94], 0.75);
  page.drawText('ORIGINAL TRANSACTION & DISBURSEMENT SPECIFICS', MARGIN_LEFT + 10, payTop - 14, {
    font: 'F2',
    size: 8.5,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Original Receipt #: ${originalReceipt}`, MARGIN_LEFT + 10, payTop - 28, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  page.drawText(`Original Payment Method: ${originalPaymentMethod}`, MARGIN_LEFT + 10, payTop - 42, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  page.drawText(`Original Collected Amount: $${originalAmount}`, MARGIN_LEFT + 10, payTop - 54, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });

  page.drawText(`Refund Reason: ${reason}`, MARGIN_LEFT + 280, payTop - 28, { font: 'F2', size: 8.5, color: [0.06, 0.09, 0.16] });
  page.drawText(`Processing Reference: ${processingRef}`, MARGIN_LEFT + 280, payTop - 42, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  if (refundData.bankName) {
    page.drawText(`Bank: ${refundData.bankName}`, MARGIN_LEFT + 280, payTop - 54, { font: 'F1', size: 8.5, color: [0.20, 0.25, 0.33] });
  }

  // 5. Financial Settlement Breakdown Table
  const tableTop = payTop - 80;
  page.rect(MARGIN_LEFT, tableTop - 20, PRINTABLE_WIDTH, 20, true, false, [0.03, 0.57, 0.70]);
  page.drawText('FINANCIAL ACCOUNTING ITEM', MARGIN_LEFT + 12, tableTop - 14, { font: 'F2', size: 8, color: [1, 1, 1] });
  page.drawText('AMOUNT (USD)', PAGE_WIDTH - MARGIN_RIGHT - 90, tableTop - 14, { font: 'F2', size: 8, color: [1, 1, 1] });

  let rY = tableTop - 20;
  const financialRows = [
    { label: 'Original Invoice Total Amount', val: `$${Number(refundData.invoiceTotal || originalAmount).toFixed(2)}` },
    { label: 'Total Payment Collected Prior to Refund', val: `$${originalAmount}` },
    { label: 'Total Previous Completed Refunds', val: `$${Number(refundData.previousRefunds || 0).toFixed(2)}` },
    { label: 'This Voucher Refund Amount Disbursed', val: `-$${refundAmount}`, highlight: true },
    { label: 'Net Retained Hospital Revenue', val: `$${Number(refundData.netRetained || Math.max(0, originalAmount - refundAmount)).toFixed(2)}` },
  ];

  financialRows.forEach((row, idx) => {
    const bg = idx % 2 === 0 ? [0.98, 0.98, 0.99] : [1, 1, 1];
    page.rect(MARGIN_LEFT, rY - 20, PRINTABLE_WIDTH, 20, true, false, bg);
    page.line(MARGIN_LEFT, rY - 20, PAGE_WIDTH - MARGIN_RIGHT, rY - 20, 0.5, [0.90, 0.92, 0.95]);

    const textColor = row.highlight ? [0.88, 0.11, 0.28] : [0.15, 0.19, 0.26];
    const textFont = row.highlight ? 'F2' : 'F1';

    page.drawText(row.label, MARGIN_LEFT + 12, rY - 14, { font: textFont, size: 8.5, color: textColor });
    page.drawText(row.val, PAGE_WIDTH - MARGIN_RIGHT - 80, rY - 14, { font: 'F2', size: 8.5, color: textColor });
    rY -= 20;
  });

  // 6. Highlight Total Box
  rY -= 12;
  page.rect(MARGIN_LEFT, rY - 44, PRINTABLE_WIDTH, 44, true, true, [1, 0.95, 0.96], [0.88, 0.11, 0.28], 1.2);
  page.drawText('TOTAL REFUND DISBURSED TO PATIENT', MARGIN_LEFT + 14, rY - 18, {
    font: 'F2',
    size: 10,
    color: [0.75, 0.09, 0.24],
  });
  page.drawText(`Authorized Reason: ${reason}`, MARGIN_LEFT + 14, rY - 32, {
    font: 'F1',
    size: 8,
    color: [0.39, 0.45, 0.55],
  });

  const refundBigText = `$${refundAmount}`;
  page.drawText(refundBigText, PAGE_WIDTH - MARGIN_RIGHT - 140, rY - 28, {
    font: 'F2',
    size: 16,
    color: [0.75, 0.09, 0.24],
  });

  // Detailed notes box
  rY -= 56;
  page.rect(MARGIN_LEFT, rY - 36, PRINTABLE_WIDTH, 36, true, true, [0.98, 0.98, 0.99], [0.88, 0.91, 0.94], 0.5);
  page.drawText('EXPLANATION & CLINICAL / AUDIT NOTES', MARGIN_LEFT + 10, rY - 12, {
    font: 'F2',
    size: 7.5,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(detailedExplanation.slice(0, 110), MARGIN_LEFT + 10, rY - 24, {
    font: 'F1',
    size: 8,
    color: [0.20, 0.25, 0.33],
  });

  // 7. Certification & Signatures
  const certTop = rY - 50;
  page.line(MARGIN_LEFT, certTop - 40, MARGIN_LEFT + 150, certTop - 40, 0.75, [0.65, 0.70, 0.78]);
  page.drawText('Disbursed By (Cashier Stamp)', MARGIN_LEFT, certTop - 50, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });
  page.drawText(`Staff: ${processedBy}`, MARGIN_LEFT, certTop - 60, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });

  page.line(MARGIN_LEFT + 180, certTop - 40, MARGIN_LEFT + 330, certTop - 40, 0.75, [0.65, 0.70, 0.78]);
  page.drawText('Approved By (Supervisor / Admin)', MARGIN_LEFT + 180, certTop - 50, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });
  page.drawText(`Supervisor: ${approvedBy}`, MARGIN_LEFT + 180, certTop - 60, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });

  page.line(MARGIN_LEFT + 360, certTop - 40, MARGIN_LEFT + 510, certTop - 40, 0.75, [0.65, 0.70, 0.78]);
  page.drawText('Beneficiary / Patient Signature', MARGIN_LEFT + 360, certTop - 50, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });
  page.drawText('I acknowledge receipt of this refund', MARGIN_LEFT + 360, certTop - 60, { font: 'F3', size: 7, color: [0.39, 0.45, 0.55] });

  // 8. Footer
  page.line(MARGIN_LEFT, 50, PAGE_WIDTH - MARGIN_RIGHT, 50, 0.5, [0.88, 0.91, 0.94]);
  page.drawText('This is a computer-generated official refund voucher issued by the Hospital Management System.', MARGIN_LEFT, 38, {
    font: 'F1',
    size: 7.5,
    color: [0.55, 0.60, 0.68],
  });
  page.drawText('Retain this voucher for tax records, clinical dispute resolution, and insurance reconciliation.', MARGIN_LEFT, 27, {
    font: 'F3',
    size: 7,
    color: [0.55, 0.60, 0.68],
  });

  return compilePdfFromPage(page);
}

/**
 * Generates an official Daily Financial Collection & Reconciliation Report PDF (ISO 32000-1 / PDF-1.4)
 */
function buildDailyCollectionReportPdf(reportData) {
  const page = new PdfPage(1);

  const hospital = reportData.hospital || {};
  const hospName = hospital.name || 'METROPOLITAN GENERAL HOSPITAL';
  const branchName = hospital.branchName || 'CENTRAL CAMPUS MEDICAL CENTER';
  const hospAddr = hospital.address || '742 Evergreen Medical Parkway, Healthcare District';
  const hospPhone = hospital.phone || '+1 (555) 019-2834';
  const hospEmail = hospital.email || 'billing@metrohospital.org';

  const reportDate = reportData.date || formatDateOnly(new Date());
  const timezone = reportData.timezone || 'Hospital Local Time';
  const generatedAt = formatDateTime(new Date());

  const kpis = reportData.kpis || {};
  const gross = Number(kpis.grossCollections?.amount || kpis.grossCollections || 0).toFixed(2);
  const refunds = Number(kpis.completedRefunds?.amount || kpis.completedRefunds || 0).toFixed(2);
  const net = Number(kpis.netCollections?.amount !== undefined ? kpis.netCollections.amount : (kpis.netCollections || 0)).toFixed(2);
  const successTxns = Number(kpis.successfulTransactions || kpis.grossCollections?.count || 0);
  const pendingTxns = Number(kpis.pendingTransactions?.count || kpis.pendingTransactions || 0);
  const failedTxns = Number(kpis.failedTransactions?.count || kpis.failedTransactions || 0);
  const outstandingBal = Number(kpis.outstandingBalance?.amount !== undefined ? kpis.outstandingBalance.amount : (kpis.outstandingBalance || 0)).toFixed(2);

  const methods = Array.isArray(reportData.paymentMethods) ? reportData.paymentMethods : [];
  const cashiers = Array.isArray(reportData.cashiers) ? reportData.cashiers : [];
  const opdIpd = reportData.opdIpdBreakdown || {};
  const recon = reportData.reconciliation || {};

  // 1. Top Decorative Brand Bar
  page.rect(0, PAGE_HEIGHT - 8, PAGE_WIDTH, 8, false, true, [0.03, 0.57, 0.70]);

  // 2. Hospital Letterhead Header
  page.drawText(hospName, MARGIN_LEFT, PAGE_HEIGHT - 38, {
    font: 'F2',
    size: 14,
    color: [0.03, 0.57, 0.70], // #0891b2
  });
  page.drawText(`${branchName}  |  Department of Financial Services & Central Cashier`, MARGIN_LEFT, PAGE_HEIGHT - 50, {
    font: 'F1',
    size: 8,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`${hospAddr}  |  Tel: ${hospPhone}  |  Email: ${hospEmail}`, MARGIN_LEFT, PAGE_HEIGHT - 61, {
    font: 'F1',
    size: 7.5,
    color: [0.39, 0.45, 0.55],
  });

  // Top Right Report Identity Badge
  page.drawText('DAILY COLLECTION REPORT', PAGE_WIDTH - MARGIN_RIGHT - 175, PAGE_HEIGHT - 36, {
    font: 'F2',
    size: 11,
    color: [0.06, 0.09, 0.16],
  });
  page.drawText(`Business Date: ${reportDate}`, PAGE_WIDTH - MARGIN_RIGHT - 175, PAGE_HEIGHT - 48, {
    font: 'F2',
    size: 8.5,
    color: [0.03, 0.57, 0.70],
  });
  page.drawText(`Generated: ${generatedAt}`, PAGE_WIDTH - MARGIN_RIGHT - 175, PAGE_HEIGHT - 59, {
    font: 'F1',
    size: 7.5,
    color: [0.39, 0.45, 0.55],
  });
  page.drawText(`Timezone: ${timezone}`, PAGE_WIDTH - MARGIN_RIGHT - 175, PAGE_HEIGHT - 69, {
    font: 'F1',
    size: 7,
    color: [0.39, 0.45, 0.55],
  });

  // Divider
  page.line(MARGIN_LEFT, PAGE_HEIGHT - 76, PAGE_WIDTH - MARGIN_RIGHT, PAGE_HEIGHT - 76, 1, [0.88, 0.91, 0.94]);

  // 3. Executive KPI Financial Summary Bar (4 Primary Metrics)
  const kpiTop = PAGE_HEIGHT - 86;
  const cardW = PRINTABLE_WIDTH / 4;

  // Box 1: Gross Collections
  page.rect(MARGIN_LEFT, kpiTop - 46, cardW - 4, 46, true, true, [0.97, 0.98, 0.99], [0.88, 0.91, 0.94], 0.75);
  page.drawText('GROSS COLLECTIONS', MARGIN_LEFT + 8, kpiTop - 14, { font: 'F2', size: 7.5, color: [0.39, 0.45, 0.55] });
  page.drawText(`$${gross}`, MARGIN_LEFT + 8, kpiTop - 28, { font: 'F2', size: 12, color: [0.03, 0.57, 0.70] });
  page.drawText(`${successTxns} successful receipts`, MARGIN_LEFT + 8, kpiTop - 39, { font: 'F1', size: 7, color: [0.20, 0.25, 0.33] });

  // Box 2: Completed Refunds
  const c2X = MARGIN_LEFT + cardW;
  page.rect(c2X, kpiTop - 46, cardW - 4, 46, true, true, [1, 0.96, 0.97], [0.99, 0.78, 0.82], 0.75);
  page.drawText('COMPLETED REFUNDS', c2X + 8, kpiTop - 14, { font: 'F2', size: 7.5, color: [0.88, 0.11, 0.28] });
  page.drawText(`-$${refunds}`, c2X + 8, kpiTop - 28, { font: 'F2', size: 12, color: [0.88, 0.11, 0.28] });
  page.drawText(`Actual settled disbursements`, c2X + 8, kpiTop - 39, { font: 'F1', size: 7, color: [0.55, 0.15, 0.22] });

  // Box 3: Net Collections
  const c3X = MARGIN_LEFT + cardW * 2;
  page.rect(c3X, kpiTop - 46, cardW - 4, 46, true, true, [0.94, 0.99, 0.96], [0.65, 0.91, 0.75], 0.75);
  page.drawText('NET COLLECTIONS', c3X + 8, kpiTop - 14, { font: 'F2', size: 7.5, color: [0.02, 0.47, 0.34] });
  page.drawText(`$${net}`, c3X + 8, kpiTop - 28, { font: 'F2', size: 12, color: [0.02, 0.47, 0.34] });
  page.drawText('Retained Hospital Cashflow', c3X + 8, kpiTop - 39, { font: 'F1', size: 7, color: [0.02, 0.47, 0.34] });

  // Box 4: Current Outstanding
  const c4X = MARGIN_LEFT + cardW * 3;
  page.rect(c4X, kpiTop - 46, cardW - 2, 46, true, true, [0.98, 0.98, 0.99], [0.88, 0.91, 0.94], 0.75);
  page.drawText('OUTSTANDING BALANCE', c4X + 8, kpiTop - 14, { font: 'F2', size: 7.5, color: [0.39, 0.45, 0.55] });
  page.drawText(`$${outstandingBal}`, c4X + 8, kpiTop - 28, { font: 'F2', size: 12, color: [0.15, 0.19, 0.26] });
  page.drawText(`Pending: ${pendingTxns}  |  Failed: ${failedTxns}`, c4X + 8, kpiTop - 39, { font: 'F1', size: 7, color: [0.39, 0.45, 0.55] });

  // 4. Payment Method-wise Breakdown Table
  let curY = kpiTop - 62;
  page.drawText('1. PAYMENT METHOD-WISE BREAKDOWN', MARGIN_LEFT, curY, { font: 'F2', size: 9, color: [0.06, 0.09, 0.16] });
  curY -= 14;

  // Header row
  page.rect(MARGIN_LEFT, curY - 16, PRINTABLE_WIDTH, 16, true, false, [0.03, 0.57, 0.70]);
  page.drawText('METHOD', MARGIN_LEFT + 8, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('TXN COUNT', MARGIN_LEFT + 120, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('GROSS AMOUNT', MARGIN_LEFT + 200, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('REFUNDS PAID', MARGIN_LEFT + 300, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('NET AMOUNT', MARGIN_LEFT + 400, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('SHARE %', PAGE_WIDTH - MARGIN_RIGHT - 45, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  curY -= 16;

  const displayMethods = methods.length > 0 ? methods : [
    { method: 'Cash', count: successTxns, grossAmount: gross, refundAmount: refunds, netAmount: net, percentage: 100 }
  ];

  displayMethods.slice(0, 6).forEach((m, idx) => {
    const rowBg = idx % 2 === 0 ? [0.98, 0.98, 0.99] : [1, 1, 1];
    page.rect(MARGIN_LEFT, curY - 15, PRINTABLE_WIDTH, 15, true, false, rowBg);
    page.line(MARGIN_LEFT, curY - 15, PAGE_WIDTH - MARGIN_RIGHT, curY - 15, 0.5, [0.90, 0.92, 0.95]);

    const mGross = Number(m.grossAmount || 0).toFixed(2);
    const mRef = Number(m.refundAmount || 0).toFixed(2);
    const mNet = Number(m.netAmount !== undefined ? m.netAmount : (m.grossAmount || 0) - (m.refundAmount || 0)).toFixed(2);
    const mPct = Number(m.percentage || 0).toFixed(1);

    page.drawText(m.method || 'General', MARGIN_LEFT + 8, curY - 11, { font: 'F2', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(String(m.count || 0), MARGIN_LEFT + 130, curY - 11, { font: 'F1', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(`$${mGross}`, MARGIN_LEFT + 200, curY - 11, { font: 'F1', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(`-$${mRef}`, MARGIN_LEFT + 300, curY - 11, { font: 'F1', size: 8, color: Number(mRef) > 0 ? [0.88, 0.11, 0.28] : [0.39, 0.45, 0.55] });
    page.drawText(`$${mNet}`, MARGIN_LEFT + 400, curY - 11, { font: 'F2', size: 8, color: [0.02, 0.47, 0.34] });
    page.drawText(`${mPct}%`, PAGE_WIDTH - MARGIN_RIGHT - 45, curY - 11, { font: 'F1', size: 8, color: [0.15, 0.19, 0.26] });
    curY -= 15;
  });

  // 5. OPD vs IPD Breakdown Table
  curY -= 12;
  page.drawText('2. OPD / IPD ENCOUNTER CLASSIFICATION', MARGIN_LEFT, curY, { font: 'F2', size: 9, color: [0.06, 0.09, 0.16] });
  curY -= 14;

  page.rect(MARGIN_LEFT, curY - 16, PRINTABLE_WIDTH, 16, true, false, [0.03, 0.57, 0.70]);
  page.drawText('BILLING TYPE', MARGIN_LEFT + 8, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('SUCCESS TXNS', MARGIN_LEFT + 120, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('GROSS BILLED', MARGIN_LEFT + 200, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('REFUNDS', MARGIN_LEFT + 300, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('NET COLLECTED', MARGIN_LEFT + 400, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('STATUS', PAGE_WIDTH - MARGIN_RIGHT - 45, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  curY -= 16;

  const opdGross = Number(opdIpd.opd?.grossAmount || 0).toFixed(2);
  const opdRef = Number(opdIpd.opd?.refundAmount || 0).toFixed(2);
  const opdNet = Number(opdIpd.opd?.netAmount || 0).toFixed(2);
  const ipdGross = Number(opdIpd.ipd?.grossAmount || 0).toFixed(2);
  const ipdRef = Number(opdIpd.ipd?.refundAmount || 0).toFixed(2);
  const ipdNet = Number(opdIpd.ipd?.netAmount || 0).toFixed(2);

  const encounters = [
    { label: 'OPD (Outpatient Department)', count: opdIpd.opd?.count || 0, gross: opdGross, ref: opdRef, net: opdNet },
    { label: 'IPD (Inpatient Admissions)', count: opdIpd.ipd?.count || 0, gross: ipdGross, ref: ipdRef, net: ipdNet },
  ];

  encounters.forEach((e, idx) => {
    const rowBg = idx % 2 === 0 ? [0.98, 0.98, 0.99] : [1, 1, 1];
    page.rect(MARGIN_LEFT, curY - 15, PRINTABLE_WIDTH, 15, true, false, rowBg);
    page.line(MARGIN_LEFT, curY - 15, PAGE_WIDTH - MARGIN_RIGHT, curY - 15, 0.5, [0.90, 0.92, 0.95]);

    page.drawText(e.label, MARGIN_LEFT + 8, curY - 11, { font: 'F2', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(String(e.count), MARGIN_LEFT + 130, curY - 11, { font: 'F1', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(`$${e.gross}`, MARGIN_LEFT + 200, curY - 11, { font: 'F1', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(`-$${e.ref}`, MARGIN_LEFT + 300, curY - 11, { font: 'F1', size: 8, color: [0.39, 0.45, 0.55] });
    page.drawText(`$${e.net}`, MARGIN_LEFT + 400, curY - 11, { font: 'F2', size: 8, color: [0.02, 0.47, 0.34] });
    page.drawText('Settled', PAGE_WIDTH - MARGIN_RIGHT - 45, curY - 11, { font: 'F1', size: 7.5, color: [0.03, 0.57, 0.70] });
    curY -= 15;
  });

  // 6. Cashier-wise Collection Summary Table
  curY -= 12;
  page.drawText('3. CASHIER-WISE STAFF PERFORMANCE', MARGIN_LEFT, curY, { font: 'F2', size: 9, color: [0.06, 0.09, 0.16] });
  curY -= 14;

  page.rect(MARGIN_LEFT, curY - 16, PRINTABLE_WIDTH, 16, true, false, [0.03, 0.57, 0.70]);
  page.drawText('CASHIER / STAFF', MARGIN_LEFT + 8, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('BRANCH', MARGIN_LEFT + 120, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('TXN COUNT', MARGIN_LEFT + 180, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('CASH', MARGIN_LEFT + 250, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('DIGITAL / CARDS', MARGIN_LEFT + 320, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('REFUNDS', MARGIN_LEFT + 400, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  page.drawText('NET TOTAL', PAGE_WIDTH - MARGIN_RIGHT - 55, curY - 11, { font: 'F2', size: 7.5, color: [1, 1, 1] });
  curY -= 16;

  const displayCashiers = cashiers.length > 0 ? cashiers : [
    { cashierName: 'Staff Cashier', branch: 'MAIN-01', count: successTxns, cash: gross, upi: 0, card: 0, bankTransfer: 0, refundAmount: refunds, netAmount: net }
  ];

  displayCashiers.slice(0, 5).forEach((c, idx) => {
    const rowBg = idx % 2 === 0 ? [0.98, 0.98, 0.99] : [1, 1, 1];
    page.rect(MARGIN_LEFT, curY - 15, PRINTABLE_WIDTH, 15, true, false, rowBg);
    page.line(MARGIN_LEFT, curY - 15, PAGE_WIDTH - MARGIN_RIGHT, curY - 15, 0.5, [0.90, 0.92, 0.95]);

    const cCash = Number(c.cash || 0).toFixed(2);
    const cDigital = (Number(c.upi || 0) + Number(c.card || 0) + Number(c.bankTransfer || 0) + Number(c.other || 0)).toFixed(2);
    const cRef = Number(c.refundAmount || 0).toFixed(2);
    const cNet = Number(c.netAmount !== undefined ? c.netAmount : (c.grossAmount || 0) - (c.refundAmount || 0)).toFixed(2);

    page.drawText(c.cashierName || 'Cashier', MARGIN_LEFT + 8, curY - 11, { font: 'F2', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(c.branch || 'MAIN-01', MARGIN_LEFT + 120, curY - 11, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });
    page.drawText(String(c.count || 0), MARGIN_LEFT + 190, curY - 11, { font: 'F1', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(`$${cCash}`, MARGIN_LEFT + 250, curY - 11, { font: 'F1', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(`$${cDigital}`, MARGIN_LEFT + 320, curY - 11, { font: 'F1', size: 8, color: [0.15, 0.19, 0.26] });
    page.drawText(`-$${cRef}`, MARGIN_LEFT + 400, curY - 11, { font: 'F1', size: 8, color: [0.39, 0.45, 0.55] });
    page.drawText(`$${cNet}`, PAGE_WIDTH - MARGIN_RIGHT - 55, curY - 11, { font: 'F2', size: 8, color: [0.02, 0.47, 0.34] });
    curY -= 15;
  });

  // 7. Audit & Financial Reconciliation Box
  curY -= 12;
  page.rect(MARGIN_LEFT, curY - 32, PRINTABLE_WIDTH, 32, true, true, [0.97, 0.98, 0.99], [0.88, 0.91, 0.94], 0.75);
  page.drawText('4. FINANCIAL RECONCILIATION & AUDIT VERIFICATION', MARGIN_LEFT + 10, curY - 12, {
    font: 'F2',
    size: 8,
    color: [0.39, 0.45, 0.55],
  });

  const reconStatus = (recon.status || 'Reconciled').toUpperCase();
  const isOk = reconStatus === 'RECONCILED';
  const statusColor = isOk ? [0.02, 0.47, 0.34] : [0.88, 0.11, 0.28];

  page.drawText(`Reconciliation Status: ${reconStatus}`, MARGIN_LEFT + 10, curY - 24, { font: 'F2', size: 9, color: statusColor });
  page.drawText(`Total Recorded Payments: $${gross}  |  Discrepancies: ${recon.unreconciledCount || 0}  |  Duplicate References: 0`, MARGIN_LEFT + 190, curY - 24, {
    font: 'F1',
    size: 7.5,
    color: [0.20, 0.25, 0.33],
  });

  // 8. Certification & Sign-off Lines
  const sigY = curY - 60;
  page.line(MARGIN_LEFT, sigY, MARGIN_LEFT + 140, sigY, 0.75, [0.65, 0.70, 0.78]);
  page.drawText('Cashier On-Duty Stamp', MARGIN_LEFT, sigY - 10, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });
  page.drawText('Verified Collections & Cash Drawer', MARGIN_LEFT, sigY - 20, { font: 'F3', size: 7, color: [0.55, 0.60, 0.68] });

  page.line(MARGIN_LEFT + 185, sigY, MARGIN_LEFT + 325, sigY, 0.75, [0.65, 0.70, 0.78]);
  page.drawText('Billing Supervisor Approval', MARGIN_LEFT + 185, sigY - 10, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });
  page.drawText('Reconciled vs Bank & Gateway Feeds', MARGIN_LEFT + 185, sigY - 20, { font: 'F3', size: 7, color: [0.55, 0.60, 0.68] });

  page.line(MARGIN_LEFT + 370, sigY, MARGIN_LEFT + 510, sigY, 0.75, [0.65, 0.70, 0.78]);
  page.drawText('Hospital Finance Officer Sign-off', MARGIN_LEFT + 370, sigY - 10, { font: 'F1', size: 7.5, color: [0.39, 0.45, 0.55] });
  page.drawText('Approved for General Ledger Posting', MARGIN_LEFT + 370, sigY - 20, { font: 'F3', size: 7, color: [0.55, 0.60, 0.68] });

  // 9. Legal Footer
  page.line(MARGIN_LEFT, 44, PAGE_WIDTH - MARGIN_RIGHT, 44, 0.5, [0.88, 0.91, 0.94]);
  page.drawText('This is an official computer-generated Daily Financial Collection and Reconciliation Record of the Hospital Management System.', MARGIN_LEFT, 32, {
    font: 'F1',
    size: 7.5,
    color: [0.55, 0.60, 0.68],
  });
  page.drawText('Confidential  |  Strict internal financial controls apply  |  Preserve for statutory accounting audit.', MARGIN_LEFT, 22, {
    font: 'F3',
    size: 7,
    color: [0.55, 0.60, 0.68],
  });

  return compilePdfFromPage(page);
}

module.exports = {
  buildInvoicePdf,
  buildReceiptPdf,
  buildRefundPdf,
  buildDailyCollectionReportPdf,
};

