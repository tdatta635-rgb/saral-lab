import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { LabSettings, PatientOrder } from '../types';
import {
  buildReportHeaderFields,
  formatDisplayDate,
  formatINR,
  getDisplayResultFlag,
  isServiceChargeTest,
  resolveBillFormat,
  resolveReferenceRange,
  resolveReportFormat,
  summarizeCollection,
} from './labLogic';

function safeFileName(name: string): string {
  return name.trim().replace(/[^a-zA-Z0-9_\-]+/g, '_').slice(0, 40) || 'Patient';
}

function drawHeaderOrSpace(
  doc: jsPDF,
  settings: LabSettings,
  subtitle: string,
  includeHeader: boolean,
): number {
  if (!includeHeader) {
    const rawMargin = Number(settings.pdfTopMarginMm);
    const safeTop = Number.isFinite(rawMargin) ? Math.min(80, Math.max(10, rawMargin)) : 12;
    return safeTop;
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  // Accent top bar
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 4, 'F');

  let textX = 14;
  if (settings.labLogoDataUrl && typeof settings.labLogoDataUrl === 'string') {
    let fmt: 'PNG' | 'JPEG' | 'WEBP' | null = null;
    if (settings.labLogoDataUrl.startsWith('data:image/png;base64,')) fmt = 'PNG';
    else if (
      settings.labLogoDataUrl.startsWith('data:image/jpeg;base64,') ||
      settings.labLogoDataUrl.startsWith('data:image/jpg;base64,')
    )
      fmt = 'JPEG';
    else if (settings.labLogoDataUrl.startsWith('data:image/webp;base64,')) fmt = 'WEBP';
    if (fmt) {
      try {
        const props = doc.getImageProperties(settings.labLogoDataUrl);
        const ratio = props.width > 0 && props.height > 0 ? props.width / props.height : 1;
        let logoW = 16;
        let logoH = logoW / ratio;
        if (logoH > 16) {
          logoH = 16;
          logoW = logoH * ratio;
        }
        doc.addImage(settings.labLogoDataUrl, fmt, 14, 10.5 + (16 - logoH) / 2, logoW, logoH);
        textX = 14 + logoW + 4;
      } catch {
        // Ignore invalid logo bytes and continue rendering text header.
      }
    }
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.labName || 'Saral Lab', textX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  if (settings.tagline) {
    doc.text(settings.tagline, textX, 21.5);
  }
  const contactLine = [settings.address, settings.phone ? `Ph: ${settings.phone}` : '', settings.email]
    .filter(Boolean)
    .join('  |  ');
  if (contactLine) {
    doc.text(contactLine, textX, 26.5);
  }

  // Right side reg & title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 118, 110);
  doc.text(subtitle, pageWidth - 14, 16, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  if (settings.registrationNo) {
    doc.text(`Reg No: ${settings.registrationNo}`, pageWidth - 14, 21.5, { align: 'right' });
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, 30, pageWidth - 14, 30);

  return 35;
}

function drawSignatureImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  centerX: number,
  lineY: number,
  maxWidth = 42,
  maxHeight = 14,
): boolean {
  if (!dataUrl || typeof dataUrl !== 'string') return false;
  let fmt: 'PNG' | 'JPEG' | 'WEBP' | null = null;
  if (dataUrl.startsWith('data:image/png;base64,')) fmt = 'PNG';
  else if (dataUrl.startsWith('data:image/jpeg;base64,') || dataUrl.startsWith('data:image/jpg;base64,')) fmt = 'JPEG';
  else if (dataUrl.startsWith('data:image/webp;base64,')) fmt = 'WEBP';
  if (!fmt) return false;
  try {
    const props = doc.getImageProperties(dataUrl);
    const ratio = props.width > 0 && props.height > 0 ? props.width / props.height : 3;
    let drawW = maxWidth;
    let drawH = drawW / ratio;
    if (drawH > maxHeight) {
      drawH = maxHeight;
      drawW = drawH * ratio;
    }
    doc.addImage(dataUrl, fmt, centerX - drawW / 2, lineY - drawH - 1.5, drawW, drawH);
    return true;
  } catch {
    return false;
  }
}

function drawFooter(
  doc: jsPDF,
  settings: LabSettings,
  includeSignature: boolean,
  endOfReportText = '*** End of Report ***',
  showEndOfReport = true,
): void {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    if (i === pageCount && (includeSignature || showEndOfReport)) {
      const sigY = pageHeight - 32;
      let drewSig = false;
      if (includeSignature) {
        drewSig = drawSignatureImage(doc, settings.pathologistSignatureDataUrl, pageWidth - 43, sigY, 44, 14);
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.3);
        doc.line(pageWidth - 72, sigY, pageWidth - 14, sigY);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text(settings.pathologistName || 'Authorized Signatory', pageWidth - 43, sigY + 5, {
          align: 'center',
        });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        if (settings.pathologistDegree) {
          doc.text(settings.pathologistDegree, pageWidth - 43, sigY + 9.5, { align: 'center' });
        }
      }
      if (showEndOfReport && endOfReportText) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(endOfReportText, pageWidth / 2, drewSig ? sigY - 19 : sigY - 5, { align: 'center' });
      }
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 16, pageWidth - 14, pageHeight - 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    if (settings.footerNote) {
      doc.text(settings.footerNote, 14, pageHeight - 11, { maxWidth: pageWidth - 46 });
    }
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 11, { align: 'right' });
  }
}

