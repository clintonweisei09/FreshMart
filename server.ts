import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import https from 'node:https';
import dotenv from 'dotenv';
import {
  authenticateStaffWithBiometricToken,
  authenticateStaffWithPin,
  createStaffUser,
  createWebauthnLoginOptions,
  createWebauthnRegisterOptions,
  enrollStaffBiometric,
  executeDebtorPaymentTx,
  executeDrawerMovementTx,
  executePoReceiveTx,
  executeRefundTx,
  executeSaleTx,
  executeShiftCloseTx,
  executeTransferReceiveTx,
  getAuthStatus,
  getEtimsStatus,
  getPosStateEnvelope,
  getPublicStaffList,
  getPublicVerifiedReceipt,
  getSalesTotals,
  initializeFirstRunAdmin,
  PublicStaffUser,
  resetStaffPinWithAdminAuth,
  resolvePublicOriginUrl,
  revokeBearerSession,
  savePosStateEnvelope,
  setAllCashiersPin,
  signEtimsInvoice,
  submitReceiptProblemReport,
  updateEtimsConfig,
  verifyAndSaveWebauthnCredential,
  verifyBearerSession,
  verifySupervisorPinServer,
  verifyWebauthnLoginAssertion,
  getAllOpsCollections,
  getOpsCollection,
  saveOpsCollection,
  appendSecurityAudit,
  listSecurityAudit,
  exportDatabaseBackup,
  restoreDatabaseBackup,
  recordMpesaC2BEvent,
  listMpesaC2BEvents,
  markMpesaC2BMatched,
  evaluateZReportAlertStatus,
} from './server/posEngine.ts';
import { generateOfficialReceiptPdfBuffer } from './server/receiptPdf.ts';
import { generateEmeraldReportPdfBuffer } from './server/reportPdf.ts';

dotenv.config({ override: true });

interface AuthedRequest extends Request {
  staffUser?: PublicStaffUser;
}

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

// Keep-alive IPv4 HTTPS agent prevents 10s Undici ConnectTimeoutError spikes against api.safaricom.co.ke
const safaricomAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 15000,
  maxSockets: 10,
  family: 4,
});

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    status: 'healthy',
    service: 'freshmart-pos',
    db: 'sqlite',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Lipa na M-Pesa (Daraja API) Credentials (configured exclusively via environment variables)
const MPESA_CONFIG = {
  consumerKey: (process.env.MPESA_CONSUMER_KEY || '').trim(),
  consumerSecret: (process.env.MPESA_CONSUMER_SECRET || '').trim(),
  passkey: (process.env.MPESA_PASSKEY || '').trim(),
  shortCode: (process.env.MPESA_SHORTCODE || '1404688').trim(),
  // Production Daraja Base URL
  apiBase: 'https://api.safaricom.co.ke',
  sandboxBase: 'https://sandbox.safaricom.co.ke'
};

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = verifyBearerSession(req.headers.authorization);
  if (!user) {
    res.status(401).json({ success: false, error: 'Authentication required. Please sign in with your staff PIN.' });
    return;
  }
  req.staffUser = user;
  next();
}

function requireSupervisor(req: AuthedRequest, res: Response, next: NextFunction): void {
  const role = req.staffUser?.role;
  if (!role || (role !== 'admin' && role !== 'manager' && role !== 'developer')) {
    res.status(403).json({ success: false, error: 'Admin or Manager privileges required.' });
    return;
  }
  next();
}

function getRequestOrigin(req: Request): string {
  const fwdHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const fwdProtoRaw = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim().toLowerCase();
  const proto = fwdProtoRaw === 'http' || fwdProtoRaw === 'https' ? fwdProtoRaw : 'https';
  const candidate = fwdHost ? `${proto}://${fwdHost}` : '';
  return resolvePublicOriginUrl(candidate);
}

