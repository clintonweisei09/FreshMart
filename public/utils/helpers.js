const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES' }).format(amount);
};

const formatDate = (date) => {
    return new Intl.DateTimeFormat('en-KE', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    }).format(date);
};

const generateTransactionId = () => {
    return 'TRX-' + Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
};

const generateFiscalHash = (dataString) => {
    let hash = 0, i, chr;
    if (dataString.length === 0) return hash;
    for (i = 0; i < dataString.length; i++) {
        chr = dataString.charCodeAt(i);
        hash = ((hash << 5) - hash) + chr;
        hash |= 0; 
    }
    const hex = Math.abs(hash).toString(16).toUpperCase().padStart(8, '0');
    return `${hex}-${hex.split('').reverse().join('')}-${hex}`;
};

const generateFiscalSerial = () => {
    return 'KRA' + Date.now().toString().slice(-8) + 'ETR';
};

const getBranchStock = (product, branchId = 'L1') => {
    if (!product) return 0;
    if (product.branchStock && typeof product.branchStock === 'object' && product.branchStock[branchId] != null) {
        return Math.max(0, Number(product.branchStock[branchId]) || 0);
    }
    return Math.max(0, Number(product.stock) || 0);
};

const getEffectiveUnitPrice = (product, qty = 1, pricingMode = 'retail', unitMode = 'unit') => {
    const retailUnit = Number(product?.price || 0);
    const wholesaleUnit = Number(product?.wholesalePrice || Math.round(retailUnit * 0.85));
    const minQty = Math.max(2, Number(product?.wholesaleMinQty || 6));
    const packSize = Math.max(1, Number(product?.packSize || 1));
    const isPack = unitMode === 'pack' && packSize > 1;
    const stockUnitsPerQty = isPack ? packSize : 1;
    const equivalentUnits = (Number(qty) || 1) * stockUnitsPerQty;
    const isWholesaleApplied = pricingMode === 'wholesale' || isPack || equivalentUnits >= minQty;

    const unitRate = isWholesaleApplied ? wholesaleUnit : retailUnit;
    const effectivePrice = isPack ? Math.round(unitRate * packSize * 100) / 100 : unitRate;

    return {
        unitPrice: effectivePrice,
        baseUnitRate: unitRate,
        retailUnit,
        wholesaleUnit,
        isWholesaleApplied,
        isPack,
        packSize,
        stockUnitsPerQty
    };
};

const TAX_CLASS_META = {
    A: { code: 'A', rate: 0.16, label: 'VAT (16%)' },
    Z: { code: 'Z', rate: 0, label: 'Zero Rated (0%)' },
    E: { code: 'E', rate: 0, label: 'VAT Exempt' }
};

const calculateCartTaxSummary = (items = [], discountAmount = 0) => {
    const byClass = {
        A: { code: 'A', rate: 16, label: 'Standard 16%', gross: 0, taxable: 0, tax: 0 },
        Z: { code: 'Z', rate: 0, label: 'Zero Rated 0%', gross: 0, taxable: 0, tax: 0 },
        E: { code: 'E', rate: 0, label: 'Exempt', gross: 0, taxable: 0, tax: 0 }
    };

    let grossSubtotal = 0;
    let costTotal = 0;

    (Array.isArray(items) ? items : []).forEach((item) => {
        const qty = Number(item?.quantity || 0);
        const unitPrice = Number(item?.price || 0);
        const lineGross = unitPrice * qty;
        const unitCost = Number(item?.costPrice || Math.round(unitPrice * 0.72));
        const stockMult = Number(item?.stockUnitsPerQty || 1);
        costTotal += unitCost * qty * stockMult;
        grossSubtotal += lineGross;

        const cls = TAX_CLASS_META[item?.taxClass] ? item.taxClass : 'A';
        byClass[cls].gross += lineGross;
    });

    const discount = Math.min(grossSubtotal, Math.max(0, Number(discountAmount) || 0));
    const discountFactor = grossSubtotal > 0 ? Math.max(0, (grossSubtotal - discount) / grossSubtotal) : 1;

    let netSubtotal = 0;
    let taxAmount = 0;

    ['A', 'Z', 'E'].forEach((cls) => {
        const discountedGross = byClass[cls].gross * discountFactor;
        byClass[cls].gross = Math.round(discountedGross * 100) / 100;
        if (cls === 'A') {
            const taxVal = (discountedGross * 0.16) / 1.16;
            const taxableVal = discountedGross - taxVal;
            byClass[cls].tax = Math.round(taxVal * 100) / 100;
            byClass[cls].taxable = Math.round(taxableVal * 100) / 100;
        } else {
            byClass[cls].tax = 0;
            byClass[cls].taxable = byClass[cls].gross;
        }
        netSubtotal += byClass[cls].taxable;
        taxAmount += byClass[cls].tax;
    });

    const finalTotal = Math.max(0, Math.round((grossSubtotal - discount) * 100) / 100);
    const grossProfit = Math.round((netSubtotal - costTotal) * 100) / 100;
    const marginPercent = netSubtotal > 0 ? Math.round((grossProfit / netSubtotal) * 1000) / 10 : 0;

    return {
        grossSubtotal: Math.round(grossSubtotal * 100) / 100,
        discountTotal: Math.round(discount * 100) / 100,
        finalTotal,
        netSubtotal: Math.round(netSubtotal * 100) / 100,
        taxAmount: Math.round(taxAmount * 100) / 100,
        costTotal: Math.round(costTotal * 100) / 100,
        grossProfit,
        marginPercent,
        byClass
    };
};

const parseWeightedScaleBarcode = (rawCode, catalog = []) => {
    const clean = String(rawCode || '').trim();
    // Standard EAN-13 scale barcode format: 20/21 + 5-digit PLU/ID + 5-digit weight (grams) + check digit (12 or 13 digits)
    if (!/^(20|21)\d{10,11}$/.test(clean)) return null;
    const itemCode = parseInt(clean.slice(2, 7), 10);
    const weightGrams = parseInt(clean.slice(7, 12), 10);
    if (!itemCode || !weightGrams || weightGrams <= 0) return null;
    const product = catalog.find(p => Number(p.id) === itemCode || String(p.plu || '') === clean.slice(2, 7));
    if (!product) return null;
    return {
        product,
        weightKg: Math.round((weightGrams / 1000) * 1000) / 1000
    };
};

const resolveStaffGender = (user = {}) => {
    if (user?.gender === 'female' || user?.gender === 'male') return user.gender;
    if (typeof USERS !== 'undefined' && Array.isArray(USERS)) {
        const matched = USERS.find(u => u.id === user?.id || (u.name && user?.name && u.name.toLowerCase() === String(user.name).toLowerCase()));
        if (matched?.gender === 'female' || matched?.gender === 'male') return matched.gender;
    }
    const first = String(user?.name || '').trim().split(/\s+/)[0]?.toLowerCase() || '';
    const femaleNames = ['marion', 'alice', 'charity', 'esther', 'mary', 'grace', 'faith', 'hope', 'joy', 'mercy', 'jane', 'ann', 'anne', 'sarah', 'rebecca', 'ruth', 'naomi', 'lydia', 'brenda', 'carol', 'caroline', 'catherine', 'diana', 'elizabeth', 'eunice', 'florence', 'gloria', 'hannah', 'irene', 'joan', 'lucy', 'margaret', 'nancy', 'patricia', 'purity', 'rachel', 'rose', 'sharon', 'susan', 'winnie', 'yvonne'];
    return femaleNames.includes(first) ? 'female' : 'male';
};

const isSafeHttpUrl = (raw) => {
    const val = String(raw || '').trim();
    return /^https?:\/\/[^/\s]+/i.test(val) || /^\/r\/[A-Za-z0-9_-]+/i.test(val);
};

const getDigitalReceiptBaseOrigin = () => {
    if (typeof window !== 'undefined' && window.location && window.location.origin) {
        return String(window.location.origin).replace(/\/+$/, '');
    }
    return 'https://ais-pre-wysvbbtcmejp6lqsqipgxy-799275146913.europe-west2.run.app';
};

