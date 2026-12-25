import dotenv from 'dotenv';

dotenv.config({ override: true });

interface CheckResult {
  name: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  detail: string;
}

const PROD_BASE = 'https://api.safaricom.co.ke';
const SANDBOX_BASE = 'https://sandbox.safaricom.co.ke';

function maskSecret(val: string, visible = 4): string {
  if (!val) return '(empty)';
  if (val.length <= visible * 2) return '*'.repeat(val.length);
  return `${val.slice(0, visible)}...${val.slice(-visible)} (len=${val.length})`;
}

function getEatTimestamp(): string {
  const eat = new Date(Date.now() + 3 * 3600 * 1000);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${eat.getUTCFullYear()}${pad(eat.getUTCMonth() + 1)}${pad(eat.getUTCDate())}${pad(eat.getUTCHours())}${pad(eat.getUTCMinutes())}${pad(eat.getUTCSeconds())}`;
}

async function checkOAuth(baseUrl: string, key: string, secret: string): Promise<{ ok: boolean; status: number; token?: string; raw?: string }> {
  const auth = Buffer.from(`${key}:${secret}`).toString('base64');
  try {
    const res = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
      method: 'GET',
      headers: { Authorization: `Basic ${auth}` },
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, raw: text };
    }
    const data = JSON.parse(text) as { access_token?: string };
    return { ok: Boolean(data.access_token), status: res.status, token: data.access_token };
  } catch (err: any) {
    return { ok: false, status: 0, raw: err.message };
  }
}

async function probeStkAndQuery(params: {
  baseUrl: string;
  token: string;
  businessShortCode: string;
  partyB: string;
  passkey: string;
  transactionType: 'CustomerBuyGoodsOnline' | 'CustomerPayBillOnline';
  testPhone: string;
  callBackUrl: string;
}): Promise<{
  sendHttpStatus: number;
  sendResponse: Record<string, any>;
  queryHttpStatus?: number;
  queryResponse?: Record<string, any>;
}> {
  const timestamp = getEatTimestamp();
  const password = Buffer.from(`${params.businessShortCode}${params.passkey}${timestamp}`).toString('base64');

  const payload = {
    BusinessShortCode: params.businessShortCode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: params.transactionType,
    Amount: 1,
    PartyA: params.testPhone,
    PartyB: params.partyB,
    PhoneNumber: params.testPhone,
    CallBackURL: params.callBackUrl,
    AccountReference: 'SMARTSHOP',
    TransactionDesc: 'EnvCheck',
  };

  const sendRes = await fetch(`${params.baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify(payload),
  });

  const sendResponse = await sendRes.json().catch(() => ({})) as Record<string, any>;
  if (sendResponse.ResponseCode !== '0' || !sendResponse.CheckoutRequestID) {
    return { sendHttpStatus: sendRes.status, sendResponse };
  }

  // Wait 4 seconds so Safaricom's core switch evaluates Shortcode, Passkey, and Store/Till pairing
  await new Promise((r) => setTimeout(r, 4000));

  const qRes = await fetch(`${params.baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      BusinessShortCode: params.businessShortCode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: sendResponse.CheckoutRequestID,
    }),
  });

  const queryResponse = await qRes.json().catch(() => ({})) as Record<string, any>;
  return {
    sendHttpStatus: sendRes.status,
    sendResponse,
    queryHttpStatus: qRes.status,
    queryResponse,
  };
}

function classifyDarajaQueryResult(
  channel: string,
  queryResponse?: Record<string, any>
): { status: 'PASS' | 'WARN' | 'FAIL'; message: string; credentialsAccepted: boolean } {
  if (!queryResponse) {
    return {
      status: 'FAIL',
      message: `${channel}: No query response received`,
      credentialsAccepted: false,
    };
  }

  const rCode = queryResponse.ResultCode !== undefined ? String(queryResponse.ResultCode) : '';
  const errCode = queryResponse.errorCode !== undefined ? String(queryResponse.errorCode) : '';
  const rDesc = String(queryResponse.ResultDesc || queryResponse.errorMessage || 'Unknown');

  // Active prompt still waiting on customer's phone or already reached customer debit-party stage
  if (
    rCode === '0' ||
    rCode === '1' ||
    rCode === '11' ||
    rCode === '1032' ||
    rCode === '1037' ||
    rCode === '2001' ||
    errCode === '500.001.1001' ||
    /transaction is being processed|duplicated|ussd|debitparty/i.test(rDesc)
  ) {
    return {
      status: 'PASS',
      credentialsAccepted: true,
      message: `${channel}: Active & verified (Code=${rCode || errCode}, "${rDesc}")`,
    };
  }

  if (rCode === '2002') {
    return {
      status: 'FAIL',
      credentialsAccepted: true,
      message: `${channel}: Code 2002 — "${rDesc}". BusinessShortCode (${channel} Store/HO) and PartyB (Till) mismatch; set MPESA_TILL_NUMBER in .env.`,
    };
  }

  if (rCode === '2029') {
    return {
      status: 'WARN',
      credentialsAccepted: true,
      message: `${channel}: Code 2029 — "${rDesc}". Shortcode is not enabled for ${channel}.`,
    };
  }

  if (/wrong credentials/i.test(rDesc)) {
    return {
      status: 'FAIL',
      credentialsAccepted: false,
      message: `${channel}: Code ${rCode || errCode} — "Wrong credentials". MPESA_PASSKEY does not match BusinessShortCode.`,
    };
  }

  if (/merchant does not exist/i.test(rDesc)) {
    return {
      status: 'FAIL',
      credentialsAccepted: false,
      message: `${channel}: Code ${rCode || errCode} — "Merchant does not exist". Shortcode/Till is not activated for Daraja LNM Online in this environment.`,
    };
  }

  return {
    status: 'WARN',
    credentialsAccepted: false,
    message: `${channel}: Code=${rCode || errCode || 'N/A'} — "${rDesc}"`,
  };
}

async function main() {
  const results: CheckResult[] = [];

  const rawKey = process.env.MPESA_CONSUMER_KEY || '';
  const rawSecret = process.env.MPESA_CONSUMER_SECRET || '';
  const rawPasskey = process.env.MPESA_PASSKEY || '';
  const rawShortCode = process.env.MPESA_SHORTCODE || '';
  const rawStoreNum = process.env.MPESA_STORE_NUMBER || '';
  const rawTillNum = process.env.MPESA_TILL_NUMBER || '';
  const rawCallback = process.env.MPESA_CALLBACK_URL || '';
  const appUrl = process.env.APP_URL || '';

  const key = rawKey.trim();
  const secret = rawSecret.trim();
  const passkey = rawPasskey.trim();
  const shortCode = rawShortCode.trim();
  const businessShortCode = (rawStoreNum || shortCode).trim();
  const partyB = (rawTillNum || shortCode).trim();

  console.log('\n=== Daraja .env Configuration Validator ===');
  console.log(`MPESA_CONSUMER_KEY    : ${maskSecret(key)}`);
  console.log(`MPESA_CONSUMER_SECRET : ${maskSecret(secret)}`);
  console.log(`MPESA_PASSKEY         : ${maskSecret(passkey, 6)}`);
  console.log(`MPESA_SHORTCODE       : ${shortCode || '(empty)'}`);
  console.log(`MPESA_STORE_NUMBER    : ${rawStoreNum.trim() || '(unset -> uses MPESA_SHORTCODE)'}`);
  console.log(`MPESA_TILL_NUMBER     : ${rawTillNum.trim() || '(unset -> uses MPESA_SHORTCODE)'}`);
  console.log(`APP_URL               : ${appUrl || '(unset)'}`);
  console.log(`MPESA_CALLBACK_URL    : ${rawCallback || '(unset)'}\n`);

  // 1. Static format checks
  const hasWhitespace = [rawKey, rawSecret, rawPasskey, rawShortCode].some((v) => v !== v.trim());
  const isPlaceholder = [key, secret, passkey, shortCode].some((v) => v.startsWith('MY_') || !v);

  if (isPlaceholder) {
    results.push({ name: 'Env Completeness', status: 'FAIL', detail: 'One or more required MPESA_* variables are missing or placeholders.' });
  } else if (hasWhitespace) {
    results.push({ name: 'Env Whitespace', status: 'WARN', detail: 'Leading or trailing whitespace detected in MPESA_* env values.' });
  } else {
    results.push({ name: 'Env Completeness', status: 'PASS', detail: 'All required MPESA_* variables present and trimmed.' });
  }

  if (/^\d{5,8}$/.test(shortCode)) {
    results.push({ name: 'Shortcode Format', status: 'PASS', detail: `MPESA_SHORTCODE=${shortCode} is valid (5-8 digits).` });
  } else {
    results.push({ name: 'Shortcode Format', status: 'FAIL', detail: `MPESA_SHORTCODE="${shortCode}" should be 5-8 numeric digits.` });
  }

  if (/^[a-fA-F0-9]{64}$/.test(passkey)) {
    results.push({ name: 'Passkey Format', status: 'PASS', detail: 'MPESA_PASSKEY matches 64-character hex Daraja format.' });
  } else {
    results.push({ name: 'Passkey Format', status: 'WARN', detail: `MPESA_PASSKEY length=${passkey.length} (expected 64 hex chars for standard Daraja passkeys).` });
  }

  if (isPlaceholder) {
    printReport(results);
    process.exit(1);
  }

  // 2. OAuth environment verification
  const [prodOAuth, sandboxOAuth] = await Promise.all([
    checkOAuth(PROD_BASE, key, secret),
    checkOAuth(SANDBOX_BASE, key, secret),
  ]);

  let activeBaseUrl = '';
  let activeToken = '';
  let activeEnvName = '';

  if (prodOAuth.ok && prodOAuth.token) {
    activeBaseUrl = PROD_BASE;
    activeToken = prodOAuth.token;
    activeEnvName = 'production';
    results.push({
      name: 'Daraja OAuth (Production)',
      status: 'PASS',
      detail: `HTTP ${prodOAuth.status} OK — Keys are active in LIVE Production.`,
    });
  } else {
    results.push({
      name: 'Daraja OAuth (Production)',
      status: sandboxOAuth.ok ? 'WARN' : 'FAIL',
      detail: `HTTP ${prodOAuth.status} — Production rejected Consumer Key/Secret.`,
    });
  }

  if (sandboxOAuth.ok && sandboxOAuth.token) {
    if (!activeBaseUrl) {
      activeBaseUrl = SANDBOX_BASE;
      activeToken = sandboxOAuth.token;
      activeEnvName = 'sandbox';
    }
    results.push({
      name: 'Daraja OAuth (Sandbox)',
      status: 'PASS',
      detail: `HTTP ${sandboxOAuth.status} OK — Keys are active in Sandbox.`,
    });
  } else {
    results.push({
      name: 'Daraja OAuth (Sandbox)',
      status: prodOAuth.ok ? 'PASS' : 'FAIL',
      detail: `HTTP ${sandboxOAuth.status} — Not Sandbox credentials (expected if Production keys).`,
    });
  }

  if (!activeToken) {
    printReport(results);
    process.exit(1);
  }

  // 3. Callback URL check
  let effectiveCallback = rawCallback || 'https://webhook.site/32a80d3c-f751-475c-a6ae-ba8c8644bd18';
  if (appUrl) {
    const appCb = `${appUrl.replace(/\/+$/, '')}/api/mpesa/callback`;
    try {
      const cbProbe = await fetch(appCb, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ probe: true }),
        redirect: 'manual',
      });
      if (cbProbe.status >= 200 && cbProbe.status < 300) {
        if (!rawCallback) effectiveCallback = appCb;
        results.push({ name: 'APP_URL Callback', status: 'PASS', detail: `${appCb} returned HTTP ${cbProbe.status}.` });
      } else {
        results.push({
          name: 'APP_URL Callback',
          status: 'WARN',
          detail: `${appCb} returned HTTP ${cbProbe.status} (redirect/auth wall). Using ${effectiveCallback} for STK push.`,
        });
      }
    } catch (err: any) {
      results.push({ name: 'APP_URL Callback', status: 'WARN', detail: `Could not reach ${appCb}: ${err.message}` });
    }
  }

  // 4. Shortcode + Passkey + Registration validation via live STK Push + Query
  console.log(`Testing STK Push + Query on ${activeEnvName.toUpperCase()} (${activeBaseUrl})...`);
  console.log(`  BusinessShortCode = ${businessShortCode}, PartyB (for Buy Goods) = ${partyB}\n`);

  const buyGoodsProbe = await probeStkAndQuery({
    baseUrl: activeBaseUrl,
    token: activeToken,
    businessShortCode,
    partyB,
    passkey,
    transactionType: 'CustomerBuyGoodsOnline',
    testPhone: '254712345698',
    callBackUrl: effectiveCallback,
  });

  let credentialsAccepted = false;
  let needsTillNumber = false;

  if (buyGoodsProbe.sendResponse.ResponseCode !== '0') {
    results.push({
      name: 'STK BuyGoods Submit',
      status: 'FAIL',
      detail: `HTTP ${buyGoodsProbe.sendHttpStatus}: ${JSON.stringify(buyGoodsProbe.sendResponse)}`,
    });
  } else {
    results.push({
      name: 'STK BuyGoods Submit',
      status: 'PASS',
      detail: `HTTP ${buyGoodsProbe.sendHttpStatus}, ResponseCode=0, CheckoutRequestID=${buyGoodsProbe.sendResponse.CheckoutRequestID}`,
    });
    const bgEval = classifyDarajaQueryResult('Buy Goods (CustomerBuyGoodsOnline)', buyGoodsProbe.queryResponse);
    credentialsAccepted = credentialsAccepted || bgEval.credentialsAccepted;
    if (String(buyGoodsProbe.queryResponse?.ResultCode) === '2002') {
      needsTillNumber = true;
    }
    results.push({
      name: 'STK BuyGoods Core Verification',
      status: bgEval.status,
      detail: `${bgEval.message} [Query HTTP ${buyGoodsProbe.queryHttpStatus}]`,
    });
  }

  const paybillProbe = await probeStkAndQuery({
    baseUrl: activeBaseUrl,
    token: activeToken,
    businessShortCode,
    partyB: businessShortCode,
    passkey,
    transactionType: 'CustomerPayBillOnline',
    testPhone: '254712345699',
    callBackUrl: effectiveCallback,
  });

  if (paybillProbe.sendResponse.ResponseCode !== '0') {
    results.push({
      name: 'STK Paybill Submit',
      status: 'FAIL',
      detail: `HTTP ${paybillProbe.sendHttpStatus}: ${JSON.stringify(paybillProbe.sendResponse)}`,
    });
  } else {
    results.push({
      name: 'STK Paybill Submit',
      status: 'PASS',
      detail: `HTTP ${paybillProbe.sendHttpStatus}, ResponseCode=0, CheckoutRequestID=${paybillProbe.sendResponse.CheckoutRequestID}`,
    });
    const pbEval = classifyDarajaQueryResult('Paybill (CustomerPayBillOnline)', paybillProbe.queryResponse);
    credentialsAccepted = credentialsAccepted || pbEval.credentialsAccepted;
    results.push({
      name: 'STK Paybill Core Verification',
      status: pbEval.status,
      detail: `${pbEval.message} [Query HTTP ${paybillProbe.queryHttpStatus}]`,
    });
  }

  results.push({
    name: 'Shortcode + Passkey Recognition',
    status: credentialsAccepted ? 'PASS' : 'FAIL',
    detail: credentialsAccepted
      ? `Shortcode ${businessShortCode} and MPESA_PASSKEY passed ${activeEnvName.toUpperCase()} Daraja gateway & core credential checks (no 4999 Wrong credentials / Merchant does not exist).`
      : `Shortcode ${businessShortCode} and MPESA_PASSKEY were rejected by ${activeEnvName.toUpperCase()} Daraja.`,
  });

  printReport(results);

  const eitherChannelPassed = results.some(
    (r) =>
      (r.name === 'STK BuyGoods Core Verification' || r.name === 'STK Paybill Core Verification') &&
      r.status === 'PASS'
  );
  const hasFatal = results.some((r) => r.status === 'FAIL');

  if (hasFatal && !eitherChannelPassed) {
    console.log('\nRESULT: Configuration requires attention (no active LNM Online channel verified yet).');
    if (needsTillNumber) {
      console.log(
        `Hint: Shortcode ${businessShortCode} is registered as a Store/HO number on Safaricom Buy Goods, ` +
        `so PartyB cannot equal ${businessShortCode}. Set MPESA_TILL_NUMBER="<your_6_or_7_digit_till>" in .env and re-run npm run mpesa:validate.\n`
      );
    } else {
      console.log('');
    }
    process.exit(1);
  }
  console.log('\nRESULT: Validation complete — Daraja credentials and channel are active.\n');
}

function printReport(results: CheckResult[]) {
  console.log('--- Validation Report ---');
  for (const r of results) {
    const icon = r.status === 'PASS' ? '[PASS]' : r.status === 'WARN' ? '[WARN]' : '[FAIL]';
    console.log(`${icon} ${r.name}: ${r.detail}`);
  }
}

main().catch((err) => {
  console.error('Validator crashed:', err);
  process.exit(1);
});
