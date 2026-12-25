// Reusable Emerald-Green A4 PDF Report Generator with Executive 60-Tick Corporate Round Seal
// Zero external dependencies — pure PDF 1.4 vector graphics with exact byte-offset xref table.

export interface PdfReportColumn {
  label: string;
  key: string;
  width: number; // points within 531pt usable content width
  align?: 'left' | 'right' | 'center';
}

export interface PdfReportKpi {
  label: string;
  value: string;
  sub?: string;
}

export interface PdfReportInput {
  title: string;
  subtitle?: string;
  reportCode?: string;
  branchName?: string;
  generatedBy?: string;
  periodLabel?: string;
  stampStatus?: string;
  kpis?: PdfReportKpi[];
  columns: PdfReportColumn[];
  rows: Array<Record<string, any>>;
  summaryLines?: Array<{ label: string; value: string; highlight?: boolean }>;
  notes?: string;
}

const C = {
  emeraldDark: [0.024, 0.306, 0.231],   // #064e3b
  emeraldMain: [0.016, 0.471, 0.341],   // #047857
  emeraldSoft: [0.925, 0.992, 0.961],   // #ecfdf5
  emeraldBorder: [0.655, 0.953, 0.816], // #a7f3d0
  ink: [0.059, 0.090, 0.165],           // #0f172a
  slate: [0.278, 0.333, 0.412],         // #475569
  muted: [0.392, 0.455, 0.545],         // #64748b
  line: [0.827, 0.863, 0.902],          // #d3dce6
  card: [0.973, 0.980, 0.988],          // #f8fafc
  stripe: [0.965, 0.976, 0.988],        // #f6f9fc
  white: [1, 1, 1],
  red: [0.600, 0.106, 0.106],
  amber: [0.573, 0.251, 0.055],
};