function buildLabReportPdfDoc(
  order: PatientOrder,
  settings: LabSettings,
  includeOutsourced: boolean,
  includeHeader: boolean = Boolean(settings.includePdfHeader),
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const fmt = resolveReportFormat(settings);
  const bodyFontSize = fmt.fontSize === 'small' ? 7.6 : fmt.fontSize === 'large' ? 9.4 : 8.4;
  let y = drawHeaderOrSpace(doc, settings, fmt.reportTitle || 'PATHOLOGY REPORT', includeHeader);

  // Customizable 2-column pathology patient metadata box
  const headerFields = buildReportHeaderFields(order, settings);
  const maxRows = Math.max(headerFields.left.length, headerFields.right.length);
  if (maxRows > 0) {
    const boxX = 14;
    const boxW = pageWidth - 28;
    const rowH = 4.6;
    const boxPadY = 2.6;
    const boxH = boxPadY * 2 + maxRows * rowH;
    const midX = boxX + boxW / 2;

    if (fmt.boxStyle === 'double') {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.35);
      doc.rect(boxX, y, boxW, boxH);
      doc.setLineWidth(0.25);
      doc.rect(boxX + 0.9, y + 0.9, boxW - 1.8, boxH - 1.8);
      doc.line(midX - 0.5, y + 0.9, midX - 0.5, y + boxH - 0.9);
      doc.line(midX + 0.5, y + 0.9, midX + 0.5, y + boxH - 0.9);
    } else if (fmt.boxStyle === 'single') {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.rect(boxX, y, boxW, boxH);
      doc.line(midX, y, midX, y + boxH);
    } else {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(boxX, y + boxH, boxX + boxW, y + boxH);
    }

    const drawColRows = (
      rows: { label: string; value: string }[],
      startX: number,
      colW: number,
    ) => {
      const labelX = startX + 2.5;
      const colonX = startX + 27;
      const valX = startX + 29.2;
      const maxValW = colW - 31.5;

      doc.setFontSize(bodyFontSize);
      rows.forEach((row, idx) => {
        const rowY = y + boxPadY + 3.2 + idx * rowH;
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 41, 59);
        doc.text(row.label, labelX, rowY);
        doc.text(':', colonX, rowY);

        doc.setFont('helvetica', row.label === fmt.labelPatientName ? 'bold' : 'normal');
        doc.setTextColor(15, 23, 42);
        const clipped = doc.splitTextToSize(row.value || '', maxValW)[0] || '';
        doc.text(clipped, valX, rowY);
      });
    };

    drawColRows(headerFields.left, boxX + (fmt.boxStyle === 'double' ? 0.9 : 0), boxW / 2 - 1.4);
    drawColRows(headerFields.right, midX + (fmt.boxStyle === 'double' ? 0.5 : 0), boxW / 2 - 1.4);

    y += boxH + 6;
  }

  const visibleTests = order.tests.filter(
    (t) => !isServiceChargeTest(t) && (includeOutsourced || t.executionMode !== 'outsource'),
  );

  if (visibleTests.length === 0) {
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text('No in-house or rapid kit tests included in this report.', 14, y + 8);
  } else {
    // Group by category preserving order
    const categories: string[] = [];
    for (const t of visibleTests) {
      if (!categories.includes(t.category)) categories.push(t.category);
    }

    for (const cat of categories) {
      const catTests = visibleTests.filter((t) => t.category === cat);
      if (y > 240) {
        doc.addPage();
        y = drawHeaderOrSpace(doc, settings, fmt.reportTitle || 'PATHOLOGY REPORT', includeHeader);
      }

      if (fmt.showCategoryTitle) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(bodyFontSize + 1.2);
        doc.setTextColor(15, 23, 42);
        doc.text(cat.toUpperCase(), 14, y);
        y += 2;
      }

      const bodyRows: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] = [];
      for (const test of catTests) {
        const metaParts: string[] = [];
        if (fmt.showMethodLine) {
          if (test.executionMode === 'rapid_kit') {
            metaParts.push('Rapid Kit');
            if (settings.showRapidKitMeta && test.kitName) metaParts.push(`Kit: ${test.kitName}`);
            if (settings.showRapidKitMeta && test.kitLotNo) metaParts.push(`Lot: ${test.kitLotNo}`);
            if (settings.showRapidKitMeta && test.kitExpiry) metaParts.push(`Exp: ${test.kitExpiry}`);
          } else if (test.executionMode === 'outsource') {
            metaParts.push(`Outsourced: ${test.outsourceLabName || 'External Lab'}`);
            if (test.outsourceRefNo) metaParts.push(`Ref: ${test.outsourceRefNo}`);
          } else if (test.method) {
            metaParts.push(`Method: ${test.method}`);
          }
        }

        const headerTitle = metaParts.length > 0 ? `${test.name}   (${metaParts.join(' · ')})` : test.name;
        bodyRows.push([
          {
            content: headerTitle,
            colSpan: 4,
            styles: {
              fillColor: [255, 255, 255],
              textColor: [15, 23, 42],
              fontStyle: 'bold',
              fontSize: bodyFontSize,
            },
          },
        ]);

        if (test.parameters.length === 0) {
          bodyRows.push([
            test.name,
            test.executionMode === 'outsource' ? `See external report (${test.outsourceStatus})` : '—',
            '',
            '',
          ]);
        } else {
          for (const param of test.parameters) {
            const displayFlag = getDisplayResultFlag(param);
            const flagSuffix =
              displayFlag === 'high' ? '  H' : displayFlag === 'low' ? '  L' : displayFlag === 'abnormal' ? '  *' : '';
            const isAbnormal = displayFlag === 'high' || displayFlag === 'low' || displayFlag === 'abnormal';
            bodyRows.push([
              param.name,
              {
                content: `${param.value || '—'}${flagSuffix}`,
                styles: {
                  fontStyle: isAbnormal ? 'bold' : 'normal',
                  textColor: isAbnormal ? [185, 28, 28] : [15, 23, 42],
                },
              },
              param.unit || '—',
              resolveReferenceRange(param, order.gender) || '—',
            ]);
          }
        }

        if (test.remarks.trim()) {
          bodyRows.push([
            {
              content: `Note: ${test.remarks.trim()}`,
              colSpan: 4,
              styles: {
                fontSize: 8,
                fontStyle: 'italic',
                textColor: [71, 85, 105],
                fillColor: [255, 255, 255],
              },
            },
          ]);
        }
      }

      autoTable(doc, {
        startY: y + 1,
        head: [[
          fmt.colInvestigationLabel || 'Investigation',
          fmt.colResultLabel || 'Result',
          fmt.colUnitLabel || 'Unit',
          fmt.colRangeLabel || 'Reference Range',
        ]],
        body: bodyRows,
        theme: fmt.tableStyle === 'grid' ? 'grid' : fmt.tableStyle === 'striped' ? 'striped' : 'plain',
        margin: { left: 14, right: 14, bottom: 38 },
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [15, 23, 42],
          fontSize: bodyFontSize,
          fontStyle: 'bold',
          lineColor: [148, 163, 184],
          lineWidth: fmt.tableStyle === 'grid' ? 0.3 : { top: 0.3, bottom: 0.4, left: 0, right: 0 },
        },
        styles: {
          fontSize: bodyFontSize,
          cellPadding: 2.4,
          lineColor: fmt.tableStyle === 'grid' ? [148, 163, 184] : [226, 232, 240],
          lineWidth: fmt.tableStyle === 'grid' ? 0.2 : { bottom: 0.2, top: 0, left: 0, right: 0 },
          textColor: [15, 23, 42],
        },
        columnStyles: {
          0: { cellWidth: 74 },
          1: { cellWidth: 38 },
          2: { cellWidth: 26 },
          3: { cellWidth: 44 },
        },
      });

      const lastTable = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
      y = (lastTable?.finalY ?? y + 20) + 7;
    }
  }

  drawFooter(
    doc,
    settings,
    fmt.showSignature,
    fmt.endOfReportText || '*** End of Report ***',
    fmt.showEndOfReport,
  );
  const filename = `Report_${order.labNo}_${safeFileName(order.patientName)}.pdf`;
  return { doc, filename };
}