function escapeHtml(value: any): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderDigitalReceiptErrorHtml(statusCode: number, message: string, txId?: string): string {
  const title = statusCode === 403 ? 'Verification Failed' : statusCode === 404 ? 'Receipt Not Found' : 'Invalid Request';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Freshmart Digital Receipt — ${escapeHtml(title)}</title>
  <style>
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: #ecfdf5; color: #0f172a; min-height: 100vh; display: grid; place-items: center; padding: 20px; }
    .card { max-width: 460px; width: 100%; background: #fff; border: 1px solid #6ee7b7; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(6,78,59,0.10); }
    .card-head { background: #064e3b; color: #fff; padding: 16px 24px; border-bottom: 4px solid #ea580c; font-family: ui-monospace, monospace; font-weight: 800; letter-spacing: .14em; font-size: 16px; text-transform: uppercase; }
    .card-body { padding: 24px; }
    .badge { display: inline-block; padding: 5px 11px; border-radius: 8px; background: #fff7ed; border: 1px solid #fdba74; color: #c2410c; font-weight: 800; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; }
    h1 { font-size: 20px; margin: 12px 0 8px; color: #064e3b; }
    p { font-size: 14px; color: #334155; line-height: 1.55; margin: 0 0 18px; }
    .meta { font-family: ui-monospace, monospace; font-size: 12px; background: #ecfdf5; border: 1px solid #6ee7b7; padding: 10px 12px; border-radius: 10px; color: #064e3b; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <div class="card-head">FRESHMART</div>
    <div class="card-body">
      <span class="badge">Digital Receipt Security Check</span>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      ${txId ? `<div class="meta">Reference ID: ${escapeHtml(txId)}</div>` : ''}
    </div>
  </div>
</body>
</html>`;
}

function renderDigitalReceiptPortalHtml(data: Record<string, any>, token: string): string {
  const safeJson = JSON.stringify({ receipt: data, token }).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  const b = data.businessDetails || {};
  const r = data.receiptDetails || {};
  const t = data.totals || {};
  const p = data.paymentDetails || {};
  const tax = data.taxInformation || {};
  const ver = data.receiptVerification || {};
  const cs = data.customerServices || {};
  const items: any[] = Array.isArray(data.purchasedProducts) ? data.purchasedProducts : [];

  const fmtCur = (n: any) => 'KES ' + Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'medium' });
    } catch {
      return String(iso || '');
    }
  };
  const fmtStampDateTime = (iso?: string) => {
    const parsed = iso ? new Date(iso) : new Date();
    const valid = isNaN(parsed.getTime()) ? new Date() : parsed;
    const p2 = (n: number) => String(n).padStart(2, '0');
    return `${valid.getFullYear()}-${p2(valid.getMonth() + 1)}-${p2(valid.getDate())} ${p2(valid.getHours())}:${p2(valid.getMinutes())}:${p2(valid.getSeconds())}`;
  };
  const stampDateTime = fmtStampDateTime(r.dateAndTime || ver.verificationDate);
  const storeContactPhone = b.contactInfo?.phone || cs.supportPhone || '+254792505624';
  const developerCredit = data.systemDeveloper || '***System Developed by clinton weisei***';
  const statusUpper = String(r.status || ver.receiptStatus || 'PAID').toUpperCase();
  const isCredit = statusUpper.includes('CREDIT');
  const isRefund = statusUpper.includes('REFUND') || statusUpper.includes('VOID');
  const sealPrimary = isRefund ? '#be123c' : isCredit ? '#c2410c' : '#065f46';
  const sealSecondary = isRefund ? '#e11d48' : isCredit ? '#ea580c' : '#047857';
  const sealAccent = isRefund ? '#ea580c' : '#ea580c';
  const sealBg = isRefund ? '#fff1f2' : isCredit ? '#fff7ed' : '#ecfdf5';
  const reportActionUrl = `/api/public/receipt/${encodeURIComponent(String(r.receiptNumber || ''))}/report?t=${encodeURIComponent(token)}`;

  const rowsHtml = items.map((it) => `
    <tr>
      <td>
        <div class="item-name">${escapeHtml(it.name)}</div>
        <div class="item-sub">${escapeHtml(it.sku)} &middot; Tax ${escapeHtml(it.taxClass)} &middot; ${escapeHtml(it.uom)}</div>
      </td>
      <td class="num">${escapeHtml(Number(it.quantity).toLocaleString('en-KE', { maximumFractionDigits: 3 }))}</td>
      <td class="num">${escapeHtml(fmtCur(it.unitPrice))}</td>
      <td class="num">${it.discount > 0 ? '-' + escapeHtml(fmtCur(it.discount)) : 'KES 0.00'}</td>
      <td class="num">${escapeHtml(fmtCur(it.subtotal))}</td>
      <td class="num bold">${escapeHtml(fmtCur(it.totalAmount))}</td>
    </tr>
  `).join('');

  const shareText = encodeURIComponent(
    `Freshmart Verified Digital Receipt\nReceipt: ${r.receiptNumber}\nDate: ${fmtDate(r.dateAndTime)}\nTotal: ${fmtCur(t.totalAmount)}\neTIMS CUIN: ${tax.etimsCuin}\nContact: ${storeContactPhone}\nView verified receipt: ${data.digitalReceiptUrl}\n${developerCredit}`
  );
  const mailSubject = encodeURIComponent(`Freshmart Digital Receipt ${r.receiptNumber} (${r.invoiceNumber})`);
  const kraHref = String(tax.kraPortalUrl || '').startsWith('https://') ? tax.kraPortalUrl : 'https://etims.kra.go.ke';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Freshmart Digital Receipt &mdash; ${escapeHtml(r.receiptNumber)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #ecfdf5;
      --surface: #ffffff;
      --ink: #0f172a;
      --muted: #475569;
      --border: #cbd5e1;
      --emerald-dark: #064e3b;
      --emerald: #047857;
      --emerald-bg: #ecfdf5;
      --emerald-border: #6ee7b7;
      --orange-dark: #c2410c;
      --orange: #ea580c;
      --orange-bg: #fff7ed;
      --orange-border: #fdba74;
    }
    * { box-sizing: border-box; }
    @keyframes fadeSlideUp {
      0% { opacity: 0; transform: translateY(14px); }
      100% { opacity: 1; transform: translateY(0); }
    }
    body {
      margin: 0;
      font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, sans-serif;
      background: #f1f5f9;
      color: var(--ink);
      line-height: 1.48;
      padding: 22px 14px 56px;
      min-height: 100vh;
    }
    .wrap { max-width: 960px; margin: 0 auto; animation: fadeSlideUp .4s cubic-bezier(.22,1,.36,1); }
    .banner {
      background: #064e3b;
      color: #fff;
      border-bottom: 5px solid #ea580c;
      border-radius: 20px 20px 0 0;
      padding: 24px 28px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      box-shadow: 0 12px 32px rgba(6, 78, 59, 0.22);
    }
    .brand { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 26px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: #fff; }
    .subbrand { font-size: 12.5px; color: #a7f3d0; margin-top: 3px; font-weight: 600; }
    .verified-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #047857;
      color: #ffffff;
      border: 1.5px solid #fdba74;
      padding: 9px 16px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: .05em;
      text-transform: uppercase;
    }
    .main-card {
      background: var(--surface);
      border: 1px solid #6ee7b7;
      border-top: none;
      border-radius: 0 0 20px 20px;
      padding: 26px;
      box-shadow: 0 20px 50px rgba(6,78,59,0.08);
    }
    .summary-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 22px;
    }
    .summary-strip > div {
      padding: 14px 16px;
      border-radius: 12px;
      background: #ecfdf5;
      border: 1px solid #6ee7b7;
      border-top: 4px solid #047857;
    }
    .summary-strip > div:nth-child(2) {
      background: #064e3b;
      border-color: #047857;
      border-top: 4px solid #ea580c;
    }
    .summary-strip > div:nth-child(2) .sum-label { color: #a7f3d0; }
    .summary-strip > div:nth-child(2) .sum-val { color: #ffffff; }
    .summary-strip > div:nth-child(3) {
      background: #fff7ed;
      border-color: #fdba74;
      border-top: 4px solid #ea580c;
    }
    .summary-strip > div:nth-child(3) .sum-label { color: #c2410c; }
    .summary-strip > div:nth-child(4) {
      background: #fff7ed;
      border-color: #fdba74;
      border-top: 4px solid #047857;
    }
    .summary-strip > div:nth-child(4) .sum-label { color: #047857; }
    .summary-strip > div:nth-child(4) .sum-val { color: #9a3412; }
    .sum-label { font-size: 10px; text-transform: uppercase; letter-spacing: .08em; font-weight: 800; color: #065f46; }
    .sum-val { font-size: 17px; font-weight: 900; color: #0f172a; font-variant-numeric: tabular-nums; margin-top: 3px; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; margin-bottom: 18px; }
    .sec {
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 0;
      overflow: hidden;
      background: #fff;
      margin-bottom: 16px;
    }
    .sec-green { border-color: #6ee7b7; border-left: 4px solid #047857; }
    .sec-orange { border-color: #fdba74; border-left: 4px solid #ea580c; }
    .sec-body { padding: 14px 16px 16px; }
    .sec-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      background: #ecfdf5;
      border-bottom: 1px solid #a7f3d0;
      padding: 10px 16px;
      margin: 0;
    }
    .sec-orange .sec-head {
      background: #fff7ed;
      border-bottom-color: #fdba74;
    }
    .sec-title { font-size: 12px; font-weight: 900; letter-spacing: .07em; text-transform: uppercase; color: #064e3b; margin: 0; }
    .sec-orange .sec-title { color: #c2410c; }
    .sec-num { font-family: ui-monospace, monospace; font-size: 10.5px; color: #047857; font-weight: 800; letter-spacing: .05em; }
    .sec-orange .sec-num { color: #ea580c; }
    .kv { display: grid; grid-template-columns: 150px 1fr; gap: 7px 12px; font-size: 13px; }
    .k { color: #475569; font-weight: 600; }
    .v { color: var(--ink); font-weight: 700; word-break: break-word; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    thead tr { background: #047857; border-bottom: 3px solid #ea580c; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: #ffffff; padding: 11px 10px; border: none; font-weight: 800; }
    tbody tr:nth-child(even) { background: #f0fdf4; }
    tbody tr:hover { background: #fff7ed; }
    td { padding: 10px; border-bottom: 1px solid #d1fae5; vertical-align: top; }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    td.bold { font-weight: 800; color: #064e3b; }
    td.disc-cell { color: #c2410c; font-weight: 700; }
    .item-name { font-weight: 700; color: var(--ink); }
    .item-sub { font-size: 11px; color: #047857; margin-top: 2px; font-weight: 600; }
    .totals-box {
      margin-top: 14px;
      margin-left: auto;
      max-width: 360px;
      background: #ecfdf5;
      border: 1.5px solid #6ee7b7;
      border-radius: 12px;
      overflow: hidden;
      font-size: 13px;
    }
    .totals-rows { padding: 10px 14px; }
    .t-row { display: flex; justify-content: space-between; padding: 4px 0; font-variant-numeric: tabular-nums; color: #0f172a; }
    .t-row.disc { color: #c2410c; font-weight: 700; }
    .t-row.grand {
      background: #064e3b;
      color: #ffffff;
      border-top: 3px solid #ea580c;
      margin: 0;
      padding: 12px 14px;
      font-size: 16px;
      font-weight: 900;
    }
    .verify-box {
      background: #ecfdf5;
      border: 1.5px solid #047857;
      border-radius: 12px;
      overflow: hidden;
      margin-bottom: 16px;
    }
    .verify-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      background: #064e3b;
      border-bottom: 3px solid #ea580c;
      padding: 10px 16px;
    }
    .verify-head .sec-title { color: #ffffff; }
    .verify-body { padding: 16px 18px; }
    .actions-row { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 10px 15px;
      border-radius: 9px;
      border: 1px solid #047857;
      background: #ffffff;
      color: #064e3b;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      text-decoration: none;
    }
    .btn:hover { background: #ecfdf5; }
    .btn-primary { background: #047857; color: #fff; border-color: #064e3b; }
    .btn-primary:hover { background: #064e3b; }
    .btn-orange { background: #ea580c; color: #fff; border-color: #c2410c; }
    .btn-orange:hover { background: #c2410c; }
    .btn-dark-emerald { background: #064e3b; color: #fff; border-color: #064e3b; }
    .btn-dark-emerald:hover { background: #065f46; }
    .btn-wa { background: #16a34a; color: #fff; border-color: #15803d; }
    .btn-wa:hover { background: #15803d; }
    .btn-email { background: #c2410c; color: #fff; border-color: #9a3412; }
    .btn-email:hover { background: #9a3412; }
    .btn-copy { background: #fff7ed; color: #9a3412; border-color: #fdba74; }
    .btn-copy:hover { background: #ffedd5; }
    .btn-warn { background: #ea580c; color: #fff; border-color: #c2410c; }
    .btn-warn:hover { background: #c2410c; }
    .btn:disabled { opacity: 0.65; cursor: not-allowed; }
    .policy-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .policy-box { background: #ecfdf5; border: 1px solid #6ee7b7; border-top: 3px solid #047857; border-radius: 10px; padding: 12px 14px; font-size: 12.5px; color: #1e293b; }
    .policy-box.policy-orange { background: #fff7ed; border-color: #fdba74; border-top-color: #ea580c; }
    .policy-box h4 { margin: 0 0 6px; font-size: 11.5px; text-transform: uppercase; letter-spacing: .05em; color: #064e3b; font-weight: 900; }
    .policy-box.policy-orange h4 { color: #c2410c; }
    .policy-box a { color: #047857; font-weight: 700; text-decoration: none; }
    .policy-box a:hover { text-decoration: underline; }
    .report-form { background: #fff7ed; border: 1.5px solid #fdba74; border-radius: 12px; padding: 15px 16px; margin-top: 10px; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin-bottom: 10px; }
    input, select, textarea {
      width: 100%;
      padding: 9px 11px;
      border: 1px solid #fdba74;
      border-radius: 8px;
      font-family: inherit;
      font-size: 13px;
      background: #fff;
      color: #0f172a;
    }
    input:focus, select:focus, textarea:focus { outline: 2px solid #ea580c; border-color: #ea580c; }
    .status-msg { margin-top: 0; font-size: 13px; font-weight: 700; }
    .stamp-wrap { display: flex; justify-content: center; margin: 16px 0 6px; }
    .shop-stamp-round {
      width: 176px;
      height: 176px;
      max-width: 100%;
      transform: rotate(-4.5deg);
      user-select: none;
    }
    .doc-footer {
      text-align: center;
      margin-top: 18px;
      padding-top: 14px;
      border-top: 2px dashed #047857;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .doc-footer-end { font-size: 12px; font-weight: 900; letter-spacing: .08em; color: #ea580c; }
    .doc-footer-dev { font-size: 11px; font-weight: 800; color: #064e3b; margin-top: 4px; }
    @media (max-width: 640px) {
      body { padding: 8px 6px 36px; }
      .banner { padding: 18px 16px; border-radius: 14px 14px 0 0; gap: 10px; }
      .brand { font-size: 20px; letter-spacing: .12em; }
      .verified-pill { padding: 6px 11px; font-size: 10.5px; }
      .main-card { padding: 14px 12px; border-radius: 0 0 14px 14px; }
      .summary-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
      .summary-strip > div { padding: 10px 11px; }
      .sum-val { font-size: 13.5px; word-break: break-word; }
      .grid-2 { grid-template-columns: 1fr; gap: 12px; }
      .sec-body, .verify-body { padding: 12px; }
      .sec-head, .verify-head { padding: 9px 12px; }
      .kv { grid-template-columns: 112px minmax(0, 1fr); gap: 5px 8px; font-size: 12px; }
      .mono { font-size: 11px; word-break: break-all; }
      .totals-box { max-width: 100%; margin-left: 0; }
      .actions-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .actions-row .btn { justify-content: center; width: 100%; padding: 10px 8px; font-size: 12px; }
      .actions-row .btn-primary { grid-column: span 2; }
      .shop-stamp-round { width: 156px; height: 156px; }
      .table-wrap table { min-width: 440px; }
    }
    @media print {
      body { background: #fff; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none !important; }
      .main-card { box-shadow: none; border: none; padding: 12px 0; }
      .banner { border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="banner">
      <div>
        <div class="brand">FRESHMART</div>
        <div class="subbrand">${escapeHtml(b.businessName)} &bull; Official Electronic Tax Receipt</div>
      </div>
      <div class="verified-pill">&#10003; ${escapeHtml(ver.authenticityStatus || 'VERIFIED AUTHENTIC')}</div>
    </div>

    <div class="main-card">
      <div class="summary-strip">
        <div>
          <div class="sum-label">Receipt Number</div>
          <div class="sum-val mono">${escapeHtml(r.receiptNumber)}</div>
        </div>
        <div>
          <div class="sum-label">Total Paid</div>
          <div class="sum-val">${escapeHtml(fmtCur(t.totalAmount))}</div>
        </div>
        <div>
          <div class="sum-label">Payment Method</div>
          <div class="sum-val">${escapeHtml(p.paymentMethod)}</div>
        </div>
        <div>
          <div class="sum-label">eTIMS CUIN</div>
          <div class="sum-val mono">${escapeHtml(tax.etimsCuin)}</div>
        </div>
      </div>

      <div class="grid-2">
        <section class="sec sec-green">
          <div class="sec-head">
            <h2 class="sec-title">1. Business Details</h2>
            <span class="sec-num">KRA REGISTERED</span>
          </div>
          <div class="sec-body">
            <div class="kv">
              <div class="k">Business Name</div><div class="v">${escapeHtml(b.businessName)}</div>
              <div class="k">Trading Name</div><div class="v">${escapeHtml(b.tradingName)}</div>
              <div class="k">KRA PIN</div><div class="v mono">${escapeHtml(b.kraPin)}</div>
              <div class="k">Business Address</div><div class="v">${escapeHtml(b.businessAddress)}</div>
              <div class="k">Branch Name</div><div class="v">${escapeHtml(b.branchName)} (${escapeHtml(b.branchCode)})</div>
              <div class="k">Contact Info</div><div class="v">${escapeHtml(b.contactInfo?.phone)} &bull; ${escapeHtml(b.contactInfo?.email)}</div>
            </div>
          </div>
        </section>

        <section class="sec sec-orange">
          <div class="sec-head">
            <h2 class="sec-title">2. Receipt Details</h2>
            <span class="sec-num">${escapeHtml(r.status).toUpperCase()}</span>
          </div>
          <div class="sec-body">
            <div class="kv">
              <div class="k">Receipt Number</div><div class="v mono">${escapeHtml(r.receiptNumber)}</div>
              <div class="k">Invoice Number</div><div class="v mono">${escapeHtml(r.invoiceNumber)}</div>
              <div class="k">Date and Time</div><div class="v">${escapeHtml(fmtDate(r.dateAndTime))}</div>
              <div class="k">Cashier Name</div><div class="v">${escapeHtml(r.cashierName)}</div>
              <div class="k">POS Terminal ID</div><div class="v mono">${escapeHtml(r.posTerminalId)}</div>
              <div class="k">Transaction Ref</div><div class="v mono">${escapeHtml(r.transactionReference)}</div>
            </div>
          </div>
        </section>
      </div>

      <section class="sec sec-green">
        <div class="sec-head">
          <h2 class="sec-title">3. Purchased Products</h2>
          <span class="sec-num">${escapeHtml(items.length)} LINE ITEMS</span>
        </div>
        <div class="sec-body">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product Name</th>
                  <th class="num">Qty</th>
                  <th class="num">Unit Price</th>
                  <th class="num">Discounts</th>
                  <th class="num">Subtotal</th>
                  <th class="num">Total Amount</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
          <div class="totals-box">
            <div class="totals-rows">
              <div class="t-row"><span>Items Subtotal</span><span>${escapeHtml(fmtCur(t.subtotal))}</span></div>
              <div class="t-row disc"><span>Discounts</span><span>-${escapeHtml(fmtCur(t.discounts))}</span></div>
              <div class="t-row"><span>Taxable Amount (Excl. VAT)</span><span>${escapeHtml(fmtCur(t.taxableAmount))}</span></div>
              <div class="t-row"><span>Total Tax (VAT ${escapeHtml(t.vatRate)})</span><span>${escapeHtml(fmtCur(t.totalTax))}</span></div>
            </div>
            <div class="t-row grand"><span>Total Amount</span><span>${escapeHtml(fmtCur(t.totalAmount))}</span></div>
          </div>
        </div>
      </section>

      <div class="grid-2">
        <section class="sec sec-orange">
          <div class="sec-head">
            <h2 class="sec-title">4. Payment Details</h2>
            <span class="sec-num">SETTLEMENT</span>
          </div>
          <div class="sec-body">
            <div class="kv">
              <div class="k">Payment Method</div><div class="v">${escapeHtml(p.paymentMethod)}</div>
              <div class="k">Payment Reference</div><div class="v mono">${escapeHtml(p.paymentReference)}</div>
              <div class="k">Amount Paid</div><div class="v">${escapeHtml(fmtCur(p.amountPaid))}</div>
              <div class="k">Balance or Change</div><div class="v" style="color:${p.balanceDue > 0 ? '#c2410c' : '#047857'};">${p.balanceDue > 0 ? 'Balance Due: ' + escapeHtml(fmtCur(p.balanceDue)) : 'Change: ' + escapeHtml(fmtCur(p.change))}</div>
              ${p.mpesaPhone ? `<div class="k">M-Pesa Number</div><div class="v mono">${escapeHtml(p.mpesaPhone)}</div>` : ''}
            </div>
          </div>
        </section>

        <section class="sec sec-green">
          <div class="sec-head">
            <h2 class="sec-title">5. Tax Information (eTIMS)</h2>
            <span class="sec-num">${escapeHtml(tax.etimsMode)}</span>
          </div>
          <div class="sec-body">
            <div class="kv">
              <div class="k">Taxable Amount</div><div class="v">${escapeHtml(fmtCur(tax.taxableAmount))}</div>
              <div class="k">VAT Rate</div><div class="v">${escapeHtml(tax.vatRate)}</div>
              <div class="k">VAT Amount</div><div class="v">${escapeHtml(fmtCur(tax.vatAmount))}</div>
              <div class="k">Total Tax</div><div class="v">${escapeHtml(fmtCur(tax.totalTax))}</div>
              <div class="k">eTIMS CUIN</div><div class="v mono">${escapeHtml(tax.etimsCuin)}</div>
              <div class="k">SCU ID</div><div class="v mono">${escapeHtml(tax.scuId)}</div>
              <div class="k">Receipt Serial No.</div><div class="v mono">${escapeHtml(tax.receiptSerialNumber)}</div>
              <div class="k">Signature / Hash</div><div class="v mono">${escapeHtml(tax.digitalSignature)} &bull; ${escapeHtml(tax.receiptHash)}</div>
            </div>
          </div>
        </section>
      </div>

      <section class="verify-box">
        <div class="verify-head">
          <h2 class="sec-title">6. Receipt Verification</h2>
          <a href="${escapeHtml(kraHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-orange no-print" style="padding:6px 12px;font-size:11px;">Verify on KRA Portal &rarr;</a>
        </div>
        <div class="verify-body">
          <div class="kv">
            <div class="k">Receipt Authenticity Status</div><div class="v" style="color:${sealPrimary};">${escapeHtml(ver.authenticityStatus)}</div>
            <div class="k">Transaction Verification</div><div class="v">${escapeHtml(ver.transactionVerification)}</div>
            <div class="k">Verification Date</div><div class="v">${escapeHtml(fmtDate(ver.verificationDate))}</div>
            <div class="k">Unique Receipt ID</div><div class="v mono">${escapeHtml(ver.uniqueReceiptId)}</div>
            <div class="k">Signature Check</div><div class="v mono" style="color:${ver.signatureValid === false ? '#c2410c' : '#047857'};">${escapeHtml(ver.signatureAlgorithm || 'HMAC-SHA256')} &bull; ${ver.signatureValid === false ? 'CHECK FAILED' : 'VALID'}</div>
          </div>
          <div class="stamp-wrap">
            <div class="shop-stamp-round" role="img" aria-label="Official corporate FreshMart seal">
              <svg viewBox="0 0 220 220" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <path id="fm-portal-seal-t" d="M 21,110 A 89,89 0 0,1 199,110" />
                  <path id="fm-portal-seal-b" d="M 18,110 A 92,92 0 0,0 202,110" />
                </defs>
                <circle cx="110" cy="110" r="106" fill="${sealBg}" stroke="${sealPrimary}" stroke-width="1.2" />
                <circle cx="110" cy="110" r="102" fill="none" stroke="${sealPrimary}" stroke-width="3.8" />
                <circle cx="110" cy="110" r="97.5" fill="none" stroke="${sealAccent}" stroke-width="1.0" stroke-opacity="0.9" />
                ${Array.from({ length: 60 }, (_, i) => {
                  const a = (i * 2 * Math.PI) / 60;
                  const rO = i % 5 === 0 ? 79.5 : 77.5;
                  return `<line x1="${(110 + Math.cos(a) * rO).toFixed(2)}" y1="${(110 + Math.sin(a) * rO).toFixed(2)}" x2="${(110 + Math.cos(a) * 73.2).toFixed(2)}" y2="${(110 + Math.sin(a) * 73.2).toFixed(2)}" stroke="${i % 5 === 0 ? sealAccent : sealPrimary}" stroke-opacity="0.85" stroke-width="${i % 5 === 0 ? 1.2 : 0.75}" />`;
                }).join('')}
                <circle cx="110" cy="110" r="71.5" fill="none" stroke="${sealPrimary}" stroke-width="1.8" />
                <circle cx="110" cy="110" r="68" fill="none" stroke="${sealSecondary}" stroke-width="0.75" stroke-opacity="0.75" />
                <text fill="${sealPrimary}" font-family="Plus Jakarta Sans, ui-monospace, monospace" font-size="10.8" font-weight="800" letter-spacing="2.0">
                  <textPath href="#fm-portal-seal-t" startOffset="50%" text-anchor="middle">FRESHMART HOLDINGS LTD.</textPath>
                </text>
                <text fill="${sealPrimary}" font-family="Plus Jakarta Sans, ui-monospace, monospace" font-size="8.8" font-weight="700" letter-spacing="1.3">
                  <textPath href="#fm-portal-seal-b" startOffset="50%" text-anchor="middle">${escapeHtml(String(b.branchName || 'MAIN STORE (CBD)').toUpperCase().slice(0, 26))}</textPath>
                </text>
                <g fill="${sealAccent}">
                  <polygon points="22,107 26.5,110 22,113 17.5,110" />
                  <polygon points="198,107 202.5,110 198,113 193.5,110" />
                </g>
                <text x="110" y="65" text-anchor="middle" fill="${sealPrimary}" font-family="ui-monospace, monospace" font-size="7.4" font-weight="800" letter-spacing="1.0">OFFICIAL SEAL</text>
                <line x1="82" y1="70" x2="138" y2="70" stroke="${sealAccent}" stroke-width="1.1" />
                <text x="110" y="81" text-anchor="middle" fill="${sealSecondary}" font-family="ui-monospace, monospace" font-size="6.9" font-weight="700">${escapeHtml(String(b.branchCode || 'CBD-01').toUpperCase())}</text>
                <rect x="33" y="88" width="154" height="40" rx="2" fill="#ffffff" stroke="${sealPrimary}" stroke-width="2.1" />
                <line x1="36" y1="91.5" x2="184" y2="91.5" stroke="${sealAccent}" stroke-width="0.9" />
                <line x1="36" y1="124.5" x2="184" y2="124.5" stroke="${sealAccent}" stroke-width="0.9" />
                <polygon points="41,106 43.2,108 41,110 38.8,108" fill="${sealAccent}" />
                <polygon points="179,106 181.2,108 179,110 176.8,108" fill="${sealAccent}" />
                <text x="110" y="109" text-anchor="middle" fill="${sealPrimary}" font-family="Plus Jakarta Sans, sans-serif" font-size="10.8" font-weight="900" letter-spacing="0.8">${escapeHtml(String(ver.authenticityStatus || 'VERIFIED AUTHENTIC').toUpperCase())}</text>
                <text x="110" y="121" text-anchor="middle" fill="${sealPrimary}" font-family="ui-monospace, monospace" font-size="8.3" font-weight="800">TEL: ${escapeHtml(storeContactPhone)}</text>
                <rect x="52" y="136" width="116" height="17" rx="1.5" fill="#fff7ed" stroke="${sealAccent}" stroke-width="1.1" />
                <text x="110" y="147.8" text-anchor="middle" fill="${sealPrimary}" font-family="ui-monospace, monospace" font-size="7.6" font-weight="800">${escapeHtml(String(stampDateTime))}</text>
                <text x="110" y="164" text-anchor="middle" fill="${sealSecondary}" font-family="ui-monospace, monospace" font-size="6.6" font-weight="700" letter-spacing="0.8">KRA eTIMS VERIFIED</text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      <section class="sec sec-orange no-print">
        <div class="sec-head">
          <h2 class="sec-title">7. Customer Services</h2>
          <span class="sec-num">SELF-SERVICE DESK</span>
        </div>
        <div class="sec-body">
          <div class="actions-row">
            <a href="/r/${encodeURIComponent(String(r.receiptNumber || ''))}/pdf?t=${encodeURIComponent(token)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">&#128196; Open Official PDF</a>
            <button type="button" id="btn-pdf" class="btn btn-orange">&#11015; Download PDF</button>
            <a href="https://wa.me/?text=${shareText}" target="_blank" rel="noopener noreferrer" class="btn btn-wa">Share via WhatsApp</a>
            <a href="mailto:?subject=${mailSubject}&body=${shareText}" class="btn btn-email">Share via Email</a>
            <button type="button" id="btn-print" class="btn btn-dark-emerald">Print Receipt</button>
            <button type="button" id="btn-copy" class="btn btn-copy">Copy Receipt Link</button>
          </div>
          <div id="action-toast" style="display:none;margin-bottom:12px;padding:9px 13px;border-radius:10px;background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;font-size:12.5px;font-weight:700;"></div>

          <div class="policy-grid">
            <div class="policy-box">
              <h4>Return &amp; Exchange Policy</h4>
              <p style="margin:0;">${escapeHtml(cs.returnPolicy)}</p>
            </div>
            <div class="policy-box policy-orange">
              <h4>Warranty Information</h4>
              <p style="margin:0;">${escapeHtml(cs.warrantyInfo)}</p>
            </div>
            <div class="policy-box">
              <h4>Contact Business</h4>
              <p style="margin:0 0 6px;">Need assistance with your order? Reach Freshmart Customer Support:</p>
              <div><strong>Tel:</strong> <a href="tel:${escapeHtml(cs.supportPhone)}">${escapeHtml(cs.supportPhone)}</a></div>
              <div><strong>Email:</strong> <a href="mailto:${escapeHtml(cs.supportEmail)}">${escapeHtml(cs.supportEmail)}</a></div>
            </div>
          </div>

          <form id="report-form" class="report-form" method="post" action="${escapeHtml(reportActionUrl)}">
            <input type="hidden" name="token" value="${escapeHtml(token)}" />
            <h4 style="margin:0 0 10px;font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#c2410c;">Report a Problem with this Receipt</h4>
            <div class="form-grid">
              <div>
                <label for="issueType" style="display:block;font-size:11px;font-weight:800;margin-bottom:4px;color:#7c2d12;">Issue Category</label>
                <select id="issueType" name="issueType">
                  <option value="Missing or Wrong Item">Missing or Wrong Item</option>
                  <option value="Overcharge / Price Discrepancy">Overcharge / Price Discrepancy</option>
                  <option value="Damaged / Expired Product">Damaged / Expired Product</option>
                  <option value="Tax Invoice / KRA PIN Query">Tax Invoice / KRA PIN Query</option>
                  <option value="Payment / M-Pesa Reconciliation">Payment / M-Pesa Reconciliation</option>
                </select>
              </div>
              <div>
                <label for="contact" style="display:block;font-size:11px;font-weight:800;margin-bottom:4px;color:#7c2d12;">Phone or Email (for follow-up)</label>
                <input id="contact" name="contact" type="text" placeholder="e.g. 0712 345 678 or email" />
              </div>
            </div>
            <textarea id="message" name="message" rows="3" placeholder="Describe what happened so our store manager can assist..." required></textarea>
            <div style="margin-top:10px;display:flex;flex-wrap:wrap;align-items:center;gap:12px;">
              <button type="submit" class="btn btn-warn">Submit Problem Report</button>
              <span id="report-status" class="status-msg"></span>
            </div>
          </form>
        </div>
      </section>

      <div class="doc-footer">
        <div class="doc-footer-end">***END OF LEGAL RECEIPT***</div>
        <div class="doc-footer-dev">${escapeHtml(developerCredit)}</div>
      </div>
    </div>
  </div>

  <script id="receipt-data" type="application/json">${safeJson}</script>
  <script>
    (function() {
      var payload = JSON.parse(document.getElementById('receipt-data').textContent || '{}');
      var rc = payload.receipt || {};
      var tok = payload.token || '';

      function fmtCur(n) {
        return 'KES ' + Number(n || 0).toFixed(2);
      }

      function showActionToast(msg) {
        var toast = document.getElementById('action-toast');
        if (!toast) return;
        toast.textContent = msg;
        toast.style.display = 'block';
        setTimeout(function() { toast.style.display = 'none'; }, 2800);
      }

      document.getElementById('btn-print').addEventListener('click', function() {
        showActionToast('Opening print dialog...');
        window.print();
      });

      document.getElementById('btn-copy').addEventListener('click', function() {
        var btn = this;
        var text = window.location.href;
        var done = function() {
          btn.textContent = 'Link Copied!';
          showActionToast('Digital receipt link copied to clipboard.');
          setTimeout(function() { btn.textContent = 'Copy Receipt Link'; }, 2200);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function() {
            var ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); } catch (e) {}
            ta.remove();
            done();
          });
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch (e) {}
          ta.remove();
          done();
        }
      });

      document.getElementById('btn-pdf').addEventListener('click', function() {
        var rd = rc.receiptDetails || {};
        var recId = rd.receiptNumber || '';
        var pdfUrl = rc.digitalReceiptPdfUrl || ('/r/' + encodeURIComponent(recId) + '/pdf?t=' + encodeURIComponent(tok));
        var sep = pdfUrl.indexOf('?') >= 0 ? '&' : '?';
        var dlUrl = pdfUrl + sep + 'download=1';
        var a = document.createElement('a');
        a.href = dlUrl;
        a.download = 'FreshMart-Receipt-' + (recId || 'Official') + '.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showActionToast('Downloading official detailed PDF receipt...');
      });

      document.getElementById('report-form').addEventListener('submit', function(e) {
        e.preventDefault();
        var statusEl = document.getElementById('report-status');
        var submitBtn = this.querySelector('button[type="submit"]');
        var issueType = document.getElementById('issueType').value;
        var contact = document.getElementById('contact').value.trim();
        var message = document.getElementById('message').value.trim();
        if (!message) {
          statusEl.style.color = '#b91c1c';
          statusEl.textContent = 'Please describe the issue before submitting.';
          return;
        }
        if (submitBtn) submitBtn.disabled = true;
        statusEl.style.color = '#475569';
        statusEl.textContent = 'Submitting report...';
        var receiptId = (rc.receiptDetails && rc.receiptDetails.receiptNumber) || '';
        fetch('/api/public/receipt/' + encodeURIComponent(receiptId) + '/report?t=' + encodeURIComponent(tok), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ issueType: issueType, contact: contact, message: message, token: tok })
        }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
          .then(function(res) {
            if (!res.ok || !res.d.success) {
              statusEl.style.color = '#c2410c';
              statusEl.textContent = res.d.error || 'Could not submit report.';
            } else {
              statusEl.style.color = '#047857';
              statusEl.textContent = 'Ticket ' + res.d.report.id + ' logged with Freshmart Store Management.';
              document.getElementById('message').value = '';
              showActionToast('Problem report ' + res.d.report.id + ' submitted.');
            }
          }).catch(function() {
            statusEl.style.color = '#c2410c';
            statusEl.textContent = 'Network error submitting report.';
          }).finally(function() {
            if (submitBtn) submitBtn.disabled = false;
          });
      });
    })();
  </script>
</body>
</html>`;
}

interface MpesaTransaction {
  checkoutRequestId: string;
  merchantRequestId?: string;
  phoneNumber: string;
  amount: number;
  status: 'pending' | 'success' | 'cancelled' | 'failed';
  receiptNumber?: string;
  resultDesc?: string;
  timestamp: number;
  shortCode?: string;
  partyB?: string;
  transactionType?: string;
}

// In-memory store & cache for active transactions, token, environment, and callback probe
const activeTransactions = new Map<string, MpesaTransaction>();
let tokenCache: { token: string; expiresAt: number; environment: 'production' | 'sandbox' } | null = null;
let callbackProbeCache: { callBackUrl: string; appUrlCallback: string | null; appUrlStatus: number | string; expiresAt: number } | null = null;

function getMpesaTimestamp(): string {
  const eatNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const year = eatNow.getUTCFullYear();
  const month = String(eatNow.getUTCMonth() + 1).padStart(2, '0');
  const day = String(eatNow.getUTCDate()).padStart(2, '0');
  const hours = String(eatNow.getUTCHours()).padStart(2, '0');
  const minutes = String(eatNow.getUTCMinutes()).padStart(2, '0');
  const seconds = String(eatNow.getUTCSeconds()).padStart(2, '0');
  return `${year}${month}${day}${hours}${minutes}${seconds}`;
}

function formatKenyanPhoneNumber(phone: string): string {
  const cleaned = String(phone || '').replace(/\D/g, '');
  if (cleaned.startsWith('254') && cleaned.length === 12) return cleaned;
  if (cleaned.startsWith('0') && cleaned.length === 10) return `254${cleaned.slice(1)}`;
  if ((cleaned.startsWith('7') || cleaned.startsWith('1')) && cleaned.length === 9) return `254${cleaned}`;
  return cleaned;
}

interface DarajaHttpResult {
  ok: boolean;
  status: number;
  statusText: string;
  bodyText: string;
  json: Record<string, any>;
}

function darajaHttpOnce(
  urlStr: string,
  options: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {}
): Promise<DarajaHttpResult> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const timeoutMs = options.timeoutMs ?? 25000;
    const headers: Record<string, string> = { ...(options.headers || {}) };
    if (options.body) {
      headers['Content-Length'] = Buffer.byteLength(options.body, 'utf8').toString();
    }

    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: options.method || 'GET',
        headers,
        agent: safaricomAgent,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          const bodyText = Buffer.concat(chunks).toString('utf8');
          const status = res.statusCode || 0;
          let json: Record<string, any> = {};
          try {
            json = bodyText ? JSON.parse(bodyText) : {};
          } catch {
            json = {};
          }
          resolve({
            ok: status >= 200 && status < 300,
            status,
            statusText: res.statusMessage || '',
            bodyText,
            json,
          });
        });
      }
    );

    req.on('timeout', () => {
      const err: any = new Error(`Connect/Request Timeout (${timeoutMs}ms) to ${parsed.hostname}`);
      err.code = 'ETIMEDOUT';
      req.destroy(err);
    });

    req.on('error', (err) => reject(err));

    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

async function darajaRequest(
  urlStr: string,
  options: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string; timeoutMs?: number; retries?: number } = {}
): Promise<DarajaHttpResult> {
  const maxAttempts = (options.retries ?? 2) + 1;
  let lastErr: any;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await darajaHttpOnce(urlStr, options);
    } catch (err: any) {
      lastErr = err;
      const code = err?.code || err?.cause?.code || '';
      const isTransient =
        code === 'ETIMEDOUT' ||
        code === 'ECONNRESET' ||
        code === 'ECONNREFUSED' ||
        code === 'EAI_AGAIN' ||
        code === 'ENOTFOUND' ||
        /timeout|socket hang up|reset/i.test(err?.message || '');

      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      console.warn(`[M-Pesa] Transient network error on ${urlStr} (attempt ${attempt}/${maxAttempts}): ${code || err.message}. Retrying...`);
      await new Promise((r) => setTimeout(r, 450 * attempt));
    }
  }

  throw lastErr;
}

