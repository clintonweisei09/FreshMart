import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';

const DATA_DIR = path.resolve((process.env.DATA_DIR || '').trim() || 'data');
const SQLITE_PATH = path.join(DATA_DIR, 'pos-ledger.sqlite');
const LEGACY_JSON_PATH = path.join(DATA_DIR, 'pos-store.json');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const DEFAULT_CASHIER_PIN = '8989';
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

const DEFAULT_DRAWER_DENOMS: Record<string, number> = {
  '1000': 38,
  '500': 44,
  '200': 50,
  '100': 65,
  '50': 46,
  '40': 25,
  '20': 60,
  '10': 75,
  '5': 80,
  '1': 100,
};

const DENOM_ORDER = [1000, 500, 200, 100, 50, 40, 20, 10, 5, 1];

export interface PublicStaffUser {
  id: string;
  name: string;
  role: 'admin' | 'manager' | 'cashier' | 'developer';
  gender: 'female' | 'male';
  fingerPrintId?: string;
  signature?: string;
  biometricEnrolled?: boolean;
  active: boolean;
}

export interface EtimsConfig {
  mode: 'local-scu-signed' | 'vscu-live';
  vscuUrl: string;
  tin: string;
  bhfId: string;
  scuIdPrefix: string;
  lastSignedAt: string | null;
  lastCuin: string | null;
}

const DEFAULT_STAFF_ROSTER: Array<Omit<PublicStaffUser, 'biometricEnrolled'>> = [
  { id: 'ADM01', name: 'Marion Handa', role: 'admin', gender: 'female', fingerPrintId: 'fp_admin', active: true },
  { id: 'MGR01', name: 'James Mwangi', role: 'manager', gender: 'male', fingerPrintId: 'fp_mgr', active: true },
  {
    id: 'CSH01',
    name: 'Alice Wambui',
    role: 'cashier',
    gender: 'female',
    fingerPrintId: 'fp_01',
    active: true,
    signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M40,50 C50,20 70,30 80,70 C100,100 120,80 130,40 C140,10 160,20 170,60 C180,80 200,70 210,30 C220,10 240,40 260,60' fill='none' stroke='%230f172a' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")`,
  },
  {
    id: 'CSH02',
    name: 'Brian Ochieng',
    role: 'cashier',
    gender: 'male',
    fingerPrintId: 'fp_02',
    active: true,
    signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M20,80 C40,40 50,40 70,80 C90,110 110,90 120,50 C140,10 160,20 170,80 C180,110 200,90 210,60 C220,30 250,50 270,80' fill='none' stroke='%230f172a' stroke-width='4' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")`,
  },
  {
    id: 'CSH03',
    name: 'Charity Njoroge',
    role: 'cashier',
    gender: 'female',
    fingerPrintId: 'fp_03',
    active: true,
    signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M30,40 C60,10 80,30 90,70 C100,90 120,80 130,50 C150,10 170,20 180,70 C190,100 210,80 220,40 C240,10 260,50 290,60' fill='none' stroke='%230f172a' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")`,
  },
  {
    id: 'CSH04',
    name: 'David Kamau',
    role: 'cashier',
    gender: 'male',
    fingerPrintId: 'fp_04',
    active: true,
    signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M10,70 C30,30 50,20 70,60 C80,80 100,90 120,50 C140,10 160,20 170,70 C180,100 200,80 210,40 C230,10 260,40 280,70' fill='none' stroke='%230f172a' stroke-width='4' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")`,
  },
  {
    id: 'CSH05',
    name: 'Esther Kiplagat',
    role: 'cashier',
    gender: 'female',
    fingerPrintId: 'fp_05',
    active: true,
    signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M25,65 C45,15 65,15 85,65 C95,85 115,95 125,45 C135,15 155,15 165,65 C175,95 195,85 205,45 C215,15 245,45 265,65' fill='none' stroke='%230f172a' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")`,
  },
  {
    id: 'CSH06',
    name: 'Clinton Weisei',
    role: 'admin',
    gender: 'male',
    fingerPrintId: 'fp_dev',
    active: true,
    signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M40,30 C60,0 80,10 90,60 C100,100 120,80 130,30 C140,0 160,10 170,60 C180,90 210,80 220,30 C240,0 260,40 280,60' fill='none' stroke='%230f172a' stroke-width='5' stroke-linecap='round' stroke-linejoin='round' opacity='0.9'/%3E%3Cpath d='M60,50 L100,50 M140,50 L180,50' fill='none' stroke='%230f172a' stroke-width='3' stroke-linecap='round' opacity='0.7'/%3E%3C/svg%3E")`,
  },
];

let dbInstance: DatabaseSync | null = null;
const DEFAULT_PUBLIC_ORIGIN = 'https://ais-pre-wysvbbtcmejp6lqsqipgxy-799275146913.europe-west2.run.app';

function getSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET || '').trim();
  if (configured.length >= 16) return configured;
  return EPHEMERAL_FALLBACK_SECRET;
}

function inferGenderFromStaff(id?: string, name?: string): 'female' | 'male' {
  const matched = DEFAULT_STAFF_ROSTER.find((u) => u.id === id);
  if (matched) return matched.gender;
  const first = String(name || '').trim().split(/\s+/)[0]?.toLowerCase() || '';
  const femaleNames = new Set([
    'marion', 'alice', 'charity', 'esther', 'mary', 'grace', 'faith', 'hope', 'joy', 'mercy',
    'jane', 'ann', 'anne', 'sarah', 'rebecca', 'ruth', 'naomi', 'lydia', 'brenda', 'carol',
    'caroline', 'catherine', 'diana', 'dorothy', 'elizabeth', 'eunice', 'florence', 'gloria',
    'hannah', 'irene', 'jacqueline', 'jennifer', 'joan', 'josephine', 'judith', 'lucy', 'margaret',
    'martha', 'maureen', 'millicent', 'miriam', 'monica', 'nancy', 'patricia', 'pauline', 'purity',
    'rachel', 'rose', 'sharon', 'stella', 'susan', 'sylvia', 'teresa', 'veronica', 'victoria',
    'winfred', 'winnie', 'yvonne',
  ]);
  return femaleNames.has(first) ? 'female' : 'male';
}