export function downloadLabReportPdf(
  order: PatientOrder,
  settings: LabSettings,
  includeOutsourced: boolean,
  includeHeader: boolean = Boolean(settings.includePdfHeader),
): string {
  const { doc, filename } = buildLabReportPdfDoc(order, settings, includeOutsourced, includeHeader);
  doc.save(filename);
  return filename;
}

export function createLabReportPdfFile(
  order: PatientOrder,
  settings: LabSettings,
  includeOutsourced: boolean,
  includeHeader: boolean = Boolean(settings.includePdfHeader),
): File {
  const { doc, filename } = buildLabReportPdfDoc(order, settings, includeOutsourced, includeHeader);
  const blob = doc.output('blob');
  return new File([blob], filename, { type: 'application/pdf' });
}

function buildBillPdfDoc(
  order: PatientOrder,
  settings: LabSettings,
  includeHeader: boolean = Boolean(settings.includePdfHeader),
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const billFmt = resolveBillFormat(settings);
  let y = drawHeaderOrSpace(doc, settings, billFmt.billTitle || 'BILL / RECEIPT', includeHeader);

  if (!includeHeader) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(billFmt.billTitle || 'BILL / RECEIPT', 14, y + 4);
    const metaRight = [
      billFmt.showLabNo ? order.labNo : '',
      billFmt.showDate ? formatDisplayDate(order.visitDate) : '',
    ]
      .filter(Boolean)
      .join('  ·  ');
    if (metaRight) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(metaRight, pageWidth - 14, y + 4, { align: 'right' });
    }
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(14, y + 7, pageWidth - 14, y + 7);
    y += 12;
  }

  const leftBillLines: string[] = [`Patient: ${order.patientName}`];
  if (billFmt.showAgeGender) leftBillLines.push(`Age / Gender: ${order.age} ${order.ageUnit} / ${order.gender}`);
  if (billFmt.showReferredBy) leftBillLines.push(`Referred By: ${order.referredBy || 'Self'}`);

  const rightBillLines: string[] = [];
  if (includeHeader && billFmt.showLabNo) rightBillLines.push(`Lab No: ${order.labNo}`);
  if (includeHeader && billFmt.showDate) rightBillLines.push(`Date: ${formatDisplayDate(order.visitDate)}`);
  if (billFmt.showMobile && order.mobile) rightBillLines.push(`Mobile: ${order.mobile}`);
  rightBillLines.push(`Payment Mode: ${order.paymentMode.toUpperCase()}`);

  const boxRows = Math.max(leftBillLines.length, rightBillLines.length);
  const boxH = boxRows * 5.2 + 5;
  if (billFmt.boxStyle === 'double') {
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.rect(14, y, pageWidth - 28, boxH);
    doc.setLineWidth(0.25);
    doc.rect(14.9, y + 0.9, pageWidth - 29.8, boxH - 1.8);
  } else if (billFmt.boxStyle === 'single') {
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.rect(14, y, pageWidth - 28, boxH);
  }

  doc.setFontSize(9);
  leftBillLines.forEach((line, idx) => {
    doc.setFont('helvetica', idx === 0 ? 'bold' : 'normal');
    doc.setTextColor(idx === 0 ? 15 : 51, idx === 0 ? 23 : 65, idx === 0 ? 42 : 85);
    doc.text(line, billFmt.boxStyle !== 'none' ? 17 : 14, y + 5 + idx * 5.2);
  });
  rightBillLines.forEach((line, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(line, billFmt.boxStyle !== 'none' ? pageWidth - 17 : pageWidth - 14, y + 5 + idx * 5.2, {
      align: 'right',
    });
  });

  const billHead = billFmt.showTestType
    ? [['#', 'Test Name', 'Type', 'Rate (Rs.)']]
    : [['#', 'Test Name', 'Rate (Rs.)']];
  const billBody = order.tests.map((t, idx) => {
    const label =
      t.executionMode === 'outsource' && billFmt.showOutsourceLabName && t.outsourceLabName
        ? `${t.name} (${t.outsourceLabName})`
        : t.name;
    if (billFmt.showTestType) {
      return [
        String(idx + 1),
        label,
        t.executionMode === 'rapid_kit' ? 'Rapid Kit' : t.executionMode === 'outsource' ? 'Outsource' : 'In-House',
        t.rate.toFixed(2),
      ];
    }
    return [String(idx + 1), label, t.rate.toFixed(2)];
  });

  autoTable(doc, {
    startY: y + boxH + 4,
    head: billHead,
    body: billBody,
    theme: billFmt.tableStyle === 'grid' ? 'grid' : billFmt.tableStyle === 'striped' ? 'striped' : 'plain',
    margin: { left: 14, right: 14 },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontSize: 9,
      fontStyle: 'bold',
      lineColor: [148, 163, 184],
      lineWidth: billFmt.tableStyle === 'grid' ? 0.3 : { top: 0.3, bottom: 0.4, left: 0, right: 0 },
    },
    styles: {
      fontSize: 9,
      cellPadding: 3,
      lineColor: billFmt.tableStyle === 'grid' ? [148, 163, 184] : [226, 232, 240],
      lineWidth: billFmt.tableStyle === 'grid' ? 0.2 : { bottom: 0.2, top: 0, left: 0, right: 0 },
      textColor: [15, 23, 42],
    },
    columnStyles: billFmt.showTestType
      ? {
          0: { cellWidth: 12 },
          2: { cellWidth: 28 },
          3: { cellWidth: 32, halign: 'right' },
        }
      : {
          0: { cellWidth: 12 },
          2: { cellWidth: 32, halign: 'right' },
        },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  let sy = (lastTable?.finalY ?? y + 60) + 8;

  const boxX = pageWidth - 88;
  const rows: [string, string, boolean][] = [
    [billFmt.subtotalLabel || 'Subtotal', `Rs. ${order.subtotal.toFixed(2)}`, false],
  ];
  if (billFmt.showDiscountRow) {
    rows.push([
      order.discountType === 'percent' ? `Discount (${order.discountValue}%)` : 'Discount (Flat)',
      `- Rs. ${order.discountAmount.toFixed(2)}`,
      false,
    ]);
  }
  rows.push([billFmt.netTotalLabel || 'Net Total', `Rs. ${order.totalAmount.toFixed(2)}`, true]);
  rows.push([`${billFmt.paidLabel || 'Paid'} (${order.paymentMode.toUpperCase()})`, `Rs. ${order.paidAmount.toFixed(2)}`, false]);
  rows.push([billFmt.balanceLabel || 'Balance Due', `Rs. ${order.balanceDue.toFixed(2)}`, order.balanceDue > 0]);

  for (const [label, value, bold] of rows) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 9);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, boxX, sy);
    doc.text(value, pageWidth - 14, sy, { align: 'right' });
    sy += 6;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (billFmt.showPaymentStatus) {
    doc.text(`Status: ${order.paymentStatus.toUpperCase()}`, 14, sy - 6);
  }
  if (billFmt.footerNote) {
    doc.text(billFmt.footerNote, 14, sy + 1);
  }

  if (billFmt.showSignatory) {
    const sigY = sy + 20;
    drawSignatureImage(doc, settings.pathologistSignatureDataUrl, pageWidth - 41, sigY, 40, 13);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(pageWidth - 68, sigY, pageWidth - 14, sigY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(billFmt.signatoryLabel || 'Authorized Signatory', pageWidth - 41, sigY + 4.5, {
      align: 'center',
    });
  }

  drawFooter(doc, settings, false, '', false);
  const filename = `Bill_${order.labNo}_${safeFileName(order.patientName)}.pdf`;
  return { doc, filename };
}