/**
 * Resolves the CallBackURL for Safaricom Daraja and verifies whether APP_URL is directly reachable (HTTP 200 without 302 auth redirect).
 */
async function resolveCallbackUrl(): Promise<{ callBackUrl: string; appUrlCallback: string | null; appUrlStatus: number | string }> {
  const now = Date.now();
  if (callbackProbeCache && callbackProbeCache.expiresAt > now) {
    return {
      callBackUrl: callbackProbeCache.callBackUrl,
      appUrlCallback: callbackProbeCache.appUrlCallback,
      appUrlStatus: callbackProbeCache.appUrlStatus,
    };
  }

  const explicitCallback = process.env.MPESA_CALLBACK_URL?.trim();
  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '');
  const appUrlCallback = appUrl ? `${appUrl}/api/mpesa/callback` : null;

  let appUrlStatus: number | string = 'not_configured';
  if (appUrlCallback) {
    try {
      const probe = await fetch(appUrlCallback, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ probe: true }),
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      });
      appUrlStatus = probe.status;
      console.log(`[M-Pesa] Environment APP_URL callback probe (${appUrlCallback}) -> HTTP ${probe.status}`);
    } catch (err: any) {
      appUrlStatus = `error:${err.message}`;
      console.warn(`[M-Pesa] Environment APP_URL callback probe failed (${appUrlCallback}):`, err.message);
    }
  }

  let resolved = 'https://webhook.site/32a80d3c-f751-475c-a6ae-ba8c8644bd18';
  if (explicitCallback) {
    resolved = explicitCallback;
  } else if (appUrlCallback && typeof appUrlStatus === 'number' && appUrlStatus >= 200 && appUrlStatus < 300) {
    resolved = appUrlCallback;
  }

  callbackProbeCache = {
    callBackUrl: resolved,
    appUrlCallback,
    appUrlStatus,
    expiresAt: now + 5 * 60 * 1000,
  };
  return { callBackUrl: resolved, appUrlCallback, appUrlStatus };
}