function escPdf(s: any): string {
  return String(s ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function trunc(s: any, max: number): string {
  const t = String(s ?? '').trim();
  return t.length > max ? t.slice(0, Math.max(1, max - 1)) + '.' : t;
}

const rg = (c: number[]) => `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} rg`;
const RG = (c: number[]) => `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} RG`;
const approxW = (str: string, sz: number, f = 'F1') =>
  String(str || '').length * sz * (f === 'F3' ? 0.60 : f === 'F2' ? 0.56 : 0.52);

function circleOps(cx: number, cy: number, r: number): string {
  const k = 0.5522847498;
  return `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m ` +
    `${(cx + r).toFixed(2)} ${(cy + k * r).toFixed(2)} ${(cx + k * r).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c ` +
    `${(cx - k * r).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k * r).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c ` +
    `${(cx - r).toFixed(2)} ${(cy - k * r).toFixed(2)} ${(cx - k * r).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c ` +
    `${(cx + k * r).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k * r).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c h`;
}

function diamondOps(cx: number, cy: number, r: number): string {
  return `${cx.toFixed(2)} ${(cy + r).toFixed(2)} m ${(cx + r).toFixed(2)} ${cy.toFixed(2)} l ${cx.toFixed(2)} ${(cy - r).toFixed(2)} l ${(cx - r).toFixed(2)} ${cy.toFixed(2)} l h`;
}

function buildArcTextOps(
  ops: string[],
  text: string,
  radius: number,
  startDeg: number,
  endDeg: number,
  fontSize: number,
  color: number[],
  bottom = false
) {
  const s = text.toUpperCase();
  if (!s.length) return;
  const step = s.length === 1 ? 0 : (endDeg - startDeg) / (s.length - 1);
  for (let i = 0; i < s.length; i++) {
    const deg = startDeg + i * step;
    const rad = (deg * Math.PI) / 180;
    const px = radius * Math.cos(rad);
    const py = radius * Math.sin(rad);
    const rot = ((bottom ? deg + 90 : deg - 90) * Math.PI) / 180;
    const ca = Math.cos(rot).toFixed(4);
    const sa = Math.sin(rot).toFixed(4);
    const nsa = (-Math.sin(rot)).toFixed(4);
    ops.push(`q ${rg(color)} BT /F2 ${fontSize.toFixed(1)} Tf ${ca} ${sa} ${nsa} ${ca} ${px.toFixed(2)} ${py.toFixed(2)} Tm (${escPdf(s[i])}) Tj ET Q`);
  }
}

function drawExecutiveRoundSeal(
  ops: string[],
  cx: number,
  cy: number,
  statusLabel: string,
  branchName: string,
  refCode: string,
  dateIso: string
) {
  const upper = statusLabel.toUpperCase();
  const ink = /REFUND|VOID|LOSS|AUDIT/.test(upper) ? C.red : /PENDING|CREDIT|WARN/.test(upper) ? C.amber : C.emeraldDark;
  const rad = (-4.5 * Math.PI) / 180;
  const ca = Math.cos(rad).toFixed(4);
  const sa = Math.sin(rad).toFixed(4);
  const nsa = (-Math.sin(rad)).toFixed(4);
  const R = 48;

  ops.push(`q 1 0 0 1 ${cx.toFixed(2)} ${cy.toFixed(2)} cm ${ca} ${sa} ${nsa} ${ca} 0 0 cm`);
  ops.push(`${rg(C.white)} ${circleOps(0, 0, R + 2)} f`);
  ops.push(`${RG(ink)} 0.55 w ${circleOps(0, 0, R)} S 2.0 w ${circleOps(0, 0, R - 2.5)} S 0.6 w ${circleOps(0, 0, R - 5.0)} S`);

  ops.push(`${RG(ink)} 0.45 w`);
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const rIn = i % 5 === 0 ? R - 17.2 : R - 16.0;
    const rOut = R - 14.7;
    ops.push(`${(rIn * Math.cos(a)).toFixed(2)} ${(rIn * Math.sin(a)).toFixed(2)} m ${(rOut * Math.cos(a)).toFixed(2)} ${(rOut * Math.sin(a)).toFixed(2)} l S`);
  }
  ops.push(`${RG(ink)} 0.65 w ${circleOps(0, 0, R - 18.0)} S 0.4 w ${circleOps(0, 0, R - 19.6)} S`);

  buildArcTextOps(ops, 'FRESHMART HOLDINGS LTD.', R - 9.8, 152, 28, 4.9, ink, false);
  buildArcTextOps(ops, `${trunc(branchName || 'NAIROBI HQ', 14)} - KENYA`, R - 10.6, -148, -32, 4.6, ink, true);
  ops.push(`${rg(ink)} ${diamondOps(-(R - 10.0), 0, 2.2)} f ${diamondOps(R - 10.0, 0, 2.2)} f`);

  const topLbl = 'OFFICIAL REPORT SEAL';
  ops.push(`${rg(ink)} BT /F2 4.4 Tf 1 0 0 1 ${(-approxW(topLbl, 4.4, 'F2') / 2).toFixed(2)} 16.5 Tm (${topLbl}) Tj ET`);

  ops.push(`${rg(C.white)} ${RG(ink)} 1.0 w -36 -7.8 72 15.6 re B`);
  ops.push(`${RG(ink)} 0.35 w -34.5 -6.3 69 12.6 re S`);
  ops.push(`${rg(ink)} ${diamondOps(-31, 0, 1.2)} f ${diamondOps(31, 0, 1.2)} f`);

  const st = escPdf(trunc(upper || 'CERTIFIED', 16));
  ops.push(`${rg(ink)} BT /F2 6.0 Tf 1 0 0 1 ${(-approxW(st, 6.0, 'F2') / 2).toFixed(2)} 1.1 Tm (${st}) Tj ET`);
  const ph = 'TEL: +254792505624';
  ops.push(`${rg(ink)} BT /F3 4.3 Tf 1 0 0 1 ${(-approxW(ph, 4.3, 'F3') / 2).toFixed(2)} -4.5 Tm (${ph}) Tj ET`);

  ops.push(`${RG(ink)} 0.5 w -22 -17.0 44 6.8 re S`);
  const dt = escPdf(String(dateIso).slice(0, 16).replace('T', ' '));
  ops.push(`${rg(ink)} BT /F3 4.0 Tf 1 0 0 1 ${(-approxW(dt, 4.0, 'F3') / 2).toFixed(2)} -15.0 Tm (${dt}) Tj ET`);
  const rf = escPdf(`REF: ${trunc(refCode || 'FM-RPT', 10)}`);
  ops.push(`${rg(ink)} BT /F3 3.9 Tf 1 0 0 1 ${(-approxW(rf, 3.9, 'F3') / 2).toFixed(2)} -22.2 Tm (${rf}) Tj ET`);
  ops.push('Q');
}

export function generateEmeraldReportPdfBuffer(input: PdfReportInput): Buffer {
  const W = 595.28;
  const H = 841.89;
  const M = 32;
  const CW = W - M * 2; // 531.28pt
  const nowIso = new Date().toISOString();
  const reportCode = input.reportCode || `RPT-${Date.now().toString().slice(-6)}`;
  const branchName = input.branchName || 'Main Store (CBD)';

  // Scale column widths proportionally to fit CW exactly
  const rawCols = input.columns && input.columns.length > 0 ? input.columns : [{ label: 'Details', key: 'details', width: 100, align: 'left' as const }];
  const sumRawW = rawCols.reduce((s, c) => s + Math.max(10, Number(c.width || 1)), 0);
  const cols = rawCols.map((c) => ({ ...c, w: (Math.max(10, Number(c.width || 1)) / sumRawW) * CW }));

  const pages: string[][] = [];
  let ops: string[] = [];

  const rect = (x: number, y: number, w: number, h: number, f?: number[], s?: number[], lw = 0.6) => {
    ops.push('q');
    if (f && s) ops.push(`${rg(f)} ${RG(s)} ${lw} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`);
    else if (f) ops.push(`${rg(f)} ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    else if (s) ops.push(`${RG(s)} ${lw} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
    ops.push('Q');
  };
  const line = (x1: number, y1: number, x2: number, y2: number, s: number[], lw = 0.6) => {
    ops.push(`q ${RG(s)} ${lw} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`);
  };
  const txt = (str: any, x: number, y: number, sz = 8, f = 'F1', c = C.ink) => {
    ops.push(`q ${rg(c)} BT /${f} ${sz.toFixed(1)} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escPdf(str)}) Tj ET Q`);
  };
  const txtR = (str: any, rx: number, y: number, sz = 8, f = 'F1', c = C.ink) => {
    txt(str, rx - approxW(String(str ?? ''), sz, f), y, sz, f, c);
  };
  const txtC = (str: any, cx: number, y: number, sz = 8, f = 'F1', c = C.ink) => {
    txt(str, cx - approxW(String(str ?? ''), sz, f) / 2, y, sz, f, c);
  };

  let y = H - 30;
  // Page 1 emerald header banner
  rect(M, y - 64, CW, 64, C.emeraldDark);
  rect(M, y - 64, CW, 3.5, C.emeraldMain);
  txt('FRESHMART', M + 14, y - 24, 19, 'F2', C.white);
  txt(trunc(input.title || 'MANAGEMENT REPORT', 44).toUpperCase(), M + 14, y - 39, 9.2, 'F2', C.emeraldBorder);
  txt(`${branchName}  |  ${input.subtitle || 'Official Retail Operations Report'}  |  Tel: +254792505624`, M + 14, y - 53, 6.8, 'F1', C.white);

  rect(W - M - 144, y - 54, 130, 44, C.white, C.emeraldBorder, 0.8);
  txtC('REPORT REF', W - M - 79, y - 22, 6.0, 'F2', C.emeraldMain);
  txtC(trunc(reportCode, 16), W - M - 79, y - 35, 9.5, 'F3', C.emeraldDark);
  txtC(trunc(input.periodLabel || nowIso.slice(0, 10), 20), W - M - 79, y - 47, 6.0, 'F1', C.slate);
  y -= 78;

  // KPI strip
  const kpis = Array.isArray(input.kpis) ? input.kpis.slice(0, 5) : [];
  if (kpis.length > 0) {
    const gap = 8;
    const kw = (CW - gap * (kpis.length - 1)) / kpis.length;
    kpis.forEach((k, idx) => {
      const kx = M + idx * (kw + gap);
      rect(kx, y - 44, kw, 44, idx === 0 ? C.emeraldSoft : C.card, idx === 0 ? C.emeraldBorder : C.line, 0.7);
      txt(trunc(k.label, 22).toUpperCase(), kx + 8, y - 14, 5.8, 'F2', idx === 0 ? C.emeraldMain : C.muted);
      txt(trunc(k.value, 18), kx + 8, y - 28, 9.4, 'F3', idx === 0 ? C.emeraldDark : C.ink);
      if (k.sub) txt(trunc(k.sub, 24), kx + 8, y - 38, 5.8, 'F1', C.slate);
    });
    y -= 56;
  }

  const drawTableHead = () => {
    rect(M, y - 18, CW, 18, C.emeraldDark);
    let cx = M;
    cols.forEach((c) => {
      const lbl = trunc(c.label.toUpperCase(), Math.max(4, Math.floor((c.w - 8) / 4.2)));
      if (c.align === 'right') txtR(lbl, cx + c.w - 6, y - 12, 6.4, 'F2', C.white);
      else if (c.align === 'center') txtC(lbl, cx + c.w / 2, y - 12, 6.4, 'F2', C.white);
      else txt(lbl, cx + 6, y - 12, 6.4, 'F2', C.white);
      cx += c.w;
    });
    y -= 18;
  };

  drawTableHead();
  const rows = Array.isArray(input.rows) ? input.rows : [];
  if (rows.length === 0) {
    rect(M, y - 22, CW, 22, C.card, C.line, 0.4);
    txt('No records found for this report period.', M + 10, y - 14, 7.2, 'F1', C.muted);
    y -= 26;
  } else {
    rows.forEach((row, rIdx) => {
      if (y < 68) {
        pages.push(ops);
        ops = [];
        y = H - 36;
        rect(M, y - 24, CW, 24, C.emeraldDark);
        txt(`${trunc(input.title, 40).toUpperCase()} - ${reportCode} (CONT.)`, M + 12, y - 15, 7.8, 'F2', C.white);
        y -= 34;
        drawTableHead();
      }
      const rh = 15.5;
      rect(M, y - rh, CW, rh, rIdx % 2 === 1 ? C.stripe : C.white, C.line, 0.3);
      let cx = M;
      cols.forEach((c) => {
        const maxCh = Math.max(4, Math.floor((c.w - 10) / 4.0));
        const val = trunc(row?.[c.key] ?? '-', maxCh);
        const font = c.align === 'right' ? 'F3' : 'F1';
        if (c.align === 'right') txtR(val, cx + c.w - 6, y - 10.5, 6.8, font, C.ink);
        else if (c.align === 'center') txtC(val, cx + c.w / 2, y - 10.5, 6.8, font, C.ink);
        else txt(val, cx + 6, y - 10.5, 6.8, font, C.ink);
        cx += c.w;
      });
      y -= rh;
    });
    y -= 12;
  }

  // Ensure room for summary + corporate round seal
  if (y < 185) {
    pages.push(ops);
    ops = [];
    y = H - 36;
    rect(M, y - 24, CW, 24, C.emeraldDark);
    txt(`${trunc(input.title, 40).toUpperCase()} - CERTIFICATION & SEAL`, M + 12, y - 15, 7.8, 'F2', C.white);
    y -= 38;
  }

  const summary = Array.isArray(input.summaryLines) ? input.summaryLines : [];
  if (summary.length > 0) {
    const sh = summary.length * 14 + 14;
    rect(M, y - sh, 280, sh, C.card, C.emeraldBorder, 0.7);
    summary.forEach((sl, idx) => {
      const sy = y - 16 - idx * 14;
      if (sl.highlight) rect(M + 1, sy - 4, 278, 14, C.emeraldSoft);
      txt(trunc(sl.label, 30), M + 10, sy, sl.highlight ? 7.6 : 7.0, sl.highlight ? 'F2' : 'F1', sl.highlight ? C.emeraldDark : C.slate);
      txtR(trunc(sl.value, 22), M + 270, sy, sl.highlight ? 7.8 : 7.0, 'F3', sl.highlight ? C.emeraldDark : C.ink);
    });
    y -= sh + 12;
  }

  const sealBoxH = 112;
  rect(M, y - sealBoxH, CW, sealBoxH, C.card, C.emeraldBorder, 0.8);
  rect(M, y - 15, CW, 15, C.emeraldDark);
  txt('CERTIFICATION, AUDIT TRAIL & OFFICIAL CORPORATE SEAL', M + 10, y - 10.5, 6.5, 'F2', C.white);
  txt(`Prepared By: ${input.generatedBy || 'FreshMart Management'}`, M + 12, y - 32, 7.2, 'F2', C.ink);
  txt(`Branch: ${branchName}   |   Generated: ${nowIso.slice(0, 19).replace('T', ' ')}`, M + 12, y - 46, 6.8, 'F1', C.slate);
  txt(`Total Records: ${rows.length}   |   KRA PIN: P051234567Z   |   Tel: +254792505624`, M + 12, y - 59, 6.8, 'F3', C.emeraldMain);
  if (input.notes) txt(`Notes: ${trunc(input.notes, 72)}`, M + 12, y - 73, 6.6, 'F1', C.slate);
  line(M + 12, y - 94, M + 220, y - 94, C.slate, 0.6);
  txt('Authorized Manager / Accountant Signature', M + 12, y - 103, 6.0, 'F1', C.muted);

  drawExecutiveRoundSeal(ops, W - M - 68, y - 62, input.stampStatus || 'CERTIFIED', branchName, reportCode, nowIso);
  pages.push(ops);

  const totalPages = pages.length;
  pages.forEach((pOps, idx) => {
    ops = pOps;
    line(M, 34, W - M, 34, C.emeraldBorder, 0.7);
    txt(`FreshMart Supermarket Ltd  |  ${trunc(input.title, 36)}  |  Tel: +254792505624`, M, 23, 6.5, 'F1', C.muted);
    txtR(`Page ${idx + 1} of ${totalPages}`, W - M, 23, 6.5, 'F2', C.emeraldDark);
    txtC('***System Developed by clinton weisei***', W / 2, 13, 6.5, 'F3', C.ink);
    pages[idx] = ops;
  });

  const objs: string[] = [];
  const addObj = (body: string) => { objs.push(body); return objs.length; };
  const catalogId = addObj('');
  const pagesId = addObj('');
  const f1 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const f2 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const f3 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>');
  const pageIds: number[] = [];

  pages.forEach((pOps) => {
    const stream = pOps.join('\n');
    const contentId = addObj(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    pageIds.push(addObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595.28 841.89] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R >> >> >>`));
  });

  objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  objs.forEach((body, idx) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
}
