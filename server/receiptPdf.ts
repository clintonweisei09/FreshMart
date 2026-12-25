/**
 * Zero-dependency vector PDF 1.4 generator for FreshMart Supermarket official tax receipts.
 * Generates a styled A4 multi-page PDF with header branding, metadata cards, itemized table,
 * totals summary, KRA eTIMS verification block, vector rubber stamp, and developer credit.
 */

function sanitizePdfText(input: unknown): string {
  return String(input ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00B7/g, '|')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pdfStr(input: unknown): string {
  return sanitizePdfText(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [''];
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w.length > maxChars ? w.slice(0, maxChars) : w;
      if (w.length > maxChars) {
        let rest = w.slice(maxChars);
        while (rest.length > 0) {
          lines.push(current);
          current = rest.slice(0, maxChars);
          rest = rest.slice(maxChars);
        }
      }
      continue;
    }
    if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w.length > maxChars ? w.slice(0, maxChars) : w;
      if (w.length > maxChars) {
        let rest = w.slice(maxChars);
        while (rest.length > 0) {
          lines.push(current);
          current = rest.slice(0, maxChars);
          rest = rest.slice(maxChars);
        }
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fmtMoney(n: unknown): string {
  const val = Number(n || 0);
  return 'KES ' + val.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtStampDateTime(iso?: string): string {
  const parsed = iso ? new Date(iso) : new Date();
  const valid = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const p2 = (v: number) => String(v).padStart(2, '0');
  return `${valid.getFullYear()}-${p2(valid.getMonth() + 1)}-${p2(valid.getDate())} ${p2(valid.getHours())}:${p2(valid.getMinutes())}:${p2(valid.getSeconds())}`;
}

function fmtReadableDate(iso?: string): string {
  const parsed = iso ? new Date(iso) : new Date();
  if (Number.isNaN(parsed.getTime())) return sanitizePdfText(iso || fmtStampDateTime());
  return parsed.toLocaleString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function estTextWidth(text: string, fontSize: number, bold = false): number {
  const factor = bold ? 0.545 : 0.505;
  return sanitizePdfText(text).length * fontSize * factor;
}

function estMonoWidth(text: string, fontSize: number): number {
  return sanitizePdfText(text).length * fontSize * 0.6;
}

type Rgb = [number, number, number];
type FontKey = 'F1' | 'F2' | 'F3' | 'F4';

const C = {
  emeraldDark: [0.024, 0.306, 0.231] as Rgb,   // #064e3b
  emeraldMain: [0.016, 0.471, 0.341] as Rgb,   // #047857
  emeraldMid: [0.020, 0.588, 0.412] as Rgb,    // #059669
  emeraldSoft: [0.925, 0.992, 0.961] as Rgb,   // #ecfdf5
  emeraldBorder: [0.431, 0.906, 0.718] as Rgb, // #6ee7b7
  emeraldTintRow: [0.941, 0.992, 0.961] as Rgb, // #f0fdf4
  orangeDark: [0.761, 0.255, 0.047] as Rgb,    // #c2410c
  orangeMain: [0.918, 0.345, 0.047] as Rgb,    // #ea580c
  orangeBright: [0.976, 0.451, 0.086] as Rgb,  // #f97316
  orangeSoft: [1.0, 0.969, 0.929] as Rgb,      // #fff7ed
  orangeHead: [1.0, 0.929, 0.835] as Rgb,      // #ffedd5
  orangeBorder: [0.992, 0.729, 0.455] as Rgb,  // #fdba74
  slate950: [0.008, 0.024, 0.090] as Rgb,      // #020617
  slate900: [0.059, 0.090, 0.165] as Rgb,      // #0f172a
  slate700: [0.200, 0.255, 0.333] as Rgb,      // #334155
  slate500: [0.392, 0.455, 0.545] as Rgb,      // #64748b
  slate300: [0.796, 0.835, 0.882] as Rgb,      // #cbd5e1
  slate200: [0.886, 0.910, 0.941] as Rgb,      // #e2e8f0
  slate100: [0.945, 0.961, 0.976] as Rgb,      // #f1f5f9
  slate50: [0.973, 0.980, 0.988] as Rgb,       // #f8fafc
  amberDark: [0.573, 0.251, 0.055] as Rgb,     // #92400e
  amberSoft: [1.0, 0.984, 0.922] as Rgb,       // #fffbeb
  roseDark: [0.624, 0.071, 0.224] as Rgb,      // #9f1239
  roseSoft: [1.0, 0.945, 0.949] as Rgb,        // #fff1f2
  skyDark: [0.027, 0.349, 0.522] as Rgb,       // #075985
  skySoft: [0.941, 0.976, 1.0] as Rgb,         // #f0f9ff
  white: [1, 1, 1] as Rgb,
};

class PageCanvas {
  ops: string[] = [];
  private r(n: number): string {
    return n.toFixed(2);
  }
  private col(rgb: Rgb): string {
    return `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)}`;
  }
  fillRect(x: number, y: number, w: number, h: number, color: Rgb) {
    this.ops.push(`q ${this.col(color)} rg ${this.r(x)} ${this.r(y)} ${this.r(w)} ${this.r(h)} re f Q`);
  }
  strokeRect(x: number, y: number, w: number, h: number, color: Rgb, lineWidth = 0.75) {
    this.ops.push(`q ${this.col(color)} RG ${this.r(lineWidth)} w ${this.r(x)} ${this.r(y)} ${this.r(w)} ${this.r(h)} re S Q`);
  }
  fillAndStrokeRect(x: number, y: number, w: number, h: number, fill: Rgb, stroke: Rgb, lineWidth = 0.75) {
    this.ops.push(`q ${this.col(fill)} rg ${this.col(stroke)} RG ${this.r(lineWidth)} w ${this.r(x)} ${this.r(y)} ${this.r(w)} ${this.r(h)} re B Q`);
  }
  line(x1: number, y1: number, x2: number, y2: number, color: Rgb, lineWidth = 0.6, dash?: number[]) {
    const dashOp = dash && dash.length ? `[${dash.join(' ')}] 0 d ` : '';
    this.ops.push(`q ${dashOp}${this.col(color)} RG ${this.r(lineWidth)} w ${this.r(x1)} ${this.r(y1)} m ${this.r(x2)} ${this.r(y2)} l S Q`);
  }
  text(x: number, y: number, value: unknown, font: FontKey, size: number, color: Rgb) {
    this.ops.push(`q ${this.col(color)} rg BT /${font} ${this.r(size)} Tf 1 0 0 1 ${this.r(x)} ${this.r(y)} Tm (${pdfStr(value)}) Tj ET Q`);
  }
  textRight(rightX: number, y: number, value: unknown, font: FontKey, size: number, color: Rgb) {
    const s = sanitizePdfText(value);
    const w = font === 'F3' || font === 'F4' ? estMonoWidth(s, size) : estTextWidth(s, size, font === 'F2');
    this.text(rightX - w, y, s, font, size, color);
  }
  textCenter(centerX: number, y: number, value: unknown, font: FontKey, size: number, color: Rgb) {
    const s = sanitizePdfText(value);
    const w = font === 'F3' || font === 'F4' ? estMonoWidth(s, size) : estTextWidth(s, size, font === 'F2');
    this.text(centerX - w / 2, y, s, font, size, color);
  }
  private circlePath(cx: number, cy: number, radius: number): string {
    const k = 0.5522847498 * radius;
    return [
      `${this.r(cx + radius)} ${this.r(cy)} m`,
      `${this.r(cx + radius)} ${this.r(cy + k)} ${this.r(cx + k)} ${this.r(cy + radius)} ${this.r(cx)} ${this.r(cy + radius)} c`,
      `${this.r(cx - k)} ${this.r(cy + radius)} ${this.r(cx - radius)} ${this.r(cy + k)} ${this.r(cx - radius)} ${this.r(cy)} c`,
      `${this.r(cx - radius)} ${this.r(cy - k)} ${this.r(cx - k)} ${this.r(cy - radius)} ${this.r(cx)} ${this.r(cy - radius)} c`,
      `${this.r(cx + k)} ${this.r(cy - radius)} ${this.r(cx + radius)} ${this.r(cy - k)} ${this.r(cx + radius)} ${this.r(cy)} c`,
      'h'
    ].join(' ');
  }
  private drawDiamondOps(cx: number, cy: number, rx: number, ry: number, color: Rgb) {
    const pts = [
      `${this.r(cx)} ${this.r(cy + ry)} m`,
      `${this.r(cx + rx)} ${this.r(cy)} l`,
      `${this.r(cx)} ${this.r(cy - ry)} l`,
      `${this.r(cx - rx)} ${this.r(cy)} l`,
      'h'
    ].join(' ');
    this.ops.push(`q ${this.col(color)} rg ${pts} f Q`);
  }
  private drawArcTextOps(
    text: string,
    radius: number,
    font: FontKey,
    size: number,
    color: Rgb,
    isBottom = false,
    maxSweepDeg = 142
  ) {
    const clean = sanitizePdfText(text).toUpperCase();
    if (!clean.length) return;
    const isBold = font === 'F2' || font === 'F4';
    const isMono = font === 'F3' || font === 'F4';
    const charWidths = clean.split('').map((ch) => {
      if (isMono) return size * 0.6;
      if (ch === ' ') return size * 0.34;
      if ('MW'.includes(ch)) return size * (isBold ? 0.86 : 0.80);
      if ('ILJT1!.:|'.includes(ch)) return size * (isBold ? 0.36 : 0.32);
      return size * (isBold ? 0.64 : 0.58);
    });
    const extraTrack = size * 0.19;
    const totalArcLen = charWidths.reduce((s, w) => s + w, 0) + extraTrack * Math.max(0, clean.length - 1);
    const maxArcLen = (maxSweepDeg * Math.PI / 180) * radius;
    const scale = totalArcLen > maxArcLen ? maxArcLen / totalArcLen : 1;
    const effSize = size * scale;
    const effTrack = extraTrack * scale;
    const effWidths = charWidths.map((w) => w * scale);
    const totalAngle = (totalArcLen * scale) / radius;

    let angleCursor = isBottom
      ? (-Math.PI / 2 - totalAngle / 2)
      : (Math.PI / 2 + totalAngle / 2);

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const cw = effWidths[i];
      const step = (cw + (i < clean.length - 1 ? effTrack : 0)) / radius;
      const half = (cw / 2) / radius;
      const theta = isBottom ? (angleCursor + half) : (angleCursor - half);
      const px = radius * Math.cos(theta);
      const py = radius * Math.sin(theta);
      const rot = isBottom ? (theta + Math.PI / 2) : (theta - Math.PI / 2);
      const ca = Math.cos(rot);
      const sa = Math.sin(rot);
      this.ops.push(
        `q ${this.col(color)} rg BT /${font} ${this.r(effSize)} Tf ` +
        `${ca.toFixed(4)} ${sa.toFixed(4)} ${(-sa).toFixed(4)} ${ca.toFixed(4)} ${this.r(px)} ${this.r(py)} Tm ` +
        `${this.r(-cw / 2)} ${this.r(-effSize * 0.32)} Td (${pdfStr(ch)}) Tj ET Q`
      );
      angleCursor = isBottom ? (angleCursor + step) : (angleCursor - step);
    }
  }
  roundStamp(
    centerX: number,
    centerY: number,
    radius: number,
    opts: {
      topArc: string;
      bottomArc: string;
      status: string;
      phone: string;
      dateTime: string;
      subLabel?: string;
      branchCode?: string;
      refCode?: string;
    },
    stampColor: Rgb,
    bgColor: Rgb,
    accentColor?: Rgb
  ) {
    const accent = accentColor || C.orangeMain;
    const tilt = (-4.5 * Math.PI) / 180;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    const R = radius;
    const outerHair = R;
    const outerBold = R - 2.2;
    const outerInner = R - 4.7;
    const textArcR = R - 10.6;
    const tickOuter = R - 15.8;
    const tickInner = R - 17.6;
    const medOuter = R - 18.4;
    const medInner = R - 20.1;

    this.ops.push('q');
    this.ops.push(`${cos.toFixed(4)} ${sin.toFixed(4)} ${(-sin).toFixed(4)} ${cos.toFixed(4)} ${this.r(centerX)} ${this.r(centerY)} cm`);

    // Very subtle tinted parchment backing + crisp outer hairline ring
    this.ops.push(`${this.col(bgColor)} rg ${this.col(stampColor)} RG 0.55 w ${this.circlePath(0, 0, outerHair)} B`);
    // Structural thick ring + fine orange inner parallel guide ring
    this.ops.push(`${this.col(stampColor)} RG 1.9 w ${this.circlePath(0, 0, outerBold)} S`);
    this.ops.push(`${this.col(accent)} RG 0.6 w ${this.circlePath(0, 0, outerInner)} S`);

    // 60-tick precision security micro-notches (major ticks in warm orange)
    for (let i = 0; i < 60; i++) {
      const a = (i * 2 * Math.PI) / 60;
      const isMaj = i % 5 === 0;
      const lenOuter = isMaj ? tickOuter + 0.5 : tickOuter;
      const x1 = Math.cos(a) * lenOuter;
      const y1 = Math.sin(a) * lenOuter;
      const x2 = Math.cos(a) * tickInner;
      const y2 = Math.sin(a) * tickInner;
      this.ops.push(`q ${this.col(isMaj ? accent : stampColor)} RG ${isMaj ? '0.65' : '0.45'} w ${this.r(x1)} ${this.r(y1)} m ${this.r(x2)} ${this.r(y2)} l S Q`);
    }

    // Inner medallion double containment rings
    this.ops.push(`${this.col(stampColor)} RG 0.9 w ${this.circlePath(0, 0, medOuter)} S`);
    this.ops.push(`${this.col(stampColor)} RG 0.4 w ${this.circlePath(0, 0, medInner)} S`);

    // Balanced corporate rim typography
    this.drawArcTextOps(opts.topArc, textArcR, 'F2', 6.3, stampColor, false, 144);
    this.drawArcTextOps(opts.bottomArc, textArcR, 'F2', 5.2, stampColor, true, 136);

    // Orange diamond dividers at 9 o'clock and 3 o'clock
    this.drawDiamondOps(-textArcR, 0, 2.3, 1.5, accent);
    this.drawDiamondOps(textArcR, 0, 2.3, 1.5, accent);

    const fitCenter = (txt: string, font: FontKey, maxSize: number, maxW: number, yPos: number) => {
      const s = sanitizePdfText(txt);
      const isMono = font === 'F3' || font === 'F4';
      const isBold = font === 'F2' || font === 'F4';
      let sz = maxSize;
      let tw = isMono ? estMonoWidth(s, sz) : estTextWidth(s, sz, isBold);
      if (tw > maxW && tw > 0) {
        sz = Math.max(4.0, sz * (maxW / tw));
        tw = isMono ? estMonoWidth(s, sz) : estTextWidth(s, sz, isBold);
      }
      this.ops.push(`${this.col(stampColor)} rg BT /${font} ${this.r(sz)} Tf 1 0 0 1 ${this.r(-tw / 2)} ${this.r(yPos)} Tm (${pdfStr(s)}) Tj ET`);
    };

    // Structured Trodat/Colop style horizontal central bar cutting crisply across medallion
    const barW = medOuter * 2.02;
    const barTop = 10.5;
    const barBot = -9.5;
    this.ops.push(`${this.col(C.white)} rg ${this.col(stampColor)} RG 1.05 w ${this.r(-barW / 2)} ${this.r(barBot)} ${this.r(barW)} ${this.r(barTop - barBot)} re B`);
    this.ops.push(`${this.col(accent)} RG 0.55 w ${this.r(-barW / 2 + 1.5)} ${this.r(barTop - 1.6)} m ${this.r(barW / 2 - 1.5)} ${this.r(barTop - 1.6)} l S`);
    this.ops.push(`${this.col(accent)} RG 0.55 w ${this.r(-barW / 2 + 1.5)} ${this.r(barBot + 1.6)} m ${this.r(barW / 2 - 1.5)} ${this.r(barBot + 1.6)} l S`);

    // Warm orange registration diamonds at bar ends
    this.drawDiamondOps(-barW / 2 + 4.5, 0.5, 1.1, 1.1, accent);
    this.drawDiamondOps(barW / 2 - 4.5, 0.5, 1.1, 1.1, accent);

    // Status line inside crisp central band
    fitCenter(opts.status, 'F2', 8.0, barW - 14, 1.5);
    fitCenter(`TEL: ${opts.phone}`, 'F4', 4.6, barW - 16, -5.8);

    // Top inner medallion: tiny crown line + micro label
    fitCenter(opts.subLabel || 'OFFICIAL SEAL', 'F2', 4.4, medInner * 1.15, 20.5);
    this.ops.push(`${this.col(accent)} RG 0.65 w -14 16.5 m 14 16.5 l S`);
    fitCenter(`BR: ${opts.branchCode || 'CBD-01'}`, 'F4', 4.3, medInner * 1.1, 12.2);

    // Bottom inner medallion: precise framed date/time stamp + ref
    const dtParts = String(opts.dateTime || '').trim().split(/\s+/);
    const dtDisplay = dtParts.length >= 2 ? `${dtParts[0]} ${dtParts[1]}` : String(opts.dateTime || '');
    const dbW = medInner * 1.46;
    this.ops.push(`${this.col(C.orangeSoft)} rg ${this.col(accent)} RG 0.6 w ${this.r(-dbW / 2)} -19.8 ${this.r(dbW)} 8.0 re B`);
    fitCenter(dtDisplay, 'F4', 4.35, dbW - 4, -17.3);
    fitCenter(opts.refCode ? `AUTH: ${opts.refCode}` : 'KRA eTIMS', 'F3', 4.0, medInner * 1.05, -24.8);

    this.ops.push('Q');
  }
  toStream(): string {
    return this.ops.join('\n');
  }
}

export function generateOfficialReceiptPdfBuffer(data: Record<string, any>): Buffer {
  const PAGE_W = 595.28; // A4 width pt
  const PAGE_H = 841.89; // A4 height pt
  const M = 34;          // left/right margin
  const CONTENT_W = PAGE_W - M * 2;
  const BOTTOM_LIMIT = 64;

  const b = data.businessDetails || {};
  const r = data.receiptDetails || {};
  const t = data.totals || {};
  const p = data.paymentDetails || {};
  const tax = data.taxInformation || {};
  const ver = data.receiptVerification || {};
  const cs = data.customerServices || {};
  const items: any[] = Array.isArray(data.purchasedProducts) ? data.purchasedProducts : [];

  const phone = b.contactInfo?.phone || cs.supportPhone || '+254792505624';
  const email = b.contactInfo?.email || cs.supportEmail || 'support@freshmart.co.ke';
  const website = b.contactInfo?.website || 'www.freshmart.co.ke';
  const branchName = b.branchName || 'Main Store (CBD)';
  const branchCode = b.branchCode || 'CBD-01';
  const address = b.businessAddress || 'Kimathi Street, Nairobi CBD, Kenya';
  const kraPin = b.kraPin || 'P051234567Z';
  const developerCredit = data.systemDeveloper || '***System Developed by clinton weisei***';
  const receiptNo = String(r.receiptNumber || 'TRX-UNKNOWN');
  const invoiceNo = String(r.invoiceNumber || `INV-${receiptNo}`);
  const statusUpper = String(r.status || ver.receiptStatus || 'PAID').toUpperCase();
  const stampDateTime = fmtStampDateTime(r.dateAndTime || ver.verificationDate);
  const readableDate = fmtReadableDate(r.dateAndTime || ver.verificationDate);

  const isCredit = statusUpper.includes('CREDIT');
  const isRefund = statusUpper.includes('REFUND') || statusUpper.includes('VOID');
  const stampBorder: Rgb = isRefund ? C.roseDark : isCredit ? C.orangeDark : C.emeraldMain;
  const stampBg: Rgb = isRefund ? C.roseSoft : isCredit ? C.orangeSoft : C.emeraldSoft;
  const statusLabel = isRefund ? 'REFUNDED' : isCredit ? 'CREDIT DUE' : 'PAID & VERIFIED';

  const pages: PageCanvas[] = [];
  let page = new PageCanvas();
  pages.push(page);

  const drawHeader = (pg: PageCanvas, isContinuation: boolean): number => {
    const bandH = isContinuation ? 54 : 88;
    pg.fillRect(0, PAGE_H - bandH, PAGE_W, bandH, C.emeraldDark);
    pg.fillRect(0, PAGE_H - bandH - 4.5, PAGE_W, 4.5, C.orangeMain);

    if (!isContinuation) {
      // Brand block left
      pg.text(M, PAGE_H - 30, 'FRESHMART HOLDINGS LTD', 'F2', 16, C.white);
      pg.text(M, PAGE_H - 45, `${b.tradingName || 'Freshmart Supermarket'}  |  ${branchName} (${branchCode})`, 'F1', 8.5, [0.82, 0.98, 0.90]);
      pg.text(M, PAGE_H - 58, `${address}`, 'F1', 8, [0.76, 0.94, 0.85]);
      pg.text(M, PAGE_H - 71, `Tel: ${phone}   |   Email: ${email}   |   Web: ${website}`, 'F4', 7.8, C.orangeHead);

      // Official receipt badge right (emerald fill, orange border)
      pg.fillAndStrokeRect(PAGE_W - M - 168, PAGE_H - 76, 168, 56, [0.035, 0.373, 0.275], C.orangeBright, 1.2);
      pg.textCenter(PAGE_W - M - 84, PAGE_H - 33, 'OFFICIAL TAX RECEIPT', 'F2', 8.5, C.orangeBorder);
      pg.textCenter(PAGE_W - M - 84, PAGE_H - 49, receiptNo, 'F4', 11.5, C.white);
      pg.textCenter(PAGE_W - M - 84, PAGE_H - 64, `STATUS: ${statusLabel}`, 'F2', 7.6, [0.655, 0.953, 0.816]);
      return PAGE_H - bandH - 18;
    }

    pg.text(M, PAGE_H - 26, `FRESHMART SUPERMARKET  -  OFFICIAL TAX RECEIPT (${receiptNo})`, 'F2', 11, C.white);
    pg.text(M, PAGE_H - 40, `Continuation Page  |  Tel: ${phone}  |  KRA PIN: ${kraPin}`, 'F4', 7.8, C.orangeHead);
    return PAGE_H - bandH - 18;
  };

  let y = drawHeader(page, false);

  // ==================== 1. METADATA CARDS ====================
  const cardGap = 12;
  const cardW = (CONTENT_W - cardGap) / 2;
  const cardH = 92;
  const leftX = M;
  const rightX = M + cardW + cardGap;

  // Left card: Receipt & Customer Details (Emerald)
  page.fillAndStrokeRect(leftX, y - cardH, cardW, cardH, C.white, C.emeraldBorder, 0.8);
  page.fillRect(leftX, y - 18, cardW, 18, C.emeraldSoft);
  page.fillRect(leftX, y - cardH, 3, cardH, C.emeraldMain);
  page.text(leftX + 10, y - 12, '1. RECEIPT & CUSTOMER DETAILS', 'F2', 7.6, C.emeraldDark);

  const metaLeft: [string, string][] = [
    ['Receipt #', receiptNo],
    ['Invoice #', invoiceNo],
    ['Date / Time', readableDate],
    ['Served By', `${r.cashierName || 'Cashier'} (${r.posTerminalId || 'POS-001'})`],
    ['Customer', `${r.customerName || 'Walk-in Customer'}${r.customerTaxPin ? ' | PIN: ' + r.customerTaxPin : ''}`],
  ];
  let my = y - 30;
  metaLeft.forEach(([k, v]) => {
    page.text(leftX + 10, my, k + ':', 'F2', 7.3, C.emeraldDark);
    page.text(leftX + 68, my, sanitizePdfText(v).slice(0, 38), 'F3', 7.3, C.slate900);
    my += -12.5;
  });

  // Right card: Payment & Store Verification (Orange)
  page.fillAndStrokeRect(rightX, y - cardH, cardW, cardH, C.white, C.orangeBorder, 0.8);
  page.fillRect(rightX, y - 18, cardW, 18, C.orangeSoft);
  page.fillRect(rightX, y - cardH, 3, cardH, C.orangeMain);
  page.text(rightX + 10, y - 12, '2. PAYMENT & TAX IDENTITY', 'F2', 7.6, C.orangeDark);

  const methodLine = `${p.paymentMethod || 'Cash'}${p.cardLast4 ? ' (****' + p.cardLast4 + ')' : ''}${p.bankName ? ' - ' + p.bankName : ''}`;
  const metaRight: [string, string][] = [
    ['KRA PIN', `${kraPin}  |  VAT ${t.vatRate || '16%'}`],
    ['Method', methodLine],
    ['Reference', String(p.paymentReference || r.transactionReference || '-')],
    ['Mobile / Phone', String(p.mpesaPhone || phone)],
    ['Unique ID', String(ver.uniqueReceiptId || '-')],
  ];
  my = y - 30;
  metaRight.forEach(([k, v]) => {
    page.text(rightX + 10, my, k + ':', 'F2', 7.3, C.orangeDark);
    page.text(rightX + 76, my, sanitizePdfText(v).slice(0, 34), 'F3', 7.3, C.slate900);
    my += -12.5;
  });

  y -= cardH + 14;

  // ==================== 2. ITEMIZED PRODUCTS TABLE ====================
  page.text(M, y, '3. PURCHASED ITEMS BREAKDOWN', 'F2', 8.5, C.emeraldDark);
  page.textRight(PAGE_W - M, y, `${t.itemCount ?? items.length} unit(s) across ${items.length} line item(s)`, 'F4', 7.5, C.orangeDark);
  y -= 8;

  // Table columns (total width = 527.28)
  const colIdx = M;
  const colDesc = M + 22;
  const colQtyRight = M + 292;
  const colUnitRight = M + 362;
  const colDiscRight = M + 422;
  const colTaxCenter = M + 448;
  const colTotalRight = PAGE_W - M - 8;

  const drawTableHeader = (pg: PageCanvas, topY: number): number => {
    const th = 20;
    pg.fillRect(M, topY - th, CONTENT_W, th, C.emeraldMain);
    pg.fillRect(M, topY - th, CONTENT_W, 2.2, C.orangeMain);
    pg.text(colIdx + 6, topY - 12.5, '#', 'F2', 7.4, C.white);
    pg.text(colDesc, topY - 12.5, 'ITEM DESCRIPTION / SKU', 'F2', 7.4, C.white);
    pg.textRight(colQtyRight, topY - 12.5, 'QTY', 'F2', 7.4, C.white);
    pg.textRight(colUnitRight, topY - 12.5, 'UNIT PRICE', 'F2', 7.4, C.white);
    pg.textRight(colDiscRight, topY - 12.5, 'DISCOUNT', 'F2', 7.4, C.white);
    pg.textCenter(colTaxCenter, topY - 12.5, 'TAX', 'F2', 7.4, C.white);
    pg.textRight(colTotalRight, topY - 12.5, 'LINE TOTAL', 'F2', 7.4, C.white);
    return topY - th;
  };

  y = drawTableHeader(page, y);

  const ensureSpace = (neededHeight: number, redrawTableHead = false) => {
    if (y - neededHeight < BOTTOM_LIMIT) {
      page = new PageCanvas();
      pages.push(page);
      y = drawHeader(page, true);
      if (redrawTableHead) {
        y = drawTableHeader(page, y);
      }
    }
  };

  if (items.length === 0) {
    const rh = 24;
    page.fillAndStrokeRect(M, y - rh, CONTENT_W, rh, C.slate50, C.slate200, 0.5);
    page.textCenter(PAGE_W / 2, y - 15, 'No itemized lines recorded for this receipt.', 'F1', 8, C.slate500);
    y -= rh;
  } else {
    items.forEach((it, idx) => {
      const nameLines = wrapText(String(it.name || 'Item'), 42);
      const skuSub = `${it.sku || '-'} | ${it.uom || 'Pcs'}`;
      const rh = Math.max(25, nameLines.length * 10 + 14);
      ensureSpace(rh + 2, true);

      const bg = idx % 2 === 1 ? C.emeraldTintRow : C.white;
      page.fillRect(M, y - rh, CONTENT_W, rh, bg);
      page.line(M, y - rh, PAGE_W - M, y - rh, C.emeraldBorder, 0.45);
      page.line(M, y, M, y - rh, C.emeraldBorder, 0.5);
      page.line(PAGE_W - M, y, PAGE_W - M, y - rh, C.emeraldBorder, 0.5);

      page.text(colIdx + 6, y - 12, String(idx + 1), 'F3', 7.3, C.emeraldMain);
      nameLines.forEach((ln, li) => {
        page.text(colDesc, y - 11 - li * 9.5, ln, 'F2', 7.8, C.slate900);
      });
      page.text(colDesc, y - 11 - nameLines.length * 9.5 - 1, skuSub, 'F3', 6.4, C.emeraldMain);

      const qtyStr = `${Number(it.quantity || 1).toLocaleString('en-KE', { maximumFractionDigits: 3 })} ${it.uom || ''}`.trim();
      page.textRight(colQtyRight, y - 13, qtyStr, 'F3', 7.4, C.slate700);
      page.textRight(colUnitRight, y - 13, fmtMoney(it.unitPrice), 'F3', 7.3, C.slate700);
      page.textRight(colDiscRight, y - 13, Number(it.discount || 0) > 0 ? '-' + fmtMoney(it.discount) : '0.00', 'F3', 7.2, Number(it.discount || 0) > 0 ? C.orangeDark : C.slate500);
      page.textCenter(colTaxCenter, y - 13, `[${String(it.taxClass || 'A')}]`, 'F4', 7.2, C.emeraldDark);
      page.textRight(colTotalRight, y - 13, fmtMoney(it.totalAmount), 'F4', 7.5, C.emeraldDark);
      y -= rh;
    });
  }

  y -= 14;

  // ==================== 3. TOTALS & PAYMENT SUMMARY ====================
  const totalsBoxW = 248;
  const noteBoxW = CONTENT_W - totalsBoxW - 14;
  const summaryBlockH = 128;
  ensureSpace(summaryBlockH + 10);

  // Left: Payment Breakdown / Split / Loyalty Notes (Warm Orange theme)
  page.fillAndStrokeRect(M, y - summaryBlockH, noteBoxW, summaryBlockH, C.orangeSoft, C.orangeBorder, 0.85);
  page.fillRect(M, y - 18, noteBoxW, 18, C.orangeHead);
  page.fillRect(M, y - summaryBlockH, 3, summaryBlockH, C.orangeMain);
  page.text(M + 10, y - 12, '4. PAYMENT & LOYALTY SUMMARY', 'F2', 7.5, C.orangeDark);

  let ny = y - 32;
  const payRows: [string, string][] = [
    ['Payment Method', String(p.paymentMethod || 'Cash')],
    ['Reference / Code', String(p.paymentReference || r.transactionReference || '-')],
    ['Amount Tendered', fmtMoney(p.amountPaid)],
    ['Change Given', fmtMoney(p.change)],
    ['Balance Due', fmtMoney(p.balanceDue)],
  ];
  if (p.splitBreakdown) {
    const sb = p.splitBreakdown;
    payRows.push(['Split Details', `Cash ${Number(sb.cash || 0)} | MPesa ${Number(sb.mpesa || 0)} | Card ${Number(sb.card || 0)}`]);
  }
  if (Number(t.loyaltyRedeemed || 0) > 0) {
    payRows.push(['Loyalty Redeemed', `${t.loyaltyRedeemed} pts`]);
  }
  if (Number(t.loyaltyPointsEarned || 0) > 0) {
    payRows.push(['Points Earned', `+${t.loyaltyPointsEarned} pts`]);
  }
  payRows.slice(0, 7).forEach(([k, v]) => {
    page.text(M + 10, ny, k + ':', 'F2', 7.2, C.orangeDark);
    page.text(M + 96, ny, sanitizePdfText(v).slice(0, 29), 'F3', 7.2, C.slate900);
    ny -= 13;
  });

  // Right: Totals box (Emerald theme with orange grand total divider)
  const txX = M + noteBoxW + 14;
  page.fillAndStrokeRect(txX, y - summaryBlockH, totalsBoxW, summaryBlockH, C.emeraldSoft, C.emeraldBorder, 0.85);
  let ty = y - 18;
  const totRows: [string, string, Rgb][] = [
    ['Gross Subtotal', fmtMoney(t.subtotal), C.slate900],
    ['Discounts Applied', Number(t.discounts || 0) > 0 ? '-' + fmtMoney(t.discounts) : 'KES 0.00', Number(t.discounts || 0) > 0 ? C.orangeDark : C.slate700],
    ['Net Taxable (Excl. VAT)', fmtMoney(t.taxableAmount), C.slate700],
    [`VAT Amount (${t.vatRate || '16%'})`, fmtMoney(t.vatAmount), C.emeraldDark],
    ['Total Tax', fmtMoney(t.totalTax), C.emeraldDark],
  ];
  totRows.forEach(([label, val, col]) => {
    page.text(txX + 10, ty, label, 'F1', 7.7, C.slate700);
    page.textRight(txX + totalsBoxW - 10, ty, val, 'F3', 7.7, col);
    page.line(txX + 10, ty - 4, txX + totalsBoxW - 10, ty - 4, C.emeraldBorder, 0.4);
    ty -= 15.5;
  });

  // Highlighted Grand Total bar
  page.fillRect(txX, y - summaryBlockH, totalsBoxW, 30, C.emeraldDark);
  page.fillRect(txX, y - summaryBlockH + 27.5, totalsBoxW, 2.5, C.orangeMain);
  page.text(txX + 10, y - summaryBlockH + 11, 'GRAND TOTAL', 'F2', 9.2, C.orangeHead);
  page.textRight(txX + totalsBoxW - 10, y - summaryBlockH + 10.5, fmtMoney(t.totalAmount), 'F4', 11.2, C.white);

  y -= summaryBlockH + 14;

  // ==================== 4. KRA TAX-CLASS BREAKDOWN TABLE ====================
  const taxBuckets: Record<string, { label: string; rate: string; gross: number; taxable: number; tax: number }> = {
    A: { label: 'Standard Rated', rate: '16%', gross: 0, taxable: 0, tax: 0 },
    Z: { label: 'Zero Rated', rate: '0%', gross: 0, taxable: 0, tax: 0 },
    E: { label: 'VAT Exempt', rate: 'Exempt', gross: 0, taxable: 0, tax: 0 },
  };
  items.forEach((it) => {
    const cls = String(it.taxClass || 'A').toUpperCase();
    const bucket = taxBuckets[cls] || taxBuckets.A;
    const g = Math.max(0, Number(it.totalAmount || 0));
    bucket.gross += g;
    if (cls === 'A') {
      const tx = g - g / 1.16;
      bucket.tax += tx;
      bucket.taxable += g - tx;
    } else {
      bucket.taxable += g;
    }
  });
  const taxTableH = 68;
  ensureSpace(taxTableH + 10);
  page.fillAndStrokeRect(M, y - taxTableH, CONTENT_W, taxTableH, C.white, C.emeraldBorder, 0.8);
  page.fillRect(M, y - 17, CONTENT_W, 17, C.emeraldDark);
  page.fillRect(M, y - 17, CONTENT_W, 1.8, C.orangeMain);
  page.text(M + 10, y - 11.2, '5. KRA eTIMS TAX CLASS SUMMARY', 'F2', 7.4, C.white);
  page.textRight(PAGE_W - M - 10, y - 11.2, `PIN: ${kraPin}  |  VAT: ${b.vatNumber || '0123456K'}`, 'F4', 7.0, C.orangeHead);

  const txHeadY = y - 28;
  page.fillRect(M + 1, txHeadY - 3, CONTENT_W - 2, 13, C.emeraldSoft);
  page.text(M + 10, txHeadY, 'TAX CLASS', 'F2', 6.8, C.emeraldDark);
  page.text(M + 135, txHeadY, 'RATE', 'F2', 6.8, C.emeraldDark);
  page.textRight(M + 290, txHeadY, 'TAXABLE NET (KES)', 'F2', 6.8, C.emeraldDark);
  page.textRight(M + 405, txHeadY, 'VAT AMOUNT (KES)', 'F2', 6.8, C.orangeDark);
  page.textRight(PAGE_W - M - 10, txHeadY, 'GROSS TOTAL (KES)', 'F2', 6.8, C.emeraldDark);

  let trY = txHeadY - 12;
  (['A', 'Z', 'E'] as const).forEach((code) => {
    const bk = taxBuckets[code];
    page.text(M + 10, trY, `Code ${code} - ${bk.label}`, 'F2', 6.9, C.slate700);
    page.text(M + 135, trY, bk.rate, 'F3', 6.9, C.slate700);
    page.textRight(M + 290, trY, fmtMoney(bk.taxable), 'F3', 6.9, C.slate700);
    page.textRight(M + 405, trY, fmtMoney(bk.tax), 'F3', 6.9, C.orangeDark);
    page.textRight(PAGE_W - M - 10, trY, fmtMoney(bk.gross), 'F4', 6.9, C.emeraldDark);
    page.line(M + 8, trY - 3, PAGE_W - M - 8, trY - 3, C.emeraldBorder, 0.35);
    trY -= 11.5;
  });
  y -= taxTableH + 12;

  // ==================== 5. KRA eTIMS VERIFICATION & EXECUTIVE ROUND STAMP ====================
  const verBlockH = 152;
  ensureSpace(verBlockH + 10);

  page.fillAndStrokeRect(M, y - verBlockH, CONTENT_W, verBlockH, C.emeraldSoft, C.emeraldMain, 0.9);
  page.fillRect(M, y - 19, CONTENT_W, 19, C.emeraldMain);
  page.fillRect(M, y - 19, CONTENT_W, 2.0, C.orangeMain);
  page.text(M + 10, y - 12.2, '6. KRA eTIMS FISCAL VERIFICATION & OFFICIAL SEAL', 'F2', 7.6, C.white);
  page.textRight(PAGE_W - M - 10, y - 12.2, ver.authenticityStatus || 'VERIFIED AUTHENTIC', 'F4', 7.4, C.orangeHead);

  const leftVer: [string, string][] = [
    ['eTIMS CUIN', String(tax.etimsCuin || '-')],
    ['SCU Device ID', String(tax.scuId || '-')],
    ['Receipt Serial #', String(tax.receiptSerialNumber || '-')],
    ['Signing Mode', String(tax.etimsMode || 'local-scu-signed').toUpperCase()],
    ['Verification', String(ver.transactionVerification || 'HMAC-SHA256 & Ledger Match').slice(0, 42)],
    ['Digital Signature', String(tax.digitalSignature || '-').slice(0, 36)],
    ['Receipt SHA Hash', String(tax.receiptHash || '-').slice(0, 36)],
    ['Store / Till', `${branchName} (${branchCode})  |  Till 1878889`],
    ['Issued Timestamp', stampDateTime],
  ];
  let vy = y - 34;
  leftVer.forEach(([k, v]) => {
    page.text(M + 10, vy, k + ':', 'F2', 7.1, C.emeraldDark);
    page.text(M + 96, vy, v, 'F3', 6.8, C.slate900);
    vy -= 12.8;
  });

  // Executive circular notary/corporate rubber seal on the right inside the verification box
  const shortBranch = String(branchName || 'NAIROBI CBD').toUpperCase().slice(0, 18);
  page.roundStamp(
    PAGE_W - M - 76,
    y - 84,
    56,
    {
      topArc: 'FRESHMART HOLDINGS LTD.',
      bottomArc: `${shortBranch} - NAIROBI`,
      status: statusLabel,
      phone,
      dateTime: stampDateTime,
      subLabel: 'OFFICIAL SEAL',
      branchCode,
      refCode: receiptNo.slice(-6),
    },
    stampBorder,
    stampBg,
    C.orangeMain
  );

  y -= verBlockH + 14;

  // ==================== 6. POLICIES, SIGNATURES & DEVELOPER FOOTER ====================
  const policyH = 74;
  ensureSpace(policyH + 16);

  page.fillAndStrokeRect(M, y - policyH, CONTENT_W, policyH, C.orangeSoft, C.orangeBorder, 0.8);
  page.fillRect(M, y - policyH, 3.2, policyH, C.orangeMain);
  page.text(M + 10, y - 13, '7. RETURN POLICY, WARRANTY & CUSTOMER SUPPORT', 'F2', 7.4, C.orangeDark);
  const returnLines = wrapText(`Returns: ${cs.returnPolicy || 'Unopened items may be returned within 7 days with this official receipt.'}`, 108);
  let py = y - 25;
  returnLines.slice(0, 2).forEach((ln) => {
    page.text(M + 10, py, ln, 'F1', 6.8, C.slate700);
    py -= 9;
  });
  page.line(M + 10, py + 2, PAGE_W - M - 10, py + 2, C.orangeBorder, 0.55, [3, 2]);
  page.text(M + 10, py - 9, `Support Desk: ${phone}  |  Email: ${email}  |  KRA Portal: etims.kra.go.ke`, 'F3', 6.9, C.emeraldDark);
  page.text(M + 10, py - 20, `Authorized Cashier Signature: ___________________________    Verified Copy Timestamp: ${stampDateTime}`, 'F3', 6.8, C.slate500);

  y -= policyH + 14;
  page.line(M, y, PAGE_W - M, y, C.emeraldMain, 0.7, [4, 3]);
  page.textCenter(PAGE_W / 2, y - 12, '***END OF LEGAL RECEIPT***', 'F4', 8.2, C.orangeDark);
  page.textCenter(PAGE_W / 2, y - 24, developerCredit, 'F4', 8.4, C.emeraldDark);

  // Add clean non-overlapping two-row page footer to EVERY page
  pages.forEach((pg, idx) => {
    pg.line(M, 40, PAGE_W - M, 40, C.emeraldBorder, 0.65);
    pg.line(M, 40, M + 96, 40, C.orangeMain, 1.4);
    pg.text(M, 28, `Freshmart Supermarket  |  ${receiptNo}  |  Tel: ${phone}`, 'F3', 6.7, C.emeraldDark);
    pg.textRight(PAGE_W - M, 28, `Page ${idx + 1} of ${pages.length}`, 'F3', 6.7, C.emeraldDark);
    pg.textCenter(PAGE_W / 2, 15, developerCredit, 'F3', 6.6, C.orangeDark);
  });

  // ==================== ASSEMBLE PDF 1.4 BINARY ====================
  // Objects:
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5: F3 Courier, 6: F4 Courier-Bold
  // Then for each page: Page obj + Contents stream obj
  const objects: string[] = [];
  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj');
  const firstPageObjId = 7;
  const pageObjIds = pages.map((_, i) => firstPageObjId + i * 2);
  objects.push(`2 0 obj << /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >> endobj`);
  objects.push('3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj');
  objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj');
  objects.push('5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj');
  objects.push('6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >> endobj');

  pages.forEach((pg, idx) => {
    const pId = firstPageObjId + idx * 2;
    const cId = pId + 1;
    const stream = pg.toStream();
    const len = Buffer.byteLength(stream, 'latin1');
    objects.push(
      `${pId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Contents ${cId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> >> endobj`
    );
    objects.push(`${cId} 0 obj << /Length ${len} >> stream\n${stream}\nendstream endobj`);
  });

  const chunks: string[] = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'];
  const offsets: number[] = [0];
  let bytePos = Buffer.byteLength(chunks[0], 'latin1');

  for (const obj of objects) {
    offsets.push(bytePos);
    const line = obj + '\n';
    chunks.push(line);
    bytePos += Buffer.byteLength(line, 'latin1');
  }

  const xrefPos = bytePos;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  xref += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  chunks.push(xref);

  return Buffer.from(chunks.join(''), 'latin1');
}