/**
 * Fetches OAuth Bearer token from Safaricom Daraja API
 */
async function getDarajaAccessToken(): Promise<{ token: string; environment: 'production' | 'sandbox' }> {
  if (!MPESA_CONFIG.consumerKey || !MPESA_CONFIG.consumerSecret || !MPESA_CONFIG.passkey) {
    throw new Error('M-Pesa Daraja credentials are not configured in server environment variables (MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_PASSKEY).');
  }
  const now = Date.now();
  if (tokenCache && tokenCache.expiresAt > now + 60000) {
    return { token: tokenCache.token, environment: tokenCache.environment };
  }

  const auth = Buffer.from(`${MPESA_CONFIG.consumerKey}:${MPESA_CONFIG.consumerSecret}`).toString('base64');

  // Try Live Daraja production endpoint first with keep-alive + retry
  let prodHttpRejected = false;
  let prodErrorMsg = '';

  try {
    const res = await darajaRequest(`${MPESA_CONFIG.apiBase}/oauth/v1/generate?grant_type=client_credentials`, {
      method: 'GET',
      headers: { Authorization: `Basic ${auth}` },
      timeoutMs: 25000,
      retries: 2,
    });
    console.log(`[M-Pesa] Production OAuth response status: HTTP ${res.status} ${res.statusText}`);

    if (res.ok && res.json.access_token) {
      const expiresInSec = parseInt(String(res.json.expires_in || '3599'), 10) || 3599;
      tokenCache = {
        token: String(res.json.access_token),
        expiresAt: now + expiresInSec * 1000,
        environment: 'production',
      };
      return { token: tokenCache.token, environment: 'production' };
    }

    if (res.status === 400 || res.status === 401) {
      prodHttpRejected = true;
    }
    prodErrorMsg = `HTTP ${res.status}: ${res.bodyText}`;
  } catch (err: any) {
    prodErrorMsg = err?.message || 'Production OAuth connection failed';
    console.error('[M-Pesa] Production OAuth network error:', prodErrorMsg);
  }

  // Only fall back to Sandbox when Production explicitly rejected the credentials (400/401)
  if (!prodHttpRejected) {
    throw new Error(`Unable to reach Safaricom Production Daraja (${prodErrorMsg}). Please check network connectivity and try again.`);
  }

  const sandboxRes = await darajaRequest(`${MPESA_CONFIG.sandboxBase}/oauth/v1/generate?grant_type=client_credentials`, {
    method: 'GET',
    headers: { Authorization: `Basic ${auth}` },
    timeoutMs: 20000,
    retries: 1,
  });
  console.log(`[M-Pesa] Sandbox OAuth response status: HTTP ${sandboxRes.status} ${sandboxRes.statusText}`);

  if (!sandboxRes.ok || !sandboxRes.json.access_token) {
    throw new Error(`Failed to obtain Daraja access token: ${sandboxRes.status} ${sandboxRes.bodyText}`);
  }

  const expiresInSec = parseInt(String(sandboxRes.json.expires_in || '3599'), 10) || 3599;
  tokenCache = {
    token: String(sandboxRes.json.access_token),
    expiresAt: now + expiresInSec * 1000,
    environment: 'sandbox',
  };
  return { token: tokenCache.token, environment: 'sandbox' };
}