export function downloadBillPdf(
  order: PatientOrder,
  settings: LabSettings,
  includeHeader: boolean = Boolean(settings.includePdfHeader),
): string {
  const { doc, filename } = buildBillPdfDoc(order, settings, includeHeader);
  doc.save(filename);
  return filename;
}

export function createBillPdfFile(
  order: PatientOrder,
  settings: LabSettings,
  includeHeader: boolean = Boolean(settings.includePdfHeader),
): File {
  const { doc, filename } = buildBillPdfDoc(order, settings, includeHeader);
  const blob = doc.output('blob');
  return new File([blob], filename, { type: 'application/pdf' });
}

export function downloadCollectionPdf(
  orders: PatientOrder[],
  settings: LabSettings,
  dateLabel: string,
  includeHeader: boolean = Boolean(settings.includePdfHeader),
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const y = drawHeaderOrSpace(doc, settings, `DAILY COLLECTION — ${dateLabel}`, includeHeader);
  const summary = summarizeCollection(orders);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Patients: ${summary.patientCount}   |   Gross: ${formatINR(summary.grossTotal).replace('₹', 'Rs. ')}   |   Discount: ${formatINR(summary.totalDiscount).replace('₹', 'Rs. ')}   |   Net: ${formatINR(summary.netBilled).replace('₹', 'Rs. ')}   |   Collected: ${formatINR(summary.totalCollected).replace('₹', 'Rs. ')}   |   Due: ${formatINR(summary.totalDue).replace('₹', 'Rs. ')}`,
    14,
    y + 4,
  );

  autoTable(doc, {
    startY: y + 10,
    head: [['Lab No', 'Date', 'Patient', 'Tests', 'Subtotal', 'Discount', 'Net', 'Paid', 'Due', 'Mode']],
    body: orders.map((o) => [
      o.labNo,
      o.visitDate,
      o.patientName,
      o.tests.map((t) => t.code).join(', '),
      o.subtotal.toFixed(2),
      o.discountAmount.toFixed(2),
      o.totalAmount.toFixed(2),
      o.paidAmount.toFixed(2),
      o.balanceDue.toFixed(2),
      o.paymentMode.toUpperCase(),
    ]),
    theme: 'grid',
    margin: { left: 14, right: 14 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2.2 },
    columnStyles: {
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
  });

  drawFooter(doc, settings, false);
  doc.save(`Collection_${safeFileName(dateLabel)}.pdf`);
}