export function resolvePublicOriginUrl(originHint?: string): string {
  const hint = String(originHint || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/]+$/i.test(hint) && !/localhost|127\.0\.0\.1/i.test(hint)) {
    return hint;
  }
  const envUrl = String(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/]+/i.test(envUrl) && !/localhost|127\.0\.0\.1/i.test(envUrl)) {
    return envUrl;
  }
  if (/^https?:\/\/[^/]+$/i.test(hint)) {
    return hint;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

export interface SalesTotals {
  grossTotalSales: number;
  totalRefunds: number;
  netTotalSales: number;
  totalSalesCount: number;
  cashTotal: number;
  mpesaTotal: number;
  cardTotal: number;
  bankTotal: number;
  creditTotal: number;
  todayTotalSales: number;
  todaySalesCount: number;
  todayDate: string;
  lastSaleId: string;
  lastSaleAmount: number;
  lastSaleAt: string;
  updatedAt: string;
}

function roundMoney(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function getTodayKey(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return safe.toISOString().slice(0, 10);
}

function createEmptySalesTotals(nowIso = new Date().toISOString()): SalesTotals {
  return {
    grossTotalSales: 0,
    totalRefunds: 0,
    netTotalSales: 0,
    totalSalesCount: 0,
    cashTotal: 0,
    mpesaTotal: 0,
    cardTotal: 0,
    bankTotal: 0,
    creditTotal: 0,
    todayTotalSales: 0,
    todaySalesCount: 0,
    todayDate: getTodayKey(nowIso),
    lastSaleId: '',
    lastSaleAmount: 0,
    lastSaleAt: '',
    updatedAt: nowIso,
  };
}

function extractSaleChannelTotals(tx: Record<string, any>): { cash: number; mpesa: number; card: number; bank: number; credit: number } {
  const total = Math.max(0, Number(tx?.total || 0));
  if (tx?.splitBreakdown && typeof tx.splitBreakdown === 'object') {
    return {
      cash: Math.max(0, Number(tx.splitBreakdown.cash || 0)),
      mpesa: Math.max(0, Number(tx.splitBreakdown.mpesa || 0)),
      card: Math.max(0, Number(tx.splitBreakdown.card || 0)),
      bank: Math.max(0, Number(tx.splitBreakdown.bank || 0)),
      credit: Math.max(0, Number(tx.splitBreakdown.credit || 0)),
    };
  }
  const m = String(tx?.paymentMethod || tx?.method || 'Cash').toLowerCase();
  if (m.includes('credit') || tx?.status === 'credit') {
    return { cash: 0, mpesa: 0, card: 0, bank: 0, credit: total };
  }
  if (m.includes('m-pesa') || m.includes('mpesa')) {
    return { cash: 0, mpesa: total, card: 0, bank: 0, credit: 0 };
  }
  if (m.includes('bank')) {
    return { cash: 0, mpesa: 0, card: 0, bank: total, credit: 0 };
  }
  if (m.includes('card')) {
    return { cash: 0, mpesa: 0, card: total, bank: 0, credit: 0 };
  }
  return { cash: total, mpesa: 0, card: 0, bank: 0, credit: 0 };
}

function computeSalesTotalsFromTable(db: DatabaseSync, nowIso = new Date().toISOString()): SalesTotals {
  const totals = createEmptySalesTotals(nowIso);
  const rows = db.prepare('SELECT id, created_at, total, status, data_json FROM sales ORDER BY sort_order ASC').all() as Array<{
    id: string;
    created_at: string;
    total: number;
    status: string;
    data_json: string;
  }>;
  const todayKey = getTodayKey(nowIso);
  totals.todayDate = todayKey;
  let latestMs = -1;

  for (const row of rows) {
    const tx = safeJsonParse<any>(row.data_json, {});
    const total = Math.max(0, Number(tx.total ?? row.total ?? 0));
    const status = String(tx.status || row.status || 'paid').toLowerCase();
    const isFullRefund = status === 'refunded' || status === 'voided';
    const partialRefund = isFullRefund ? total : Math.max(0, Number(tx.refundedAmount || 0));
    const netSale = Math.max(0, total - partialRefund);
    const ch = extractSaleChannelTotals(tx);
    const saleDateIso = String(tx.date || row.created_at || nowIso);

    totals.grossTotalSales = roundMoney(totals.grossTotalSales + total);
    totals.totalRefunds = roundMoney(totals.totalRefunds + partialRefund);
    totals.netTotalSales = roundMoney(totals.netTotalSales + netSale);
    totals.totalSalesCount += 1;

    const ratio = total > 0 ? netSale / total : 0;
    totals.cashTotal = roundMoney(totals.cashTotal + ch.cash * ratio);
    totals.mpesaTotal = roundMoney(totals.mpesaTotal + ch.mpesa * ratio);
    totals.cardTotal = roundMoney(totals.cardTotal + ch.card * ratio);
    totals.bankTotal = roundMoney(totals.bankTotal + ch.bank * ratio);
    totals.creditTotal = roundMoney(totals.creditTotal + ch.credit * ratio);

    if (getTodayKey(saleDateIso) === todayKey) {
      totals.todayTotalSales = roundMoney(totals.todayTotalSales + netSale);
      totals.todaySalesCount += 1;
    }

    const ms = new Date(saleDateIso).getTime();
    if (!Number.isNaN(ms) && ms >= latestMs) {
      latestMs = ms;
      totals.lastSaleId = String(tx.id || row.id || '');
      totals.lastSaleAmount = roundMoney(total);
      totals.lastSaleAt = saleDateIso;
    }
  }
  totals.updatedAt = nowIso;
  return totals;
}

function syncSalesTotalsInDb(db: DatabaseSync, nowIso = new Date().toISOString()): SalesTotals {
  const existing = getMetaValue<SalesTotals | null>(db, 'salesTotals', null);
  const recomputed = computeSalesTotalsFromTable(db, nowIso);
  if (
    existing &&
    typeof existing === 'object' &&
    Number(existing.grossTotalSales || 0) > recomputed.grossTotalSales + 0.01 &&
    Number(existing.totalSalesCount || 0) >= recomputed.totalSalesCount
  ) {
    // Preserve accumulated totals if older receipts were ever archived/cleared
    const merged: SalesTotals = {
      ...recomputed,
      ...existing,
      grossTotalSales: roundMoney(Math.max(Number(existing.grossTotalSales || 0), recomputed.grossTotalSales)),
      totalRefunds: roundMoney(Math.max(Number(existing.totalRefunds || 0), recomputed.totalRefunds)),
      netTotalSales: roundMoney(
        Math.max(
          0,
          Math.max(Number(existing.grossTotalSales || 0), recomputed.grossTotalSales) -
            Math.max(Number(existing.totalRefunds || 0), recomputed.totalRefunds)
        )
      ),
      totalSalesCount: Math.max(Number(existing.totalSalesCount || 0), recomputed.totalSalesCount),
      todayTotalSales: existing.todayDate === recomputed.todayDate ? roundMoney(Math.max(Number(existing.todayTotalSales || 0), recomputed.todayTotalSales)) : recomputed.todayTotalSales,
      todaySalesCount: existing.todayDate === recomputed.todayDate ? Math.max(Number(existing.todaySalesCount || 0), recomputed.todaySalesCount) : recomputed.todaySalesCount,
      todayDate: recomputed.todayDate,
      updatedAt: nowIso,
    };
    setMetaValue(db, 'salesTotals', merged, nowIso);
    return merged;
  }
  setMetaValue(db, 'salesTotals', recomputed, nowIso);
  return recomputed;
}

function accumulateSaleIntoTotals(db: DatabaseSync, tx: Record<string, any>, nowIso: string): SalesTotals {
  const cur = getMetaValue<SalesTotals | null>(db, 'salesTotals', null) || computeSalesTotalsFromTable(db, nowIso);
  const todayKey = getTodayKey(nowIso);
  const saleTotal = Math.max(0, Number(tx.total || 0));
  const ch = extractSaleChannelTotals(tx);
  const isSameDay = cur.todayDate === todayKey;

  const next: SalesTotals = {
    grossTotalSales: roundMoney(Number(cur.grossTotalSales || 0) + saleTotal),
    totalRefunds: roundMoney(Number(cur.totalRefunds || 0)),
    netTotalSales: roundMoney(Number(cur.netTotalSales || 0) + saleTotal),
    totalSalesCount: Number(cur.totalSalesCount || 0) + 1,
    cashTotal: roundMoney(Number(cur.cashTotal || 0) + ch.cash),
    mpesaTotal: roundMoney(Number(cur.mpesaTotal || 0) + ch.mpesa),
    cardTotal: roundMoney(Number(cur.cardTotal || 0) + ch.card),
    bankTotal: roundMoney(Number(cur.bankTotal || 0) + ch.bank),
    creditTotal: roundMoney(Number(cur.creditTotal || 0) + ch.credit),
    todayTotalSales: roundMoney((isSameDay ? Number(cur.todayTotalSales || 0) : 0) + saleTotal),
    todaySalesCount: (isSameDay ? Number(cur.todaySalesCount || 0) : 0) + 1,
    todayDate: todayKey,
    lastSaleId: String(tx.id || ''),
    lastSaleAmount: roundMoney(saleTotal),
    lastSaleAt: String(tx.date || nowIso),
    updatedAt: nowIso,
  };
  setMetaValue(db, 'salesTotals', next, nowIso);
  return next;
}

function accumulateRefundIntoTotals(
  db: DatabaseSync,
  refundAmount: number,
  refundMethod: string,
  nowIso: string,
  saleDateIso?: string
): SalesTotals {
  const cur = getMetaValue<SalesTotals | null>(db, 'salesTotals', null) || computeSalesTotalsFromTable(db, nowIso);
  const amt = Math.max(0, Number(refundAmount || 0));
  const m = String(refundMethod || '').toLowerCase();
  const todayKey = getTodayKey(nowIso);
  const isRefundOfTodaysSale = !saleDateIso || getTodayKey(saleDateIso) === todayKey;
  const next: SalesTotals = {
    ...cur,
    totalRefunds: roundMoney(Number(cur.totalRefunds || 0) + amt),
    netTotalSales: roundMoney(Math.max(0, Number(cur.grossTotalSales || 0) - (Number(cur.totalRefunds || 0) + amt))),
    cashTotal: m.includes('cash') ? roundMoney(Math.max(0, Number(cur.cashTotal || 0) - amt)) : roundMoney(cur.cashTotal),
    mpesaTotal: (m.includes('mpesa') || m.includes('m-pesa')) ? roundMoney(Math.max(0, Number(cur.mpesaTotal || 0) - amt)) : roundMoney(cur.mpesaTotal),
    cardTotal: m.includes('card') ? roundMoney(Math.max(0, Number(cur.cardTotal || 0) - amt)) : roundMoney(cur.cardTotal),
    bankTotal: m.includes('bank') ? roundMoney(Math.max(0, Number(cur.bankTotal || 0) - amt)) : roundMoney(cur.bankTotal),
    todayTotalSales:
      cur.todayDate === todayKey && isRefundOfTodaysSale
        ? roundMoney(Math.max(0, Number(cur.todayTotalSales || 0) - amt))
        : cur.todayTotalSales,
    updatedAt: nowIso,
  };
  setMetaValue(db, 'salesTotals', next, nowIso);
  return next;
}

export function getSalesTotals(): SalesTotals {
  const db = initDatabase();
  return syncSalesTotalsInDb(db);
}

function getReceiptSigningSecret(db: DatabaseSync): string {
  const configured = (process.env.RECEIPT_SIGNING_SECRET || '').trim();
  if (configured.length >= 16) return configured;
  const existing = getMetaValue<string>(db, 'receiptSigningSecret', '');
  if (existing && existing.length >= 32) return existing;
  const created = crypto.randomBytes(32).toString('hex');
  setMetaValue(db, 'receiptSigningSecret', created);
  return created;
}

export function normalizeReceiptToken(raw: unknown): string {
  let token = String(raw ?? '').trim().replace(/\s+/g, '');
  if (token.includes('%')) {
    try {
      token = decodeURIComponent(token).trim().replace(/\s+/g, '');
    } catch {
      // Keep raw token if percent-decoding fails
    }
  }
  return token;
}

export function computeReceiptToken(db: DatabaseSync, txId: string): string {
  const secret = getReceiptSigningSecret(db);
  return crypto
    .createHmac('sha256', secret)
    .update(`FRESHMART_DIGITAL_RECEIPT_V1:${String(txId || '').trim()}`)
    .digest('base64url')
    .slice(0, 22);
}

export function computeReceiptVerificationSignature(db: DatabaseSync, tx: Record<string, any>): string {
  const txId = String(tx?.id || '').trim();
  const totalStr = Number(tx?.total || 0).toFixed(2);
  const dateStr = String(tx?.date || tx?.created_at || '');
  return crypto
    .createHmac('sha256', getReceiptSigningSecret(db))
    .update(`${txId}|${totalStr}|${dateStr}`)
    .digest('hex')
    .toUpperCase()
    .slice(0, 24);
}

function timingSafeMatchStr(aRaw: string, bRaw: string): boolean {
  if (!aRaw || !bRaw) return false;
  const a = Buffer.from(aRaw, 'utf8');
  const b = Buffer.from(bRaw, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyReceiptToken(db: DatabaseSync, txId: string, providedToken: string, storedToken?: string): boolean {
  const provided = normalizeReceiptToken(providedToken);
  if (!provided || provided.length < 16) return false;
  const cleanTxId = String(txId || '').trim();
  const expected = computeReceiptToken(db, cleanTxId);
  if (timingSafeMatchStr(provided, expected)) {
    return true;
  }
  const upperId = cleanTxId.toUpperCase();
  if (upperId !== cleanTxId && timingSafeMatchStr(provided, computeReceiptToken(db, upperId))) {
    return true;
  }
  if (storedToken) {
    const normalizedStored = normalizeReceiptToken(storedToken);
    if (timingSafeMatchStr(provided, normalizedStored)) {
      return true;
    }
  }
  return false;
}

export function enrichTransactionReceiptSecurity(
  db: DatabaseSync,
  tx: Record<string, any>,
  originHint?: string
): Record<string, any> {
  if (!tx || !tx.id) return tx;
  const txId = String(tx.id).trim();
  const expectedToken = computeReceiptToken(db, txId);
  const storedRaw = tx.digitalReceiptToken ? normalizeReceiptToken(tx.digitalReceiptToken) : '';
  const token = storedRaw && storedRaw.length >= 16 ? storedRaw : expectedToken;
  const origin = resolvePublicOriginUrl(originHint);
  const digitalReceiptUrl = `${origin}/r/${encodeURIComponent(txId)}?t=${encodeURIComponent(token)}`;
  const digitalReceiptPdfUrl = `${origin}/r/${encodeURIComponent(txId)}/pdf?t=${encodeURIComponent(token)}`;
  const uniqueReceiptId = String(
    tx.uniqueReceiptId || `FM-${txId.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}-${token.slice(0, 6).toUpperCase()}`
  );
  const computedSig = computeReceiptVerificationSignature(db, { ...tx, id: txId });
  const verificationSignature = String(tx.verificationSignature || computedSig);
  return {
    ...tx,
    uniqueReceiptId,
    digitalReceiptToken: token,
    digitalReceiptUrl,
    digitalReceiptPdfUrl,
    verificationSignature,
    signatureAlgorithm: 'HMAC-SHA256',
    etims: {
      ...(tx.etims || {}),
      verifyUrl: digitalReceiptUrl,
      pdfUrl: digitalReceiptPdfUrl,
      kraPortalUrl:
        tx.etims?.kraPortalUrl ||
        (tx.etims?.verifyUrl && String(tx.etims.verifyUrl).startsWith('https://etims.kra.go.ke')
          ? tx.etims.verifyUrl
          : undefined),
    },
  };
}

function backfillReceiptSecurityInDb(db: DatabaseSync): void {
  try {
    const rows = db.prepare('SELECT id, data_json FROM sales').all() as Array<{ id: string; data_json: string }>;
    const updateStmt = db.prepare('UPDATE sales SET data_json = ? WHERE id = ?');
    for (const row of rows) {
      const parsed = safeJsonParse<any>(row.data_json, null);
      if (!parsed || !parsed.id) continue;
      if (
        !parsed.digitalReceiptToken ||
        !parsed.digitalReceiptUrl ||
        !parsed.digitalReceiptPdfUrl ||
        !parsed.uniqueReceiptId ||
        !parsed.verificationSignature ||
        !parsed.signatureAlgorithm
      ) {
        const enriched = enrichTransactionReceiptSecurity(db, parsed);
        updateStmt.run(JSON.stringify(enriched), row.id);
      }
    }
  } catch (err) {
    console.warn('[POS SQLite] Receipt security backfill skipped:', (err as Error).message);
  }
}

function hashPinScrypt(pin: string, salt?: string): { salt: string; hash: string } {
  const cleanSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(pin), cleanSalt, 64).toString('hex');
  return { salt: cleanSalt, hash: derived };
}

function verifyPinScrypt(pin: string, salt: string, expectedHash: string): boolean {
  if (!pin || !salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(String(pin), salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signToken(payloadObj: { uid: string; role: string; jti: string; exp: number }): string {
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyTokenSignature(token: string): { uid: string; role: string; jti: string; exp: number } | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payloadB64).digest();
    const providedSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.uid !== 'string' || typeof decoded.exp !== 'number') return null;
    if (decoded.exp <= Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function applyCashDelta(denoms: Record<string, any>, deltaAmount: number): Record<string, number> {
  const next: Record<string, number> = {};
  for (const d of DENOM_ORDER) {
    next[String(d)] = Math.max(0, parseInt(String(denoms?.[String(d)] ?? DEFAULT_DRAWER_DENOMS[String(d)] ?? 0), 10) || 0);
  }
  let remaining = Math.round(Number(deltaAmount) || 0);
  if (remaining > 0) {
    for (const d of DENOM_ORDER) {
      const cnt = Math.floor(remaining / d);
      if (cnt > 0) {
        next[String(d)] += cnt;
        remaining -= cnt * d;
      }
    }
  } else if (remaining < 0) {
    let toRemove = Math.abs(remaining);
    for (const d of DENOM_ORDER) {
      const avail = next[String(d)] || 0;
      const take = Math.min(avail, Math.floor(toRemove / d));
      if (take > 0) {
        next[String(d)] = avail - take;
        toRemove -= take * d;
      }
    }
  }
  return next;
}

function getBranchStockValue(product: any, branchId = 'L1'): number {
  if (!product) return 0;
  if (product.branchStock && typeof product.branchStock === 'object' && product.branchStock[branchId] != null) {
    return Math.max(0, Number(product.branchStock[branchId]) || 0);
  }
  return Math.max(0, Number(product.stock) || 0);
}

function initDatabase(): DatabaseSync {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(SQLITE_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS pos_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      name TEXT NOT NULL,
      sku TEXT,
      barcode TEXT,
      category TEXT,
      price REAL NOT NULL DEFAULT 0,
      stock REAL NOT NULL DEFAULT 0,
      branch_stock_json TEXT NOT NULL,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sales (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      branch_id TEXT,
      cashier_id TEXT,
      total REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'paid',
      cuin TEXT,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transfers (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS debtors (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS parked_carts (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS void_logs (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      closed_at TEXT,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_users (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      gender TEXT DEFAULT 'male',
      finger_print_id TEXT,
      signature TEXT,
      pin_salt TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      biometric_secret TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      jti TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS etims_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_id TEXT NOT NULL,
      cuin TEXT NOT NULL,
      scu_id TEXT NOT NULL,
      fiscal_serial TEXT,
      fiscal_hash TEXT,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      total REAL NOT NULL,
      tax_amount REAL NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS receipt_reports (
      id TEXT PRIMARY KEY,
      tx_id TEXT NOT NULL,
      issue_type TEXT NOT NULL,
      contact TEXT,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webauthn_credentials (
      credential_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      public_key_spki TEXT NOT NULL,
      alg INTEGER NOT NULL DEFAULT -7,
      sign_count INTEGER NOT NULL DEFAULT 0,
      device_label TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ops_records (
      collection TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS security_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_time TEXT NOT NULL,
      actor_id TEXT,
      actor_name TEXT,
      actor_role TEXT,
      action TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      target TEXT,
      details_json TEXT
    );

    CREATE TABLE IF NOT EXISTS mpesa_c2b_events (
      receipt_no TEXT PRIMARY KEY,
      amount REAL NOT NULL,
      phone TEXT,
      payer_name TEXT,
      bill_ref TEXT,
      received_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unmatched',
      matched_tx_id TEXT
    );
  `);

  try {
    db.exec("ALTER TABLE staff_users ADD COLUMN gender TEXT DEFAULT 'male'");
  } catch {
    // Column already exists
  }

  migrateLegacyJsonIfNeeded(db);
  seedStaffFromEnvIfNeeded(db);
  syncClintonRoleToAdminIfNeeded(db);
  syncCashierPinsTo8989IfNeeded(db);
  syncAllStaffPinsTo8989IfNeeded(db);
  syncDefaultStaffGenderIfNeeded(db);
  getReceiptSigningSecret(db);
  backfillReceiptSecurityInDb(db);
  syncSalesTotalsInDb(db);
  dbInstance = db;
  return db;
}

function getMetaValue<T>(db: DatabaseSync, key: string, fallback: T): T {
  const row = db.prepare('SELECT value FROM pos_meta WHERE key = ?').get(key) as { value?: string } | undefined;
  if (!row || typeof row.value !== 'string') return fallback;
  return safeJsonParse<T>(row.value, fallback);
}

function setMetaValue(db: DatabaseSync, key: string, val: any, nowIso = new Date().toISOString()): void {
  db.prepare(
    'INSERT INTO pos_meta (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  ).run(key, JSON.stringify(val), nowIso);
}

function replaceCollectionTable(
  db: DatabaseSync,
  table: string,
  items: any[],
  extraExtractor?: (item: any) => Record<string, any>
): void {
  db.prepare(`DELETE FROM ${table}`).run();
  if (!Array.isArray(items) || items.length === 0) return;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id ?? `${table}-${i + 1}`);
    const serialized = JSON.stringify(item);
    if (table === 'products') {
      const ex = extraExtractor ? extraExtractor(item) : {};
      db.prepare(
        'INSERT INTO products (id, sort_order, name, sku, barcode, category, price, stock, branch_stock_json, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        id,
        i,
        String(item.name || 'Item'),
        String(item.sku || ''),
        String(item.barcode || ''),
        String(item.category || 'pantry'),
        Number(item.price || 0),
        Number(item.stock || 0),
        JSON.stringify(ex.branchStock || item.branchStock || {}),
        serialized
      );
    } else if (table === 'sales') {
      db.prepare(
        'INSERT INTO sales (id, sort_order, created_at, branch_id, cashier_id, total, status, cuin, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        id,
        i,
        String(item.date || new Date().toISOString()),
        String(item.branchId || 'L1'),
        String(item.cashierId || ''),
        Number(item.total || 0),
        String(item.status || 'paid'),
        String(item.etims?.cuin || ''),
        serialized
      );
    } else if (table === 'purchase_orders' || table === 'transfers' || table === 'debtors') {
      db.prepare(
        `INSERT INTO ${table} (id, sort_order, status, data_json) VALUES (?, ?, ?, ?)`
      ).run(id, i, String(item.status || ''), serialized);
    } else if (table === 'shifts') {
      db.prepare(
        'INSERT INTO shifts (id, sort_order, closed_at, data_json) VALUES (?, ?, ?, ?)'
      ).run(id, i, String(item.closedAt || ''), serialized);
    } else {
      db.prepare(
        `INSERT INTO ${table} (id, sort_order, data_json) VALUES (?, ?, ?)`
      ).run(id, i, serialized);
    }
  }
}

function readCollectionTable<T = any>(db: DatabaseSync, table: string): T[] {
  const rows = db.prepare(`SELECT data_json FROM ${table} ORDER BY sort_order ASC`).all() as Array<{ data_json: string }>;
  return rows.map((r) => safeJsonParse<T>(r.data_json, {} as T));
}

function writeFullStateInTx(db: DatabaseSync, state: Record<string, any>, version: number, updatedAt: string, updatedBy: string): void {
  if (Array.isArray(state.products)) replaceCollectionTable(db, 'products', state.products);
  if (Array.isArray(state.customers)) replaceCollectionTable(db, 'customers', state.customers);
  if (Array.isArray(state.history)) {
    const securedHistory = state.history.map((tx: any) => enrichTransactionReceiptSecurity(db, tx));
    replaceCollectionTable(db, 'sales', securedHistory);
  }
  if (Array.isArray(state.suppliers)) replaceCollectionTable(db, 'suppliers', state.suppliers);
  if (Array.isArray(state.purchaseOrders)) replaceCollectionTable(db, 'purchase_orders', state.purchaseOrders);
  if (Array.isArray(state.transfers)) replaceCollectionTable(db, 'transfers', state.transfers);
  if (Array.isArray(state.expenses)) replaceCollectionTable(db, 'expenses', state.expenses);
  if (Array.isArray(state.debtors)) replaceCollectionTable(db, 'debtors', state.debtors);
  if (Array.isArray(state.parkedCarts)) replaceCollectionTable(db, 'parked_carts', state.parkedCarts);
  if (Array.isArray(state.voidLogs)) replaceCollectionTable(db, 'void_logs', state.voidLogs);
  if (Array.isArray(state.shiftHistory)) replaceCollectionTable(db, 'shifts', state.shiftHistory);

  if (state.drawerDenominations !== undefined) setMetaValue(db, 'drawerDenominations', state.drawerDenominations, updatedAt);
  if (state.activeShift !== undefined) setMetaValue(db, 'activeShift', state.activeShift, updatedAt);
  if (state.bankTotal !== undefined) setMetaValue(db, 'bankTotal', Number(state.bankTotal) || 0, updatedAt);
  if (state.lowStockThreshold !== undefined) setMetaValue(db, 'lowStockThreshold', Number(state.lowStockThreshold) || 20, updatedAt);
  if (state.activeBranchId !== undefined) setMetaValue(db, 'activeBranchId', String(state.activeBranchId || 'L1'), updatedAt);
  if (state.pricingMode !== undefined) setMetaValue(db, 'pricingMode', String(state.pricingMode || 'retail'), updatedAt);

  // Always preserve or advance cumulative total sales — never wipe or reduce via snapshot sync
  syncSalesTotalsInDb(db, updatedAt);

  setMetaValue(db, 'version', version, updatedAt);
  setMetaValue(db, 'updatedAt', updatedAt, updatedAt);
  setMetaValue(db, 'updatedBy', updatedBy, updatedAt);
}

function migrateLegacyJsonIfNeeded(db: DatabaseSync): void {
  const alreadyMigrated = getMetaValue<boolean>(db, 'migrated_v1', false);
  if (alreadyMigrated) return;
  if (!fs.existsSync(LEGACY_JSON_PATH)) {
    setMetaValue(db, 'migrated_v1', true);
    return;
  }
  try {
    const raw = fs.readFileSync(LEGACY_JSON_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.state && typeof parsed.state === 'object') {
      db.exec('BEGIN IMMEDIATE');
      try {
        writeFullStateInTx(
          db,
          parsed.state,
          Number(parsed.version) || 1,
          String(parsed.updatedAt || new Date().toISOString()),
          String(parsed.updatedBy || 'migration')
        );
        setMetaValue(db, 'migrated_v1', true);
        db.exec('COMMIT');
        console.log('[POS SQLite] Migrated legacy pos-store.json into ACID SQLite ledger.');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } else {
      setMetaValue(db, 'migrated_v1', true);
    }
  } catch (err) {
    console.warn('[POS SQLite] Legacy JSON migration skipped/error:', (err as Error).message);
    setMetaValue(db, 'migrated_v1', true);
  }
}

function seedStaffFromEnvIfNeeded(db: DatabaseSync): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM staff_users').get() as { cnt: number };
  if (Number(countRow?.cnt || 0) > 0) return;

  const envAdminPass = (process.env.POS_ADMIN_PASSCODE || '').trim();
  const envStaffPass = (process.env.POS_STAFF_PASSCODE || '').trim();
  if (!envAdminPass) {
    // Wait for first-run admin setup via /api/auth/setup inside LoginScreen
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const nowIso = new Date().toISOString();
    DEFAULT_STAFF_ROSTER.forEach((u, idx) => {
      const pinToHash = u.role === 'admin' || u.role === 'manager'
        ? envAdminPass
        : (envStaffPass || DEFAULT_CASHIER_PIN);
      const { salt, hash } = hashPinScrypt(pinToHash);
      db.prepare(
        `INSERT INTO staff_users (id, sort_order, name, role, gender, finger_print_id, signature, pin_salt, pin_hash, active, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        u.id,
        idx,
        u.name,
        u.role,
        u.gender,
        u.fingerPrintId || '',
        u.signature || '',
        salt,
        hash,
        u.active ? 1 : 0,
        nowIso
      );
    });
    setMetaValue(db, 'authInitialized', true, nowIso);
    db.exec('COMMIT');
    console.log('[POS Auth] Initialized hashed staff roster from environment configuration.');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function syncClintonRoleToAdminIfNeeded(db: DatabaseSync): void {
  const alreadySynced = getMetaValue<boolean>(db, 'clinton_admin_role_v1', false);
  if (alreadySynced) return;
  const nowIso = new Date().toISOString();
  db.prepare(
    "UPDATE staff_users SET role = 'admin', updated_at = ? WHERE id = 'CSH06' OR lower(name) LIKE '%clinton weisei%'"
  ).run(nowIso);
  setMetaValue(db, 'clinton_admin_role_v1', true, nowIso);
  console.log('[POS Auth] Granted admin/manager privileges to Clinton Weisei.');
}

function syncCashierPinsTo8989IfNeeded(db: DatabaseSync): void {
  const alreadySynced = getMetaValue<boolean>(db, 'cashier_pin_8989_v1', false);
  if (alreadySynced) return;
  const rows = db.prepare(
    "SELECT id FROM staff_users WHERE role NOT IN ('admin', 'manager', 'developer')"
  ).all() as Array<{ id: string }>;
  if (rows.length === 0) return;

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const row of rows) {
      const { salt, hash } = hashPinScrypt(DEFAULT_CASHIER_PIN);
      db.prepare('UPDATE staff_users SET pin_salt = ?, pin_hash = ?, updated_at = ? WHERE id = ?').run(
        salt,
        hash,
        nowIso,
        row.id
      );
    }
    setMetaValue(db, 'cashier_pin_8989_v1', true, nowIso);
    db.exec('COMMIT');
    console.log(`[POS Auth] Updated ${rows.length} cashier accounts to standard PIN.`);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function syncAllStaffPinsTo8989IfNeeded(db: DatabaseSync): void {
  const alreadySynced = getMetaValue<boolean>(db, 'all_staff_pin_8989_v1', false);
  if (alreadySynced) return;
  const rows = db.prepare('SELECT id FROM staff_users').all() as Array<{ id: string }>;
  if (rows.length === 0) return;

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const row of rows) {
      const { salt, hash } = hashPinScrypt(DEFAULT_CASHIER_PIN);
      db.prepare('UPDATE staff_users SET pin_salt = ?, pin_hash = ?, updated_at = ? WHERE id = ?').run(
        salt,
        hash,
        nowIso,
        row.id
      );
    }
    setMetaValue(db, 'all_staff_pin_8989_v1', true, nowIso);
    db.exec('COMMIT');
    console.log(`[POS Auth] Updated all ${rows.length} staff accounts (cashiers, managers, admins) to default PIN.`);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function syncDefaultStaffGenderIfNeeded(db: DatabaseSync): void {
  const done = getMetaValue<boolean>(db, 'staff_gender_v1', false);
  if (done) return;
  const rows = db.prepare('SELECT id, name, gender FROM staff_users').all() as Array<{ id: string; name: string; gender?: string }>;
  const nowIso = new Date().toISOString();
  for (const row of rows) {
    const inferred = inferGenderFromStaff(row.id, row.name);
    if (row.gender !== inferred && (!row.gender || DEFAULT_STAFF_ROSTER.some((u) => u.id === row.id))) {
      db.prepare('UPDATE staff_users SET gender = ?, updated_at = ? WHERE id = ?').run(inferred, nowIso, row.id);
    }
  }
  setMetaValue(db, 'staff_gender_v1', true, nowIso);
}

function buildPublicStaffRow(row: any, webauthnCount = 0): PublicStaffUser {
  const g = row.gender === 'female' || row.gender === 'male' ? row.gender : inferGenderFromStaff(row.id, row.name);
  return {
    id: String(row.id),
    name: String(row.name),
    role: row.role as PublicStaffUser['role'],
    gender: g,
    fingerPrintId: row.finger_print_id || undefined,
    signature: row.signature || undefined,
    biometricEnrolled: Boolean(row.biometric_secret) || webauthnCount > 0,
    active: Boolean(row.active),
  };
}

function getWebauthnCountsByUser(db: DatabaseSync): Map<string, number> {
  const map = new Map<string, number>();
  try {
    const rows = db.prepare('SELECT user_id, COUNT(*) as cnt FROM webauthn_credentials GROUP BY user_id').all() as Array<{ user_id: string; cnt: number }>;
    for (const r of rows) map.set(String(r.user_id), Number(r.cnt || 0));
  } catch {}
  return map;
}

// ==================== AUTH & STAFF API HELPERS ====================

export function getAuthStatus(): { initialized: boolean; requiresSetup: boolean; staffCount: number } {
  const db = initDatabase();
  const row = db.prepare("SELECT COUNT(*) as total, SUM(CASE WHEN role IN ('admin', 'developer') AND active = 1 THEN 1 ELSE 0 END) as admins FROM staff_users").get() as { total: number; admins: number };
  const hasAdmin = Number(row?.admins || 0) > 0;
  return {
    initialized: hasAdmin,
    requiresSetup: !hasAdmin,
    staffCount: Number(row?.total || 0),
  };
}

export function getPublicStaffList(): PublicStaffUser[] {
  const db = initDatabase();
  const rows = db.prepare('SELECT id, name, role, gender, finger_print_id, signature, biometric_secret, active FROM staff_users WHERE active = 1 ORDER BY sort_order ASC').all() as any[];
  if (rows.length > 0) {
    const counts = getWebauthnCountsByUser(db);
    return rows.map((r) => buildPublicStaffRow(r, counts.get(String(r.id)) || 0));
  }
  return DEFAULT_STAFF_ROSTER.map((u) => ({ ...u, biometricEnrolled: false }));
}

export function initializeFirstRunAdmin(adminPinRaw: string, cashierPinRaw?: string): { user: PublicStaffUser; token: string; expiresAt: number } {
  const db = initDatabase();
  const status = getAuthStatus();
  if (status.initialized) {
    throw Object.assign(new Error('Store admin authentication is already initialized.'), { statusCode: 403 });
  }

  const adminPin = String(adminPinRaw || '').trim();
  const staffPin = String(cashierPinRaw || DEFAULT_CASHIER_PIN).trim();
  if (adminPin.length < 4 || adminPin.length > 32) {
    throw Object.assign(new Error('Admin PIN / passcode must be 4 to 32 characters.'), { statusCode: 400 });
  }
  if (staffPin.length < 4 || staffPin.length > 32) {
    throw Object.assign(new Error('Cashier PIN must be 4 to 32 characters.'), { statusCode: 400 });
  }

  const nowIso = new Date().toISOString();
  let adminUser: PublicStaffUser | null = null;
  let issuedToken = '';
  let expiresAt = Date.now() + SESSION_TTL_MS;

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM staff_users').run();
    DEFAULT_STAFF_ROSTER.forEach((u, idx) => {
      const chosenPin = u.role === 'admin' || u.role === 'manager' ? adminPin : staffPin;
      const { salt, hash } = hashPinScrypt(chosenPin);
      db.prepare(
        `INSERT INTO staff_users (id, sort_order, name, role, gender, finger_print_id, signature, pin_salt, pin_hash, active, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(u.id, idx, u.name, u.role, u.gender, u.fingerPrintId || '', u.signature || '', salt, hash, nowIso);
      if (u.id === 'ADM01') {
        adminUser = { ...u, biometricEnrolled: false };
      }
    });
    setMetaValue(db, 'authInitialized', true, nowIso);
    setMetaValue(db, 'staff_gender_v1', true, nowIso);

    const jti = crypto.randomUUID();
    issuedToken = signToken({ uid: 'ADM01', role: 'admin', jti, exp: expiresAt });
    const tokenHash = crypto.createHash('sha256').update(issuedToken).digest('hex');
    db.prepare(
      'INSERT INTO auth_sessions (jti, user_id, role, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(jti, 'ADM01', 'admin', tokenHash, expiresAt, nowIso);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { user: adminUser!, token: issuedToken, expiresAt };
}

export function authenticateStaffWithPin(userId: string, pin: string): { user: PublicStaffUser; token: string; expiresAt: number } | null {
  const db = initDatabase();
  const row = db.prepare(
    'SELECT id, name, role, gender, finger_print_id, signature, pin_salt, pin_hash, biometric_secret, active FROM staff_users WHERE id = ? AND active = 1'
  ).get(String(userId || '')) as any;
  if (!row) return null;

  if (!verifyPinScrypt(String(pin || ''), row.pin_salt, row.pin_hash)) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const jti = crypto.randomUUID();
  const token = signToken({ uid: row.id, role: row.role, jti, exp: expiresAt });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(Date.now());
  db.prepare(
    'INSERT INTO auth_sessions (jti, user_id, role, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(jti, row.id, row.role, tokenHash, expiresAt, nowIso);

  return { user: buildPublicStaffRow(row), token, expiresAt };
}

export function enrollStaffBiometric(userId: string): { biometricToken: string } {
  const db = initDatabase();
  const rawSecret = crypto.randomBytes(24).toString('hex');
  const hash = crypto.createHash('sha256').update(rawSecret).digest('hex');
  db.prepare('UPDATE staff_users SET biometric_secret = ?, updated_at = ? WHERE id = ?').run(
    hash,
    new Date().toISOString(),
    String(userId)
  );
  return { biometricToken: rawSecret };
}

export function authenticateStaffWithBiometricToken(userId: string, biometricToken: string): { user: PublicStaffUser; token: string; expiresAt: number } | null {
  const db = initDatabase();
  const row = db.prepare(
    'SELECT id, name, role, gender, finger_print_id, signature, biometric_secret, active FROM staff_users WHERE id = ? AND active = 1'
  ).get(String(userId || '')) as any;
  if (!row || !row.biometric_secret || !biometricToken) return null;

  const providedHash = crypto.createHash('sha256').update(String(biometricToken)).digest();
  const storedHash = Buffer.from(String(row.biometric_secret), 'hex');
  if (providedHash.length !== storedHash.length || !crypto.timingSafeEqual(providedHash, storedHash)) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const jti = crypto.randomUUID();
  const token = signToken({ uid: row.id, role: row.role, jti, exp: expiresAt });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  db.prepare(
    'INSERT INTO auth_sessions (jti, user_id, role, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(jti, row.id, row.role, tokenHash, expiresAt, nowIso);

  return { user: buildPublicStaffRow(row), token, expiresAt };
}

export function verifySupervisorPinServer(pin: string): PublicStaffUser | null {
  const db = initDatabase();
  const rows = db.prepare(
    "SELECT id, name, role, gender, finger_print_id, signature, pin_salt, pin_hash, biometric_secret, active FROM staff_users WHERE active = 1 AND role IN ('admin', 'manager', 'developer')"
  ).all() as any[];

  for (const row of rows) {
    if (verifyPinScrypt(String(pin || ''), row.pin_salt, row.pin_hash)) {
      return buildPublicStaffRow(row);
    }
  }
  return null;
}

export function resetStaffPinWithAdminAuth(targetUserId: string, newPin: string, adminPin?: string, callerRole?: string): PublicStaffUser {
  const db = initDatabase();
  const cleanPin = String(newPin || '').trim();
  if (cleanPin.length < 4 || cleanPin.length > 32) {
    throw Object.assign(new Error('New PIN must be 4 to 32 characters.'), { statusCode: 400 });
  }
  const authorizedByAdminSession = callerRole === 'admin' || callerRole === 'developer';
  if (!authorizedByAdminSession) {
    const adminCheck = adminPin ? verifySupervisorPinServer(adminPin) : null;
    if (!adminCheck || (adminCheck.role !== 'admin' && adminCheck.role !== 'developer')) {
      throw Object.assign(new Error('Valid Admin PIN required to reset staff PIN.'), { statusCode: 403 });
    }
  }

  const { salt, hash } = hashPinScrypt(cleanPin);
  const nowIso = new Date().toISOString();
  const result = db.prepare(
    'UPDATE staff_users SET pin_salt = ?, pin_hash = ?, updated_at = ? WHERE id = ?'
  ).run(salt, hash, nowIso, String(targetUserId));
  if (!result.changes) {
    throw Object.assign(new Error('Staff member not found.'), { statusCode: 404 });
  }
  const updated = db.prepare(
    'SELECT id, name, role, gender, finger_print_id, signature, biometric_secret, active FROM staff_users WHERE id = ?'
  ).get(String(targetUserId)) as any;
  return buildPublicStaffRow(updated);
}

export function setAllCashiersPin(pinRaw: string = DEFAULT_CASHIER_PIN, scope: 'cashiers' | 'all' = 'all'): { updatedCount: number; staff: PublicStaffUser[] } {
  const db = initDatabase();
  const cleanPin = String(pinRaw || DEFAULT_CASHIER_PIN).trim();
  if (cleanPin.length < 4 || cleanPin.length > 32) {
    throw Object.assign(new Error('PIN must be 4 to 32 characters.'), { statusCode: 400 });
  }
  const rows = scope === 'all'
    ? (db.prepare('SELECT id FROM staff_users').all() as Array<{ id: string }>)
    : (db.prepare("SELECT id FROM staff_users WHERE role NOT IN ('admin', 'manager', 'developer')").all() as Array<{ id: string }>);
  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const row of rows) {
      const { salt, hash } = hashPinScrypt(cleanPin);
      db.prepare('UPDATE staff_users SET pin_salt = ?, pin_hash = ?, updated_at = ? WHERE id = ?').run(
        salt,
        hash,
        nowIso,
        row.id
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return { updatedCount: rows.length, staff: getPublicStaffList() };
}

export function createStaffUser(input: { name: string; role: string; pin?: string; gender?: string }): PublicStaffUser {
  const db = initDatabase();
  const name = String(input.name || '').trim();
  const role = ['admin', 'manager', 'cashier', 'developer'].includes(input.role) ? input.role : 'cashier';
  const gender: 'female' | 'male' =
    input.gender === 'female' ? 'female' : input.gender === 'male' ? 'male' : inferGenderFromStaff(undefined, name);
  const pin = String(input.pin || (role === 'cashier' ? DEFAULT_CASHIER_PIN : '')).trim();
  if (!name) throw Object.assign(new Error('Staff name is required.'), { statusCode: 400 });
  if (pin.length < 4 || pin.length > 32) throw Object.assign(new Error('PIN must be 4 to 32 characters.'), { statusCode: 400 });

  const idPrefix = role === 'admin' ? 'ADM' : role === 'manager' ? 'MGR' : 'CSH';
  const id = `${idPrefix}${Date.now().toString().slice(-4)}`;
  const { salt, hash } = hashPinScrypt(pin);
  const nowIso = new Date().toISOString();
  const orderRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 as nextOrder FROM staff_users').get() as { nextOrder: number };

  db.prepare(
    `INSERT INTO staff_users (id, sort_order, name, role, gender, finger_print_id, signature, pin_salt, pin_hash, active, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, 1, ?)`
  ).run(id, Number(orderRow?.nextOrder || 10), name, role, gender, `fp_${id.toLowerCase()}`, salt, hash, nowIso);

  const created = db.prepare(
    'SELECT id, name, role, gender, finger_print_id, signature, biometric_secret, active FROM staff_users WHERE id = ?'
  ).get(id) as any;
  return buildPublicStaffRow(created);
}

export function verifyBearerSession(authHeader: string | undefined): PublicStaffUser | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const decoded = verifyTokenSignature(token);
  if (!decoded) return null;

  const db = initDatabase();
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const session = db.prepare(
    'SELECT s.jti, s.expires_at, u.id, u.name, u.role, u.gender, u.finger_print_id, u.signature, u.biometric_secret, u.active FROM auth_sessions s JOIN staff_users u ON u.id = s.user_id WHERE s.jti = ? AND s.token_hash = ? AND u.active = 1'
  ).get(decoded.jti, tokenHash) as any;
  if (!session || Number(session.expires_at) <= Date.now()) return null;

  return buildPublicStaffRow(session);
}

export function revokeBearerSession(authHeader: string | undefined): void {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return;
  const token = authHeader.slice(7).trim();
  const decoded = verifyTokenSignature(token);
  if (!decoded) return;
  const db = initDatabase();
  db.prepare('DELETE FROM auth_sessions WHERE jti = ?').run(decoded.jti);
}

// ==================== WEBAUTHN MOBILE FINGERPRINT / PASSKEY HELPERS ====================

const webauthnChallenges = new Map<string, { challenge: string; userId: string; kind: 'register' | 'login'; exp: number }>();

function pruneWebauthnChallenges(): void {
  const now = Date.now();
  for (const [key, entry] of webauthnChallenges.entries()) {
    if (entry.exp <= now) webauthnChallenges.delete(key);
  }
}

export function getWebauthnCredentialCount(userId: string): number {
  const db = initDatabase();
  const row = db.prepare('SELECT COUNT(*) as cnt FROM webauthn_credentials WHERE user_id = ?').get(String(userId || '')) as { cnt: number };
  return Number(row?.cnt || 0);
}

export function createWebauthnRegisterOptions(userId: string, rpId: string): {
  challenge: string;
  rp: { name: string; id: string };
  user: { id: string; name: string; displayName: string };
  excludeCredentials: Array<{ id: string; type: 'public-key' }>;
  pubKeyCredParams: Array<{ type: 'public-key'; alg: number }>;
  authenticatorSelection: { authenticatorAttachment: 'platform'; userVerification: 'required'; residentKey: 'preferred' };
  timeout: number;
  attestation: 'none';
} {
  const db = initDatabase();
  const row = db.prepare('SELECT id, name, role, active FROM staff_users WHERE id = ? AND active = 1').get(String(userId || '')) as any;
  if (!row) {
    throw Object.assign(new Error('Staff account not found.'), { statusCode: 404 });
  }
  pruneWebauthnChallenges();
  const challenge = crypto.randomBytes(32).toString('base64url');
  webauthnChallenges.set(`reg:${row.id}`, {
    challenge,
    userId: String(row.id),
    kind: 'register',
    exp: Date.now() + 2 * 60 * 1000,
  });

  const existing = db.prepare('SELECT credential_id FROM webauthn_credentials WHERE user_id = ?').all(String(row.id)) as Array<{ credential_id: string }>;

  return {
    challenge,
    rp: { name: 'FreshMart POS', id: rpId },
    user: {
      id: Buffer.from(`freshmart:${row.id}`, 'utf8').toString('base64url'),
      name: `${row.id}@freshmart.local`,
      displayName: String(row.name),
    },
    excludeCredentials: existing.map((c) => ({ id: c.credential_id, type: 'public-key' as const })),
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },   // ES256 (Android Fingerprint / iOS Touch ID / Face ID)
      { type: 'public-key', alg: -257 }, // RS256 fallback
    ],
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      userVerification: 'required',
      residentKey: 'preferred',
    },
    timeout: 60000,
    attestation: 'none',
  };
}

export function verifyAndSaveWebauthnCredential(params: {
  userId: string;
  credentialId: string;
  clientDataJSON: string;
  publicKeySpki: string;
  alg?: number;
  deviceLabel?: string;
  expectedOrigin?: string;
}): { credentialId: string; count: number } {
  const db = initDatabase();
  pruneWebauthnChallenges();
  const key = `reg:${params.userId}`;
  const stored = webauthnChallenges.get(key);
  webauthnChallenges.delete(key);

  if (!stored || stored.kind !== 'register' || stored.exp <= Date.now()) {
    throw Object.assign(new Error('Fingerprint registration challenge expired. Try again.'), { statusCode: 400 });
  }
  const clientDataRaw = Buffer.from(String(params.clientDataJSON || ''), 'base64url').toString('utf8');
  const clientData = safeJsonParse<any>(clientDataRaw, null);
  if (!clientData || clientData.type !== 'webauthn.create' || clientData.challenge !== stored.challenge) {
    throw Object.assign(new Error('Invalid fingerprint registration response.'), { statusCode: 400 });
  }
  if (params.expectedOrigin && clientData.origin) {
    try {
      const gotHost = new URL(clientData.origin).hostname;
      const expHost = new URL(params.expectedOrigin).hostname;
      if (gotHost !== expHost) {
        throw Object.assign(new Error('Origin mismatch during fingerprint registration.'), { statusCode: 400 });
      }
    } catch (e: any) {
      if (e?.statusCode === 400) throw e;
    }
  }

  const credId = String(params.credentialId || '').trim();
  const spkiB64 = String(params.publicKeySpki || '').trim();
  if (!credId || !spkiB64) {
    throw Object.assign(new Error('Your browser did not return a public key. Please use Chrome/Safari on HTTPS.'), { statusCode: 400 });
  }

  // Validate SPKI public key parses cleanly in Node crypto
  const derBuf = Buffer.from(spkiB64, 'base64url');
  try {
    crypto.createPublicKey({ key: derBuf, format: 'der', type: 'spki' });
  } catch {
    throw Object.assign(new Error('Unsupported device biometric public key format.'), { statusCode: 400 });
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO webauthn_credentials (credential_id, user_id, public_key_spki, alg, sign_count, device_label, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT(credential_id) DO UPDATE SET public_key_spki = excluded.public_key_spki, alg = excluded.alg, device_label = excluded.device_label`
  ).run(
    credId,
    String(params.userId),
    spkiB64,
    Number(params.alg || -7),
    String(params.deviceLabel || 'Mobile Fingerprint').slice(0, 80),
    nowIso
  );

  return { credentialId: credId, count: getWebauthnCredentialCount(params.userId) };
}

export function createWebauthnLoginOptions(userId: string, rpId: string): {
  challenge: string;
  rpId: string;
  allowCredentials: Array<{ id: string; type: 'public-key'; transports: ['internal'] }>;
  userVerification: 'required';
  timeout: number;
} {
  const db = initDatabase();
  const creds = db.prepare('SELECT credential_id FROM webauthn_credentials WHERE user_id = ?').all(String(userId || '')) as Array<{ credential_id: string }>;
  if (creds.length === 0) {
    throw Object.assign(new Error('No mobile fingerprint registered for this staff account yet. Sign in with PIN (8989) once, then tap Register Fingerprint.'), { statusCode: 404 });
  }
  pruneWebauthnChallenges();
  const challenge = crypto.randomBytes(32).toString('base64url');
  webauthnChallenges.set(`log:${userId}`, {
    challenge,
    userId: String(userId),
    kind: 'login',
    exp: Date.now() + 2 * 60 * 1000,
  });

  return {
    challenge,
    rpId,
    allowCredentials: creds.map((c) => ({ id: c.credential_id, type: 'public-key' as const, transports: ['internal'] as ['internal'] })),
    userVerification: 'required',
    timeout: 60000,
  };
}

export function verifyWebauthnLoginAssertion(params: {
  userId: string;
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  expectedOrigin?: string;
  expectedRpId?: string;
}): { user: PublicStaffUser; token: string; expiresAt: number } | null {
  const db = initDatabase();
  pruneWebauthnChallenges();
  const key = `log:${params.userId}`;
  const storedChallenge = webauthnChallenges.get(key);
  webauthnChallenges.delete(key);

  if (!storedChallenge || storedChallenge.kind !== 'login' || storedChallenge.exp <= Date.now()) {
    return null;
  }

  const credRow = db.prepare(
    'SELECT credential_id, user_id, public_key_spki, alg, sign_count FROM webauthn_credentials WHERE credential_id = ? AND user_id = ?'
  ).get(String(params.credentialId || ''), String(params.userId || '')) as any;
  if (!credRow) return null;

  const clientDataBuf = Buffer.from(String(params.clientDataJSON || ''), 'base64url');
  const clientData = safeJsonParse<any>(clientDataBuf.toString('utf8'), null);
  if (!clientData || clientData.type !== 'webauthn.get' || clientData.challenge !== storedChallenge.challenge) {
    return null;
  }
  if (params.expectedOrigin && clientData.origin) {
    try {
      if (new URL(clientData.origin).hostname !== new URL(params.expectedOrigin).hostname) return null;
    } catch {}
  }

  const authDataBuf = Buffer.from(String(params.authenticatorData || ''), 'base64url');
  if (authDataBuf.length < 37) return null;

  // Verify RP ID hash if provided
  if (params.expectedRpId) {
    const rpHash = crypto.createHash('sha256').update(params.expectedRpId).digest();
    if (!crypto.timingSafeEqual(authDataBuf.subarray(0, 32), rpHash)) {
      return null;
    }
  }

  // Flags byte: bit 0 = UP (User Present), bit 2 = UV (User Verified)
  const flags = authDataBuf[32];
  const userPresent = Boolean(flags & 0x01);
  if (!userPresent) return null;

  const newSignCount = authDataBuf.readUInt32BE(33);
  const clientDataHash = crypto.createHash('sha256').update(clientDataBuf).digest();
  const signedPayload = Buffer.concat([authDataBuf, clientDataHash]);
  const sigBuf = Buffer.from(String(params.signature || ''), 'base64url');

  try {
    const pubKey = crypto.createPublicKey({
      key: Buffer.from(String(credRow.public_key_spki), 'base64url'),
      format: 'der',
      type: 'spki',
    });
    const verified = crypto.verify('sha256', signedPayload, pubKey, sigBuf);
    if (!verified) return null;
  } catch {
    return null;
  }

  if (newSignCount > 0 && credRow.sign_count > 0 && newSignCount <= credRow.sign_count) {
    return null;
  }
  if (newSignCount > 0) {
    db.prepare('UPDATE webauthn_credentials SET sign_count = ? WHERE credential_id = ?').run(newSignCount, credRow.credential_id);
  }

  const userRow = db.prepare(
    'SELECT id, name, role, gender, finger_print_id, signature, biometric_secret, active FROM staff_users WHERE id = ? AND active = 1'
  ).get(String(params.userId)) as any;
  if (!userRow) return null;

  const nowIso = new Date().toISOString();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const jti = crypto.randomUUID();
  const token = signToken({ uid: userRow.id, role: userRow.role, jti, exp: expiresAt });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(Date.now());
  db.prepare(
    'INSERT INTO auth_sessions (jti, user_id, role, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(jti, userRow.id, userRow.role, tokenHash, expiresAt, nowIso);

  return { user: buildPublicStaffRow(userRow, getWebauthnCredentialCount(userRow.id)), token, expiresAt };
}

// ==================== POS STATE SNAPSHOT ====================

export function getPosStateEnvelope(originHint?: string): { version: number; updatedAt: string | null; updatedBy?: string; state: Record<string, any> | null } {
  const db = initDatabase();
  const version = getMetaValue<number>(db, 'version', 0);
  const updatedAt = getMetaValue<string | null>(db, 'updatedAt', null);
  const updatedBy = getMetaValue<string>(db, 'updatedBy', 'server');

  const products = readCollectionTable(db, 'products');
  if (version === 0 && products.length === 0) {
    return { version: 0, updatedAt: null, state: null };
  }

  const rawHistory = readCollectionTable(db, 'sales');
  const securedHistory = rawHistory.map((tx: any) => enrichTransactionReceiptSecurity(db, tx, originHint));

  return {
    version,
    updatedAt,
    updatedBy,
    state: {
      products,
      customers: readCollectionTable(db, 'customers'),
      history: securedHistory,
      suppliers: readCollectionTable(db, 'suppliers'),
      purchaseOrders: readCollectionTable(db, 'purchase_orders'),
      transfers: readCollectionTable(db, 'transfers'),
      expenses: readCollectionTable(db, 'expenses'),
      debtors: readCollectionTable(db, 'debtors'),
      parkedCarts: readCollectionTable(db, 'parked_carts'),
      voidLogs: readCollectionTable(db, 'void_logs'),
      shiftHistory: readCollectionTable(db, 'shifts'),
      activeShift: getMetaValue<any>(db, 'activeShift', null),
      drawerDenominations: getMetaValue<any>(db, 'drawerDenominations', DEFAULT_DRAWER_DENOMS),
      bankTotal: getMetaValue<number>(db, 'bankTotal', 50000),
      lowStockThreshold: getMetaValue<number>(db, 'lowStockThreshold', 20),
      activeBranchId: getMetaValue<string>(db, 'activeBranchId', 'L1'),
      pricingMode: getMetaValue<string>(db, 'pricingMode', 'retail'),
      salesTotals: syncSalesTotalsInDb(db),
    },
  };
}

export function savePosStateEnvelope(
  incomingState: Record<string, any>,
  updatedBy: string,
  options?: { baseVersion?: number; force?: boolean }
): { version: number; updatedAt: string } {
  const db = initDatabase();
  db.exec('BEGIN IMMEDIATE');
  try {
    const currentVersion = getMetaValue<number>(db, 'version', 0);
    if (
      options?.baseVersion !== undefined &&
      !options?.force &&
      currentVersion > 0 &&
      Number(options.baseVersion) < currentVersion
    ) {
      throw Object.assign(
        new Error(`State conflict: till is on v${options.baseVersion}, server is on v${currentVersion}. Refresh before overwriting.`),
        { statusCode: 409, serverVersion: currentVersion }
      );
    }

    const nextVersion = currentVersion + 1;
    const nowIso = new Date().toISOString();
    writeFullStateInTx(db, incomingState, nextVersion, nowIso, updatedBy);
    db.exec('COMMIT');
    return { version: nextVersion, updatedAt: nowIso };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ==================== SSRF-HARDENED KRA eTIMS (VSCU/OSCU) ENGINE ====================

function isPrivateOrDisallowedIp(ip: string): boolean {
  const clean = String(ip || '').trim().toLowerCase();
  if (!clean) return true;
  if (clean === '::1' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80')) return true;
  if (clean.startsWith('::ffff:')) {
    return isPrivateOrDisallowedIp(clean.slice(7));
  }
  const ipv4Match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  return false;
}

export async function validateExternalVscuUrl(rawUrl: string): Promise<URL> {
  const trimmed = String(rawUrl || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw Object.assign(new Error('Invalid eTIMS VSCU URL format.'), { statusCode: 400 });
  }
  if (parsed.protocol !== 'https:') {
    throw Object.assign(new Error('eTIMS VSCU endpoint must use HTTPS.'), { statusCode: 400 });
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw Object.assign(new Error('Private or localhost eTIMS endpoints are disallowed.'), { statusCode: 400 });
  }
  if (net.isIP(host) && isPrivateOrDisallowedIp(host)) {
    throw Object.assign(new Error('Private network IP addresses are disallowed for eTIMS endpoints.'), { statusCode: 400 });
  }
  try {
    const resolved = await dns.lookup(host, { all: true });
    for (const addr of resolved) {
      if (isPrivateOrDisallowedIp(addr.address)) {
        throw Object.assign(new Error('Resolved eTIMS host points to a private/disallowed network address.'), { statusCode: 400 });
      }
    }
  } catch (err: any) {
    if (err?.statusCode) throw err;
    throw Object.assign(new Error(`Unable to resolve eTIMS host: ${err?.message || 'DNS error'}`), { statusCode: 400 });
  }
  return parsed;
}

export function getEtimsStatus(): EtimsConfig & { submissionsCount: number; cmcKeyConfigured: boolean } {
  const db = initDatabase();
  const envUrl = (process.env.ETIMS_VSCU_URL || '').trim();
  const cfg = getMetaValue<Partial<EtimsConfig>>(db, 'etimsConfig', {});
  const effectiveUrl = envUrl || cfg.vscuUrl || '';
  const mode: EtimsConfig['mode'] = effectiveUrl ? 'vscu-live' : (cfg.mode === 'vscu-live' && cfg.vscuUrl ? 'vscu-live' : 'local-scu-signed');

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM etims_submissions').get() as { cnt: number };
  const lastRow = db.prepare('SELECT cuin, created_at FROM etims_submissions ORDER BY id DESC LIMIT 1').get() as { cuin?: string; created_at?: string } | undefined;

  return {
    mode,
    vscuUrl: effectiveUrl,
    tin: cfg.tin || 'P051234567Z',
    bhfId: cfg.bhfId || '00',
    scuIdPrefix: cfg.scuIdPrefix || 'KRAMW0112026',
    lastSignedAt: lastRow?.created_at || cfg.lastSignedAt || null,
    lastCuin: lastRow?.cuin || cfg.lastCuin || null,
    submissionsCount: Number(countRow?.cnt || 0),
    cmcKeyConfigured: Boolean((process.env.ETIMS_CMC_KEY || '').trim()),
  };
}

export async function updateEtimsConfig(patch: { vscuUrl?: string; tin?: string; bhfId?: string }): Promise<ReturnType<typeof getEtimsStatus>> {
  const db = initDatabase();
  const current = getMetaValue<Partial<EtimsConfig>>(db, 'etimsConfig', {});
  const nextUrl = patch.vscuUrl !== undefined ? String(patch.vscuUrl || '').trim() : (current.vscuUrl || '');
  if (nextUrl) {
    await validateExternalVscuUrl(nextUrl);
  }
  const nextCfg: EtimsConfig = {
    mode: nextUrl || (process.env.ETIMS_VSCU_URL || '').trim() ? 'vscu-live' : 'local-scu-signed',
    vscuUrl: nextUrl,
    tin: String(patch.tin || current.tin || 'P051234567Z').trim().toUpperCase().slice(0, 15),
    bhfId: String(patch.bhfId || current.bhfId || '00').trim().slice(0, 4),
    scuIdPrefix: current.scuIdPrefix || 'KRAMW0112026',
    lastSignedAt: current.lastSignedAt || null,
    lastCuin: current.lastCuin || null,
  };
  setMetaValue(db, 'etimsConfig', nextCfg);
  return getEtimsStatus();
}

export async function signEtimsInvoice(invoice: {
  txId: string;
  branchCode?: string;
  total: number;
  taxAmount?: number;
  netSubtotal?: number;
  items?: any[];
  paymentMethod?: string;
  cashierName?: string;
  customerName?: string;
  customerTaxPin?: string;
}): Promise<{
  cuin: string;
  scuId: string;
  fiscalSerial: string;
  fiscalHash: string;
  signature: string;
  mode: 'vscu-live' | 'local-scu-signed';
  verifyUrl: string;
  signedAt: string;
  vscuStatus?: string;
}> {
  const db = initDatabase();
  const status = getEtimsStatus();
  const txId = String(invoice.txId || `TRX-${Date.now().toString().slice(-6)}`);
  const numId = txId.replace(/\D/g, '').padStart(6, '0').slice(-6);
  const bCode = String(invoice.branchCode || 'CBD-01').replace(/\D/g, '').padStart(3, '0') || '001';
  const scuId = `${status.scuIdPrefix}${bCode}`;
  const cuin = `01100422026${numId}`;
  const total = Number(invoice.total || 0);
  const vat = Number(invoice.taxAmount || 0);
  const net = Number(invoice.netSubtotal ?? Math.max(0, total - vat));
  const nowIso = new Date().toISOString();

  const cmcKey = (process.env.ETIMS_CMC_KEY || '').trim() || getSessionSecret();
  const signMaterial = `${status.tin}|${status.bhfId}|${txId}|${cuin}|${total.toFixed(2)}|${vat.toFixed(2)}|${nowIso}`;
  const hmacHex = crypto.createHmac('sha256', cmcKey).update(signMaterial).digest('hex').toUpperCase();
  const fiscalHash = `${hmacHex.slice(0, 8)}-${hmacHex.slice(8, 16)}-${hmacHex.slice(16, 24)}`;
  const fiscalSerial = `KRA${Date.now().toString().slice(-8)}ETR`;

  let finalCuin = cuin;
  let finalScu = scuId;
  let finalSig = hmacHex.slice(0, 24);
  let usedMode: 'vscu-live' | 'local-scu-signed' = 'local-scu-signed';
  let vscuStatus = 'Signed locally via HMAC-SHA256 SCU Emulation';

  if (status.vscuUrl) {
    try {
      const parsedBase = await validateExternalVscuUrl(status.vscuUrl);
      const endpoint = new URL('/trnsSales/saveSales', parsedBase).toString();
      const vscuPayload = {
        tin: status.tin,
        bhfId: status.bhfId,
        invcNo: parseInt(numId, 10) || 1,
        orgInvcNo: 0,
        custTin: invoice.customerTaxPin || null,
        custNm: invoice.customerName || 'Walk-in Customer',
        salesTyCd: 'N',
        rcptTyCd: 'S',
        pmtTyCd: String(invoice.paymentMethod || '').toLowerCase().includes('cash') ? '01' : '04',
        salesSttsCd: '02',
        cfmDt: nowIso.replace(/[-:TZ.]/g, '').slice(0, 14),
        salesDt: nowIso.slice(0, 10).replace(/-/g, ''),
        totItemCnt: Array.isArray(invoice.items) ? invoice.items.length : 1,
        taxblAmtA: Number(net.toFixed(2)),
        taxAmtA: Number(vat.toFixed(2)),
        totAmt: Number(total.toFixed(2)),
        regrId: invoice.cashierName || 'POS-001',
        itemList: (invoice.items || []).map((it, idx) => ({
          itemSeq: idx + 1,
          itemCd: it.sku || String(it.id),
          itemNm: it.name,
          qty: Number(it.quantity || 1),
          prc: Number(it.price || 0),
          splyAmt: Number((Number(it.price || 0) * Number(it.quantity || 1)).toFixed(2)),
          taxTyCd: it.taxClass || 'A',
        })),
      };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.ETIMS_CMC_KEY ? { cmcKey: process.env.ETIMS_CMC_KEY } : {}),
        },
        body: JSON.stringify(vscuPayload),
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      });

      const json = (await resp.json().catch(() => ({}))) as Record<string, any>;
      if (resp.ok && (json.resultCd === '000' || json.cuin || json.data?.sdcId)) {
        finalCuin = String(json.cuin || json.data?.rcptNo || finalCuin);
        finalScu = String(json.data?.sdcId || finalScu);
        finalSig = String(json.data?.rcptSign || json.data?.intrlData || finalSig);
        usedMode = 'vscu-live';
        vscuStatus = `VSCU HTTP ${resp.status} (${json.resultMsg || 'Succeeded'})`;
      } else {
        vscuStatus = `VSCU HTTP ${resp.status} fallback to SCU (${json.resultMsg || resp.statusText})`;
      }
    } catch (err: any) {
      vscuStatus = `VSCU unreachable fallback (${err?.message || 'network'})`;
    }
  }

  const verifyUrl = `https://etims.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=${status.tin}01${finalCuin}&Amt=${total.toFixed(2)}`;
  const record = {
    cuin: finalCuin,
    scuId: finalScu,
    fiscalSerial,
    fiscalHash,
    signature: finalSig,
    mode: usedMode,
    verifyUrl,
    signedAt: nowIso,
    vscuStatus,
  };

  db.prepare(
    `INSERT INTO etims_submissions (tx_id, cuin, scu_id, fiscal_serial, fiscal_hash, mode, status, total, tax_amount, response_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(txId, finalCuin, finalScu, fiscalSerial, fiscalHash, usedMode, vscuStatus, total, vat, JSON.stringify(record), nowIso);

  return record;
}

// ==================== ATOMIC ACID TRANSACTIONAL OPERATIONS ====================

export function executeSaleTx(payload: {
  transaction: Record<string, any>;
  branchId: string;
  cashDelta: number;
  bankDelta: number;
  isCreditSale?: boolean;
  customerId?: string | null;
  customerPointsAfter?: number;
  customerTierAfter?: string;
  lastVisitAfter?: string;
  debtorRecord?: Record<string, any> | null;
  shiftDeltas?: Record<string, number>;
  updatedBy: string;
  originHint?: string;
}): { version: number; updatedAt: string; state: Record<string, any>; transaction: Record<string, any> } {
  const db = initDatabase();
  const rawTx = payload.transaction;
  if (!rawTx || !rawTx.id || !Array.isArray(rawTx.items)) {
    throw Object.assign(new Error('Invalid sale transaction payload.'), { statusCode: 400 });
  }
  const tx = enrichTransactionReceiptSecurity(db, rawTx, payload.originHint);
  const branchId = String(payload.branchId || tx.branchId || 'L1');
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    // Idempotency guard: if an offline retry submits a sale ID already persisted, return it without double-charging stock or totals
    const existingSaleRow = db.prepare('SELECT data_json FROM sales WHERE id = ?').get(String(tx.id)) as { data_json?: string } | undefined;
    if (existingSaleRow?.data_json) {
      db.exec('COMMIT');
      const existingTx = safeJsonParse<Record<string, any>>(existingSaleRow.data_json, tx);
      const envelope = getPosStateEnvelope(payload.originHint);
      return { version: envelope.version, updatedAt: envelope.updatedAt || nowIso, state: envelope.state || {}, transaction: existingTx };
    }

    // 1. Validate & atomically deduct stock per sold item inside SQLite lock
    for (const item of tx.items) {
      const prodRow = db.prepare('SELECT id, name, branch_stock_json, stock, data_json FROM products WHERE id = ?').get(String(item.id)) as any;
      if (!prodRow) continue;
      const prodObj = safeJsonParse<any>(prodRow.data_json, {});
      const branchStock = safeJsonParse<Record<string, number>>(prodRow.branch_stock_json, prodObj.branchStock || {});
      const currentAvail = getBranchStockValue({ ...prodObj, branchStock, stock: prodRow.stock }, branchId);
      const deductQty = Number(item.quantity || 1) * Number(item.stockUnitsPerQty || 1);

      if (deductQty > currentAvail + 0.0001) {
        throw Object.assign(
          new Error(`Insufficient stock in branch ${branchId} for "${prodRow.name}" (available: ${currentAvail}, requested: ${deductQty}).`),
          { statusCode: 409 }
        );
      }

      const nextAvail = Math.max(0, Math.round((currentAvail - deductQty) * 1000) / 1000);
      const nextBranchStock: Record<string, number> = {
        L1: getBranchStockValue({ ...prodObj, branchStock }, 'L1'),
        L2: getBranchStockValue({ ...prodObj, branchStock }, 'L2'),
        L3: getBranchStockValue({ ...prodObj, branchStock }, 'L3'),
        ...branchStock,
        [branchId]: nextAvail,
      };
      const updatedProd = { ...prodObj, branchStock: nextBranchStock, stock: nextBranchStock[branchId] ?? nextAvail };
      db.prepare('UPDATE products SET stock = ?, branch_stock_json = ?, data_json = ? WHERE id = ?').run(
        updatedProd.stock,
        JSON.stringify(nextBranchStock),
        JSON.stringify(updatedProd),
        String(item.id)
      );
    }

    // 2. Insert receipt at top of sales history (shift sort_order by +1)
    db.prepare('UPDATE sales SET sort_order = sort_order + 1').run();
    db.prepare(
      'INSERT INTO sales (id, sort_order, created_at, branch_id, cashier_id, total, status, cuin, data_json) VALUES (?, 0, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      String(tx.id),
      String(tx.date || nowIso),
      branchId,
      String(tx.cashierId || ''),
      Number(tx.total || 0),
      String(tx.status || 'paid'),
      String(tx.etims?.cuin || ''),
      JSON.stringify(tx)
    );

    // 3. Update customer loyalty / tier / lastVisit / credit balance
    if (payload.customerId) {
      const custRow = db.prepare('SELECT data_json FROM customers WHERE id = ?').get(String(payload.customerId)) as { data_json?: string } | undefined;
      if (custRow?.data_json) {
        const cust = safeJsonParse<any>(custRow.data_json, null);
        if (cust) {
          cust.points = Math.max(0, Number(payload.customerPointsAfter ?? cust.points ?? 0));
          if (payload.customerTierAfter && ['Bronze', 'Silver', 'Gold', 'VIP'].includes(String(payload.customerTierAfter))) {
            cust.tier = String(payload.customerTierAfter);
          }
          if (payload.lastVisitAfter) {
            cust.lastVisit = String(payload.lastVisitAfter);
          }
          if (payload.isCreditSale) {
            cust.creditBalance = Math.round(((Number(cust.creditBalance) || 0) + Number(tx.total || 0)) * 100) / 100;
          }
          db.prepare('UPDATE customers SET data_json = ? WHERE id = ?').run(JSON.stringify(cust), String(payload.customerId));
        }
      }
    }

    // 4. Add debtor ledger entry for Credit Account sales
    if (payload.isCreditSale && payload.debtorRecord) {
      db.prepare('UPDATE debtors SET sort_order = sort_order + 1').run();
      db.prepare('INSERT INTO debtors (id, sort_order, status, data_json) VALUES (?, 0, ?, ?)').run(
        String(payload.debtorRecord.id),
        String(payload.debtorRecord.status || 'active'),
        JSON.stringify(payload.debtorRecord)
      );
    }

    // 5. Update drawer denominations and/or bank balance
    if (Number(payload.cashDelta || 0) !== 0) {
      const denoms = getMetaValue<Record<string, number>>(db, 'drawerDenominations', DEFAULT_DRAWER_DENOMS);
      const nextDenoms = applyCashDelta(denoms, Number(payload.cashDelta));
      setMetaValue(db, 'drawerDenominations', nextDenoms, nowIso);
    }
    if (Number(payload.bankDelta || 0) !== 0) {
      const curBank = getMetaValue<number>(db, 'bankTotal', 50000);
      setMetaValue(db, 'bankTotal', Math.max(0, Math.round((curBank + Number(payload.bankDelta)) * 100) / 100), nowIso);
    }

    // 6. Update active shift totals
    const activeShift = getMetaValue<any>(db, 'activeShift', null);
    if (activeShift && payload.shiftDeltas) {
      const nextShift = { ...activeShift };
      for (const [k, delta] of Object.entries(payload.shiftDeltas)) {
        nextShift[k] = Number(nextShift[k] || 0) + Number(delta || 0);
      }
      setMetaValue(db, 'activeShift', nextShift, nowIso);
    }

    // 7. Atomically accumulate every shilling sold into the persistent salesTotals ledger
    accumulateSaleIntoTotals(db, tx, nowIso);

    const nextVersion = getMetaValue<number>(db, 'version', 0) + 1;
    setMetaValue(db, 'version', nextVersion, nowIso);
    setMetaValue(db, 'updatedAt', nowIso, nowIso);
    setMetaValue(db, 'updatedBy', payload.updatedBy, nowIso);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const envelope = getPosStateEnvelope(payload.originHint);
  return { version: envelope.version, updatedAt: envelope.updatedAt || nowIso, state: envelope.state || {}, transaction: tx };
}

export function executeRefundTx(payload: {
  transactionId: string;
  returnedItems: Array<{ id: number | string; name: string; price: number; qty: number }>;
  refundAmount: number;
  refundMethod: string;
  reason: string;
  exchangeToCart?: boolean;
  approvedBy: string;
  cashier: string;
}): { version: number; updatedAt: string; state: Record<string, any> } {
  const db = initDatabase();
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const saleRow = db.prepare('SELECT data_json FROM sales WHERE id = ?').get(String(payload.transactionId)) as { data_json?: string } | undefined;
    if (!saleRow?.data_json) {
      throw Object.assign(new Error('Receipt not found for refund.'), { statusCode: 404 });
    }
    const tx = safeJsonParse<any>(saleRow.data_json, {});
    const targetBranch = String(tx.branchId || 'L1');

    // 1. Restore returned quantities to branch stock
    for (const r of payload.returnedItems || []) {
      const origItem = (tx.items || []).find((i: any) => String(i.id) === String(r.id));
      const mult = Number(origItem?.stockUnitsPerQty || 1);
      const restoreQty = Number(r.qty || 0) * mult;
      if (restoreQty <= 0) continue;

      const prodRow = db.prepare('SELECT branch_stock_json, stock, data_json FROM products WHERE id = ?').get(String(r.id)) as any;
      if (prodRow) {
        const prodObj = safeJsonParse<any>(prodRow.data_json, {});
        const branchStock = safeJsonParse<Record<string, number>>(prodRow.branch_stock_json, prodObj.branchStock || {});
        const curAvail = getBranchStockValue({ ...prodObj, branchStock, stock: prodRow.stock }, targetBranch);
        const nextAvail = Math.round((curAvail + restoreQty) * 1000) / 1000;
        const nextBranchStock = { ...branchStock, [targetBranch]: nextAvail };
        const updatedProd = { ...prodObj, branchStock: nextBranchStock, stock: nextBranchStock[targetBranch] };
        db.prepare('UPDATE products SET stock = ?, branch_stock_json = ?, data_json = ? WHERE id = ?').run(
          updatedProd.stock,
          JSON.stringify(nextBranchStock),
          JSON.stringify(updatedProd),
          String(r.id)
        );
      }
    }

    // 2. Update sales receipt status & returnedQty
    const updatedItems = (tx.items || []).map((item: any) => {
      const ret = (payload.returnedItems || []).find((r) => String(r.id) === String(item.id));
      if (!ret) return item;
      return { ...item, returnedQty: (item.returnedQty || 0) + ret.qty };
    });
    const allReturned = updatedItems.length > 0 && updatedItems.every((i: any) => (i.returnedQty || 0) >= (i.quantity || 1));
    const updatedTx = {
      ...tx,
      items: updatedItems,
      refundedAmount: (tx.refundedAmount || 0) + Number(payload.refundAmount || 0),
      status: allReturned ? 'refunded' : 'partial_refund',
    };
    db.prepare('UPDATE sales SET status = ?, data_json = ? WHERE id = ?').run(
      updatedTx.status,
      JSON.stringify(updatedTx),
      String(payload.transactionId)
    );

    // 3. Deduct drawer or bank
    const isCashRefund = payload.refundMethod === 'Cash';
    if (isCashRefund && payload.refundAmount > 0) {
      const denoms = getMetaValue<Record<string, number>>(db, 'drawerDenominations', DEFAULT_DRAWER_DENOMS);
      setMetaValue(db, 'drawerDenominations', applyCashDelta(denoms, -payload.refundAmount), nowIso);
    } else if (payload.refundMethod !== 'Store Exchange' && payload.refundAmount > 0) {
      const curBank = getMetaValue<number>(db, 'bankTotal', 50000);
      setMetaValue(db, 'bankTotal', Math.max(0, curBank - payload.refundAmount), nowIso);
    }

    // 4. Update active shift & append void audit log
    const activeShift = getMetaValue<any>(db, 'activeShift', null);
    if (activeShift) {
      setMetaValue(
        db,
        'activeShift',
        {
          ...activeShift,
          refundsTotal: Number(activeShift.refundsTotal || 0) + Number(payload.refundAmount || 0),
          cashRefundsTotal: Number(activeShift.cashRefundsTotal || 0) + (isCashRefund ? Number(payload.refundAmount || 0) : 0),
        },
        nowIso
      );
    }

    const itemsSummary = (payload.returnedItems || []).map((r) => `${r.qty}x ${r.name}`).join(', ');
    const auditLog = {
      id: `AUD-${Date.now().toString().slice(-6)}`,
      timestamp: nowIso,
      type: payload.exchangeToCart ? 'Item Exchange' : 'Partial / Item Refund',
      refId: payload.transactionId,
      reason: `${payload.reason} (${payload.refundMethod})`,
      itemsSummary,
      amount: payload.refundAmount,
      cashier: payload.cashier,
      approvedBy: payload.approvedBy,
    };
    db.prepare('UPDATE void_logs SET sort_order = sort_order + 1').run();
    db.prepare('INSERT INTO void_logs (id, sort_order, data_json) VALUES (?, 0, ?)').run(auditLog.id, JSON.stringify(auditLog));

    // 5. Reflect refund inside the persistent cumulative salesTotals ledger
    accumulateRefundIntoTotals(db, Number(payload.refundAmount || 0), String(payload.refundMethod || ''), nowIso, String(tx.date || ''));

    const nextVersion = getMetaValue<number>(db, 'version', 0) + 1;
    setMetaValue(db, 'version', nextVersion, nowIso);
    setMetaValue(db, 'updatedAt', nowIso, nowIso);
    setMetaValue(db, 'updatedBy', payload.approvedBy, nowIso);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const envelope = getPosStateEnvelope();
  return { version: envelope.version, updatedAt: envelope.updatedAt || nowIso, state: envelope.state || {} };
}

export function executePoReceiveTx(payload: {
  po: Record<string, any>;
  targetBranchId: string;
  logExpense?: boolean;
  updatedBy: string;
}): { version: number; updatedAt: string; state: Record<string, any> } {
  const db = initDatabase();
  const po = payload.po;
  const branchId = String(payload.targetBranchId || 'L1');
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    // Prevent double-receiving an already received PO
    const existingPo = db.prepare('SELECT status, data_json FROM purchase_orders WHERE id = ?').get(String(po.id)) as any;
    if (existingPo && existingPo.status === 'Received') {
      throw Object.assign(new Error(`Purchase Order ${po.id} has already been received.`), { statusCode: 409 });
    }

    const nextPo = { ...po, status: 'Received', receivedAt: po.receivedAt || nowIso };
    if (existingPo) {
      db.prepare('UPDATE purchase_orders SET status = ?, data_json = ? WHERE id = ?').run('Received', JSON.stringify(nextPo), String(po.id));
    } else {
      db.prepare('UPDATE purchase_orders SET sort_order = sort_order + 1').run();
      db.prepare('INSERT INTO purchase_orders (id, sort_order, status, data_json) VALUES (?, 0, ?, ?)').run(
        String(po.id),
        'Received',
        JSON.stringify(nextPo)
      );
    }

    for (const it of po.items || []) {
      const qty = Number(it.qty || 0);
      if (qty <= 0) continue;
      const prodRow = db.prepare('SELECT branch_stock_json, stock, data_json FROM products WHERE id = ?').get(String(it.id)) as any;
      if (prodRow) {
        const prodObj = safeJsonParse<any>(prodRow.data_json, {});
        const branchStock = safeJsonParse<Record<string, number>>(prodRow.branch_stock_json, prodObj.branchStock || {});
        const curAvail = getBranchStockValue({ ...prodObj, branchStock, stock: prodRow.stock }, branchId);
        const nextAvail = Math.round((curAvail + qty) * 1000) / 1000;
        const nextBranchStock = { ...branchStock, [branchId]: nextAvail };
        const updatedProd = { ...prodObj, branchStock: nextBranchStock, stock: nextBranchStock[branchId] };
        db.prepare('UPDATE products SET stock = ?, branch_stock_json = ?, data_json = ? WHERE id = ?').run(
          updatedProd.stock,
          JSON.stringify(nextBranchStock),
          JSON.stringify(updatedProd),
          String(it.id)
        );
      }
    }

    if (payload.logExpense && Number(po.total || 0) > 0) {
      const supplierName = typeof po.supplier === 'object' ? po.supplier?.name : po.supplier;
      const exp = {
        id: Date.now(),
        desc: `PO Receipt ${po.id} (${supplierName || 'Supplier'})`,
        category: 'Inventory',
        amount: Number(po.total || 0),
        date: nowIso.split('T')[0],
      };
      db.prepare('UPDATE expenses SET sort_order = sort_order + 1').run();
      db.prepare('INSERT INTO expenses (id, sort_order, data_json) VALUES (?, 0, ?)').run(String(exp.id), JSON.stringify(exp));
    }

    const nextVersion = getMetaValue<number>(db, 'version', 0) + 1;
    setMetaValue(db, 'version', nextVersion, nowIso);
    setMetaValue(db, 'updatedAt', nowIso, nowIso);
    setMetaValue(db, 'updatedBy', payload.updatedBy, nowIso);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const envelope = getPosStateEnvelope();
  return { version: envelope.version, updatedAt: envelope.updatedAt || nowIso, state: envelope.state || {} };
}

export function executeTransferReceiveTx(payload: {
  transfer: Record<string, any>;
  updatedBy: string;
}): { version: number; updatedAt: string; state: Record<string, any> } {
  const db = initDatabase();
  const tr = payload.transfer;
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const existingTr = db.prepare('SELECT status, data_json FROM transfers WHERE id = ?').get(String(tr.id)) as any;
    if (existingTr && existingTr.status === 'Completed') {
      throw Object.assign(new Error(`Transfer ${tr.id} was already received.`), { statusCode: 409 });
    }
    const nextTr = { ...tr, status: 'Completed', receivedAt: tr.receivedAt || nowIso };
    if (existingTr) {
      db.prepare('UPDATE transfers SET status = ?, data_json = ? WHERE id = ?').run('Completed', JSON.stringify(nextTr), String(tr.id));
    } else {
      db.prepare('UPDATE transfers SET sort_order = sort_order + 1').run();
      db.prepare('INSERT INTO transfers (id, sort_order, status, data_json) VALUES (?, 0, ?, ?)').run(String(tr.id), 'Completed', JSON.stringify(nextTr));
    }

    const destBranch = String(tr.toId || 'L2');
    for (const it of tr.itemDetails || []) {
      const qty = Number(it.quantity || 0);
      if (qty <= 0) continue;
      const prodRow = db.prepare('SELECT branch_stock_json, stock, data_json FROM products WHERE id = ?').get(String(it.id)) as any;
      if (prodRow) {
        const prodObj = safeJsonParse<any>(prodRow.data_json, {});
        const branchStock = safeJsonParse<Record<string, number>>(prodRow.branch_stock_json, prodObj.branchStock || {});
        const curAvail = getBranchStockValue({ ...prodObj, branchStock, stock: prodRow.stock }, destBranch);
        const nextAvail = Math.round((curAvail + qty) * 1000) / 1000;
        const nextBranchStock = { ...branchStock, [destBranch]: nextAvail };
        const updatedProd = { ...prodObj, branchStock: nextBranchStock, stock: nextBranchStock[destBranch] };
        db.prepare('UPDATE products SET stock = ?, branch_stock_json = ?, data_json = ? WHERE id = ?').run(
          updatedProd.stock,
          JSON.stringify(nextBranchStock),
          JSON.stringify(updatedProd),
          String(it.id)
        );
      }
    }

    const nextVersion = getMetaValue<number>(db, 'version', 0) + 1;
    setMetaValue(db, 'version', nextVersion, nowIso);
    setMetaValue(db, 'updatedAt', nowIso, nowIso);
    setMetaValue(db, 'updatedBy', payload.updatedBy, nowIso);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const envelope = getPosStateEnvelope();
  return { version: envelope.version, updatedAt: envelope.updatedAt || nowIso, state: envelope.state || {} };
}

export function executeDebtorPaymentTx(payload: {
  debtorId: string | number;
  amount: number;
  method: string;
  customerId?: string | null;
  customerPhone?: string;
  updatedBy: string;
}): { version: number; updatedAt: string; state: Record<string, any> } {
  const db = initDatabase();
  const paid = Math.max(0, Number(payload.amount || 0));
  if (paid <= 0) throw Object.assign(new Error('Payment amount must be positive.'), { statusCode: 400 });
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const debRow = db.prepare('SELECT data_json FROM debtors WHERE id = ?').get(String(payload.debtorId)) as any;
    if (debRow?.data_json) {
      const deb = safeJsonParse<any>(debRow.data_json, {});
      const remaining = Math.max(0, Math.round((Number(deb.amount || 0) - paid) * 100) / 100);
      const nextDeb = {
        ...deb,
        amount: remaining,
        status: remaining <= 0 ? 'paid' : deb.status,
        lastPaymentAt: nowIso,
      };
      db.prepare('UPDATE debtors SET status = ?, data_json = ? WHERE id = ?').run(nextDeb.status, JSON.stringify(nextDeb), String(payload.debtorId));
    }

    if (payload.method === 'Cash') {
      const denoms = getMetaValue<Record<string, number>>(db, 'drawerDenominations', DEFAULT_DRAWER_DENOMS);
      setMetaValue(db, 'drawerDenominations', applyCashDelta(denoms, paid), nowIso);
    } else {
      const curBank = getMetaValue<number>(db, 'bankTotal', 50000);
      setMetaValue(db, 'bankTotal', curBank + paid, nowIso);
    }

    if (payload.customerId || payload.customerPhone) {
      const customers = readCollectionTable<any>(db, 'customers');
      const nextCustomers = customers.map((c) => {
        if ((payload.customerId && String(c.id) === String(payload.customerId)) || (payload.customerPhone && c.phone === payload.customerPhone)) {
          return {
            ...c,
            creditBalance: Math.max(0, Math.round(((Number(c.creditBalance) || 0) - paid) * 100) / 100),
          };
        }
        return c;
      });
      replaceCollectionTable(db, 'customers', nextCustomers);
    }

    const nextVersion = getMetaValue<number>(db, 'version', 0) + 1;
    setMetaValue(db, 'version', nextVersion, nowIso);
    setMetaValue(db, 'updatedAt', nowIso, nowIso);
    setMetaValue(db, 'updatedBy', payload.updatedBy, nowIso);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const envelope = getPosStateEnvelope();
  return { version: envelope.version, updatedAt: envelope.updatedAt || nowIso, state: envelope.state || {} };
}

export function executeDrawerMovementTx(payload: {
  type: 'payin' | 'safedrop';
  amount: number;
  note?: string;
  updatedBy: string;
}): { version: number; updatedAt: string; state: Record<string, any> } {
  const db = initDatabase();
  const amt = Math.round(Number(payload.amount || 0));
  if (amt <= 0) throw Object.assign(new Error('Amount must be greater than zero.'), { statusCode: 400 });
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const denoms = getMetaValue<Record<string, number>>(db, 'drawerDenominations', DEFAULT_DRAWER_DENOMS);
    const delta = payload.type === 'payin' ? amt : -amt;
    setMetaValue(db, 'drawerDenominations', applyCashDelta(denoms, delta), nowIso);

    const activeShift = getMetaValue<any>(db, 'activeShift', null);
    if (activeShift) {
      setMetaValue(
        db,
        'activeShift',
        {
          ...activeShift,
          payInsTotal: Number(activeShift.payInsTotal || 0) + (payload.type === 'payin' ? amt : 0),
          safeDropsTotal: Number(activeShift.safeDropsTotal || 0) + (payload.type === 'safedrop' ? amt : 0),
        },
        nowIso
      );
    }

    const nextVersion = getMetaValue<number>(db, 'version', 0) + 1;
    setMetaValue(db, 'version', nextVersion, nowIso);
    setMetaValue(db, 'updatedAt', nowIso, nowIso);
    setMetaValue(db, 'updatedBy', payload.updatedBy, nowIso);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const envelope = getPosStateEnvelope();
  return { version: envelope.version, updatedAt: envelope.updatedAt || nowIso, state: envelope.state || {} };
}

export function executeShiftCloseTx(payload: {
  countedCash: number;
  blindCounts: Record<string, any>;
  handoverTo?: string;
  notes?: string;
  cashierName: string;
  cashDrawerTotalFallback?: number;
}): { closedReport: Record<string, any>; version: number; updatedAt: string; state: Record<string, any> } {
  const db = initDatabase();
  const nowIso = new Date().toISOString();
  let closedReport: Record<string, any> = {};

  db.exec('BEGIN IMMEDIATE');
  try {
    const activeShift = getMetaValue<any>(db, 'activeShift', null) || {
      id: `SHF-${Date.now().toString().slice(-6)}`,
      cashierName: payload.cashierName || 'Admin',
      openedAt: nowIso,
      openingFloat: Number(payload.cashDrawerTotalFallback || 0),
      salesCount: 0,
      cashSalesTotal: 0,
      mpesaSalesTotal: 0,
      cardSalesTotal: 0,
      bankSalesTotal: 0,
      creditSalesTotal: 0,
      grossSalesTotal: 0,
      payInsTotal: 0,
      safeDropsTotal: 0,
      refundsTotal: 0,
      cashRefundsTotal: 0,
    };

    const expectedCash = Math.max(
      0,
      Number(activeShift.openingFloat || 0) +
        Number(activeShift.cashSalesTotal || 0) +
        Number(activeShift.payInsTotal || 0) -
        Number(activeShift.safeDropsTotal || 0) -
        Number(activeShift.cashRefundsTotal || 0)
    );
    const variance = Math.round((Number(payload.countedCash || 0) - expectedCash) * 100) / 100;
    closedReport = {
      ...activeShift,
      closedAt: nowIso,
      expectedCash,
      countedCash: Number(payload.countedCash || 0),
      variance,
      blindCounts: payload.blindCounts || {},
      handoverTo: payload.handoverTo || '',
      notes: payload.notes || '',
    };

    db.prepare('UPDATE shifts SET sort_order = sort_order + 1').run();
    db.prepare('INSERT INTO shifts (id, sort_order, closed_at, data_json) VALUES (?, 0, ?, ?)').run(
      String(closedReport.id),
      nowIso,
      JSON.stringify(closedReport)
    );
    setMetaValue(db, 'activeShift', null, nowIso);

    const nextVersion = getMetaValue<number>(db, 'version', 0) + 1;
    setMetaValue(db, 'version', nextVersion, nowIso);
    setMetaValue(db, 'updatedAt', nowIso, nowIso);
    setMetaValue(db, 'updatedBy', payload.cashierName || 'POS-001', nowIso);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const envelope = getPosStateEnvelope();
  return { closedReport, version: envelope.version, updatedAt: envelope.updatedAt || nowIso, state: envelope.state || {} };
}

// ==================== DIGITAL RECEIPT PUBLIC VERIFICATION & REPORTS ====================

const BRANCH_ADDRESS_BOOK: Record<string, { branchName: string; branchCode: string; address: string; phone: string }> = {
  L1: {
    branchName: 'CBD Flagship Store',
    branchCode: 'CBD-01',
    address: 'Kimathi Street, Nairobi CBD, P.O. Box 100200-00100, Nairobi',
    phone: '+254792505624',
  },
  L2: {
    branchName: 'Westlands Store',
    branchCode: 'WST-02',
    address: 'Ring Road Westlands, Sarit Wing, Nairobi',
    phone: '+254792505624',
  },
  L3: {
    branchName: 'Kilimani Express',
    branchCode: 'KLM-03',
    address: 'Argwings Kodhek Rd, Kilimani, Nairobi',
    phone: '+254792505624',
  },
};

export function getPublicVerifiedReceipt(txIdRaw: string, tokenRaw: string, originHint?: string): Record<string, any> {
  const db = initDatabase();
  const txId = String(txIdRaw || '').trim();
  const token = normalizeReceiptToken(tokenRaw);
  if (!txId) {
    throw Object.assign(new Error('Receipt ID is required.'), { statusCode: 400 });
  }

  let saleRow = db.prepare('SELECT data_json, cuin, status, created_at FROM sales WHERE id = ?').get(txId) as any;
  if (!saleRow) {
    saleRow = db.prepare('SELECT data_json, cuin, status, created_at FROM sales WHERE UPPER(id) = UPPER(?)').get(txId) as any;
  }
  if (!saleRow?.data_json) {
    throw Object.assign(new Error(`Receipt "${txId}" was not found in the Freshmart ledger.`), { statusCode: 404 });
  }

  const parsedTx = safeJsonParse<any>(saleRow.data_json, {});
  const canonicalId = String(parsedTx.id || txId).trim();
  if (!verifyReceiptToken(db, canonicalId, token, parsedTx.digitalReceiptToken)) {
    throw Object.assign(
      new Error('Receipt signature verification failed. This digital receipt link is invalid or tampered.'),
      { statusCode: 403 }
    );
  }
  const expectedSig = computeReceiptVerificationSignature(db, { ...parsedTx, id: canonicalId });
  const sigValid = !parsedTx.verificationSignature || timingSafeMatchStr(String(parsedTx.verificationSignature).toUpperCase(), expectedSig);

  const tx = enrichTransactionReceiptSecurity(db, parsedTx, originHint);
  const etimsCfg = getEtimsStatus();
  const etimsRow = db
    .prepare('SELECT cuin, scu_id, fiscal_serial, fiscal_hash, mode, status, total, tax_amount, created_at FROM etims_submissions WHERE tx_id = ? ORDER BY id DESC LIMIT 1')
    .get(canonicalId) as any;
  const reports = db
    .prepare('SELECT id, issue_type as issueType, status, created_at as createdAt FROM receipt_reports WHERE tx_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(canonicalId) as any[];

  const branchMeta = BRANCH_ADDRESS_BOOK[String(tx.branchId || 'L1')] || BRANCH_ADDRESS_BOOK.L1;
  const rawItems: any[] = Array.isArray(tx.items) ? tx.items : [];
  let computedGross = 0;
  const purchasedProducts = rawItems.map((it) => {
    const qty = Math.max(0.001, Number(it.quantity || 1));
    const unitPrice = Number(it.price || 0);
    const lineGross = Math.round(unitPrice * qty * 100) / 100;
    const lineDiscount = Number(it.discount || it.lineDiscount || 0);
    const lineTotal = Math.max(0, Math.round((lineGross - lineDiscount) * 100) / 100);
    computedGross += lineGross;
    return {
      id: it.id,
      sku: String(it.sku || `SKU-${it.id || '00'}`),
      name: String(it.name || 'Item'),
      uom: String(it.uom || (it.unitMode === 'weight' ? 'Kg' : 'Pcs')),
      quantity: qty,
      unitPrice,
      discount: lineDiscount,
      subtotal: lineGross,
      totalAmount: lineTotal,
      taxClass: String(it.taxClass || 'A'),
    };
  });

  const totalAmount = Number(tx.total ?? Math.max(0, computedGross - Number(tx.discountAmount ?? tx.discount ?? 0)));
  const discountAmount = Number(tx.discountAmount ?? (Number(tx.discount || 0) + Number(tx.pointsValue || 0)));
  const netSubtotal = Number(tx.netSubtotal ?? Math.round((totalAmount / 1.16) * 100) / 100);
  const taxAmount = Number(tx.taxAmount ?? Math.round((totalAmount - netSubtotal) * 100) / 100);
  const subtotal = Number(tx.subtotal ?? computedGross ?? totalAmount);

  const methodRaw = String(tx.paymentMethod || tx.method || 'Cash');
  const mpesaPhone = tx.mpesaPhone ? String(tx.mpesaPhone) : '';
  const paymentReference = String(
    tx.mpesaReceipt ||
      tx.paymentReference ||
      tx.bankRef ||
      tx.cardRef ||
      (tx.splitBreakdown
        ? `MPesa ${tx.splitBreakdown.mpesaReceipt || 'N/A'} | Cash KES ${tx.splitBreakdown.cash || 0}`
        : '') ||
      tx.uniqueReceiptId
  );

  const amountPaid = Number(
    tx.amountTendered ?? tx.amountPaid ?? (methodRaw.toLowerCase().includes('credit') ? 0 : totalAmount)
  );
  const changeAmount = Number(
    tx.change ?? Math.max(0, Math.round((amountPaid - totalAmount) * 100) / 100)
  );
  const balanceDue = Number(
    methodRaw.toLowerCase().includes('credit') ? totalAmount : Math.max(0, Math.round((totalAmount - amountPaid) * 100) / 100)
  );

  const cleanNumPart = canonicalId.replace(/\D/g, '').padStart(6, '0').slice(-6);
  const branchCodeDigits = (branchMeta.branchCode || 'CBD-01').replace(/\D/g, '').padStart(3, '0') || '001';
  const cuin = String(tx.etims?.cuin || etimsRow?.cuin || saleRow.cuin || `01100422026${cleanNumPart}`);
  const scuId = String(tx.etims?.scuId || etimsRow?.scu_id || `${etimsCfg.scuIdPrefix}${branchCodeDigits}`);
  const fiscalSerial = String(tx.fiscalSerial || tx.etims?.fiscalSerial || etimsRow?.fiscal_serial || `KRA${cleanNumPart}ETR`);
  const fiscalHash = String(tx.fiscalHash || tx.etims?.fiscalHash || etimsRow?.fiscal_hash || tx.verificationSignature);
  const digitalSignature = String(tx.etims?.signature || tx.verificationSignature || fiscalHash);
  const invoiceNumber = String(tx.invoiceNumber || `INV-${canonicalId.replace(/^TRX-?/i, '')}`);

  return {
    verified: true,
    digitalReceiptUrl: tx.digitalReceiptUrl,
    digitalReceiptPdfUrl: tx.digitalReceiptPdfUrl,
    businessDetails: {
      businessName: 'FreshMart Holdings Ltd',
      tradingName: 'Freshmart Supermarket',
      kraPin: etimsCfg.tin || 'P051234567Z',
      businessAddress: branchMeta.address,
      branchName: tx.branchName || branchMeta.branchName,
      branchCode: tx.branchCode || branchMeta.branchCode,
      contactInfo: {
        phone: '+254792505624',
        email: 'support@freshmart.co.ke',
        website: 'www.freshmart.co.ke',
        customerCare: '+254792505624',
      },
    },
    receiptDetails: {
      receiptNumber: canonicalId,
      invoiceNumber,
      dateAndTime: String(tx.date || saleRow.created_at || new Date().toISOString()),
      cashierName: String(tx.cashier || 'POS Cashier'),
      posTerminalId: String(tx.terminalId || 'POS-001'),
      transactionReference: paymentReference,
      customerName: String(tx.customerName || 'Walk-in Customer'),
      customerTaxPin: tx.customerTaxPin || null,
      status: String(tx.status || saleRow.status || 'paid'),
      refundedAmount: Number(tx.refundedAmount || 0),
    },
    purchasedProducts,
    totals: {
      itemCount: purchasedProducts.reduce((s, p) => s + p.quantity, 0),
      subtotal,
      discounts: discountAmount,
      taxableAmount: netSubtotal,
      vatRate: '16%',
      vatAmount: taxAmount,
      totalTax: taxAmount,
      totalAmount,
      promoCode: tx.promoCode || null,
      loyaltyRedeemed: Number(tx.loyaltyRedeemed ?? tx.pointsRedeemed ?? 0),
      loyaltyPointsEarned: Number(tx.loyaltyPointsEarned || 0),
    },
    paymentDetails: {
      paymentMethod: methodRaw,
      paymentReference,
      mpesaPhone,
      amountPaid,
      change: changeAmount,
      balanceDue,
      splitBreakdown: tx.splitBreakdown || null,
      bankName: tx.bankName || null,
      cardLast4: tx.cardLast4 || null,
    },
    taxInformation: {
      taxableAmount: netSubtotal,
      vatRate: '16% (Standard VAT)',
      vatAmount: taxAmount,
      totalTax: taxAmount,
      etimsCuin: cuin,
      scuId,
      receiptSerialNumber: fiscalSerial,
      digitalSignature,
      receiptHash: fiscalHash,
      etimsMode: tx.etims?.mode || etimsRow?.mode || 'local-scu-signed',
      kraPortalUrl:
        tx.etims?.kraPortalUrl ||
        `https://etims.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=${etimsCfg.tin}01${cuin}&Amt=${totalAmount.toFixed(2)}`,
    },
    receiptVerification: {
      authenticityStatus: 'VERIFIED AUTHENTIC',
      transactionVerification: 'Cryptographic HMAC-SHA256 & KRA eTIMS Ledger Match',
      signatureAlgorithm: 'HMAC-SHA256',
      signatureValid: sigValid,
      verificationDate: new Date().toISOString(),
      uniqueReceiptId: tx.uniqueReceiptId,
      receiptStatus: String(tx.status || saleRow.status || 'paid').toUpperCase(),
      reportsSubmitted: reports,
    },
    customerServices: {
      returnPolicy:
        'Unopened packaged items may be returned or exchanged within 7 days of purchase with this Digital Receipt or original printed slip. Fresh produce, dairy, meat, and cold-chain items are eligible for same-day quality replacement.',
      warrantyInfo:
        'Household appliances and electronics carry a 12-month manufacturer warranty serviced through Freshmart Customer Care Desk with proof of this verified eTIMS receipt.',
      supportEmail: 'support@freshmart.co.ke',
      supportPhone: '+254792505624',
    },
    systemDeveloper: '***System Developed by clinton weisei***',
  };
}

export function submitReceiptProblemReport(input: {
  txId: string;
  token: string;
  issueType: string;
  contact?: string;
  message: string;
}): { id: string; txId: string; issueType: string; status: string; createdAt: string } {
  const db = initDatabase();
  const txId = String(input.txId || '').trim();
  const token = normalizeReceiptToken(input.token);
  const issueType = String(input.issueType || 'General Inquiry').trim().slice(0, 60);
  const contact = String(input.contact || '').trim().slice(0, 100);
  const message = String(input.message || '').trim().slice(0, 1000);

  if (message.length < 5) {
    throw Object.assign(new Error('Please describe the problem in at least 5 characters.'), { statusCode: 400 });
  }

  let saleRow = db.prepare('SELECT data_json FROM sales WHERE id = ?').get(txId) as any;
  if (!saleRow) {
    saleRow = db.prepare('SELECT data_json FROM sales WHERE UPPER(id) = UPPER(?)').get(txId) as any;
  }
  if (!saleRow?.data_json) {
    throw Object.assign(new Error('Receipt not found.'), { statusCode: 404 });
  }
  const parsedTx = safeJsonParse<any>(saleRow.data_json, {});
  const canonicalId = String(parsedTx.id || txId);
  if (!verifyReceiptToken(db, canonicalId, token, parsedTx.digitalReceiptToken)) {
    throw Object.assign(new Error('Invalid receipt verification token.'), { statusCode: 403 });
  }

  const nowIso = new Date().toISOString();
  const reportId = `RPT-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  db.prepare(
    'INSERT INTO receipt_reports (id, tx_id, issue_type, contact, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(reportId, canonicalId, issueType || 'General Inquiry', contact, message, 'open', nowIso);

  return { id: reportId, txId: canonicalId, issueType, status: 'open', createdAt: nowIso };
}

const ALLOWED_OPS_COLLECTIONS = new Set([
  'grn_logs',
  'vendor_payments',
  'supplier_meta',
  'po_meta',
  'manual_journals',
  'expense_meta',
  'debtor_payments',
  'recon_state',
  'inventory_batches',
  'stocktakes',
  'wastage_logs',
  'audit_events',
  'promotions',
  'staff_attendance',
  'zreport_alerts',
  'mpesa_recon_queue',
]);

export function getOpsCollection(collection: string): { collection: string; data: any; updatedAt: string | null } {
  const key = String(collection || '').trim().toLowerCase();
  if (!ALLOWED_OPS_COLLECTIONS.has(key)) {
    throw Object.assign(new Error(`Unsupported ops collection: ${key}`), { statusCode: 400 });
  }
  const db = initDatabase();
  const row = db.prepare('SELECT data_json, updated_at FROM ops_records WHERE collection = ?').get(key) as any;
  if (!row) {
    return { collection: key, data: null, updatedAt: null };
  }
  return {
    collection: key,
    data: safeJsonParse<any>(row.data_json, null),
    updatedAt: String(row.updated_at || ''),
  };
}

export function getAllOpsCollections(): Record<string, any> {
  const db = initDatabase();
  const rows = db.prepare('SELECT collection, data_json FROM ops_records').all() as any[];
  const out: Record<string, any> = {};
  for (const r of rows) {
    if (ALLOWED_OPS_COLLECTIONS.has(r.collection)) {
      out[r.collection] = safeJsonParse<any>(r.data_json, null);
    }
  }
  return out;
}

export function saveOpsCollection(
  collection: string,
  data: any,
  updatedBy?: string
): { collection: string; updatedAt: string } {
  const key = String(collection || '').trim().toLowerCase();
  if (!ALLOWED_OPS_COLLECTIONS.has(key)) {
    throw Object.assign(new Error(`Unsupported ops collection: ${key}`), { statusCode: 400 });
  }
  const db = initDatabase();
  const nowIso = new Date().toISOString();
  const serialized = JSON.stringify(data ?? null);
  db.prepare(
    `INSERT INTO ops_records (collection, data_json, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(collection) DO UPDATE SET
       data_json = excluded.data_json,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`
  ).run(key, serialized, String(updatedBy || 'Staff'), nowIso);
  return { collection: key, updatedAt: nowIso };
}

// ==================== SECURITY AUDIT LOG ====================

export interface AuditEventInput {
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  severity?: 'info' | 'warning' | 'critical';
  target?: string;
  details?: Record<string, any> | string | null;
}

export function appendSecurityAudit(input: AuditEventInput): { id: number; eventTime: string } {
  const db = initDatabase();
  const nowIso = new Date().toISOString();
  const sev = input.severity === 'critical' || input.severity === 'warning' ? input.severity : 'info';
  const detailsJson = input.details === undefined || input.details === null
    ? null
    : typeof input.details === 'string'
      ? JSON.stringify({ note: input.details })
      : JSON.stringify(input.details);
  const info = db.prepare(
    `INSERT INTO security_audit (event_time, actor_id, actor_name, actor_role, action, severity, target, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    nowIso,
    String(input.actorId || 'system'),
    String(input.actorName || 'System'),
    String(input.actorRole || 'system'),
    String(input.action || 'UNKNOWN_ACTION').slice(0, 80),
    sev,
    String(input.target || '').slice(0, 140),
    detailsJson
  );
  return { id: Number(info.lastInsertRowid || 0), eventTime: nowIso };
}

export function listSecurityAudit(opts?: { limit?: number; severity?: string; q?: string }): any[] {
  const db = initDatabase();
  const limit = Math.max(1, Math.min(500, Number(opts?.limit || 150)));
  const sev = String(opts?.severity || '').trim().toLowerCase();
  const q = String(opts?.q || '').trim().toLowerCase();
  const rows = (sev === 'info' || sev === 'warning' || sev === 'critical')
    ? (db.prepare(
        `SELECT id, event_time, actor_id, actor_name, actor_role, action, severity, target, details_json
         FROM security_audit WHERE severity = ? ORDER BY id DESC LIMIT ?`
      ).all(sev, limit) as any[])
    : (db.prepare(
        `SELECT id, event_time, actor_id, actor_name, actor_role, action, severity, target, details_json
         FROM security_audit ORDER BY id DESC LIMIT ?`
      ).all(limit) as any[]);

  const mapped = rows.map(r => ({
    id: Number(r.id),
    eventTime: String(r.event_time),
    actorId: String(r.actor_id || ''),
    actorName: String(r.actor_name || 'System'),
    actorRole: String(r.actor_role || 'system'),
    action: String(r.action || ''),
    severity: String(r.severity || 'info'),
    target: String(r.target || ''),
    details: safeJsonParse<any>(r.details_json, null),
  }));
  if (!q) return mapped;
  return mapped.filter(ev =>
    ev.actorName.toLowerCase().includes(q)
    || ev.action.toLowerCase().includes(q)
    || ev.target.toLowerCase().includes(q)
    || JSON.stringify(ev.details || '').toLowerCase().includes(q)
  );
}

// ==================== SQLITE BACKUP & RESTORE ====================

const BACKUP_TABLES = [
  'pos_meta',
  'products',
  'customers',
  'sales',
  'suppliers',
  'purchase_orders',
  'transfers',
  'expenses',
  'debtors',
  'parked_carts',
  'void_logs',
  'shifts',
  'ops_records',
  'mpesa_c2b_events',
  'security_audit',
] as const;

const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');

function ensureBackupsDir(): string {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  return BACKUPS_DIR;
}

function buildBackupPayload(db: DatabaseSync, actorName: string) {
  const tables: Record<string, any[]> = {};
  const counts: Record<string, number> = {};
  const existingTables = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[]).map(t => String(t.name))
  );
  for (const tbl of BACKUP_TABLES) {
    if (!existingTables.has(tbl)) continue;
    const rows = db.prepare(`SELECT * FROM ${tbl}`).all() as any[];
    tables[tbl] = rows;
    counts[tbl] = rows.length;
  }
  const canonical = JSON.stringify(tables);
  const checksum = crypto.createHash('sha256').update(canonical).digest('hex');
  return {
    schemaVersion: 'freshmart-pos-backup-v1',
    createdAt: new Date().toISOString(),
    createdBy: actorName,
    checksum,
    counts,
    tables,
  };
}

export function exportDatabaseBackup(actor?: PublicStaffUser) {
  const db = initDatabase();
  const payload = buildBackupPayload(db, actor?.name || 'Admin');
  appendSecurityAudit({
    actorId: actor?.id,
    actorName: actor?.name || 'Admin',
    actorRole: actor?.role || 'admin',
    action: 'BACKUP_EXPORTED',
    severity: 'info',
    target: 'pos-ledger.sqlite',
    details: { checksum: payload.checksum.slice(0, 16), counts: payload.counts },
  });
  return payload;
}

export function restoreDatabaseBackup(
  input: any,
  actor?: PublicStaffUser
): { restoredAt: string; safetyBackupFile: string; counts: Record<string, number> } {
  if (!input || input.schemaVersion !== 'freshmart-pos-backup-v1' || !input.tables || typeof input.tables !== 'object') {
    throw Object.assign(new Error('Invalid backup archive format. Expected freshmart-pos-backup-v1 JSON snapshot.'), { statusCode: 400 });
  }
  const expectedChecksum = String(input.checksum || '').trim().toLowerCase();
  const actualChecksum = crypto.createHash('sha256').update(JSON.stringify(input.tables)).digest('hex');
  if (!expectedChecksum || expectedChecksum !== actualChecksum) {
    throw Object.assign(new Error('Backup checksum verification failed. File may be corrupted or modified.'), { statusCode: 400 });
  }

  const db = initDatabase();
  const dir = ensureBackupsDir();
  const safetyName = `pre-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const safetyPath = path.resolve(dir, safetyName);
  if (!safetyPath.startsWith(dir + path.sep)) {
    throw Object.assign(new Error('Invalid backup storage path.'), { statusCode: 400 });
  }
  const safetySnapshot = buildBackupPayload(db, actor?.name || 'Admin');
  fs.writeFileSync(safetyPath, JSON.stringify(safetySnapshot), 'utf8');

  const existingTables = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[]).map(t => String(t.name))
  );
  const restoredCounts: Record<string, number> = {};

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const tbl of BACKUP_TABLES) {
      if (tbl === 'security_audit') continue; // Preserve append-only audit trail
      if (!existingTables.has(tbl)) continue;
      const rows = input.tables[tbl];
      if (!Array.isArray(rows)) continue;
      const colInfo = db.prepare(`PRAGMA table_info(${tbl})`).all() as any[];
      const validCols = new Set(colInfo.map(c => String(c.name)));
      db.prepare(`DELETE FROM ${tbl}`).run();
      let inserted = 0;
      for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const cols = Object.keys(row).filter(c => validCols.has(c));
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const stmt = db.prepare(`INSERT INTO ${tbl} (${cols.join(', ')}) VALUES (${placeholders})`);
        stmt.run(...cols.map(c => row[c] === undefined ? null : row[c]));
        inserted++;
      }
      restoredCounts[tbl] = inserted;
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }

  const nowIso = new Date().toISOString();
  appendSecurityAudit({
    actorId: actor?.id,
    actorName: actor?.name || 'Admin',
    actorRole: actor?.role || 'admin',
    action: 'BACKUP_RESTORED',
    severity: 'critical',
    target: 'pos-ledger.sqlite',
    details: { safetyBackupFile: safetyName, restoredCounts, checksum: expectedChecksum.slice(0, 16) },
  });

  return { restoredAt: nowIso, safetyBackupFile: safetyName, counts: restoredCounts };
}

// ==================== M-PESA C2B TILL / PAYBILL AUTO-MATCH QUEUE ====================

export interface MpesaC2BInput {
  receiptNo: string;
  amount: number;
  phone?: string;
  payerName?: string;
  billRef?: string;
  receivedAt?: string;
}

export function recordMpesaC2BEvent(input: MpesaC2BInput) {
  const db = initDatabase();
  const receiptNo = String(input.receiptNo || '').trim().toUpperCase().slice(0, 40);
  const amount = Math.round(Number(input.amount || 0) * 100) / 100;
  if (!receiptNo || !(amount > 0)) {
    throw Object.assign(new Error('Valid receipt number and positive amount required.'), { statusCode: 400 });
  }
  const receivedAt = input.receivedAt ? String(input.receivedAt) : new Date().toISOString();
  db.prepare(
    `INSERT INTO mpesa_c2b_events (receipt_no, amount, phone, payer_name, bill_ref, received_at, status)
     VALUES (?, ?, ?, ?, ?, ?, 'unmatched')
     ON CONFLICT(receipt_no) DO UPDATE SET
       amount = excluded.amount,
       phone = COALESCE(excluded.phone, mpesa_c2b_events.phone),
       payer_name = COALESCE(excluded.payer_name, mpesa_c2b_events.payer_name),
       bill_ref = COALESCE(excluded.bill_ref, mpesa_c2b_events.bill_ref)`
  ).run(
    receiptNo,
    amount,
    String(input.phone || '').slice(0, 24),
    String(input.payerName || 'M-Pesa Customer').slice(0, 80),
    String(input.billRef || '').slice(0, 40),
    receivedAt
  );
  return { receiptNo, amount, phone: input.phone || '', payerName: input.payerName || 'M-Pesa Customer', receivedAt, status: 'unmatched' };
}

export function listMpesaC2BEvents(limit = 40): any[] {
  const db = initDatabase();
  const safeLimit = Math.max(1, Math.min(200, Number(limit || 40)));
  const rows = db.prepare(
    `SELECT receipt_no, amount, phone, payer_name, bill_ref, received_at, status, matched_tx_id
     FROM mpesa_c2b_events ORDER BY received_at DESC LIMIT ?`
  ).all(safeLimit) as any[];
  return rows.map(r => ({
    receiptNo: String(r.receipt_no),
    amount: Number(r.amount || 0),
    phone: String(r.phone || ''),
    payerName: String(r.payer_name || 'M-Pesa Customer'),
    billRef: String(r.bill_ref || ''),
    receivedAt: String(r.received_at || ''),
    status: String(r.status || 'unmatched'),
    matchedTxId: r.matched_tx_id ? String(r.matched_tx_id) : null,
  }));
}

export function markMpesaC2BMatched(receiptNo: string, txId: string, actor?: PublicStaffUser) {
  const db = initDatabase();
  const cleanCode = String(receiptNo || '').trim().toUpperCase();
  const cleanTx = String(txId || '').trim();
  if (!cleanCode) {
    throw Object.assign(new Error('Receipt number is required.'), { statusCode: 400 });
  }
  const info = db.prepare(
    `UPDATE mpesa_c2b_events SET status = 'matched', matched_tx_id = ? WHERE receipt_no = ?`
  ).run(cleanTx || null, cleanCode);
  if (Number(info.changes || 0) > 0) {
    appendSecurityAudit({
      actorId: actor?.id,
      actorName: actor?.name || 'Cashier',
      actorRole: actor?.role || 'cashier',
      action: 'MPESA_C2B_MATCHED',
      severity: 'info',
      target: cleanCode,
      details: { txId: cleanTx },
    });
  }
  return { receiptNo: cleanCode, txId: cleanTx, updated: Number(info.changes || 0) > 0 };
}

// ==================== SCHEDULED DAILY Z-REPORT ALERT EVALUATION ====================

export function evaluateZReportAlertStatus() {
  const db = initDatabase();
  const cfgRec = getOpsCollection('zreport_alerts');
  const cfg = (cfgRec.data && typeof cfgRec.data === 'object') ? cfgRec.data : {
    enabled: true,
    closeTime: '20:00',
    activeDays: [0, 1, 2, 3, 4, 5, 6],
    recipientNote: 'Store Manager',
    lastAcknowledgedDate: null,
  };
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const [hh, mm] = String(cfg.closeTime || '20:00').split(':').map(n => parseInt(n, 10) || 0);
  const targetMinutes = hh * 60 + mm;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const activeDays = Array.isArray(cfg.activeDays) ? cfg.activeDays : [0, 1, 2, 3, 4, 5, 6];
  const isTodayActive = activeDays.includes(now.getDay());

  const closedTodayRow = db.prepare(
    `SELECT COUNT(*) AS cnt FROM shifts WHERE substr(closed_at, 1, 10) = ?`
  ).get(todayStr) as any;
  const closedToday = Number(closedTodayRow?.cnt || 0) > 0;
  const isAcknowledged = cfg.lastAcknowledgedDate === todayStr;
  const dueNow = Boolean(cfg.enabled) && isTodayActive && nowMinutes >= targetMinutes && !closedToday && !isAcknowledged;

  const salesTodayRow = db.prepare(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue FROM sales WHERE substr(created_at, 1, 10) = ?`
  ).get(todayStr) as any;

  return {
    dueNow,
    enabled: Boolean(cfg.enabled),
    closeTime: String(cfg.closeTime || '20:00'),
    closedToday,
    acknowledgedToday: isAcknowledged,
    todayDate: todayStr,
    ordersToday: Number(salesTodayRow?.orders || 0),
    revenueToday: Number(salesTodayRow?.revenue || 0),
    recipientNote: String(cfg.recipientNote || 'Store Manager'),
  };
}