// ==================== API ROUTES ====================

// ==================== AUTHENTICATION & STAFF ROUTES ====================

app.get('/api/auth/status', (_req: Request, res: Response) => {
  try {
    res.json({ success: true, ...getAuthStatus() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Auth status unavailable' });
  }
});

app.get('/api/auth/staff', (_req: Request, res: Response) => {
  try {
    res.json({ success: true, staff: getPublicStaffList(), ...getAuthStatus() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to load staff roster' });
  }
});

app.post('/api/auth/setup', (req: Request, res: Response) => {
  try {
    const { adminPin, cashierPin } = req.body || {};
    const result = initializeFirstRunAdmin(adminPin, cashierPin);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Setup failed' });
  }
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  try {
    const { userId, pin, mode, biometricToken } = req.body || {};
    if (!userId) {
      res.status(400).json({ success: false, error: 'Staff selection is required.' });
      return;
    }

    const authResult = mode === 'biometric'
      ? authenticateStaffWithBiometricToken(userId, biometricToken)
      : authenticateStaffWithPin(userId, pin);

    if (!authResult) {
      try {
        appendSecurityAudit({
          actorId: String(userId || 'unknown'),
          actorName: String(userId || 'Unknown'),
          actorRole: 'unknown',
          action: mode === 'biometric' ? 'LOGIN_BIOMETRIC_FAILED' : 'LOGIN_PIN_FAILED',
          severity: 'warning',
          target: String(userId || ''),
        });
      } catch {}
      res.status(401).json({
        success: false,
        error: mode === 'biometric'
          ? 'Biometric sensor not bound on this terminal for this cashier. Sign in with your PIN once to enroll.'
          : 'Invalid staff PIN.',
      });
      return;
    }
    try {
      appendSecurityAudit({
        actorId: authResult.user.id,
        actorName: authResult.user.name,
        actorRole: authResult.user.role,
        action: mode === 'biometric' ? 'LOGIN_BIOMETRIC_OK' : 'LOGIN_PIN_OK',
        severity: 'info',
        target: authResult.user.id,
      });
    } catch {}
    res.json({ success: true, ...authResult });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Authentication failed' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ success: true, user: req.staffUser });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  revokeBearerSession(req.headers.authorization);
  res.json({ success: true });
});

app.post('/api/auth/biometric-enroll', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const targetId = String(req.body?.userId || req.staffUser?.id || '');
    const callerRole = req.staffUser?.role;
    if (targetId !== req.staffUser?.id && callerRole !== 'admin' && callerRole !== 'manager' && callerRole !== 'developer') {
      res.status(403).json({ success: false, error: 'Cannot enroll biometric key for another user.' });
      return;
    }
    const result = enrollStaffBiometric(targetId);
    res.json({ success: true, userId: targetId, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Biometric enrollment failed' });
  }
});

// ==================== WEBAUTHN MOBILE FINGERPRINT ROUTES ====================

function getWebauthnRpContext(req: Request): { origin: string; rpId: string } {
  const originHeader = String(req.headers.origin || '').trim();
  const origin = originHeader || getRequestOrigin(req);
  let rpId = 'localhost';
  try {
    rpId = new URL(origin).hostname;
  } catch {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    rpId = host.split(':')[0] || 'localhost';
  }
  return { origin, rpId };
}

app.post('/api/auth/webauthn/register-options', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const targetId = String(req.body?.userId || req.staffUser?.id || '');
    const callerRole = req.staffUser?.role;
    if (targetId !== req.staffUser?.id && callerRole !== 'admin' && callerRole !== 'developer') {
      res.status(403).json({ success: false, error: 'You can only register a fingerprint for your own account.' });
      return;
    }
    const { rpId } = getWebauthnRpContext(req);
    const options = createWebauthnRegisterOptions(targetId, rpId);
    res.json({ success: true, options });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed to prepare fingerprint enrollment' });
  }
});

app.post('/api/auth/webauthn/register-verify', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const targetId = String(req.body?.userId || req.staffUser?.id || '');
    const callerRole = req.staffUser?.role;
    if (targetId !== req.staffUser?.id && callerRole !== 'admin' && callerRole !== 'developer') {
      res.status(403).json({ success: false, error: 'Cannot register biometric for another user.' });
      return;
    }
    const { origin } = getWebauthnRpContext(req);
    const result = verifyAndSaveWebauthnCredential({
      userId: targetId,
      credentialId: req.body?.credentialId,
      clientDataJSON: req.body?.clientDataJSON,
      publicKeySpki: req.body?.publicKeySpki,
      alg: req.body?.alg,
      deviceLabel: req.body?.deviceLabel,
      expectedOrigin: origin,
    });
    res.json({ success: true, ...result, staff: getPublicStaffList() });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Fingerprint enrollment verification failed' });
  }
});

app.post('/api/auth/webauthn/login-options', (req: Request, res: Response) => {
  try {
    const userId = String(req.body?.userId || '');
    if (!userId) {
      res.status(400).json({ success: false, error: 'Staff selection is required.' });
      return;
    }
    const { rpId } = getWebauthnRpContext(req);
    const options = createWebauthnLoginOptions(userId, rpId);
    res.json({ success: true, options });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Fingerprint login unavailable' });
  }
});

app.post('/api/auth/webauthn/login-verify', (req: Request, res: Response) => {
  try {
    const { userId, credentialId, clientDataJSON, authenticatorData, signature } = req.body || {};
    if (!userId || !credentialId || !clientDataJSON || !authenticatorData || !signature) {
      res.status(400).json({ success: false, error: 'Incomplete fingerprint assertion payload.' });
      return;
    }
    const { origin, rpId } = getWebauthnRpContext(req);
    const authResult = verifyWebauthnLoginAssertion({
      userId: String(userId),
      credentialId: String(credentialId),
      clientDataJSON: String(clientDataJSON),
      authenticatorData: String(authenticatorData),
      signature: String(signature),
      expectedOrigin: origin,
      expectedRpId: rpId,
    });
    if (!authResult) {
      res.status(401).json({ success: false, error: 'Fingerprint verification failed. Please retry or use your PIN.' });
      return;
    }
    res.json({ success: true, ...authResult });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Fingerprint verification error' });
  }
});

app.post('/api/auth/verify-supervisor', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const { pin } = req.body || {};
    const supervisor = verifySupervisorPinServer(pin);
    if (!supervisor) {
      res.status(403).json({ success: false, error: 'Invalid Supervisor PIN. Enter an Admin or Manager PIN.' });
      return;
    }
    res.json({ success: true, supervisor });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Supervisor check failed' });
  }
});

app.post('/api/auth/reset-pin', (req: AuthedRequest, res: Response) => {
  try {
    const caller = verifyBearerSession(req.headers.authorization);
    const { userId, newPin, adminPin } = req.body || {};
    const updated = resetStaffPinWithAdminAuth(userId, newPin, adminPin, caller?.role);
    res.json({ success: true, user: updated });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed to reset staff PIN' });
  }
});

app.post('/api/auth/staff', requireAuth, requireSupervisor, (req: AuthedRequest, res: Response) => {
  try {
    const created = createStaffUser(req.body || {});
    res.json({ success: true, user: created, staff: getPublicStaffList() });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed to add staff user' });
  }
});

app.post('/api/auth/set-cashier-pins', requireAuth, requireSupervisor, (req: AuthedRequest, res: Response) => {
  try {
    const pin = String(req.body?.pin || '8989').trim();
    const scope = req.body?.scope === 'cashiers' ? 'cashiers' : 'all';
    const result = setAllCashiersPin(pin, scope);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed to update staff PINs' });
  }
});

// ==================== M-PESA DARAJA ROUTES ====================

// Health & M-Pesa Configuration Status (non-secret capability flags only)
app.get('/api/mpesa/status', async (_req: Request, res: Response) => {
  const callbackInfo = await resolveCallbackUrl();
  res.json({
    status: 'ready',
    merchantName: (process.env.MPESA_MERCHANT_NAME || 'FRESHMART').trim(),
    shortCode: MPESA_CONFIG.shortCode,
    storeNumber: process.env.MPESA_STORE_NUMBER || '',
    tillNumber: process.env.MPESA_TILL_NUMBER || '',
    hasKey: Boolean(MPESA_CONFIG.consumerKey),
    hasSecret: Boolean(MPESA_CONFIG.consumerSecret),
    hasPasskey: Boolean(MPESA_CONFIG.passkey),
    callBackUrl: callbackInfo.callBackUrl,
    appUrlCallback: callbackInfo.appUrlCallback,
    appUrlCallbackStatus: callbackInfo.appUrlStatus,
    environment: 'production'
  });
});