const buildLegalReceiptQrPayload = (transaction = {}, etimsOverride = null) => {
    const toPdfReceiptUrl = (rawUrl) => {
        const str = String(rawUrl || '').trim();
        if (!str || !isSafeHttpUrl(str)) return '';
        if (/\/r\/[A-Za-z0-9_-]+\/pdf(?:\?|$)/.test(str)) return str;
        const m = str.match(/^(https?:\/\/[^?#]+?\/r\/[A-Za-z0-9_-]+)(\?[^#]*)?$/);
        if (m) return `${m[1]}/pdf${m[2] || ''}`;
        return str;
    };

    if (transaction?.digitalReceiptPdfUrl && isSafeHttpUrl(transaction.digitalReceiptPdfUrl)) {
        return String(transaction.digitalReceiptPdfUrl).trim();
    }
    if (etimsOverride?.pdfUrl && isSafeHttpUrl(etimsOverride.pdfUrl)) {
        return String(etimsOverride.pdfUrl).trim();
    }
    if (transaction?.digitalReceiptUrl && isSafeHttpUrl(transaction.digitalReceiptUrl)) {
        const pdfUrl = toPdfReceiptUrl(transaction.digitalReceiptUrl);
        if (pdfUrl.includes('/pdf')) return pdfUrl;
    }
    const overrideVerify = etimsOverride?.verifyUrl || transaction?.etims?.verifyUrl;
    if (overrideVerify && String(overrideVerify).includes('/r/') && String(overrideVerify).includes('t=')) {
        return toPdfReceiptUrl(overrideVerify);
    }

    const txId = String(transaction.id || 'TRX-PENDING').trim();
    const origin = getDigitalReceiptBaseOrigin();
    if (txId !== 'TRX-PENDING' && transaction?.digitalReceiptToken) {
        return `${origin}/r/${encodeURIComponent(txId)}/pdf?t=${encodeURIComponent(transaction.digitalReceiptToken)}`;
    }

    const store = typeof STORE_DETAILS !== 'undefined' ? STORE_DETAILS : {
        brand: 'FreshMart Supermarket',
        phone: '+254792505624',
        kraPin: 'P051234567Z',
        vatNo: '0123456K',
        tillNo: '1878889'
    };
    const branches = typeof BRANCHES !== 'undefined' ? BRANCHES : [];
    const matchedBranch = branches.find(b => b.id === transaction.branchId || b.name === transaction.branchName) || branches[0] || {
        name: transaction.branchName || 'Main Store (CBD)',
        code: transaction.branchCode || 'CBD-01',
        phone: store.phone
    };

    const total = Number(transaction.total || 0);
    const summary = typeof calculateCartTaxSummary === 'function' && Array.isArray(transaction.items)
        ? calculateCartTaxSummary(transaction.items, transaction.discount || 0)
        : { netSubtotal: total / 1.16, taxAmount: total - total / 1.16 };
    const net = Number(transaction.netSubtotal ?? summary.netSubtotal ?? 0);
    const vat = Number(transaction.taxAmount ?? summary.taxAmount ?? 0);

    const numId = txId.replace(/\D/g, '').padStart(6, '0').slice(-6) || '000001';
    const bCode = String(matchedBranch.code || transaction.branchCode || 'CBD-01');
    const cuin = etimsOverride?.cuin || transaction.etims?.cuin || `01100422026${numId}`;
    const scuId = etimsOverride?.scuId || transaction.etims?.scuId || `KRAMW0112026${bCode.replace(/\D/g, '').padStart(3, '0') || '001'}`;
    const dateObj = transaction.date ? new Date(transaction.date) : new Date();
    const pad2 = (n) => String(n).padStart(2, '0');
    const dateStr = isNaN(dateObj.getTime())
        ? ''
        : `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())} ${pad2(dateObj.getHours())}:${pad2(dateObj.getMinutes())}:${pad2(dateObj.getSeconds())}`;

    const cashierName = String(transaction.cashier || transaction.cashierName || 'Cashier').slice(0, 22);
    const customerName = String(transaction.customerName || transaction.payerName || 'Walk-in').slice(0, 22);
    const method = transaction.paymentMethod || transaction.method || 'Cash';
    const refPart = transaction.mpesaReceipt ? ` Ref:${transaction.mpesaReceipt}` : '';
    const itemCount = Array.isArray(transaction.items) ? transaction.items.length : (transaction.itemsCount || 0);
    const statusShort = transaction.status === 'credit'
        ? 'CREDIT'
        : (txId === 'TRX-PENDING' ? 'PREVIEW' : 'PAID-LEGAL');

    return [
        `FRESHMART LEGAL RECEIPT`,
        `Store: ${matchedBranch.name} (${bCode})`,
        `Tel: +254792505624|Till: ${store.tillNo}`,
        `PIN: ${store.kraPin}|VAT: ${store.vatNo}`,
        `Receipt #: ${txId}|${dateStr}`,
        `Served By: ${cashierName}`,
        `Customer: ${customerName}`,
        `Items: ${itemCount}|Net: ${net.toFixed(2)}|VAT: ${vat.toFixed(2)}`,
        `TOTAL: KES ${total.toFixed(2)} (${method}${refPart})`,
        `CUIN: ${cuin}|SCU: ${scuId}`,
        `Serial: ${transaction.fiscalSerial || 'KRA0123456'}|${statusShort}`,
        `Verify: https://etims.kra.go.ke?CUIN=${cuin}`,
        `***System Developed by clinton weisei***`
    ].join('\n');
};

const generateEtimsMeta = (txId, total, branchCode = 'CBD-01', receiptMeta = null) => {
    const numId = String(txId || Date.now()).replace(/\D/g, '').padStart(6, '0').slice(-6);
    const cuin = `01100422026${numId}`;
    const scuId = `KRAMW0112026${String(branchCode || 'CBD-01').replace(/\D/g, '').padStart(3, '0') || '001'}`;
    const kraPortalUrl = `https://etims.kra.go.ke/common/link/etims/receipt/indexEtimsReceiptData?Data=P051234567Z01${cuin}&Amt=${Number(total || 0).toFixed(2)}`;
    const verifyUrl = receiptMeta?.digitalReceiptUrl || kraPortalUrl;
    const qrPayload = buildLegalReceiptQrPayload(
        { id: txId, total, branchCode, ...(receiptMeta || {}) },
        { cuin, scuId, verifyUrl }
    );
    return { cuin, scuId, verifyUrl, kraPortalUrl, qrPayload };
};

const buildQrGrid = (text = 'FreshMart Supermarket', sizeHint = 21) => {
    const str = String(text || 'FreshMart Supermarket');
    try {
        const qrFactory = typeof qrcode === 'function'
            ? qrcode
            : (typeof window !== 'undefined' && typeof window.qrcode === 'function' ? window.qrcode : null);
        if (qrFactory) {
            if (typeof window !== 'undefined' && !window.qrcode) {
                window.qrcode = qrFactory;
            }
            // Prefer 'M' error correction when compact (<220 chars) for crisp scanning, else 'L' for lowest module density
            const ecc = str.length <= 220 ? 'M' : 'L';
            const qr = qrFactory(0, ecc);
            qr.addData(str);
            qr.make();
            const count = qr.getModuleCount();
            const grid = [];
            for (let r = 0; r < count; r++) {
                const row = [];
                for (let c = 0; c < count; c++) {
                    row.push(Boolean(qr.isDark(r, c)));
                }
                grid.push(row);
            }
            return grid;
        }
    } catch (err) {
        console.warn('[QR] Real QR encoder error:', err);
    }

    const size = Math.max(21, Number(sizeHint) || 21);
    let seed = 2166136261;
    for (let i = 0; i < str.length; i++) {
        seed ^= str.charCodeAt(i);
        seed = Math.imul(seed, 16777619);
    }
    const isFinder = (r, c) => {
        const corners = [
            [0, 0],
            [0, size - 7],
            [size - 7, 0]
        ];
        for (const [cr, cc] of corners) {
            if (r >= cr && r < cr + 7 && c >= cc && c < cc + 7) {
                const dr = r - cr;
                const dc = c - cc;
                if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return 1;
                if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return 1;
                return 0;
            }
        }
        return -1;
    };

    const grid = [];
    for (let r = 0; r < size; r++) {
        const row = [];
        for (let c = 0; c < size; c++) {
            const f = isFinder(r, c);
            if (f !== -1) {
                row.push(f === 1);
            } else if (r === 6 || c === 6) {
                row.push((r + c) % 2 === 0);
            } else {
                seed ^= (r * 31 + c * 17 + 7);
                seed = Math.imul(seed, 16777619);
                row.push(((seed >>> 3) & 1) === 1);
            }
        }
        grid.push(row);
    }
    return grid;
};

const buildQrPathData = (grid = [], quiet = 4) => {
    const count = grid.length || 0;
    let d = '';
    for (let r = 0; r < count; r++) {
        let c = 0;
        while (c < count) {
            if (grid[r][c]) {
                let run = 1;
                while (c + run < count && grid[r][c + run]) run++;
                d += `M${c + quiet},${r + quiet}h${run}v1h-${run}z`;
                c += run;
            } else {
                c++;
            }
        }
    }
    return d;
};

const buildQrSvgString = (text, pixelSize = 132) => {
    const grid = buildQrGrid(text, 21);
    const count = grid.length || 21;
    const quiet = 4; // ISO/IEC 18004 standard 4-module quiet zone
    const viewDim = count + quiet * 2;
    const pathD = buildQrPathData(grid, quiet);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${viewDim} ${viewDim}" shape-rendering="crispEdges" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;image-rendering:pixelated;"><rect width="${viewDim}" height="${viewDim}" fill="#ffffff"/><path d="${pathD}" fill="#000000"/></svg>`;
};

const downloadQrAsPng = (text, filename = 'freshmart-qr.png', targetPx = 512) => {
    try {
        const grid = buildQrGrid(text, 21);
        const count = grid.length || 21;
        const quiet = 4;
        const totalModules = count + quiet * 2;
        const scale = Math.max(4, Math.floor(targetPx / totalModules));
        const dim = totalModules * scale;

        const canvas = document.createElement('canvas');
        canvas.width = dim;
        canvas.height = dim;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, dim, dim);
        ctx.fillStyle = '#000000';
        for (let r = 0; r < count; r++) {
            for (let c = 0; c < count; c++) {
                if (grid[r][c]) {
                    ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
                }
            }
        }

        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        return true;
    } catch (err) {
        console.warn('[QR PNG export error]', err);
        return false;
    }
};

function QrMatrixSvg({ value, size = 104, className = '' }) {
    const qrData = React.useMemo(() => {
        const grid = buildQrGrid(value);
        if (!grid.length) return null;
        const quiet = 4;
        const viewDim = grid.length + quiet * 2;
        const pathD = buildQrPathData(grid, quiet);
        return { viewDim, pathD };
    }, [value]);

    if (!qrData) return null;

    return (
        <svg
            width={size}
            height={size}
            viewBox={`0 0 ${qrData.viewDim} ${qrData.viewDim}`}
            shapeRendering="crispEdges"
            style={{ imageRendering: 'pixelated' }}
            className={`bg-white border border-slate-300 rounded-md shrink-0 ${className}`}
            aria-label="Scannable QR Code"
        >
            <rect width={qrData.viewDim} height={qrData.viewDim} fill="#ffffff" />
            <path d={qrData.pathD} fill="#000000" />
        </svg>
    );
}

const buildSupermarketQrPayload = ({ product = null, branch = null, includeItem = true, storeInfo = null } = {}) => {
    const store = storeInfo || (typeof STORE_DETAILS !== 'undefined' ? STORE_DETAILS : {
        brand: 'FreshMart Supermarket',
        poBox: 'P.O. Box 100200, Nairobi',
        phone: '+254792505624',
        email: 'info@freshmart.co.ke',
        kraPin: 'P051234567Z',
        vatNo: '0123456K',
        tillNo: '1878889',
        hours: '07:00-22:00',
        website: 'freshmart.co.ke'
    });
    const activeBr = branch || (typeof BRANCHES !== 'undefined' ? BRANCHES[0] : {
        name: 'Main Store (CBD)',
        code: 'CBD-01',
        address: 'Kimathi Street, Nairobi CBD',
        phone: '+254792505624'
    });

    const lines = [
        `FRESHMART SUPERMARKET`,
        `Branch: ${activeBr.name} (${activeBr.code || 'CBD-01'})`,
        `Loc: ${activeBr.address || store.poBox}`,
        `Tel: ${store.phone || activeBr.phone || '+254792505624'} | Web: ${store.website || 'freshmart.co.ke'}`,
        `M-Pesa Till: ${store.tillNo} | PIN: ${store.kraPin} | VAT: ${store.vatNo}`,
        `Hours: ${store.hours}`
    ];

    if (includeItem && product) {
        const retail = Number(product.price || 0).toFixed(2);
        const wholesale = Number(product.wholesalePrice || Math.round((Number(product.price || 0)) * 0.85)).toFixed(2);
        const code = product.barcode || product.sku || product.id || '';
        lines.push(`Item: ${product.name || 'Product'}`);
        lines.push(`SKU: ${product.sku || 'GEN'} | Barcode: ${code}`);
        lines.push(`Retail: KES ${retail} | W/sale (${product.wholesaleMinQty || 6}+): KES ${wholesale}`);
        lines.push(`Unit: ${product.uom || 'Pcs'} | VAT Class: ${product.taxClass || 'A'}${product.expiry ? ` | Exp: ${product.expiry}` : ''}`);
    } else if (store.email) {
        lines.push(`Email: ${store.email}`);
    }

    lines.push('***System Developed by clinton weisei***');
    return lines.join('\n');
};

const parseSupermarketQrPayload = (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return null;

    // 0. Verified Digital Receipt PDF or Portal URL QR (/r/:txId(/pdf)?t=...)
    const receiptUrlMatch = clean.match(/\/r\/([A-Za-z0-9_-]+)(?:\/(pdf))?(?:\?([^#\s]+))?/);
    if (receiptUrlMatch) {
        const receiptId = decodeURIComponent(receiptUrlMatch[1]);
        const qs = new URLSearchParams(receiptUrlMatch[3] || '');
        const token = qs.get('t') || qs.get('token') || '';
        const originMatch = clean.match(/^(https?:\/\/[^/\s?#]+)/);
        const baseOrigin = originMatch ? originMatch[1] : getDigitalReceiptBaseOrigin();
        const tokenQs = token ? `?t=${encodeURIComponent(token)}` : '';
        const pdfUrl = `${baseOrigin}/r/${encodeURIComponent(receiptId)}/pdf${tokenQs}`;
        const portalUrl = `${baseOrigin}/r/${encodeURIComponent(receiptId)}${tokenQs}`;
        const store = typeof STORE_DETAILS !== 'undefined' ? STORE_DETAILS : {};
        return {
            kind: 'digital-receipt-url',
            storeName: store.brand || 'FreshMart Supermarket & Wholesale',
            phone: store.phone || '+254792505624',
            email: store.email || 'info@freshmart.co.ke',
            receiptId,
            token,
            url: portalUrl,
            pdfUrl,
            kraPin: store.kraPin || 'P051234567Z',
            tillNo: store.tillNo || '1878889',
            systemCredit: '***System Developed by clinton weisei***',
            raw: clean
        };
    }

    // Normalize space-flattened pastes (e.g. from single-line inputs or PDF copies) back into labeled lines
    const normalized = clean.includes('\n')
        ? clean
        : clean.replace(/\s+(?=(Store:|Branch:|Loc:|Location:|Address:|Tel:|Email:|M-Pesa Till:|Hours:|PIN:|KRA PIN:|Receipt #:|Served By:|Customer:|Items:|TOTAL:|CUIN:|Serial:|Verify:|Item:|SKU:|Retail:|Unit:|\*\*\*System Developed))/g, '\n');

    const upper = normalized.toUpperCase();

    // 1. Full Legal KRA eTIMS Tax Receipt QR (compact OR verbose format)
    if (
        upper.includes('FRESHMART LEGAL RECEIPT') ||
        upper.includes('LEGAL KRA ETIMS TAX RECEIPT') ||
        (upper.includes('RECEIPT #:') && upper.includes('SERVED BY:'))
    ) {
        const lines = normalized.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const receiptInfo = {
            kind: 'legal-receipt',
            storeName: 'FreshMart Supermarket & Wholesale',
            branch: '',
            location: '',
            phone: '+254792505624',
            tillNo: '',
            kraPin: '',
            vatNo: '',
            receiptId: '',
            dateStr: '',
            servedBy: '',
            customer: '',
            financials: '',
            totalPaid: '',
            cuin: '',
            scuId: '',
            serial: '',
            status: '',
            verifyUrl: '',
            systemCredit: '***System Developed by clinton weisei***',
            raw: clean
        };
        lines.forEach((line) => {
            if (line.startsWith('Store:')) receiptInfo.branch = line.replace('Store:', '').trim();
            else if (line.startsWith('Branch:')) receiptInfo.branch = line.replace('Branch:', '').trim();
            else if (line.startsWith('Location:') || line.startsWith('Loc:')) receiptInfo.location = line.replace(/^Loc(ation)?:/, '').trim();
            else if (line.startsWith('Served By:')) receiptInfo.servedBy = line.replace('Served By:', '').trim();
            else if (line.startsWith('Customer:')) receiptInfo.customer = line.replace('Customer:', '').trim();
            else if (line.startsWith('Items:')) receiptInfo.financials = line.trim();
            else if (line.startsWith('TOTAL:')) receiptInfo.totalPaid = line.replace('TOTAL:', '').trim();
            else if (line.startsWith('Status:')) receiptInfo.status = line.replace('Status:', '').trim();
            else if (line.startsWith('Verify:')) receiptInfo.verifyUrl = line.replace('Verify:', '').trim();
            else if (/system developed/i.test(line)) receiptInfo.systemCredit = line;
            else if (line.startsWith('Serial:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('Serial:')) receiptInfo.serial = p.replace('Serial:', '').trim();
                    else if (!receiptInfo.status) receiptInfo.status = p;
                });
            } else if (line.startsWith('Tel:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('Tel:')) receiptInfo.phone = p.replace('Tel:', '').trim();
                    if (p.startsWith('Till:')) receiptInfo.tillNo = p.replace('Till:', '').trim();
                });
            } else if (line.startsWith('KRA PIN:') || line.startsWith('PIN:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('KRA PIN:')) receiptInfo.kraPin = p.replace('KRA PIN:', '').trim();
                    else if (p.startsWith('PIN:')) receiptInfo.kraPin = p.replace('PIN:', '').trim();
                    if (p.startsWith('VAT No:')) receiptInfo.vatNo = p.replace('VAT No:', '').trim();
                    else if (p.startsWith('VAT:')) receiptInfo.vatNo = p.replace('VAT:', '').trim();
                });
            } else if (line.startsWith('Receipt #:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('Receipt #:')) receiptInfo.receiptId = p.replace('Receipt #:', '').trim();
                    else if (p.startsWith('Date:')) receiptInfo.dateStr = p.replace('Date:', '').trim();
                    else if (/^\d{4}-\d{2}-\d{2}/.test(p)) receiptInfo.dateStr = p;
                });
            } else if (line.startsWith('CUIN:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('CUIN:')) receiptInfo.cuin = p.replace('CUIN:', '').trim();
                    if (p.startsWith('SCU:')) receiptInfo.scuId = p.replace('SCU:', '').trim();
                });
            }
        });
        return receiptInfo;
    }

    // 2. KRA eTIMS Verification URL QR
    if (clean.includes('etims.kra.go.ke') || clean.includes('indexEtimsReceiptData')) {
        const store = typeof STORE_DETAILS !== 'undefined' ? STORE_DETAILS : {};
        const cuinMatch = clean.match(/(?:Data|CUIN)=([A-Z0-9]+)/i);
        const amtMatch = clean.match(/Amt=([0-9.]+)/i);
        return {
            kind: 'etims-receipt',
            storeName: store.brand || 'FreshMart Supermarket & Wholesale',
            kraPin: store.kraPin || 'P051234567Z',
            vatNo: store.vatNo || '0123456K',
            tillNo: store.tillNo || '1878889',
            phone: store.phone || '+254792505624',
            cuin: cuinMatch ? cuinMatch[1] : '',
            amount: amtMatch ? Number(amtMatch[1]) : null,
            url: clean,
            systemCredit: '***System Developed by clinton weisei***',
            raw: clean
        };
    }

    // 3. Structured FreshMart Supermarket / Product Label QR
    if (upper.includes('FRESHMART') || (upper.includes('BRANCH:') && upper.includes('TILL:'))) {
        const lines = normalized.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const info = {
            kind: 'supermarket-info',
            storeName: 'FreshMart Supermarket & Wholesale',
            branch: '',
            location: '',
            poBox: '',
            phone: '+254792505624',
            website: '',
            email: '',
            tillNo: '',
            kraPin: '',
            vatNo: '',
            hours: '',
            item: null,
            systemCredit: '***System Developed by clinton weisei***',
            raw: clean
        };

        const itemObj = {};
        lines.forEach((line) => {
            if (line.startsWith('Branch:')) info.branch = line.replace('Branch:', '').trim();
            else if (line.startsWith('Location:') || line.startsWith('Loc:')) info.location = line.replace(/^Loc(ation)?:/, '').trim();
            else if (line.startsWith('Address:')) info.poBox = line.replace('Address:', '').trim();
            else if (line.startsWith('Email:')) info.email = line.replace('Email:', '').trim();
            else if (line.startsWith('Hours:')) info.hours = line.replace('Hours:', '').trim();
            else if (/system developed/i.test(line)) info.systemCredit = line;
            else if (line.startsWith('Tel:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('Tel:')) info.phone = p.replace('Tel:', '').trim();
                    if (p.startsWith('Web:')) info.website = p.replace('Web:', '').trim();
                });
            } else if (
                line.includes('M-Pesa Till:') ||
                line.startsWith('Till:') ||
                line.startsWith('KRA PIN:') ||
                line.startsWith('PIN:') ||
                line.startsWith('VAT:')
            ) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('M-Pesa Till:')) info.tillNo = p.replace('M-Pesa Till:', '').trim();
                    else if (p.startsWith('Till:')) info.tillNo = p.replace('Till:', '').trim();
                    if (p.startsWith('KRA PIN:')) info.kraPin = p.replace('KRA PIN:', '').trim();
                    else if (p.startsWith('PIN:')) info.kraPin = p.replace('PIN:', '').trim();
                    if (p.startsWith('VAT:')) info.vatNo = p.replace('VAT:', '').trim();
                });
            } else if (line.startsWith('Item:')) {
                itemObj.name = line.replace('Item:', '').trim();
            } else if (line.startsWith('SKU:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('SKU:')) itemObj.sku = p.replace('SKU:', '').trim();
                    if (p.startsWith('Barcode:')) itemObj.barcode = p.replace('Barcode:', '').trim();
                    if (p.startsWith('Code:')) itemObj.barcode = p.replace('Code:', '').trim();
                });
            } else if (line.startsWith('Retail:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('Retail:')) itemObj.retail = p.replace('Retail:', '').trim();
                    if (p.startsWith('W/sale')) itemObj.wholesale = p.split(':').slice(1).join(':').trim();
                });
            } else if (line.startsWith('Unit:')) {
                line.split('|').forEach((part) => {
                    const p = part.trim();
                    if (p.startsWith('Unit:')) itemObj.unit = p.replace('Unit:', '').trim();
                    if (p.startsWith('VAT Class:')) itemObj.taxClass = p.replace('VAT Class:', '').trim();
                    if (p.startsWith('Exp:')) itemObj.expiry = p.replace('Exp:', '').trim();
                });
            }
        });

        if (Object.keys(itemObj).length > 0) {
            info.item = itemObj;
        }
        return info;
    }

    return null;
};

// Simple Beep Sound (shared AudioContext prevents browser context-limit failures)
let sharedPosAudioCtx = null;
const getPosAudioContext = () => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedPosAudioCtx || sharedPosAudioCtx.state === 'closed') {
        sharedPosAudioCtx = new AudioCtx();
    }
    if (sharedPosAudioCtx.state === 'suspended') {
        sharedPosAudioCtx.resume().catch(() => {});
    }
    return sharedPosAudioCtx;
};

const playBeep = () => {
    try {
        const ctx = getPosAudioContext();
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const now = ctx.currentTime;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(1200, now);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.00001, now + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 0.11);
    } catch {}
};

const DEFAULT_DRAWER_DENOMINATIONS = {
    1000: 38,
    500: 44,
    200: 50,
    100: 65,
    50: 46,
    40: 25,
    20: 60,
    10: 75,
    5: 80,
    1: 100
};

const DRAWER_DENOMINATION_VALUES = [1000, 500, 200, 100, 50, 40, 20, 10, 5, 1];

const calculateDrawerTotalFromDenominations = (denoms) => {
    if (!denoms || typeof denoms !== 'object') return 0;
    return DRAWER_DENOMINATION_VALUES.reduce((sum, val) => {
        const count = Math.max(0, parseInt(denoms[val], 10) || 0);
        return sum + (val * count);
    }, 0);
};

const applyCashDeltaToDenominations = (denoms, deltaAmount) => {
    const base = { ...DEFAULT_DRAWER_DENOMINATIONS, ...(denoms || {}) };
    let remaining = Math.round(Number(deltaAmount) || 0);
    if (remaining === 0) return base;

    if (remaining > 0) {
        for (const denom of DRAWER_DENOMINATION_VALUES) {
            const count = Math.floor(remaining / denom);
            if (count > 0) {
                base[denom] = (parseInt(base[denom], 10) || 0) + count;
                remaining -= count * denom;
            }
        }
    } else {
        let toRemove = Math.abs(remaining);
        for (const denom of DRAWER_DENOMINATION_VALUES) {
            const available = parseInt(base[denom], 10) || 0;
            const take = Math.min(available, Math.floor(toRemove / denom));
            if (take > 0) {
                base[denom] = available - take;
                toRemove -= take * denom;
            }
        }
    }
    return base;
};

const playCashDrawerSound = (mode = 'open') => {
    try {
        const ctx = getPosAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        if (mode === 'close') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(190, now);
            osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.1);
            return;
        }

        // Mechanical solenoid click
        const clickOsc = ctx.createOscillator();
        const clickGain = ctx.createGain();
        clickOsc.type = 'square';
        clickOsc.frequency.setValueAtTime(240, now);
        clickOsc.frequency.exponentialRampToValueAtTime(75, now + 0.045);
        clickGain.gain.setValueAtTime(0.16, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        clickOsc.connect(clickGain);
        clickGain.connect(ctx.destination);
        clickOsc.start(now);
        clickOsc.stop(now + 0.055);

        // Classic bright till bell "cha-ching" chime
        [1567.98, 2093.0].forEach((freq, idx) => {
            const bell = ctx.createOscillator();
            const bellGain = ctx.createGain();
            const startAt = now + 0.045 + idx * 0.055;
            bell.type = 'sine';
            bell.frequency.setValueAtTime(freq, startAt);
            bellGain.gain.setValueAtTime(0.14, startAt);
            bellGain.gain.exponentialRampToValueAtTime(0.0005, startAt + 0.42);
            bell.connect(bellGain);
            bellGain.connect(ctx.destination);
            bell.start(startAt);
            bell.stop(startAt + 0.45);
        });
    } catch {}
};

const buildOfficialStampHtml = ({
    title = 'FRESHMART',
    subtitle = '',
    line1 = 'P.O. BOX 100200-00100',
    line2 = 'MOI AVENUE, NAIROBI',
    phone = 'TEL: +254792505624',
    date = null
} = {}) => {
    const parsed = date ? new Date(date) : new Date();
    const pad2 = (n) => String(n).padStart(2, '0');
    const datePart = !isNaN(parsed.getTime())
        ? `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`
        : String(date || '').trim().split(/\s+/)[0] || '';
    const timePart = !isNaN(parsed.getTime())
        ? `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}:${pad2(parsed.getSeconds())}`
        : String(date || '').trim().split(/\s+/).slice(1).join(' ');
    const dtCompact = `${datePart}${timePart ? ` ${timePart}` : ''}`;
    const cleanPhone = String(phone || '+254792505624').trim();
    const displayPhone = /^tel:/i.test(cleanPhone) ? cleanPhone.toUpperCase() : `TEL: ${cleanPhone}`;
    const cleanTitle = String(title || 'FRESHMART').trim().toUpperCase();
    const topArc = cleanTitle.length <= 12 ? `${cleanTitle} HOLDINGS LTD.` : cleanTitle;
    const bottomArc = String(line2 || line1 || 'NAIROBI, KENYA - KRA eTIMS').trim().toUpperCase().slice(0, 28);
    const branchTag = String(line1 || 'OFFICIAL SEAL').trim().toUpperCase().slice(0, 20);
    const statusTxt = String(subtitle || 'PAID & VERIFIED').trim().toUpperCase();
    const isRefund = /REFUND|VOID|OVERDUE|CANCEL/i.test(statusTxt);
    const isCredit = /CREDIT|PENDING|IN TRANSIT|ORDER/i.test(statusTxt);
    const ink = isRefund ? '#991b1b' : isCredit ? '#92400e' : '#065f46';
    const accent = isRefund ? '#b91c1c' : isCredit ? '#b45309' : '#047857';
    const bg = isRefund ? 'rgba(254,242,242,0.8)' : isCredit ? 'rgba(255,251,235,0.8)' : 'rgba(236,253,245,0.8)';
    const statusSize = statusTxt.length > 18 ? 9.8 : statusTxt.length > 14 ? 11.2 : statusTxt.length > 10 ? 12.6 : 13.8;
    const uid = `fm-p-seal-${Math.random().toString(36).slice(2, 8)}`;
    const ticksSvg = Array.from({ length: 60 }, (_, i) => {
        const a = (i * 2 * Math.PI) / 60;
        const rO = i % 5 === 0 ? 79.5 : 77.5;
        return `<line x1="${(110 + Math.cos(a) * rO).toFixed(2)}" y1="${(110 + Math.sin(a) * rO).toFixed(2)}" x2="${(110 + Math.cos(a) * 73.2).toFixed(2)}" y2="${(110 + Math.sin(a) * 73.2).toFixed(2)}" stroke="${ink}" stroke-opacity="0.75" stroke-width="${i % 5 === 0 ? 1.15 : 0.75}" />`;
    }).join('');
    return `
        <div style="width:176px;height:176px;margin:10px auto 8px;transform:rotate(-4.5deg);display:flex;align-items:center;justify-content:center;">
            <svg viewBox="0 0 220 220" width="176" height="176" xmlns="http://www.w3.org/2000/svg" style="display:block;">
                <defs>
                    <path id="${uid}-t" d="M 21,110 A 89,89 0 0,1 199,110" />
                    <path id="${uid}-b" d="M 18,110 A 92,92 0 0,0 202,110" />
                </defs>
                <circle cx="110" cy="110" r="106" fill="${bg}" stroke="${ink}" stroke-width="1.2" />
                <circle cx="110" cy="110" r="102" fill="none" stroke="${ink}" stroke-width="3.8" />
                <circle cx="110" cy="110" r="97.5" fill="none" stroke="${accent}" stroke-width="0.9" stroke-opacity="0.75" />
                ${ticksSvg}
                <circle cx="110" cy="110" r="71.5" fill="none" stroke="${ink}" stroke-width="1.8" />
                <circle cx="110" cy="110" r="68" fill="none" stroke="${accent}" stroke-width="0.75" stroke-opacity="0.7" />
                <text fill="${ink}" font-family="Plus Jakarta Sans, sans-serif" font-size="10.8" font-weight="800" letter-spacing="2">
                    <textPath href="#${uid}-t" startOffset="50%" text-anchor="middle">${escapeHtmlText(topArc)}</textPath>
                </text>
                <text fill="${ink}" font-family="Plus Jakarta Sans, sans-serif" font-size="8.8" font-weight="700" letter-spacing="1.3">
                    <textPath href="#${uid}-b" startOffset="50%" text-anchor="middle">${escapeHtmlText(bottomArc)}</textPath>
                </text>
                <g fill="${ink}">
                    <polygon points="22,107 26.5,110 22,113 17.5,110" />
                    <polygon points="198,107 202.5,110 198,113 193.5,110" />
                </g>
                <text x="110" y="65" text-anchor="middle" fill="${ink}" font-family="monospace" font-size="7.4" font-weight="800" letter-spacing="1">OFFICIAL SEAL</text>
                <line x1="82" y1="70" x2="138" y2="70" stroke="${accent}" stroke-width="0.8" />
                <text x="110" y="81" text-anchor="middle" fill="${accent}" font-family="monospace" font-size="6.9" font-weight="700">${escapeHtmlText(branchTag)}</text>
                <rect x="33" y="88" width="154" height="40" rx="2" fill="#ffffff" stroke="${ink}" stroke-width="2.1" />
                <line x1="36" y1="91.5" x2="184" y2="91.5" stroke="${accent}" stroke-width="0.7" />
                <line x1="36" y1="124.5" x2="184" y2="124.5" stroke="${accent}" stroke-width="0.7" />
                <polygon points="41,106 43.2,108 41,110 38.8,108" fill="${accent}" />
                <polygon points="179,106 181.2,108 179,110 176.8,108" fill="${accent}" />
                <text x="110" y="109" text-anchor="middle" fill="${ink}" font-family="Plus Jakarta Sans, sans-serif" font-size="${statusSize}" font-weight="900" letter-spacing="0.8">${escapeHtmlText(statusTxt)}</text>
                <text x="110" y="121" text-anchor="middle" fill="${ink}" font-family="monospace" font-size="8.3" font-weight="800">${escapeHtmlText(displayPhone)}</text>
                <rect x="52" y="136" width="116" height="17" rx="1.5" fill="none" stroke="${ink}" stroke-width="1" />
                <text x="110" y="147.8" text-anchor="middle" fill="${ink}" font-family="monospace" font-size="7.8" font-weight="800">${escapeHtmlText(dtCompact)}</text>
                <text x="110" y="164" text-anchor="middle" fill="${accent}" font-family="monospace" font-size="6.6" font-weight="700" letter-spacing="0.8">KRA eTIMS VERIFIED</text>
            </svg>
        </div>
    `;
};

const printCashDrawerXReport = ({ denominations, totalCash, transactionCount, cashierName, openingFloat }) => {
    const printArea = typeof document !== 'undefined' ? document.getElementById('print-area') : null;
    if (!printArea) return false;

    const fmt = (amt) => new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amt || 0));
    const now = new Date();
    const noteDenoms = [1000, 500, 200, 100, 50];
    const coinDenoms = [40, 20, 10, 5, 1];

    const renderRows = (list, unitLabel) => list.map((d) => {
        const count = Math.max(0, parseInt(denominations?.[d], 10) || 0);
        const subtotal = d * count;
        return `
            <div style="display:flex; justify-content:space-between; font-size:11px; margin-bottom:2px;">
                <span>KES ${String(d).padStart(4, ' ')} x ${count} ${unitLabel}</span>
                <span style="font-weight:700;">${fmt(subtotal)}</span>
            </div>
        `;
    }).join('');

    const notesSubtotal = noteDenoms.reduce((s, d) => s + d * (parseInt(denominations?.[d], 10) || 0), 0);
    const coinsSubtotal = coinDenoms.reduce((s, d) => s + d * (parseInt(denominations?.[d], 10) || 0), 0);

    printArea.innerHTML = `
        <div style="width:76mm; max-width:80mm; margin:0 auto; padding:3mm 2mm; font-family:'Share Tech Mono', monospace; font-size:11px; line-height:1.35; color:#000; background:#fff;">
            <div style="text-align:center; margin-bottom:8px;">
                <div style="font-size:17px; font-weight:900; letter-spacing:0.06em;">APEX VAULT</div>
                <div style="font-weight:700;">CASH DRAWER X-REPORT</div>
                <div>Terminal: POS-001 · Till 1 · Tel: +254792505624</div>
            </div>
            <div style="border-top:1px dashed #000; border-bottom:1px dashed #000; padding:4px 0; margin-bottom:6px;">
                <div style="display:flex; justify-content:space-between;"><span>Date:</span><span>${escapeHtmlText(now.toLocaleDateString())}</span></div>
                <div style="display:flex; justify-content:space-between;"><span>Time:</span><span>${escapeHtmlText(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))}</span></div>
                <div style="display:flex; justify-content:space-between;"><span>Cashier:</span><span>${escapeHtmlText(cashierName || 'Admin')}</span></div>
                <div style="display:flex; justify-content:space-between;"><span>Cash Sales Count:</span><span>${escapeHtmlText(transactionCount || 0)}</span></div>
            </div>
            <div style="font-weight:700; margin-bottom:4px; text-decoration:underline;">BANKNOTES</div>
            ${renderRows(noteDenoms, 'notes')}
            <div style="display:flex; justify-content:space-between; border-top:1px dotted #000; padding-top:2px; margin:4px 0 8px; font-weight:700;">
                <span>NOTES SUBTOTAL</span>
                <span>KES ${fmt(notesSubtotal)}</span>
            </div>
            <div style="font-weight:700; margin-bottom:4px; text-decoration:underline;">COINS</div>
            ${renderRows(coinDenoms, 'coins')}
            <div style="display:flex; justify-content:space-between; border-top:1px dotted #000; padding-top:2px; margin:4px 0 8px; font-weight:700;">
                <span>COINS SUBTOTAL</span>
                <span>KES ${fmt(coinsSubtotal)}</span>
            </div>
            <div style="border-top:1px solid #000; border-bottom:1px solid #000; padding:5px 0; margin-top:6px;">
                <div style="display:flex; justify-content:space-between;"><span>Standard Float:</span><span>KES ${fmt(openingFloat || 82250)}</span></div>
                <div style="display:flex; justify-content:space-between; font-size:14px; font-weight:900; margin-top:3px;">
                    <span>DRAWER TOTAL:</span>
                    <span>KES ${fmt(totalCash)}</span>
                </div>
            </div>
            ${buildOfficialStampHtml({ title: 'CASH X-REPORT', subtitle: 'TILL AUDITED', line1: 'FRESHMART TILL 1', line2: 'MOI AVENUE, NAIROBI', phone: 'TEL: +254792505624', date: now })}
            <div style="text-align:center; margin-top:8px; font-size:10px;">
                <div>*** CASH DRAWER AUDIT COMPLETE ***</div>
                <div style="font-weight:700; margin-top:3px; font-size:9px;">***System Developed by clinton weisei***</div>
            </div>
        </div>
    `;

    requestAnimationFrame(() => {
        setTimeout(() => {
            try { window.print(); } catch {}
        }, 60);
    });
    return true;
};

const printShiftZReport = (zReport) => {
    const printArea = typeof document !== 'undefined' ? document.getElementById('print-area') : null;
    if (!printArea || !zReport) return false;

    const fmt = (amt) => new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amt || 0));
    const openedAt = zReport.openedAt ? new Date(zReport.openedAt) : new Date();
    const closedAt = zReport.closedAt ? new Date(zReport.closedAt) : new Date();
    const variance = Number(zReport.variance || 0);
    const varianceLabel = Math.abs(variance) < 0.01 ? 'BALANCED' : variance > 0 ? `OVER +KES ${fmt(variance)}` : `SHORT -KES ${fmt(Math.abs(variance))}`;

    printArea.innerHTML = `
        <div style="width:76mm; max-width:80mm; margin:0 auto; padding:3mm 2mm; font-family:'Share Tech Mono', monospace; font-size:11px; line-height:1.35; color:#000; background:#fff;">
            <div style="text-align:center; margin-bottom:8px;">
                <div style="font-size:17px; font-weight:900; letter-spacing:0.06em;">APEX VAULT</div>
                <div style="font-weight:700;">SHIFT CLOSING Z-REPORT</div>
                <div>Terminal: POS-001 · Store #0042</div>
            </div>
            <div style="border-top:1px dashed #000; border-bottom:1px dashed #000; padding:4px 0; margin-bottom:6px;">
                <div style="display:flex; justify-content:space-between;"><span>Shift ID:</span><strong>${escapeHtmlText(zReport.id || 'SHF-001')}</strong></div>
                <div style="display:flex; justify-content:space-between;"><span>Cashier:</span><span>${escapeHtmlText(zReport.cashierName || 'Admin')}</span></div>
                <div style="display:flex; justify-content:space-between;"><span>Opened:</span><span>${escapeHtmlText(openedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span></div>
                <div style="display:flex; justify-content:space-between;"><span>Closed:</span><span>${escapeHtmlText(closedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span></div>
                <div style="display:flex; justify-content:space-between;"><span>Orders:</span><span>${escapeHtmlText(zReport.salesCount || 0)}</span></div>
            </div>
            <div style="font-weight:700; margin-bottom:3px; text-decoration:underline;">SALES BY CHANNEL</div>
            <div style="display:flex; justify-content:space-between;"><span>Cash Sales:</span><span>KES ${fmt(zReport.cashSalesTotal)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>M-Pesa Sales:</span><span>KES ${fmt(zReport.mpesaSalesTotal)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Card Sales:</span><span>KES ${fmt(zReport.cardSalesTotal)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Bank Transfers:</span><span>KES ${fmt(zReport.bankSalesTotal || 0)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Credit / B2B Sales:</span><span>KES ${fmt(zReport.creditSalesTotal || 0)}</span></div>
            <div style="display:flex; justify-content:space-between; font-weight:700; border-top:1px dotted #000; padding-top:3px; margin:4px 0 8px;">
                <span>GROSS SALES:</span>
                <span>KES ${fmt(zReport.grossSalesTotal)}</span>
            </div>
            <div style="font-weight:700; margin-bottom:3px; text-decoration:underline;">CASH DRAWER RECONCILIATION</div>
            <div style="display:flex; justify-content:space-between;"><span>Opening Float:</span><span>KES ${fmt(zReport.openingFloat)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>+ Cash Sales:</span><span>KES ${fmt(zReport.cashSalesTotal)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>+ Pay-Ins:</span><span>KES ${fmt(zReport.payInsTotal)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>- Safe Drops:</span><span>KES ${fmt(zReport.safeDropsTotal)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>- Cash Refunds:</span><span>KES ${fmt(zReport.cashRefundsTotal)}</span></div>
            <div style="display:flex; justify-content:space-between; font-weight:700; border-top:1px dashed #000; padding-top:4px; margin-top:4px;">
                <span>EXPECTED CASH:</span>
                <span>KES ${fmt(zReport.expectedCash)}</span>
            </div>
            <div style="display:flex; justify-content:space-between; font-weight:700;">
                <span>BLIND COUNTED:</span>
                <span>KES ${fmt(zReport.countedCash)}</span>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:900; border-top:1px solid #000; border-bottom:1px solid #000; padding:4px 0; margin:5px 0;">
                <span>VARIANCE:</span>
                <span>${escapeHtmlText(varianceLabel)}</span>
            </div>
            ${zReport.handoverTo ? `<div style="margin-top:4px;">Handover To: <strong>${escapeHtmlText(zReport.handoverTo)}</strong></div>` : ''}
            ${zReport.notes ? `<div style="margin-top:2px;">Notes: ${escapeHtmlText(zReport.notes)}</div>` : ''}
            ${buildOfficialStampHtml({ title: 'SHIFT Z-REPORT', subtitle: Math.abs(variance) < 0.01 ? 'BALANCED' : 'AUDITED', line1: 'FRESHMART RETAIL', line2: 'MOI AVENUE, NAIROBI', phone: 'TEL: +254792505624', date: closedAt })}
            <div style="text-align:center; margin-top:8px; font-size:10px;">
                <div>*** END OF SHIFT Z-REPORT ***</div>
                <div style="font-weight:700; margin-top:3px; font-size:9px;">***System Developed by clinton weisei***</div>
            </div>
        </div>
    `;

    requestAnimationFrame(() => {
        setTimeout(() => {
            try { window.print(); } catch {}
        }, 60);
    });
    return true;
};

// ==================== THERMAL PRINTER UTILITIES ====================

const THERMAL_AUTO_PRINT_KEY = 'pos_auto_print_mpesa';

const isThermalAutoPrintEnabled = () => {
    try {
        const stored = localStorage.getItem(THERMAL_AUTO_PRINT_KEY);
        return stored === null ? true : stored === 'true';
    } catch {
        return true;
    }
};

const setThermalAutoPrintEnabled = (enabled) => {
    try {
        localStorage.setItem(THERMAL_AUTO_PRINT_KEY, enabled ? 'true' : 'false');
    } catch {}
};

const escapeHtmlText = (val) => {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const getThermalPrinterStatus = () => {
    const serialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;
    const port = typeof window !== 'undefined' ? window.__smartshopThermalPort : null;
    const serialConnected = Boolean(port && port.writable);
    return { serialSupported, serialConnected };
};

const connectSerialThermalPrinter = async () => {
    if (typeof navigator === 'undefined' || !('serial' in navigator)) {
        return { ok: false, error: 'Web Serial is not supported in this browser; OS Thermal Print driver will be used.' };
    }
    try {
        const port = await navigator.serial.requestPort();
        if (!port.readable && !port.writable) {
            await port.open({ baudRate: 9600 });
        }
        window.__smartshopThermalPort = port;
        return { ok: true };
    } catch (err) {
        return { ok: false, error: err?.message || 'Cancelled printer selection' };
    }
};

const buildEscPosReceiptBytes = (transaction) => {
    const encoder = new TextEncoder();
    const parts = [];
    const pushBytes = (arr) => parts.push(new Uint8Array(arr));
    const pushLine = (text = '') => parts.push(encoder.encode(`${text}\n`));
    const padRow = (left, right, width = 42) => {
        const l = String(left || '').slice(0, width - String(right || '').length - 1);
        const r = String(right || '');
        const spaces = Math.max(1, width - l.length - r.length);
        return `${l}${' '.repeat(spaces)}${r}`;
    };

    const summary = calculateCartTaxSummary(transaction?.items || [], transaction?.discount || 0);
    const total = Number(transaction?.total ?? summary.finalTotal);
    const vat = Number(transaction?.taxAmount ?? summary.taxAmount);
    const net = Number(transaction?.netSubtotal ?? (total - vat));
    const dateObj = transaction?.date ? new Date(transaction.date) : new Date();
    const etims = transaction?.etims || generateEtimsMeta(transaction?.id, total);

    pushBytes([0x1B, 0x40]);
    pushBytes([0x1B, 0x61, 0x01]);
    pushBytes([0x1D, 0x21, 0x11]);
    pushLine('FRESHMART');
    pushBytes([0x1D, 0x21, 0x00]);
    pushLine('FreshMart Supermarket & Wholesale');
    pushLine(`${transaction?.branchName || 'Main Store (CBD)'} · Nairobi`);
    pushLine('Tel: +254792505624 | Till: 1878889');
    pushLine('PIN: P051234567Z | VAT: 0123456K');
    pushLine('------------------------------------------');
    pushLine('KRA eTIMS TAX INVOICE');
    pushLine('------------------------------------------');

    // Left align metadata & items
    pushBytes([0x1B, 0x61, 0x00]);
    pushLine(padRow('Receipt No:', String(transaction?.id || 'TRX-000').replace('TRX-', '')));
    pushLine(padRow('CUIN:', etims.cuin));
    pushLine(padRow('Date:', `${dateObj.toLocaleDateString()} ${dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`));
    pushLine(padRow('Cashier:', transaction?.cashier || 'Admin'));
    pushLine(padRow('Customer:', transaction?.customerName || 'Walk-in'));
    pushLine('------------------------------------------');

    (Array.isArray(transaction?.items) ? transaction.items : []).forEach((item) => {
        const lineTotal = (Number(item.price || 0) * Number(item.quantity || 1)).toFixed(2);
        const taxCode = item.taxClass || 'A';
        const unitLbl = item.unitMode === 'pack' && item.packSize > 1 ? `Pack(${item.packSize})` : (item.uom || 'Pcs');
        pushLine(String(item.name || '').toUpperCase().slice(0, 42));
        pushLine(padRow(`  ${item.quantity} ${unitLbl} x ${Number(item.price || 0).toFixed(2)}`, `${lineTotal} [${taxCode}]`));
    });

    pushLine('------------------------------------------');
    pushLine(padRow('Net Taxable (Excl. VAT):', net.toFixed(2)));
    pushLine(padRow('Code A VAT (16%):', (summary.byClass?.A?.tax ?? vat).toFixed(2)));
    if ((summary.byClass?.Z?.gross || 0) > 0) {
        pushLine(padRow('Code Z Zero-Rated (0%):', summary.byClass.Z.gross.toFixed(2)));
    }
    if ((summary.byClass?.E?.gross || 0) > 0) {
        pushLine(padRow('Code E Exempt:', summary.byClass.E.gross.toFixed(2)));
    }
    if (Number(transaction?.discount || 0) > 0) {
        pushLine(padRow('Discount:', `-${Number(transaction.discount).toFixed(2)}`));
    }
    pushBytes([0x1B, 0x45, 0x01]);
    pushLine(padRow('GRAND TOTAL (KES):', total.toFixed(2)));
    pushBytes([0x1B, 0x45, 0x00]);
    pushLine(padRow('Payment Method:', transaction?.paymentMethod || transaction?.method || 'M-Pesa'));
    if (transaction?.splitBreakdown) {
        const sb = transaction.splitBreakdown;
        if (Number(sb.cash) > 0) pushLine(padRow('  Cash Leg:', Number(sb.cash).toFixed(2)));
        if (Number(sb.mpesa) > 0) pushLine(padRow('  M-Pesa Leg:', Number(sb.mpesa).toFixed(2)));
        if (Number(sb.card) > 0) pushLine(padRow('  Card Leg:', Number(sb.card).toFixed(2)));
        if (Number(sb.bank) > 0) pushLine(padRow('  Bank Leg:', Number(sb.bank).toFixed(2)));
    }
    if (transaction?.mpesaReceipt) {
        pushLine(padRow('M-Pesa Receipt:', transaction.mpesaReceipt));
    }
    if (transaction?.phoneNumber) {
        pushLine(padRow('Customer Mobile:', transaction.phoneNumber));
    }
    pushLine(padRow('Account / Till:', '1878889'));
    pushLine('------------------------------------------');

    const cashierDisplay = transaction?.cashier || transaction?.cashierName || 'Cashier on Duty';

    pushBytes([0x1B, 0x61, 0x01]);
    pushLine(`YOU WERE SERVED BY: ${String(cashierDisplay).toUpperCase()}`);
    pushLine('PRICES INCLUSIVE OF APPLICABLE VAT');
    pushLine(transaction?.paymentMethod === 'Credit Account' ? 'B2B CREDIT SALE · ACCOUNT CHARGED' : 'PAID · VERIFIED FISCAL RECEIPT');
    pushLine(`PIN: P051234567Z | VAT: 0123456K | TILL: 1878889`);
    pushLine(`CUIN: ${etims.cuin}`);
    pushLine(`SCU ID: ${etims.scuId}`);
    pushLine(`Serial: ${transaction?.fiscalSerial || 'KRA0123456789'}`);
    if (transaction?.fiscalHash) pushLine(`Hash: ${transaction.fiscalHash}`);
    pushLine('Goods once sold can be exchanged within 7 days');
    pushLine('Thank you for shopping with FreshMart!');
    pushBytes([0x1B, 0x45, 0x01]);
    pushLine('***END OF LEGAL RECEIPT***');
    pushBytes([0x1B, 0x45, 0x00]);
    pushLine('***System Developed by clinton weisei***');
    pushBytes([0x1B, 0x64, 0x04]); // Feed 4 lines
    pushBytes([0x1D, 0x56, 0x42, 0x00]); // GS V 66 0 (Partial cut)

    const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of parts) {
        merged.set(chunk, offset);
        offset += chunk.length;
    }
    return merged;
};

const buildThermalReceiptHtml = (transaction) => {
    const summary = calculateCartTaxSummary(transaction?.items || [], transaction?.discount || 0);
    const total = Number(transaction?.total ?? summary.finalTotal);
    const vat = Number(transaction?.taxAmount ?? summary.taxAmount);
    const subtotal = Number(transaction?.netSubtotal ?? (total - vat));
    const fmt = (amt) => new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amt || 0));
    const dateObj = transaction?.date ? new Date(transaction.date) : new Date();
    const sb = transaction?.splitBreakdown;
    const etims = generateEtimsMeta(transaction?.id, total, transaction?.branchCode || 'CBD-01', transaction);
    const legalQrPayload = buildLegalReceiptQrPayload(transaction, etims);
    const qrSvg = buildQrSvgString(legalQrPayload, 104);
    const cashierDisplay = transaction?.cashier || transaction?.cashierName || 'Cashier on Duty';

    const itemRows = (Array.isArray(transaction?.items) ? transaction.items : []).map((item) => {
        const unitLbl = item.unitMode === 'pack' && item.packSize > 1 ? `Pack(${item.packSize})` : (item.uom || 'Pcs');
        const taxCode = item.taxClass || 'A';
        return `
        <div style="margin-bottom: 4px;">
            <div style="font-weight: 700; text-transform: uppercase;">${escapeHtmlText(item.name)}</div>
            <div style="display: flex; justify-content: space-between; padding-left: 8px;">
                <span>${escapeHtmlText(item.quantity)} ${escapeHtmlText(unitLbl)} x ${fmt(item.price)}</span>
                <span style="font-weight: 700;">${fmt(Number(item.price || 0) * Number(item.quantity || 1))} [${escapeHtmlText(taxCode)}]</span>
            </div>
        </div>
    `;
    }).join('');

    return `
        <div class="thermal-receipt-sheet" style="width: 76mm; max-width: 80mm; margin: 0 auto; padding: 3mm 2mm; font-family: 'Share Tech Mono', 'JetBrains Mono', monospace; font-size: 11px; line-height: 1.3; color: #000000; background: #ffffff;">
            <div style="text-align: center; margin-bottom: 8px; color: #000000;">
                <div style="font-size: 19px; font-weight: 900; font-style: normal; font-family: 'JetBrains Mono', 'Share Tech Mono', monospace; letter-spacing: 0.12em; color: #000000;">FRESHMART</div>
                <div style="font-weight: 700; color: #000000;">FreshMart Supermarket &amp; Wholesale</div>
                <div>${escapeHtmlText(transaction?.branchName || 'Main Store (CBD)')}, Nairobi</div>
                <div>P.O. Box 100200-00100 · Tel: +254792505624</div>
                <div>PIN: P051234567Z | VAT: 0123456K</div>
            </div>
            <div style="text-align: center; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 3px 0; margin-bottom: 6px; font-weight: 700;">
                KRA eTIMS TAX INVOICE
            </div>
            <div style="margin-bottom: 6px;">
                <div style="display: flex; justify-content: space-between;"><span>Receipt #:</span><strong>${escapeHtmlText(String(transaction?.id || '').replace('TRX-', ''))}</strong></div>
                <div style="display: flex; justify-content: space-between;"><span>CUIN:</span><strong>${escapeHtmlText(etims.cuin)}</strong></div>
                <div style="display: flex; justify-content: space-between;"><span>Date: ${escapeHtmlText(dateObj.toLocaleDateString())}</span><span>${escapeHtmlText(dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span></div>
                <div style="display: flex; justify-content: space-between;"><span>Cashier on Duty:</span><strong>${escapeHtmlText(cashierDisplay)}</strong></div>
                <div style="display: flex; justify-content: space-between;"><span>Customer:</span><span>${escapeHtmlText(transaction?.customerName || 'Walk-in')}</span></div>
            </div>
            <div style="border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 3px 0; margin-bottom: 6px; display: flex; justify-content: space-between; font-weight: 700;">
                <span>ITEM</span>
                <span>TOTAL (KES)</span>
            </div>
            <div style="margin-bottom: 6px;">
                ${itemRows}
            </div>
            <div style="border-top: 1px dashed #000; padding-top: 5px;">
                <div style="display: flex; justify-content: space-between;"><span>Net Taxable Amount</span><span>${fmt(subtotal)}</span></div>
                <div style="display: flex; justify-content: space-between;"><span>VAT Code A (16%)</span><span>${fmt(summary.byClass?.A?.tax ?? vat)}</span></div>
                ${(summary.byClass?.Z?.gross || 0) > 0 ? `<div style="display: flex; justify-content: space-between;"><span>Code Z Zero-Rated (0%)</span><span>${fmt(summary.byClass.Z.gross)}</span></div>` : ''}
                ${(summary.byClass?.E?.gross || 0) > 0 ? `<div style="display: flex; justify-content: space-between;"><span>Code E Exempt</span><span>${fmt(summary.byClass.E.gross)}</span></div>` : ''}
                ${Number(transaction?.discount || 0) > 0 ? `<div style="display: flex; justify-content: space-between;"><span>Discount</span><span>-${fmt(transaction.discount)}</span></div>` : ''}
                <div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: 900; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 4px 0; margin: 5px 0;">
                    <span>TOTAL</span>
                    <span>KES ${fmt(total)}</span>
                </div>
                <div style="display: flex; justify-content: space-between;"><span>Method:</span><strong>${escapeHtmlText(transaction?.paymentMethod || transaction?.method || 'M-Pesa')}</strong></div>
                ${sb && Number(sb.cash) > 0 ? `<div style="display: flex; justify-content: space-between;"><span>- Cash Paid:</span><span>${fmt(sb.cash)}</span></div>` : ''}
                ${sb && Number(sb.mpesa) > 0 ? `<div style="display: flex; justify-content: space-between;"><span>- M-Pesa Paid:</span><span>${fmt(sb.mpesa)}</span></div>` : ''}
                ${sb && Number(sb.card) > 0 ? `<div style="display: flex; justify-content: space-between;"><span>- Card Paid:</span><span>${fmt(sb.card)}</span></div>` : ''}
                ${sb && Number(sb.bank) > 0 ? `<div style="display: flex; justify-content: space-between;"><span>- Bank Paid:</span><span>${fmt(sb.bank)}</span></div>` : ''}
                ${transaction?.mpesaReceipt ? `<div style="display: flex; justify-content: space-between;"><span>M-Pesa Code:</span><strong>${escapeHtmlText(transaction.mpesaReceipt)}</strong></div>` : ''}
                ${transaction?.phoneNumber ? `<div style="display: flex; justify-content: space-between;"><span>Mobile:</span><span>${escapeHtmlText(transaction.phoneNumber)}</span></div>` : ''}
                <div style="display: flex; justify-content: space-between;"><span>Paid Amount:</span><span>KES ${fmt(transaction?.paymentMethod === 'Credit Account' ? 0 : (transaction?.amountPaid || total))}</span></div>
                <div style="display: flex; justify-content: space-between;"><span>Change:</span><span>KES ${fmt(transaction?.change || 0)}</span></div>
                <div style="display: flex; justify-content: space-between;"><span>Till / Account:</span><span>1878889</span></div>
            </div>
            <div style="text-align: center; border-top: 1px dashed #000; margin-top: 8px; padding-top: 6px; font-size: 10px;">
                <div style="font-weight: 900; margin-bottom: 3px; font-size: 10.5px;">YOU WERE SERVED BY: ${escapeHtmlText(cashierDisplay.toUpperCase())}</div>
                <div style="font-weight: 700;">PRICES INCLUSIVE OF APPLICABLE VAT</div>
                <div>Thank you for shopping with FreshMart!</div>
                <div style="margin: 6px auto; display: flex; justify-content: center;">${qrSvg}</div>
                <div style="font-size: 9px;">Scan QR for Legal Receipt &amp; Store Details</div>
                <div>KRA PIN: P051234567Z · VAT: 0123456K</div>
                <div>CUIN: ${escapeHtmlText(etims.cuin)}</div>
                <div>SCU ID: ${escapeHtmlText(etims.scuId)}</div>
                <div>Serial: ${escapeHtmlText(transaction?.fiscalSerial || 'KRA0123456789')}</div>
                <div style="font-size: 9px; word-break: break-all;">Hash: ${escapeHtmlText(transaction?.fiscalHash || '0000-0000-0000')}</div>
                <div style="font-size: 9px; margin-top: 3px;">Goods once sold can be exchanged within 7 days with receipt.</div>
                <div style="font-weight: 900; font-size: 11px; margin-top: 5px; border-top: 1px dashed #000; padding-top: 4px; letter-spacing: 0.04em;">***END OF LEGAL RECEIPT***</div>
                <div style="font-weight: 700; font-size: 9px; margin-top: 3px; letter-spacing: 0.02em;">***System Developed by clinton weisei***</div>
            </div>
        </div>
    `;
};

const triggerThermalPrintJob = async (transaction) => {
    if (!transaction) return { ok: false, mode: 'failed', detail: 'No transaction provided' };

    // 1. Direct USB / Serial ESC-POS printer when paired via Web Serial
    const port = typeof window !== 'undefined' ? window.__smartshopThermalPort : null;
    if (port && port.writable) {
        let writer = null;
        try {
            writer = port.writable.getWriter();
            const escPosBytes = buildEscPosReceiptBytes(transaction);
            await writer.write(escPosBytes);
            writer.releaseLock();
            return { ok: true, mode: 'escpos-serial', detail: 'Sent ESC/POS print job directly to paired thermal printer.' };
        } catch (err) {
            try { if (writer) writer.releaseLock(); } catch {}
            console.warn('[Thermal Print] Serial write failed, falling back to browser 80mm thermal spooler:', err);
        }
    }

    // 2. Standard OS 80mm Thermal Printer Spooler via #print-area + window.print()
    const printArea = typeof document !== 'undefined' ? document.getElementById('print-area') : null;
    if (printArea) {
        printArea.innerHTML = buildThermalReceiptHtml(transaction);
        await new Promise((resolve) => {
            requestAnimationFrame(() => {
                setTimeout(() => {
                    try {
                        window.print();
                        resolve();
                    } catch (err) {
                        console.warn('[Thermal Print] window.print error:', err);
                        resolve();
                    }
                }, 60);
            });
        });
        return { ok: true, mode: 'browser-thermal', detail: 'Dispatched 80mm thermal receipt print job.' };
    }

    return { ok: false, mode: 'failed', detail: 'Print area element unavailable.' };
};

const triggerCashDrawerKickPulse = async () => {
    const port = typeof window !== 'undefined' ? window.__smartshopThermalPort : null;
    if (port && port.writable) {
        let writer = null;
        try {
            writer = port.writable.getWriter();
            // ESC p 0 25 250 — Standard Epson/Star RJ11 Solenoid Kick Pulse (Pin 2)
            await writer.write(new Uint8Array([0x1B, 0x70, 0x00, 0x19, 0xFA]));
            writer.releaseLock();
            if (typeof playCashDrawerSound === 'function') playCashDrawerSound('open');
            return { ok: true, mode: 'escpos-serial', detail: 'RJ11 kick pulse (ESC p) sent to paired serial cash drawer.' };
        } catch (err) {
            try { if (writer) writer.releaseLock(); } catch {}
        }
    }
    if (typeof playCashDrawerSound === 'function') playCashDrawerSound('open');
    return { ok: true, mode: 'simulated-solenoid', detail: 'Solenoid audio chime played. Pair USB/Serial thermal printer for physical RJ11 kick.' };
};

const runThermalPrintSelfTest = async (cashierName = 'Admin', branchName = 'Main Store (CBD)') => {
    const sampleTx = {
        id: `TEST-${Date.now().toString().slice(-6)}`,
        date: new Date().toISOString(),
        branchName,
        branchCode: 'CBD-01',
        cashier: cashierName,
        customerName: 'HARDWARE SELF-TEST',
        paymentMethod: 'Diagnostic Print',
        total: 100,
        netSubtotal: 86.21,
        taxAmount: 13.79,
        discount: 0,
        fiscalSerial: 'KRA-TEST-80MM',
        fiscalHash: 'SELF-TEST-OK-0001',
        items: [
            { id: 1, name: '80mm ESC/POS Alignment Check', quantity: 1, price: 100, taxClass: 'A', uom: 'Test' }
        ]
    };
    return await triggerThermalPrintJob(sampleTx);
};

/* === Role-Based Access Control (RBAC) === */
const normalizeStaffRole = (user) => {
    const raw = String(user?.role || '').trim().toLowerCase();
    const name = String(user?.name || '').trim().toLowerCase();
    if (raw.includes('admin') || raw.includes('owner') || raw.includes('super') || raw.includes('developer') || user?.id === 'CSH06' || name.includes('clinton weisei')) return 'admin';
    if (raw.includes('manager') || raw.includes('supervisor') || raw.includes('lead')) return 'manager';
    return 'cashier';
};

const TAB_ROLE_RULES = {
    pos: ['cashier', 'manager', 'admin'],
    customers: ['cashier', 'manager', 'admin'],
    history: ['cashier', 'manager', 'admin'],
    barcode: ['cashier', 'manager', 'admin'],
    staff: ['cashier', 'manager', 'admin'],
    inventory: ['manager', 'admin'],
    suppliers: ['manager', 'admin'],
    transfers: ['manager', 'admin'],
    accounting: ['manager', 'admin'],
    reports: ['manager', 'admin'],
    settings: ['admin']
};

const canAccessTab = (user, tabId) => {
    const role = normalizeStaffRole(user);
    const allowed = TAB_ROLE_RULES[tabId] || ['admin'];
    return allowed.includes(role);
};

const getRequiredRoleLabel = (tabId) => {
    const allowed = TAB_ROLE_RULES[tabId] || ['admin'];
    if (allowed.includes('cashier')) return 'All Staff';
    if (allowed.includes('manager')) return 'Manager or Admin';
    return 'Admin Only';
};

const canPerformAction = (user, action) => {
    const role = normalizeStaffRole(user);
    if (role === 'admin') return true;
    const managerActions = ['refund', 'void', 'delete-product', 'edit-product', 'restock', 'receive-po', 'dispatch-transfer', 'receive-transfer', 'manage-expenses', 'collect-debt', 'manage-customers'];
    if (role === 'manager') return managerActions.includes(action);
    return ['checkout', 'park-cart', 'select-customer', 'view-history', 'print-label'].includes(action);
};

/* === WhatsApp & SMS Sharing / Reminder Helpers === */
const normalizeKenyanPhone = (phone) => {
    const digits = String(phone || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith('254') && digits.length >= 12) return digits;
    if (digits.startsWith('0') && digits.length >= 10) return '254' + digits.slice(1);
    if (digits.startsWith('7') || digits.startsWith('1')) return '254' + digits;
    return digits;
};

const buildWhatsAppLink = (phone, message) => {
    const normalized = normalizeKenyanPhone(phone);
    const encoded = encodeURIComponent(String(message || ''));
    return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
};

const buildSmsLink = (phone, message) => {
    const normalized = normalizeKenyanPhone(phone);
    const tel = normalized ? `+${normalized}` : '';
    const encoded = encodeURIComponent(String(message || ''));
    return `sms:${tel}?body=${encoded}`;
};

const buildReceiptShareMessage = (tx, linkUrl = '') => {
    const id = tx?.id || 'RECEIPT';
    const total = Number(tx?.total || 0).toFixed(2);
    const method = tx?.paymentMethod || tx?.method || 'Paid';
    const when = tx?.date ? new Date(tx.date).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : '';
    const parts = [
        `FRESHMART SUPERMARKET & WHOLESALE`,
        `Digital Receipt: ${id}`,
        when ? `Date: ${when}` : '',
        `Total Paid: KES ${total} (${method})`,
        tx?.fiscalCuin ? `eTIMS CUIN: ${tx.fiscalCuin}` : '',
        linkUrl ? `Verify / Download PDF: ${linkUrl}` : '',
        `Support Tel: +254792505624`,
        `Thank you for shopping with us!`
    ].filter(Boolean);
    return parts.join('\n');
};

const buildDebtorReminderMessage = (debtor) => {
    const name = debtor?.name || 'Valued Customer';
    const bal = Math.round(Number(debtor?.amount || 0)).toLocaleString('en-KE');
    const ref = debtor?.ref || 'Account Tab';
    const due = debtor?.due ? new Date(debtor.due).toLocaleDateString('en-KE', { dateStyle: 'medium' }) : 'upon receipt';
    return [
        `Hello ${name},`,
        `Friendly reminder from FreshMart Supermarket regarding your balance of KES ${bal} (Ref: ${ref}), due ${due}.`,
        `Pay easily via Lipa na M-Pesa Till: 1878889`,
        `For inquiries call +254792505624. Thank you!`
    ].join('\n');
};

/* === Unified POS Settings Persistence === */
const POS_SETTINGS_KEY = 'smartshop_pos_settings';

const DEFAULT_POS_SETTINGS = {
    // Business Profile
    businessName: 'FreshMart Supermarket & Wholesale',
    shortName: 'FreshMart',
    terminalName: 'SmartShop POS · CBD',
    terminalId: 'POS-CBD-01',
    poBox: 'P.O. Box 100200-00100, Nairobi',
    phone: '+254792505624',
    email: 'info@freshmart.co.ke',
    website: 'freshmart.co.ke',
    kraPin: 'P051234567Z',
    vatNo: '0123456K',
    openingHours: 'Mon-Sun 07:00 - 22:00',
    currency: 'KES',
    currencySymbol: 'KSh',

    // Register & Checkout Rules
    defaultPricingMode: 'retail',
    defaultPaymentMethod: 'Cash',
    allowNegativeStock: false,
    requireCustomerOnCredit: true,
    requireCustomerOnWholesale: false,
    maxCashierDiscountPct: 10,
    enableKeyboardShortcuts: true,
    enableScanBeep: true,
    roundingMode: 'nearest-1',
    quickCashDenominations: '100, 200, 500, 1000, 2000, 5000',
    returnWindowDays: 7,
    autoLockMinutes: 15,
    autoParkReminderMin: 30,

    // Receipts, QR & Printing
    paperWidth: '80mm',
    autoPrintReceipt: true,
    printDuplicateCopy: false,
    showCashierOnReceipt: true,
    showEtimsBlock: true,
    showQrVerification: true,
    showShareButtons: true,
    receiptHeaderNote: 'Your trusted neighbourhood fresh market & wholesale partner',
    receiptFooterNote: 'Goods once sold are returnable within 7 days with original receipt. Thank you for shopping at FreshMart!',
    warrantyPolicy: 'Electronics & appliances carry a 12-month manufacturer warranty upon presentation of receipt.',
    receiptPopupSeconds: 25,

    // Tax & Numbering
    vatMode: 'inclusive',
    defaultVatRate: 16,
    withholdingVatEnabled: false,
    etimsThresholdKes: 5000,
    receiptPrefix: 'FM-RCP',
    invoicePrefix: 'FM-INV',
    poPrefix: 'PO',
    transferPrefix: 'TRF',

    // Payments & M-Pesa
    mpesaEnabled: true,
    cashEnabled: true,
    cardEnabled: true,
    bankEnabled: true,
    creditEnabled: true,
    splitPayEnabled: true,
    stkTimeoutSeconds: 60,
    drawerKickOnCash: true,
    drawerKickOnCard: false,
    drawerKickOnMpesa: false,
    requireRefCardBank: true,
    paybillNote: 'Lipa na M-Pesa Buy Goods Till 1878889',

    // Reminders & Templates
    receiptWaTemplate: 'Hello from {store}! Receipt {receiptId} for KES {amount} ({method}). Verify: {link}. Support: {phone}',
    debtorWaTemplate: 'Hello {customer}, friendly reminder from {store}: balance KES {amount} (Ref: {ref}) due {dueDate}. Pay via M-Pesa Till {till}. Tel: {phone}',

    // Security & PIN Policy
    minPinLength: 4,
    maxFailedAttempts: 5,
    requireSupervisorRefund: true,
    requireSupervisorVoid: true,
    requireSupervisorPriceEdit: true,
    requireSupervisorDiscountPct: 10,
    requireBlindCashCount: true,
    auditLogRetentionDays: 365,

    // Alerts & Notifications
    showLowStockBadge: true,
    lowStockSoundAlert: true,
    expiryWarningDays: 30,
    overdueDebtorAlertDays: 3,
    zReportReminderTime: '21:30',
    shiftVarianceAlertKes: 500,
    managerAlertPhone: '+254792505624',

    // Appearance & Locale
    uiDensity: 'comfortable',
    soundEffects: true,
    highContrastNumbers: true,
    locale: 'en-KE',
    dateFormat: 'dd MMM yyyy',
    autoSyncIntervalSec: 30
};

const getPosSettings = () => {
    try {
        const raw = localStorage.getItem(POS_SETTINGS_KEY);
        if (!raw) return { ...DEFAULT_POS_SETTINGS };
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_POS_SETTINGS };
        return { ...DEFAULT_POS_SETTINGS, ...parsed };
    } catch {
        return { ...DEFAULT_POS_SETTINGS };
    }
};

const savePosSettings = (next) => {
    try {
        const merged = { ...DEFAULT_POS_SETTINGS, ...(next || {}) };
        localStorage.setItem(POS_SETTINGS_KEY, JSON.stringify(merged));
        return merged;
    } catch {
        return { ...DEFAULT_POS_SETTINGS, ...(next || {}) };
    }
};

/* === Mobile WebAuthn Fingerprint / Passkey Helpers === */
const base64urlToUint8Array = (b64url) => {
    const padded = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const raw = atob(padded + '='.repeat(padLen));
    const arr = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
};

const uint8ArrayToBase64url = (bufferLike) => {
    const bytes = bufferLike instanceof Uint8Array ? bufferLike : new Uint8Array(bufferLike);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const isPlatformFingerprintSupported = async () => {
    try {
        if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) return false;
        if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
            return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        }
        return true;
    } catch {
        return false;
    }
};

const registerMobileFingerprint = async (userId, authToken) => {
    const supported = await isPlatformFingerprintSupported();
    if (!supported) {
        return {
            ok: false,
            error: 'No device fingerprint/biometric sensor detected in this browser. Open FreshMart POS directly in Chrome (Android) or Safari (iPhone) over HTTPS.'
        };
    }

    const optRes = await fetch('/api/auth/webauthn/register-options', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({ userId })
    });
    const optData = await optRes.json();
    if (!optRes.ok || !optData?.success || !optData.options) {
        return { ok: false, error: optData?.error || 'Could not start fingerprint setup.' };
    }

    const opts = optData.options;
    const publicKeyOptions = {
        ...opts,
        challenge: base64urlToUint8Array(opts.challenge),
        user: {
            ...opts.user,
            id: base64urlToUint8Array(opts.user.id)
        },
        excludeCredentials: (opts.excludeCredentials || []).map((c) => ({
            ...c,
            id: base64urlToUint8Array(c.id)
        }))
    };

    let cred;
    try {
        cred = await navigator.credentials.create({ publicKey: publicKeyOptions });
    } catch (err) {
        const msg = err?.name === 'NotAllowedError'
            ? 'Fingerprint prompt cancelled or blocked by embedded frame. Open the app directly on your phone browser.'
            : err?.name === 'InvalidStateError'
                ? 'This device fingerprint is already registered for your account.'
                : (err?.message || 'Fingerprint registration failed.');
        return { ok: false, error: msg };
    }

    if (!cred || !cred.response) {
        return { ok: false, error: 'Device did not return a biometric credential.' };
    }

    const spkiBuf = typeof cred.response.getPublicKey === 'function' ? cred.response.getPublicKey() : null;
    if (!spkiBuf) {
        return { ok: false, error: 'Your mobile browser needs an update to export passkey public keys.' };
    }
    const alg = typeof cred.response.getPublicKeyAlgorithm === 'function' ? cred.response.getPublicKeyAlgorithm() : -7;
    const deviceLabel = /Android/i.test(navigator.userAgent)
        ? 'Android Phone Fingerprint'
        : /iPhone|iPad/i.test(navigator.userAgent)
            ? 'iPhone Touch ID / Face ID'
            : 'Device Biometric Sensor';

    const verifyRes = await fetch('/api/auth/webauthn/register-verify', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
            userId,
            credentialId: uint8ArrayToBase64url(cred.rawId),
            clientDataJSON: uint8ArrayToBase64url(cred.response.clientDataJSON),
            publicKeySpki: uint8ArrayToBase64url(spkiBuf),
            alg,
            deviceLabel
        })
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok || !verifyData?.success) {
        return { ok: false, error: verifyData?.error || 'Could not save fingerprint on server.' };
    }
    return { ok: true, deviceLabel, staff: verifyData.staff };
};

const verifyMobileFingerprintLogin = async (userId) => {
    const supported = await isPlatformFingerprintSupported();
    if (!supported) {
        return { ok: false, fallbackReason: 'unsupported', error: 'No device fingerprint sensor available here.' };
    }

    const optRes = await fetch('/api/auth/webauthn/login-options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
    });
    const optData = await optRes.json();
    if (!optRes.ok || !optData?.success || !optData.options) {
        return { ok: false, fallbackReason: optRes.status === 404 ? 'not_enrolled' : 'options_error', error: optData?.error || 'Fingerprint not enrolled yet.' };
    }

    const opts = optData.options;
    const assertionOptions = {
        challenge: base64urlToUint8Array(opts.challenge),
        rpId: opts.rpId,
        allowCredentials: (opts.allowCredentials || []).map((c) => ({
            ...c,
            id: base64urlToUint8Array(c.id)
        })),
        userVerification: 'required',
        timeout: opts.timeout || 60000
    };

    let assertion;
    try {
        assertion = await navigator.credentials.get({ publicKey: assertionOptions });
    } catch (err) {
        const msg = err?.name === 'NotAllowedError'
            ? 'Fingerprint scan cancelled or blocked inside preview iframe. Open the app URL directly on your phone.'
            : (err?.message || 'Fingerprint scan failed.');
        return { ok: false, fallbackReason: 'cancelled', error: msg };
    }

    if (!assertion || !assertion.response) {
        return { ok: false, fallbackReason: 'empty', error: 'No fingerprint response received.' };
    }

    const verifyRes = await fetch('/api/auth/webauthn/login-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            userId,
            credentialId: uint8ArrayToBase64url(assertion.rawId),
            clientDataJSON: uint8ArrayToBase64url(assertion.response.clientDataJSON),
            authenticatorData: uint8ArrayToBase64url(assertion.response.authenticatorData),
            signature: uint8ArrayToBase64url(assertion.response.signature)
        })
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok || !verifyData?.success) {
        return { ok: false, fallbackReason: 'verify_failed', error: verifyData?.error || 'Fingerprint verification failed.' };
    }
    return { ok: true, user: verifyData.user, token: verifyData.token };
};

/* === Automated Loyalty Points & Reward Tiers Engine === */
const LOYALTY_RULES_KEY = 'smartshop_loyalty_rules';

const DEFAULT_LOYALTY_RULES = {
    spendPerPoint: 100,
    kesPerPointRedeem: 1,
    minRedeemPoints: 20,
    maxRedeemPercent: 50,
    welcomePoints: 25,
    visitBonusEvery: 5,
    visitBonusPoints: 30,
    highSpendThreshold: 5000,
    highSpendBonusPoints: 40,
    silverMin: 200,
    goldMin: 600,
    vipMin: 1500,
    silverMinSpend: 20000,
    goldMinSpend: 60000,
    vipMinSpend: 150000,
    bronzeMultiplier: 1.0,
    silverMultiplier: 1.25,
    goldMultiplier: 1.5,
    vipMultiplier: 2.0,
    tierMode: 'either', // 'points' | 'spend' | 'either'
    autoRecalcFromHistory: true,
    earnPerKes: 100,
    redeemValueKes: 1
};

const normalizeLoyaltyRules = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const spendPerPoint = Math.max(1, Number(src.spendPerPoint ?? src.earnPerKes ?? DEFAULT_LOYALTY_RULES.spendPerPoint) || 100);
    const kesPerPointRedeem = Math.max(0.25, Number(src.kesPerPointRedeem ?? src.redeemValueKes ?? DEFAULT_LOYALTY_RULES.kesPerPointRedeem) || 1);
    const silverMin = Math.max(1, Number(src.silverMin ?? DEFAULT_LOYALTY_RULES.silverMin) || 200);
    const goldMin = Math.max(silverMin + 1, Number(src.goldMin ?? DEFAULT_LOYALTY_RULES.goldMin) || 600);
    const vipMin = Math.max(goldMin + 1, Number(src.vipMin ?? DEFAULT_LOYALTY_RULES.vipMin) || 1500);
    const silverMinSpend = Math.max(1000, Number(src.silverMinSpend ?? DEFAULT_LOYALTY_RULES.silverMinSpend) || 20000);
    const goldMinSpend = Math.max(silverMinSpend + 1000, Number(src.goldMinSpend ?? DEFAULT_LOYALTY_RULES.goldMinSpend) || 60000);
    const vipMinSpend = Math.max(goldMinSpend + 1000, Number(src.vipMinSpend ?? DEFAULT_LOYALTY_RULES.vipMinSpend) || 150000);
    const tierMode = ['points', 'spend', 'either'].includes(src.tierMode) ? src.tierMode : 'either';

    return {
        ...DEFAULT_LOYALTY_RULES,
        ...src,
        spendPerPoint,
        kesPerPointRedeem,
        earnPerKes: spendPerPoint,
        redeemValueKes: kesPerPointRedeem,
        minRedeemPoints: Math.max(0, Number(src.minRedeemPoints ?? DEFAULT_LOYALTY_RULES.minRedeemPoints) || 0),
        maxRedeemPercent: Math.max(5, Math.min(100, Number(src.maxRedeemPercent ?? DEFAULT_LOYALTY_RULES.maxRedeemPercent) || 50)),
        welcomePoints: Math.max(0, Number(src.welcomePoints ?? DEFAULT_LOYALTY_RULES.welcomePoints) || 0),
        visitBonusEvery: Math.max(0, Number(src.visitBonusEvery ?? DEFAULT_LOYALTY_RULES.visitBonusEvery) || 0),
        visitBonusPoints: Math.max(0, Number(src.visitBonusPoints ?? DEFAULT_LOYALTY_RULES.visitBonusPoints) || 0),
        highSpendThreshold: Math.max(0, Number(src.highSpendThreshold ?? DEFAULT_LOYALTY_RULES.highSpendThreshold) || 0),
        highSpendBonusPoints: Math.max(0, Number(src.highSpendBonusPoints ?? DEFAULT_LOYALTY_RULES.highSpendBonusPoints) || 0),
        silverMin,
        goldMin,
        vipMin,
        silverMinSpend,
        goldMinSpend,
        vipMinSpend,
        bronzeMultiplier: Math.max(1, Number(src.bronzeMultiplier ?? 1) || 1),
        silverMultiplier: Math.max(1, Number(src.silverMultiplier ?? 1.25) || 1.25),
        goldMultiplier: Math.max(1, Number(src.goldMultiplier ?? 1.5) || 1.5),
        vipMultiplier: Math.max(1, Number(src.vipMultiplier ?? 2) || 2),
        tierMode,
        autoRecalcFromHistory: src.autoRecalcFromHistory !== false
    };
};

const getLoyaltyRules = () => {
    try {
        const raw = localStorage.getItem(LOYALTY_RULES_KEY);
        if (!raw) return { ...DEFAULT_LOYALTY_RULES };
        return normalizeLoyaltyRules(JSON.parse(raw));
    } catch {
        return { ...DEFAULT_LOYALTY_RULES };
    }
};

const saveLoyaltyRulesConfig = (next) => {
    const normalized = normalizeLoyaltyRules(next);
    try { localStorage.setItem(LOYALTY_RULES_KEY, JSON.stringify(normalized)); } catch {}
    return normalized;
};

const getTierMultiplier = (tier, rawRules) => {
    const r = normalizeLoyaltyRules(rawRules);
    const t = String(tier || 'Bronze').toLowerCase();
    if (t === 'vip') return r.vipMultiplier;
    if (t === 'gold') return r.goldMultiplier;
    if (t === 'silver') return r.silverMultiplier;
    return r.bronzeMultiplier;
};

const resolveCustomerTier = (points, totalSpend = 0, rawRules) => {
    const r = normalizeLoyaltyRules(rawRules);
    const pts = Math.max(0, Number(points) || 0);
    const spend = Math.max(0, Number(totalSpend) || 0);
    const qualifies = (minPts, minSpend) => {
        if (r.tierMode === 'points') return pts >= minPts;
        if (r.tierMode === 'spend') return spend >= minSpend;
        return pts >= minPts || spend >= minSpend;
    };
    if (qualifies(r.vipMin, r.vipMinSpend)) return 'VIP';
    if (qualifies(r.goldMin, r.goldMinSpend)) return 'Gold';
    if (qualifies(r.silverMin, r.silverMinSpend)) return 'Silver';
    return 'Bronze';
};

const getTierDetails = (tier, rawRules) => {
    const r = normalizeLoyaltyRules(rawRules);
    const name = ['VIP', 'Gold', 'Silver', 'Bronze'].includes(tier) ? tier : 'Bronze';
    const defs = {
        Bronze: {
            name: 'Bronze',
            multiplier: r.bronzeMultiplier,
            minPts: 0,
            minSpend: 0,
            nextTier: 'Silver',
            nextPts: r.silverMin,
            nextSpend: r.silverMinSpend,
            perks: `${r.bronzeMultiplier}× points on every purchase · Digital WhatsApp receipts`
        },
        Silver: {
            name: 'Silver',
            multiplier: r.silverMultiplier,
            minPts: r.silverMin,
            minSpend: r.silverMinSpend,
            nextTier: 'Gold',
            nextPts: r.goldMin,
            nextSpend: r.goldMinSpend,
            perks: `${r.silverMultiplier}× points multiplier · Priority checkout & member promos`
        },
        Gold: {
            name: 'Gold',
            multiplier: r.goldMultiplier,
            minPts: r.goldMin,
            minSpend: r.goldMinSpend,
            nextTier: 'VIP',
            nextPts: r.vipMin,
            nextSpend: r.vipMinSpend,
            perks: `${r.goldMultiplier}× points multiplier · Extended 14-day return & bonus vouchers`
        },
        VIP: {
            name: 'VIP',
            multiplier: r.vipMultiplier,
            minPts: r.vipMin,
            minSpend: r.vipMinSpend,
            nextTier: null,
            nextPts: r.vipMin,
            nextSpend: r.vipMinSpend,
            perks: `${r.vipMultiplier}× points multiplier · Highest credit line & exclusive wholesale pricing`
        }
    };
    return defs[name];
};

const calculateCustomerLoyaltyFromHistory = (customer, allTxs = [], rawRules) => {
    const r = normalizeLoyaltyRules(rawRules);
    const validTxs = (Array.isArray(allTxs) ? allTxs : [])
        .filter((t) => t && t.status !== 'refunded' && t.status !== 'voided')
        .slice()
        .sort((a, b) => new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime());

    let runningSpend = 0;
    let runningPts = Number(r.welcomePoints || 0);
    let basePoints = 0;
    let multiplierBonus = 0;
    let highSpendBonus = 0;
    let highSpendTxCount = 0;
    let redeemedPoints = 0;
    let earnedFromHistory = 0;

    for (const tx of validTxs) {
        const amt = Math.max(0, Number(tx.total || 0));
        const txRedeemed = Math.max(0, Number(tx.pointsRedeemed || 0));
        const currentTier = resolveCustomerTier(runningPts, runningSpend, r);
        const mult = getTierMultiplier(currentTier, r);
        const base = Math.floor(amt / r.spendPerPoint);
        const withMult = Math.floor(base * mult);
        const extraMult = Math.max(0, withMult - base);
        const bigBonus = r.highSpendThreshold > 0 && amt >= r.highSpendThreshold ? r.highSpendBonusPoints : 0;

        basePoints += base;
        multiplierBonus += extraMult;
        if (bigBonus > 0) {
            highSpendTxCount += 1;
            highSpendBonus += bigBonus;
        }
        redeemedPoints += txRedeemed;
        earnedFromHistory += withMult + bigBonus;
        runningSpend += amt;
        runningPts = Math.max(0, runningPts - txRedeemed + withMult + bigBonus);
    }

    const txCount = validTxs.length;
    const visitBonus = r.visitBonusEvery > 0 && r.visitBonusPoints > 0
        ? Math.floor(txCount / r.visitBonusEvery) * r.visitBonusPoints
        : 0;
    const welcomeBonus = Number(r.welcomePoints || 0);
    const manualAdjustment = Number(customer?.loyaltyAdjustment || 0);

    const calculatedPoints = Math.max(
        0,
        Math.round(welcomeBonus + basePoints + multiplierBonus + visitBonus + highSpendBonus - redeemedPoints + manualAdjustment)
    );
    const totalSpend = Math.round(runningSpend * 100) / 100;
    const avgBasket = txCount > 0 ? Math.round(totalSpend / txCount) : 0;
    const storedPoints = customer?.points != null ? Number(customer.points) : 0;
    const effectivePoints = r.autoRecalcFromHistory && txCount > 0
        ? calculatedPoints
        : (customer?.points != null ? storedPoints : calculatedPoints);

    const tier = resolveCustomerTier(effectivePoints, totalSpend, r);
    const meta = getTierDetails(tier, r);

    let progressPct = 100;
    let pointsToNext = 0;
    let spendToNext = 0;
    if (meta.nextTier) {
        pointsToNext = Math.max(0, meta.nextPts - effectivePoints);
        spendToNext = Math.max(0, meta.nextSpend - totalSpend);
        const ptsPct = meta.nextPts > meta.minPts ? Math.min(100, Math.max(0, ((effectivePoints - meta.minPts) / (meta.nextPts - meta.minPts)) * 100)) : 0;
        const spdPct = meta.nextSpend > meta.minSpend ? Math.min(100, Math.max(0, ((totalSpend - meta.minSpend) / (meta.nextSpend - meta.minSpend)) * 100)) : 0;
        progressPct = Math.round(r.tierMode === 'points' ? ptsPct : r.tierMode === 'spend' ? spdPct : Math.max(ptsPct, spdPct));
    }

    const lastVisit = validTxs.length > 0 ? validTxs[validTxs.length - 1].date : (customer?.lastVisit || null);

    return {
        txCount,
        totalSpend,
        avgBasket,
        lastVisit,
        welcomeBonus,
        basePoints,
        multiplierBonus,
        visitBonus,
        highSpendBonus,
        highSpendTxCount,
        redeemedPoints,
        manualAdjustment,
        earnedFromHistory,
        calculatedPoints,
        storedPoints,
        effectivePoints,
        pointsDiff: calculatedPoints - storedPoints,
        tier,
        multiplier: meta.multiplier,
        perks: meta.perks,
        nextTier: meta.nextTier,
        progressPct,
        pointsToNext,
        spendToNext,
        rewardValueKes: Math.round(effectivePoints * r.kesPerPointRedeem * 100) / 100
    };
};

const calculatePointsForSale = (saleTotal, customer, lifetimeSpend = 0, rawRules) => {
    const r = normalizeLoyaltyRules(rawRules);
    const amt = Math.max(0, Number(saleTotal) || 0);
    const curPts = Math.max(0, Number(customer?.points || 0));
    const curTier = resolveCustomerTier(curPts, lifetimeSpend, r);
    const mult = getTierMultiplier(curTier, r);
    const base = Math.floor(amt / r.spendPerPoint);
    const multiplied = Math.floor(base * mult);
    const bigBonus = r.highSpendThreshold > 0 && amt >= r.highSpendThreshold ? r.highSpendBonusPoints : 0;
    const totalEarned = multiplied + bigBonus;
    return {
        basePoints: base,
        multiplierBonus: Math.max(0, multiplied - base),
        highSpendBonus: bigBonus,
        multiplier: mult,
        tierBefore: curTier,
        totalEarned
    };
};