// STK Push Request (Authenticated POS staff)
app.post('/api/mpesa/stkpush', requireAuth, async (req: AuthedRequest, res: Response): Promise<void> => {
  try {
    const { phoneNumber, amount, accountReference, transactionDesc, transactionType, tillNumber, shortCode, storeNumber } = req.body;

    if (!phoneNumber) {
      res.status(400).json({ error: 'Phone number is required' });
      return;
    }

    const formattedPhone = formatKenyanPhoneNumber(phoneNumber);
    if (!/^254[17]\d{8}$/.test(formattedPhone)) {
      res.status(400).json({ 
        error: `Invalid Kenyan phone number format (${formattedPhone}). Must start with 07 or 01 (e.g. 0712345678).` 
      });
      return;
    }

    const activeTxType = transactionType === 'CustomerBuyGoodsOnline' ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline';
    // For Buy Goods: Safaricom requires BusinessShortCode = Store/Head Office Number, PartyB = Till Number
    // For Paybill: BusinessShortCode = Paybill Number, PartyB = Paybill Number
    const envStore = (process.env.MPESA_STORE_NUMBER || MPESA_CONFIG.shortCode).trim();
    const envTill = (process.env.MPESA_TILL_NUMBER || '').trim();
    const reqStore = String(storeNumber || '').trim();
    const reqTill = String(tillNumber || req.body.partyB || '').trim();

    let activeShortCode = String(reqStore || envStore || shortCode || MPESA_CONFIG.shortCode).trim();
    let activePartyB = activeTxType === 'CustomerBuyGoodsOnline'
      ? String(reqTill || envTill || shortCode || MPESA_CONFIG.shortCode).trim()
      : activeShortCode;

    // Self-heal if Store Number and Till Number were accidentally entered in swapped UI fields
    if (
      activeTxType === 'CustomerBuyGoodsOnline' &&
      envTill &&
      reqStore === envTill &&
      (!reqTill || reqTill === envStore || reqTill === MPESA_CONFIG.shortCode)
    ) {
      console.warn(`[M-Pesa] Detected swapped Store/Till override (storeNumber=${reqStore}, tillNumber=${reqTill || '(empty)'}). Auto-correcting to Store=${envStore}, Till=${envTill}.`);
      activeShortCode = envStore;
      activePartyB = envTill;
    }

    // Daraja spec: AccountReference max 12 alphanumeric chars, TransactionDesc max 13 chars, Amount positive integer
    const defaultAccountRef = activePartyB || '1878889';
    const sanitizedAccountRef = String(accountReference || defaultAccountRef).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || defaultAccountRef;
    const merchantDesc = (process.env.MPESA_MERCHANT_NAME || 'FRESHMART').trim();
    const sanitizedTxDesc = String(transactionDesc || merchantDesc).trim().slice(0, 13) || 'FRESHMART';

    const numAmount = Math.max(1, Math.round(Number(amount) || 1));
    const timestamp = getMpesaTimestamp();
    const password = Buffer.from(`${activeShortCode}${MPESA_CONFIG.passkey}${timestamp}`).toString('base64');
    
    const { token, environment } = await getDarajaAccessToken();
    const baseUrl = environment === 'production' ? MPESA_CONFIG.apiBase : MPESA_CONFIG.sandboxBase;
    const { callBackUrl, appUrlCallback, appUrlStatus } = await resolveCallbackUrl();

    const payload = {
      BusinessShortCode: activeShortCode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: activeTxType,
      Amount: numAmount,
      PartyA: formattedPhone,
      PartyB: activePartyB,
      PhoneNumber: formattedPhone,
      CallBackURL: callBackUrl,
      AccountReference: sanitizedAccountRef,
      TransactionDesc: sanitizedTxDesc,
    };

    console.log(`[M-Pesa] Sending STK Push (${activeTxType}) to ${formattedPhone} for KES ${numAmount} via ${environment}...`);
    console.log('[M-Pesa] STK Payload Summary:', {
      BusinessShortCode: payload.BusinessShortCode,
      PartyB: payload.PartyB,
      TransactionType: payload.TransactionType,
      Amount: payload.Amount,
      PartyA: payload.PartyA,
      Timestamp: payload.Timestamp,
      CallBackURL: payload.CallBackURL,
      appUrlCallback,
      appUrlStatus,
      AccountReference: payload.AccountReference,
      TransactionDesc: payload.TransactionDesc,
      PasswordLength: payload.Password.length,
    });

    let darajaRes = await darajaRequest(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      timeoutMs: 25000,
      retries: 1,
    });

    if (darajaRes.status === 401) {
      console.warn('[M-Pesa] STK Push received HTTP 401 (expired/invalid token). Clearing cache and retrying once...');
      tokenCache = null;
      const refreshed = await getDarajaAccessToken();
      const refreshedBase = refreshed.environment === 'production' ? MPESA_CONFIG.apiBase : MPESA_CONFIG.sandboxBase;
      darajaRes = await darajaRequest(`${refreshedBase}/mpesa/stkpush/v1/processrequest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${refreshed.token}`,
        },
        body: JSON.stringify(payload),
        timeoutMs: 25000,
        retries: 1,
      });
    }

    const responseData = darajaRes.json;
    console.log(`[M-Pesa] Daraja STK Push HTTP Status: ${darajaRes.status} ${darajaRes.statusText}`);
    console.log('[M-Pesa] Daraja Response:', responseData);

    if (responseData.ResponseCode === '0') {
      const checkoutId = responseData.CheckoutRequestID;
      activeTransactions.set(checkoutId, {
        checkoutRequestId: checkoutId,
        merchantRequestId: responseData.MerchantRequestID,
        phoneNumber: formattedPhone,
        amount: numAmount,
        status: 'pending',
        timestamp: Date.now(),
        shortCode: activeShortCode,
        partyB: activePartyB,
        transactionType: activeTxType,
      });

      res.json({
        success: true,
        checkoutRequestId: checkoutId,
        merchantRequestId: responseData.MerchantRequestID,
        customerMessage: responseData.CustomerMessage || 'STK Push sent successfully. Please check your phone.',
        phoneNumber: formattedPhone,
        amount: numAmount,
        transactionType: activeTxType,
        shortCode: activeShortCode,
        partyB: activePartyB,
        callBackUrl,
        environment,
      });
    } else {
      res.status(400).json({
        success: false,
        error: responseData.errorMessage || responseData.ResponseDescription || `Daraja rejected STK Push (HTTP ${darajaRes.status})`,
        details: responseData,
      });
    }
  } catch (err: any) {
    console.error('[M-Pesa] STK Push Exception:', err);
    const isTimeoutOrNetwork =
      err?.code === 'ETIMEDOUT' ||
      err?.code === 'ECONNRESET' ||
      err?.code === 'EAI_AGAIN' ||
      /timeout|reach Safaricom|socket/i.test(err?.message || '');
    res.status(isTimeoutOrNetwork ? 504 : 500).json({
      success: false,
      error: err.message || 'Internal server error while processing M-Pesa STK push',
    });
  }
});

// STK Push Query (Authenticated POS staff)
app.get('/api/mpesa/query/:checkoutRequestId', requireAuth, async (req: AuthedRequest, res: Response): Promise<void> => {
  const checkoutRequestId = String(req.params.checkoutRequestId || '');
  const localTx = activeTransactions.get(checkoutRequestId) as any;

  if (localTx && (localTx.status === 'success' || localTx.status === 'cancelled' || localTx.status === 'failed')) {
    res.json(localTx);
    return;
  }

  try {
    const timestamp = getMpesaTimestamp();
    const queryShortCode = (localTx && localTx.shortCode) || MPESA_CONFIG.shortCode;
    const password = Buffer.from(`${queryShortCode}${MPESA_CONFIG.passkey}${timestamp}`).toString('base64');
    const { token, environment } = await getDarajaAccessToken();
    const baseUrl = environment === 'production' ? MPESA_CONFIG.apiBase : MPESA_CONFIG.sandboxBase;

    const queryPayload = {
      BusinessShortCode: queryShortCode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    };

    let queryRes = await darajaRequest(`${baseUrl}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(queryPayload),
      timeoutMs: 20000,
      retries: 1,
    });

    if (queryRes.status === 401) {
      tokenCache = null;
      const refreshed = await getDarajaAccessToken();
      const refreshedBase = refreshed.environment === 'production' ? MPESA_CONFIG.apiBase : MPESA_CONFIG.sandboxBase;
      queryRes = await darajaRequest(`${refreshedBase}/mpesa/stkpushquery/v1/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${refreshed.token}`,
        },
        body: JSON.stringify(queryPayload),
        timeoutMs: 20000,
        retries: 1,
      });
    }

    const queryData = queryRes.json;
    console.log(`[M-Pesa] Query (${checkoutRequestId}) HTTP Status: ${queryRes.status} ${queryRes.statusText}`);
    console.log(`[M-Pesa] Query (${checkoutRequestId}) Response:`, queryData);
    const rCode = queryData.ResultCode !== undefined ? String(queryData.ResultCode) : null;
    const rDesc = String(queryData.ResultDesc || '');

    if (rCode === '0') {
      const receiptNo = 'MP' + Date.now().toString().slice(-8).toUpperCase();
      const updated: MpesaTransaction = {
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'success',
        receiptNumber: receiptNo,
        resultDesc: queryData.ResultDesc || 'The service request is processed successfully.',
        timestamp: Date.now(),
      };
      activeTransactions.set(checkoutRequestId, updated);
      res.json(updated);
      return;
    } else if (rCode === '1032') {
      const updated: MpesaTransaction = {
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'cancelled',
        resultDesc: 'Transaction was cancelled by user on handset.',
        timestamp: Date.now(),
      };
      activeTransactions.set(checkoutRequestId, updated);
      res.json(updated);
      return;
    } else if (rCode === '1037') {
      const updated: MpesaTransaction = {
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'failed',
        resultDesc: 'Customer handset timed out without PIN entry or was unreachable.',
        timestamp: Date.now(),
      };
      activeTransactions.set(checkoutRequestId, updated);
      res.json(updated);
      return;
    } else if (rCode === '1') {
      const updated: MpesaTransaction = {
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'failed',
        resultDesc: 'Insufficient M-Pesa balance on customer phone.',
        timestamp: Date.now(),
      };
      activeTransactions.set(checkoutRequestId, updated);
      res.json(updated);
      return;
    } else if (rCode === '2001') {
      const updated: MpesaTransaction = {
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'failed',
        resultDesc: 'Wrong M-Pesa PIN was entered on customer phone.',
        timestamp: Date.now(),
      };
      activeTransactions.set(checkoutRequestId, updated);
      res.json(updated);
      return;
    } else if (rCode === '2002') {
      const usedShortCode = localTx?.shortCode || MPESA_CONFIG.shortCode;
      const updated: MpesaTransaction = {
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'failed',
        resultDesc: `Safaricom Code 2002 (Agent/Store Mismatch): Ensure Store Number (BusinessShortCode: ${usedShortCode}) and counter Till Number (PartyB) match your Safaricom *234# > Store Details.`,
        timestamp: Date.now(),
      };
      activeTransactions.set(checkoutRequestId, updated);
      res.json(updated);
      return;
    } else if (rCode === '2029') {
      const usedShortCode = localTx?.shortCode || MPESA_CONFIG.shortCode;
      const updated: MpesaTransaction = {
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'failed',
        resultDesc: `Safaricom Code 2029: ${rDesc || 'Failed due to an unresolved reason type.'} (Shortcode ${usedShortCode} as ${localTx?.transactionType || 'STK'} cannot resolve on Safaricom's switch). Try Buy Goods Till mode with your counter Till Number in PartyB.`,
        timestamp: Date.now(),
      };
      activeTransactions.set(checkoutRequestId, updated);
      res.json(updated);
      return;
    } else if (rCode === '4999' && /duplicated|ussd|pending|in progress/i.test(rDesc)) {
      res.json({
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'pending',
        resultDesc: 'Prompt active on handset. Waiting for customer to enter PIN...',
      });
      return;
    } else if (rCode !== null) {
      const usedShortCode = localTx?.shortCode || MPESA_CONFIG.shortCode;
      const usedPartyB = localTx?.partyB || usedShortCode;
      const extraHint = /merchant does not exist/i.test(rDesc)
        ? ` (Sent BusinessShortCode=${usedShortCode}, PartyB=${usedPartyB}. Verify this shortcode has completed LNM Online Go-Live activation on Daraja, or clear Store/Till overrides back to ${MPESA_CONFIG.shortCode}.)`
        : '';
      const updated: MpesaTransaction = {
        checkoutRequestId,
        phoneNumber: localTx?.phoneNumber || '',
        amount: localTx?.amount || 0,
        status: 'failed',
        resultDesc: `Safaricom Code ${rCode}: ${rDesc || 'Transaction failed on Safaricom network.'}${extraHint}`,
        timestamp: Date.now(),
      };
      activeTransactions.set(checkoutRequestId, updated);
      res.json(updated);
      return;
    }

    res.json({
      checkoutRequestId,
      status: 'pending',
      resultDesc: 'Waiting for customer PIN entry...',
    });
  } catch (err: any) {
    console.warn('[M-Pesa] Query polling error (handset may still be active):', err.message);
    res.json({
      checkoutRequestId,
      status: localTx?.status || 'pending',
      resultDesc: 'Checking phone response...',
    });
  }
});

// Safaricom Webhook Callback
app.post('/api/mpesa/callback', (req: Request, res: Response) => {
  try {
    const body = req.body;
    console.log(`[M-Pesa] Callback Received from ${req.ip || 'unknown'} | Content-Type: ${req.headers['content-type'] || 'none'}`);
    console.log('[M-Pesa] Callback Payload:', JSON.stringify(body, null, 2));

    if (body?.probe) {
      console.log('[M-Pesa] Callback probe handled -> Response Status: 200');
      res.status(200).json({ ResultCode: 0, ResultDesc: 'Probe Accepted' });
      return;
    }

    const stkCallback = body?.Body?.stkCallback;
    if (!stkCallback) {
      console.warn('[M-Pesa] Callback missing Body.stkCallback -> Response Status: 400');
      res.status(400).json({ ResultCode: 1, ResultDesc: 'Invalid STK callback payload' });
      return;
    }

    const checkoutId = stkCallback.CheckoutRequestID;
    const merchantRequestId = stkCallback.MerchantRequestID;
    const resultCode = Number(stkCallback.ResultCode);
    const resultDesc = stkCallback.ResultDesc;

    let receiptNumber = '';
    let paidAmount: number | undefined;
    let callbackPhone = '';
    if (Array.isArray(stkCallback.CallbackMetadata?.Item)) {
      for (const item of stkCallback.CallbackMetadata.Item) {
        if (item.Name === 'MpesaReceiptNumber') receiptNumber = String(item.Value);
        if (item.Name === 'Amount') paidAmount = Number(item.Value);
        if (item.Name === 'PhoneNumber') callbackPhone = String(item.Value);
      }
    }

    const existing = activeTransactions.get(checkoutId);
    const txStatus = resultCode === 0 ? 'success' : resultCode === 1032 ? 'cancelled' : 'failed';
    activeTransactions.set(checkoutId, {
      checkoutRequestId: checkoutId,
      merchantRequestId: merchantRequestId || existing?.merchantRequestId,
      phoneNumber: callbackPhone || existing?.phoneNumber || '',
      amount: paidAmount ?? existing?.amount ?? 0,
      status: txStatus,
      receiptNumber: receiptNumber || (resultCode === 0 ? 'MP' + Date.now().toString().slice(-8) : undefined),
      resultDesc: resultDesc,
      timestamp: Date.now(),
    });

    console.log(`[M-Pesa] Callback Processed: CheckoutRequestID=${checkoutId}, ResultCode=${resultCode}, Status=${txStatus}, Receipt=${receiptNumber || 'N/A'} -> Response Status: 200`);
    res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (err) {
    console.error('[M-Pesa] Error handling callback -> Response Status: 500:', err);
    res.status(500).json({ ResultCode: 1, ResultDesc: 'Error' });
  }
});

// Simulation endpoint for test environments or cashier manual confirmation
app.post('/api/mpesa/simulate-success', requireAuth, (req: AuthedRequest, res: Response) => {
  const { checkoutRequestId } = req.body;
  const existing = activeTransactions.get(checkoutRequestId);
  const receiptNo = 'MP' + Math.floor(10000000 + Math.random() * 90000000);

  const updated: MpesaTransaction = {
    checkoutRequestId: checkoutRequestId || 'TEST-' + Date.now(),
    phoneNumber: existing?.phoneNumber || '254712345678',
    amount: existing?.amount || 100,
    status: 'success',
    receiptNumber: receiptNo,
    resultDesc: 'Simulated M-Pesa approval',
    timestamp: Date.now(),
  };

  if (checkoutRequestId) {
    activeTransactions.set(checkoutRequestId, updated);
  }

  res.json(updated);
});

// ==================== KRA eTIMS (VSCU/OSCU) FISCAL SIGNING ROUTES ====================

app.get('/api/etims/status', requireAuth, (_req: AuthedRequest, res: Response) => {
  try {
    res.json({ success: true, ...getEtimsStatus() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to read eTIMS status' });
  }
});

app.post('/api/etims/config', requireAuth, requireSupervisor, async (req: AuthedRequest, res: Response) => {
  try {
    const updated = await updateEtimsConfig(req.body || {});
    res.json({ success: true, ...updated });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Invalid eTIMS configuration' });
  }
});

app.post('/api/etims/sign', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const signed = await signEtimsInvoice(req.body || {});
    res.json({ success: true, etims: signed });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Failed to sign fiscal receipt' });
  }
});

// ==================== SHARED SQLITE ACID POS SYNC & TRANSACTION ROUTES ====================

app.get('/api/pos/state', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const store = getPosStateEnvelope(getRequestOrigin(req));
    res.json({ success: true, ...store });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to read POS ledger' });
  }
});

const handleSavePosState = (req: AuthedRequest, res: Response) => {
  try {
    const { state, updatedBy, force, baseVersion } = req.body || {};
    if (!state || typeof state !== 'object') {
      res.status(400).json({ success: false, error: 'Missing state object in request body' });
      return;
    }

    const result = savePosStateEnvelope(
      state,
      typeof updatedBy === 'string' ? updatedBy : (req.staffUser?.name || 'POS-001'),
      { baseVersion, force: Boolean(force) }
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({
      success: false,
      error: err?.message || 'Failed to persist POS ledger',
      serverVersion: err?.serverVersion,
    });
  }
};

app.post('/api/pos/state', requireAuth, handleSavePosState);
app.put('/api/pos/state', requireAuth, handleSavePosState);

app.get('/api/pos/sales-totals', requireAuth, (_req: AuthedRequest, res: Response) => {
  try {
    const salesTotals = getSalesTotals();
    res.json({ success: true, salesTotals });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Unable to load sales totals' });
  }
});

app.post('/api/pos/tx/sale', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const tx = body.transaction;
    if (tx && !tx.etimsSignedServer) {
      const signed = await signEtimsInvoice({
        txId: tx.id,
        branchCode: tx.branchCode,
        total: tx.total,
        taxAmount: tx.taxAmount,
        netSubtotal: tx.netSubtotal,
        items: tx.items,
        paymentMethod: tx.paymentMethod,
        cashierName: req.staffUser?.name || tx.cashier,
        customerName: tx.customerName,
        customerTaxPin: tx.customerTaxPin,
      });
      tx.etims = { ...(tx.etims || {}), ...signed };
      tx.fiscalSerial = signed.fiscalSerial || tx.fiscalSerial;
      tx.fiscalHash = signed.fiscalHash || tx.fiscalHash;
      tx.etimsSignedServer = true;
    }
    const result = executeSaleTx({
      ...body,
      transaction: tx,
      updatedBy: req.staffUser?.name || body.updatedBy || 'POS-001',
      originHint: getRequestOrigin(req),
    });
    res.json({ success: true, ...result, transaction: result.transaction || tx });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Sale transaction failed' });
  }
});

app.post('/api/pos/tx/refund', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const { supervisorPin, ...rest } = req.body || {};
    const supervisor = supervisorPin
      ? verifySupervisorPinServer(supervisorPin)
      : (req.staffUser && (req.staffUser.role === 'admin' || req.staffUser.role === 'manager') ? req.staffUser : null);
    if (!supervisor) {
      res.status(403).json({ success: false, error: 'Valid Supervisor PIN required to authorize refund.' });
      return;
    }
    const approvedBy = `${supervisor.name} (${supervisor.role.toUpperCase()})`;
    const result = executeRefundTx({
      ...rest,
      approvedBy,
      cashier: req.staffUser?.name || rest.cashier || 'Cashier',
    });
    res.json({ success: true, approvedBy, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Refund transaction failed' });
  }
});

app.post('/api/pos/tx/po-receive', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const result = executePoReceiveTx({
      ...(req.body || {}),
      updatedBy: req.staffUser?.name || 'POS-001',
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'PO receive failed' });
  }
});

app.post('/api/pos/tx/transfer-receive', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const result = executeTransferReceiveTx({
      ...(req.body || {}),
      updatedBy: req.staffUser?.name || 'POS-001',
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Transfer receive failed' });
  }
});

app.post('/api/pos/tx/debtor-payment', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const result = executeDebtorPaymentTx({
      ...(req.body || {}),
      updatedBy: req.staffUser?.name || 'POS-001',
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Debtor payment failed' });
  }
});

app.post('/api/pos/tx/drawer-movement', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const result = executeDrawerMovementTx({
      ...(req.body || {}),
      updatedBy: req.staffUser?.name || 'POS-001',
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Drawer movement failed' });
  }
});

app.post('/api/pos/tx/shift-close', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const result = executeShiftCloseTx({
      ...(req.body || {}),
      cashierName: req.staffUser?.name || req.body?.cashierName || 'Admin',
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Shift close failed' });
  }
});

// ==================== SQLITE OPS PERSISTENCE (PROCUREMENT, ACCOUNTING, BATCHES, STOCKTAKES) ====================

app.get('/api/ops', requireAuth, (_req: AuthedRequest, res: Response) => {
  try {
    res.json({ success: true, collections: getAllOpsCollections() });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Failed to load ops data' });
  }
});

app.get('/api/ops/:collection', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const result = getOpsCollection(String(req.params.collection || ''));
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed to load collection' });
  }
});

app.put('/api/ops/:collection', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const col = String(req.params.collection || '');
    const payload = req.body && Object.prototype.hasOwnProperty.call(req.body, 'data') ? req.body.data : req.body;
    const saved = saveOpsCollection(col, payload, req.staffUser?.name || 'Staff');
    if (['promotions', 'staff_attendance', 'zreport_alerts'].includes(col.toLowerCase())) {
      try {
        appendSecurityAudit({
          actorId: req.staffUser?.id,
          actorName: req.staffUser?.name || 'Staff',
          actorRole: req.staffUser?.role || 'cashier',
          action: `OPS_UPDATED_${col.toUpperCase()}`,
          severity: 'info',
          target: col,
          details: { count: Array.isArray(payload) ? payload.length : undefined },
        });
      } catch {}
    }
    res.json({ success: true, ...saved });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Failed to save collection' });
  }
});

// ==================== SECURITY AUDIT, SQLITE BACKUP/RESTORE, C2B MATCH & Z-REPORT ALERTS ====================

app.get('/api/admin/audit', requireAuth, requireSupervisor, (req: AuthedRequest, res: Response) => {
  try {
    const events = listSecurityAudit({
      limit: Number(req.query.limit || 200),
      severity: String(req.query.severity || ''),
      q: String(req.query.q || ''),
    });
    res.json({ success: true, events });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to load audit log' });
  }
});

app.post('/api/admin/audit', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const saved = appendSecurityAudit({
      actorId: req.staffUser?.id,
      actorName: req.staffUser?.name || 'Staff',
      actorRole: req.staffUser?.role || 'cashier',
      action: String(body.action || 'CLIENT_EVENT'),
      severity: body.severity === 'critical' || body.severity === 'warning' ? body.severity : 'info',
      target: body.target ? String(body.target) : '',
      details: body.details ?? null,
    });
    res.json({ success: true, ...saved });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to record audit event' });
  }
});

app.get('/api/admin/backup', requireAuth, requireSupervisor, (req: AuthedRequest, res: Response) => {
  try {
    const payload = exportDatabaseBackup(req.staffUser);
    const filename = `FreshMart-SQLite-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    res
      .status(200)
      .setHeader('Content-Type', 'application/json')
      .setHeader('X-Backup-Checksum', payload.checksum)
      .setHeader('Content-Disposition', `attachment; filename="${filename}"`)
      .send(JSON.stringify(payload, null, 2));
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Backup export failed' });
  }
});

app.post('/api/admin/restore', requireAuth, requireSupervisor, (req: AuthedRequest, res: Response) => {
  try {
    const result = restoreDatabaseBackup(req.body, req.staffUser);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Backup restore failed' });
  }
});

app.get('/api/mpesa/c2b/feed', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const events = listMpesaC2BEvents(Number(req.query.limit || 40));
    res.json({ success: true, events });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to fetch C2B feed' });
  }
});

app.post('/api/mpesa/c2b/confirmation', (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    const receiptNo = String(b.TransID || b.receiptNo || '').trim().toUpperCase();
    const amount = Number(b.TransAmount ?? b.amount ?? 0);
    if (receiptNo && amount > 0) {
      recordMpesaC2BEvent({
        receiptNo,
        amount,
        phone: String(b.MSISDN || b.phone || ''),
        payerName: [b.FirstName, b.MiddleName, b.LastName].filter(Boolean).join(' ') || String(b.payerName || 'M-Pesa Customer'),
        billRef: String(b.BillRefNumber || b.billRef || ''),
      });
    }
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch {
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  }
});

app.post('/api/mpesa/c2b/simulate', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const b = req.body || {};
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let autoCode = 'T';
    for (let i = 0; i < 9; i++) autoCode += chars[Math.floor(Math.random() * chars.length)];
    const ev = recordMpesaC2BEvent({
      receiptNo: b.receiptNo ? String(b.receiptNo) : autoCode,
      amount: Number(b.amount || 0),
      phone: b.phone ? String(b.phone) : '254712345678',
      payerName: b.payerName ? String(b.payerName) : 'Walk-in M-Pesa',
      billRef: b.billRef ? String(b.billRef) : 'TILL-1878889',
    });
    res.json({ success: true, event: ev });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Could not log incoming C2B payment' });
  }
});

app.post('/api/mpesa/c2b/match', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const { receiptNo, txId } = req.body || {};
    const result = markMpesaC2BMatched(String(receiptNo || ''), String(txId || ''), req.staffUser);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({ success: false, error: err?.message || 'Could not match C2B payment' });
  }
});

app.get('/api/alerts/zreport-check', requireAuth, (_req: AuthedRequest, res: Response) => {
  try {
    res.json({ success: true, ...evaluateZReportAlertStatus() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Could not evaluate Z-Report alerts' });
  }
});

app.post('/api/reports/pdf', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const pdfBuf = generateEmeraldReportPdfBuffer({
      title: String(body.title || 'FreshMart Management Report'),
      subtitle: body.subtitle ? String(body.subtitle) : undefined,
      reportCode: body.reportCode ? String(body.reportCode) : undefined,
      branchName: body.branchName ? String(body.branchName) : undefined,
      generatedBy: req.staffUser?.name || body.generatedBy || 'Management',
      periodLabel: body.periodLabel ? String(body.periodLabel) : undefined,
      stampStatus: body.stampStatus ? String(body.stampStatus) : 'CERTIFIED',
      kpis: Array.isArray(body.kpis) ? body.kpis : [],
      columns: Array.isArray(body.columns) ? body.columns : [],
      rows: Array.isArray(body.rows) ? body.rows : [],
      summaryLines: Array.isArray(body.summaryLines) ? body.summaryLines : [],
      notes: body.notes ? String(body.notes) : undefined,
    });
    const safeName = String(body.filename || body.title || 'FreshMart-Report')
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .slice(0, 64);
    res
      .status(200)
      .setHeader('Content-Type', 'application/pdf')
      .setHeader('Content-Length', String(pdfBuf.length))
      .setHeader('Cache-Control', 'no-store')
      .setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`)
      .send(pdfBuf);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'PDF report generation failed' });
  }
});

// ==================== PUBLIC DIGITAL RECEIPT VERIFICATION & PORTAL ROUTES ====================

app.get('/api/public/receipt/:txId', (req: Request, res: Response) => {
  try {
    const token = String(req.query.t || req.query.token || '');
    const data = getPublicVerifiedReceipt(String(req.params.txId || ''), token, getRequestOrigin(req));
    res.json({ success: true, ...data });
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ success: false, error: err?.message || 'Unable to verify digital receipt' });
  }
});

app.post('/api/public/receipt/:txId/report', (req: Request, res: Response) => {
  const txId = String(req.params.txId || '');
  const token = String(req.query.t || req.query.token || req.body?.token || '');
  const isHtmlForm = !req.is('application/json') && String(req.headers.accept || '').includes('text/html');
  try {
    const report = submitReceiptProblemReport({
      txId,
      token,
      issueType: String(req.body?.issueType || 'General Inquiry'),
      contact: String(req.body?.contact || ''),
      message: String(req.body?.message || ''),
    });
    if (isHtmlForm) {
      const backHref = `/r/${encodeURIComponent(txId)}?t=${encodeURIComponent(token)}`;
      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Freshmart — Report Submitted</title>
  <style>
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: #ecfdf5; color: #0f172a; min-height: 100vh; display: grid; place-items: center; padding: 20px; }
    .card { max-width: 460px; width: 100%; background: #fff; border: 1px solid #6ee7b7; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(6,78,59,0.10); }
    .head { background: #064e3b; color: #fff; padding: 16px 24px; border-bottom: 4px solid #ea580c; font-family: ui-monospace, monospace; font-weight: 800; letter-spacing: .14em; font-size: 16px; }
    .body { padding: 24px; }
    .badge { display: inline-block; padding: 5px 11px; border-radius: 8px; background: #ecfdf5; border: 1px solid #6ee7b7; color: #047857; font-weight: 800; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; }
    h1 { font-size: 20px; margin: 12px 0 8px; color: #064e3b; }
    p { font-size: 14px; color: #334155; line-height: 1.55; margin: 0 0 18px; }
    .btn { display: inline-block; padding: 10px 16px; border-radius: 9px; background: #ea580c; color: #fff; font-weight: 800; font-size: 13px; text-decoration: none; }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">FRESHMART</div>
    <div class="body">
      <span class="badge">Ticket Logged</span>
      <h1>Report Submitted</h1>
      <p>Ticket <strong>${escapeHtml(report.id)}</strong> has been logged with Freshmart Store Management for receipt <strong>${escapeHtml(txId)}</strong>.</p>
      <a class="btn" href="${escapeHtml(backHref)}">&larr; Back to Receipt</a>
    </div>
  </div>
</body>
</html>`);
      return;
    }
    res.json({ success: true, report });
  } catch (err: any) {
    const code = err?.statusCode || 500;
    const msg = err?.message || 'Unable to log receipt issue report';
    if (isHtmlForm) {
      res.status(code).setHeader('Content-Type', 'text/html; charset=utf-8').send(renderDigitalReceiptErrorHtml(code, msg, txId));
      return;
    }
    res.status(code).json({ success: false, error: msg });
  }
});

function sendOfficialReceiptPdf(req: Request, res: Response, txIdRaw: string) {
  const txId = String(txIdRaw || '').trim();
  const token = String(req.query.t || req.query.token || '');
  const asDownload = String(req.query.download || '') === '1';
  try {
    const data = getPublicVerifiedReceipt(txId, token, getRequestOrigin(req));
    const pdfBuf = generateOfficialReceiptPdfBuffer(data);
    const safeFileId = String(data.receiptDetails?.receiptNumber || txId).replace(/[^A-Za-z0-9_-]/g, '_');
    res
      .status(200)
      .setHeader('Content-Type', 'application/pdf')
      .setHeader('Content-Length', String(pdfBuf.length))
      .setHeader('Cache-Control', 'no-store')
      .setHeader('X-Content-Type-Options', 'nosniff')
      .setHeader(
        'Content-Disposition',
        `${asDownload ? 'attachment' : 'inline'}; filename="FreshMart-Receipt-${safeFileId}.pdf"`
      )
      .send(pdfBuf);
  } catch (err: any) {
    const code = Number(err?.statusCode || 404);
    res
      .status(code)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      .send(renderDigitalReceiptErrorHtml(code, err?.message || 'Receipt PDF verification error.', txId));
  }
}

app.get('/api/public/receipt/:txId/pdf', (req: Request, res: Response) => {
  sendOfficialReceiptPdf(req, res, String(req.params.txId || ''));
});

app.get('/r/:txId/pdf', (req: Request, res: Response) => {
  sendOfficialReceiptPdf(req, res, String(req.params.txId || ''));
});

app.get('/r/:txId', (req: Request, res: Response) => {
  if (String(req.query.format || '').toLowerCase() === 'pdf') {
    sendOfficialReceiptPdf(req, res, String(req.params.txId || ''));
    return;
  }
  const txId = String(req.params.txId || '');
  const token = String(req.query.t || req.query.token || '');
  try {
    const data = getPublicVerifiedReceipt(txId, token, getRequestOrigin(req));
    res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(renderDigitalReceiptPortalHtml(data, token));
  } catch (err: any) {
    const code = Number(err?.statusCode || 404);
    res
      .status(code)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      .send(renderDigitalReceiptErrorHtml(code, err?.message || 'Receipt verification error.', txId));
  }
});

// ==================== VITE & STATIC HANDLING ====================

app.get('/favicon.ico', (_req: Request, res: Response) => {
  res.status(204).end();
});

async function startServer() {
  const isDev = process.env.NODE_ENV !== 'production';

  if (isDev) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    const publicDir = path.resolve('public');
    app.use(express.static(distDir));
    app.use(express.static(publicDir));
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ success: false, error: 'API endpoint not found' });
    });
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (/\.(js|mjs|css|map|png|jpg|jpeg|gif|svg|ico|webp|woff2?|json)$/i.test(req.path)) {
        res.status(404).end();
        return;
      }
      next();
    });
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT} in ${isDev ? 'development' : 'production'} mode`);
    console.log(`Lipa na M-Pesa STK Push configured with Shortcode: ${MPESA_CONFIG.shortCode}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down cleanly...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
