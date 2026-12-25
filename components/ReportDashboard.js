function ReportDashboard({ history = [], salesTotals = null, products = [], lowStockThreshold = 20, activeBranchId = 'L1', activeBranchName = '' }) {
    const catCanvasRef = React.useRef(null);
    const payCanvasRef = React.useRef(null);
    const hourlyCanvasRef = React.useRef(null);
    const chartsRef = React.useRef({});
    const [timeframe, setTimeframe] = React.useState('all'); // 'all' | '24h' | '7d' | '30d'
    const [reportTab, setReportTab] = React.useState('analytics'); // 'analytics' | 'zreport' | 'audit' | 'hq'
    const [pdfNotice, setPdfNotice] = React.useState('');

    const fmt = (val) => {
        const n = Number(val || 0);
        if (typeof formatCurrency === 'function') return formatCurrency(n);
        return 'KES ' + n.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const filteredHistory = React.useMemo(() => {
        if (timeframe === 'all') return history || [];
        const now = Date.now();
        const windowMs = timeframe === '24h'
            ? 24 * 60 * 60 * 1000
            : timeframe === '7d'
                ? 7 * 24 * 60 * 60 * 1000
                : 30 * 24 * 60 * 60 * 1000;
        return (history || []).filter((tx) => {
            const ts = new Date(tx.date).getTime();
            return !Number.isNaN(ts) && (now - ts) <= windowMs;
        });
    }, [history, timeframe]);

    const analytics = React.useMemo(() => {
        let revenue = 0;
        let cogs = 0;
        let outputVat = 0;
        let wholesaleRev = 0;
        let retailRev = 0;
        let discounts = 0;
        let refundedTotal = 0;
        const categorySales = {};
        const paymentMix = { Cash: 0, 'M-Pesa': 0, Card: 0, Bank: 0, Credit: 0 };
        const hourly = Array.from({ length: 24 }, () => 0);
        const productAgg = {};
        const cashierAgg = {};
        const taxBuckets = {
            A: { label: 'Standard VAT (16%)', taxable: 0, tax: 0, gross: 0 },
            Z: { label: 'Zero-Rated (0%)', taxable: 0, tax: 0, gross: 0 },
            E: { label: 'VAT Exempt', taxable: 0, tax: 0, gross: 0 }
        };

        filteredHistory.forEach((tx) => {
            const total = Number(tx.total || 0);
            if (tx.status === 'refunded') {
                refundedTotal += total;
                return;
            }
            const partialRef = Number(tx.refundedAmount || 0);
            refundedTotal += partialRef;
            const netTx = Math.max(0, total - partialRef);
            const ratio = total > 0 ? netTx / total : 0;

            revenue += netTx;
            discounts += Number(tx.discount || 0);

            const taxSum = tx.taxSummary || (typeof calculateCartTaxSummary === 'function' ? calculateCartTaxSummary(tx.items || [], tx.discount || 0) : null);
            const vatAmt = Number(tx.taxAmount ?? taxSum?.taxAmount ?? (total - total / 1.16)) * ratio;
            outputVat += vatAmt;

            if (taxSum?.byClass) {
                ['A', 'Z', 'E'].forEach(code => {
                    if (taxSum.byClass[code]) {
                        taxBuckets[code].taxable += Number(taxSum.byClass[code].taxable || 0) * ratio;
                        taxBuckets[code].tax += Number(taxSum.byClass[code].tax || 0) * ratio;
                        taxBuckets[code].gross += Number(taxSum.byClass[code].gross || 0) * ratio;
                    }
                });
            } else {
                taxBuckets.A.gross += netTx;
                taxBuckets.A.tax += vatAmt;
                taxBuckets.A.taxable += Math.max(0, netTx - vatAmt);
            }

            const dObj = new Date(tx.date);
            if (!Number.isNaN(dObj.getTime())) {
                hourly[dObj.getHours()] += netTx;
            }

            const cashierName = tx.cashier || 'Cashier';
            if (!cashierAgg[cashierName]) cashierAgg[cashierName] = { name: cashierName, orders: 0, revenue: 0 };
            cashierAgg[cashierName].orders += 1;
            cashierAgg[cashierName].revenue += netTx;

            let txCogs = Number(taxSum?.costTotal || 0) * ratio;
            if (Array.isArray(tx.items)) {
                tx.items.forEach((it) => {
                    const qty = Number(it.quantity || 1);
                    const lineRev = Number(it.price || 0) * qty * ratio;
                    const cat = it.category || 'general';
                    categorySales[cat] = (categorySales[cat] || 0) + lineRev;

                    const key = it.name || 'Item';
                    if (!productAgg[key]) productAgg[key] = { name: key, qty: 0, revenue: 0, category: cat };
                    productAgg[key].qty += qty;
                    productAgg[key].revenue += lineRev;

                    if (!txCogs) {
                        const uc = Number(it.costPrice || Math.round(Number(it.price || 0) * 0.72));
                        txCogs += uc * qty * Number(it.stockUnitsPerQty || 1) * ratio;
                    }
                });
            }
            cogs += txCogs;

            const isWs = tx.pricingMode === 'wholesale' || (Array.isArray(tx.items) ? tx.items : []).some(i => i && i.isWholesaleApplied);
            if (isWs) wholesaleRev += netTx;
            else retailRev += netTx;

            if (tx.splitBreakdown) {
                paymentMix.Cash += Number(tx.splitBreakdown.cash || 0) * ratio;
                paymentMix['M-Pesa'] += Number(tx.splitBreakdown.mpesa || 0) * ratio;
                paymentMix.Card += Number(tx.splitBreakdown.card || 0) * ratio;
                paymentMix.Bank += Number(tx.splitBreakdown.bank || 0) * ratio;
            } else {
                const m = String(tx.paymentMethod || tx.method || 'Cash').toLowerCase();
                if (m.includes('m-pesa') || m.includes('mpesa')) paymentMix['M-Pesa'] += netTx;
                else if (m.includes('card')) paymentMix.Card += netTx;
                else if (m.includes('bank')) paymentMix.Bank += netTx;
                else if (m.includes('credit')) paymentMix.Credit += netTx;
                else paymentMix.Cash += netTx;
            }
        });

        const netExclVat = Math.max(0, revenue - outputVat);
        const grossProfit = netExclVat - cogs;
        const marginPct = netExclVat > 0 ? Math.round((grossProfit / netExclVat) * 1000) / 10 : 0;
        const topProducts = Object.values(productAgg).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
        const topCashiers = Object.values(cashierAgg).sort((a, b) => b.revenue - a.revenue).slice(0, 6);

        return {
            revenue, cogs, outputVat, netExclVat, grossProfit, marginPct,
            wholesaleRev, retailRev, discounts, refundedTotal,
            categorySales, paymentMix, hourly, topProducts, topCashiers, taxBuckets
        };
    }, [filteredHistory]);

    const inventoryStats = React.useMemo(() => {
        let retailVal = 0;
        let costVal = 0;
        let lowCount = 0;
        (products || []).forEach(p => {
            const st = typeof getBranchStock === 'function' ? getBranchStock(p, activeBranchId) : Number(p.stock || 0);
            if (st < lowStockThreshold) lowCount += 1;
            retailVal += Math.max(0, st) * Number(p.price || 0);
            costVal += Math.max(0, st) * Number(p.costPrice || Math.round(Number(p.price || 0) * 0.72));
        });
        return { retailVal, costVal, lowCount, totalSkus: (products || []).length };
    }, [products, activeBranchId, lowStockThreshold]);

    const totalTx = filteredHistory.length;
    const avgTicket = totalTx ? analytics.revenue / totalTx : 0;

    React.useEffect(() => {
        const ChartCtor = typeof window !== 'undefined' ? (window.ChartJS || window.Chart) : null;
        if (typeof ChartCtor !== 'function') return;

        Object.values(chartsRef.current).forEach(c => { try { c?.destroy(); } catch {} });
        chartsRef.current = {};

        // 1. Category Revenue Bar
        if (catCanvasRef.current && Object.keys(analytics.categorySales).length > 0) {
            const ctx = catCanvasRef.current.getContext('2d');
            const labels = Object.keys(analytics.categorySales).map(l => l.charAt(0).toUpperCase() + l.slice(1));
            const data = Object.values(analytics.categorySales).map(v => Math.round(v));
            chartsRef.current.cat = new ChartCtor(ctx, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: 'Revenue (KES)',
                        data,
                        backgroundColor: ['#059669', '#6366f1', '#f97316', '#0ea5e9', '#e11d48', '#8b5cf6', '#eab308', '#14b8a6'],
                        borderRadius: 8,
                        barPercentage: 0.6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: { backgroundColor: '#0f172a', callbacks: { label: c => `${fmt(c.parsed.y)}` } }
                    },
                    scales: {
                        y: { beginAtZero: true, grid: { color: 'rgba(15,23,42,0.06)' }, border: { display: false } },
                        x: { grid: { display: false }, border: { display: false } }
                    }
                }
            });
        }

        // 2. Payment Mix Doughnut
        const pmEntries = Object.entries(analytics.paymentMix).filter(([, v]) => v > 0);
        if (payCanvasRef.current && pmEntries.length > 0) {
            chartsRef.current.pay = new ChartCtor(payCanvasRef.current.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: pmEntries.map(([k]) => k),
                    datasets: [{
                        data: pmEntries.map(([, v]) => Math.round(v)),
                        backgroundColor: ['#475569', '#10b981', '#6366f1', '#0d9488', '#0ea5e9'],
                        borderWidth: 2,
                        borderColor: '#fff'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '62%',
                    plugins: {
                        legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
                        tooltip: { backgroundColor: '#0f172a', callbacks: { label: c => `${c.label}: ${fmt(c.parsed)}` } }
                    }
                }
            });
        }

        // 3. Hourly Sales Activity
        if (hourlyCanvasRef.current && analytics.hourly.some(v => v > 0)) {
            chartsRef.current.hourly = new ChartCtor(hourlyCanvasRef.current.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: Array.from({ length: 16 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`),
                    datasets: [{
                        label: 'Hourly Sales (KES)',
                        data: analytics.hourly.slice(6, 22).map(v => Math.round(v)),
                        backgroundColor: 'rgba(99, 102, 241, 0.8)',
                        borderRadius: 5
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: { backgroundColor: '#0f172a', callbacks: { label: c => `${fmt(c.parsed.y)}` } }
                    },
                    scales: {
                        y: { beginAtZero: true, grid: { color: 'rgba(15,23,42,0.06)' }, border: { display: false } },
                        x: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 10 } } }
                    }
                }
            });
        }

        return () => {
            Object.values(chartsRef.current).forEach(c => { try { c?.destroy(); } catch {} });
            chartsRef.current = {};
        };
    }, [analytics, reportTab]);

    const handleDownloadCsv = () => {
        const rows = [['Receipt ID', 'CUIN', 'Branch', 'Date', 'Customer', 'Cashier', 'Method', 'Net Excl VAT KES', 'VAT KES', 'Total KES']];
        filteredHistory.forEach(tx => {
            const vat = Number(tx.taxAmount || 0);
            const net = Number(tx.netSubtotal ?? (Number(tx.total || 0) - vat));
            rows.push([
                tx.id,
                tx.etims?.cuin || '',
                `"${String(tx.branchName || activeBranchName || 'Main Store (CBD)').replace(/"/g, '""')}"`,
                tx.date,
                `"${String(tx.customerName || 'Walk-in').replace(/"/g, '""')}"`,
                `"${String(tx.cashier || 'Cashier').replace(/"/g, '""')}"`,
                `"${String(tx.paymentMethod || 'Cash').replace(/"/g, '""')}"`,
                net.toFixed(2),
                vat.toFixed(2),
                Number(tx.total || 0).toFixed(2)
            ]);
        });
        const blob = new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `freshmart-sales-report-${timeframe}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    };

    const handlePrintExecutiveReport = () => {
        const area = document.getElementById('print-area');
        if (!area) return;
        const esc = typeof escapeHtmlText === 'function' ? escapeHtmlText : (v) => String(v ?? '');
        const stamp = typeof buildOfficialStampHtml === 'function'
            ? buildOfficialStampHtml({ title: 'FRESHMART', subtitle: 'EXECUTIVE REPORT', line1: activeBranchName || 'MAIN STORE (CBD)', line2: `PERIOD: ${timeframe.toUpperCase()}`, phone: 'TEL: +254792505624', date: new Date().toISOString() })
            : '';
        area.innerHTML = `
            <div style="font-family:'Inter',sans-serif;max-width:720px;margin:0 auto;padding:28px;color:#0f172a;">
                <h1 style="margin:0;font-family:monospace;font-size:26px;letter-spacing:0.12em;">FRESHMART</h1>
                <p style="margin:2px 0 16px;font-size:12px;color:#475569;">Sales &amp; Margin Executive Report (${esc(timeframe.toUpperCase())}) · ${esc(activeBranchName)} · Tel: +254792505624</p>
                <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
                    <tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Net Sales Revenue</td><td style="text-align:right;font-family:monospace;font-weight:800;">${esc(fmt(analytics.revenue))}</td></tr>
                    <tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Gross Profit (Margin ${esc(analytics.marginPct)}%)</td><td style="text-align:right;font-family:monospace;font-weight:800;">${esc(fmt(analytics.grossProfit))}</td></tr>
                    <tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Output VAT (Code A 16%)</td><td style="text-align:right;font-family:monospace;">${esc(fmt(analytics.outputVat))}</td></tr>
                    <tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Total Discounts / Refunds</td><td style="text-align:right;font-family:monospace;">${esc(fmt(analytics.discounts))} / ${esc(fmt(analytics.refundedTotal))}</td></tr>
                    <tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Inventory Valuation (Retail)</td><td style="text-align:right;font-family:monospace;">${esc(fmt(inventoryStats.retailVal))}</td></tr>
                </table>
                ${stamp}
                <p style="text-align:center;font-family:monospace;font-size:11px;font-weight:700;margin-top:16px;border-top:1px dashed #94a3b8;padding-top:10px;">***System Developed by clinton weisei***</p>
            </div>
        `;
        window.print();
    };

    const handleDownloadEmeraldPdf = async () => {
        if (!window.opsSync) return;
        try {
            const isAudit = reportTab === 'audit';
            const isHq = reportTab === 'hq';
            const branchList = typeof BRANCHES !== 'undefined' ? BRANCHES : [
                { id: 'L1', name: 'Main Store (CBD)' },
                { id: 'L2', name: 'Warehouse A' },
                { id: 'L3', name: 'Westlands Branch' }
            ];
            let payload;
            if (isHq) {
                payload = {
                    title: 'Multi-Branch HQ Comparison Report',
                    subtitle: 'Consolidated Branch Sales & Stock Matrix',
                    filename: `FreshMart-HQ-Report-${new Date().toISOString().slice(0, 10)}`,
                    branchName: 'HQ Consolidated',
                    periodLabel: timeframe.toUpperCase(),
                    stampStatus: 'HQ CERTIFIED',
                    kpis: [
                        { label: 'Net Revenue', value: fmt(analytics.revenue) },
                        { label: 'Gross Profit', value: fmt(analytics.grossProfit) },
                        { label: 'Stock Retail', value: fmt(inventoryStats.retailVal) },
                        { label: 'Branches', value: String(branchList.length) }
                    ],
                    columns: [
                        { label: 'Branch', key: 'branch', width: 145 },
                        { label: 'Orders', key: 'orders', width: 55, align: 'right' },
                        { label: 'Revenue', key: 'rev', width: 105, align: 'right' },
                        { label: 'Stock Units', key: 'units', width: 75, align: 'right' },
                        { label: 'Retail Stock Value', key: 'val', width: 120, align: 'right' }
                    ],
                    rows: branchList.map(b => {
                        const bSales = filteredHistory.filter(tx => (tx.branchId || 'L1') === b.id && tx.status !== 'refunded');
                        const bRev = bSales.reduce((s, tx) => s + Number(tx.total || 0), 0);
                        const bUnits = (products || []).reduce((s, p) => s + Number(p.branchStock?.[b.id] ?? (b.id === 'L1' ? p.stock : 0) ?? 0), 0);
                        const bVal = (products || []).reduce((s, p) => s + Number(p.branchStock?.[b.id] ?? (b.id === 'L1' ? p.stock : 0) ?? 0) * Number(p.price || 0), 0);
                        return { branch: b.name, orders: String(bSales.length), rev: fmt(bRev), units: String(bUnits), val: fmt(bVal) };
                    })
                };
            } else if (isAudit) {
                const auditRows = filteredHistory.filter(tx => tx.status === 'refunded' || Number(tx.refundedAmount || 0) > 0 || Number(tx.discount || 0) > 0);
                payload = {
                    title: 'Void, Refund & Discount Audit Log',
                    subtitle: 'Fraud Control & Supervisor Exception Report',
                    filename: `FreshMart-Audit-Log-${new Date().toISOString().slice(0, 10)}`,
                    branchName: activeBranchName || 'All Branches',
                    periodLabel: timeframe.toUpperCase(),
                    stampStatus: 'AUDIT LOG',
                    kpis: [
                        { label: 'Flagged Tx', value: String(auditRows.length) },
                        { label: 'Refunds', value: fmt(analytics.refundedTotal) },
                        { label: 'Discounts', value: fmt(analytics.discounts) }
                    ],
                    columns: [
                        { label: 'Receipt #', key: 'id', width: 90 },
                        { label: 'Date', key: 'date', width: 80 },
                        { label: 'Cashier', key: 'cashier', width: 100 },
                        { label: 'Type', key: 'type', width: 70 },
                        { label: 'Discount', key: 'disc', width: 80, align: 'right' },
                        { label: 'Refunded', key: 'ref', width: 80, align: 'right' }
                    ],
                    rows: auditRows.slice(0, 80).map(tx => ({
                        id: tx.id,
                        date: String(tx.date || '').slice(0, 10),
                        cashier: tx.cashier || 'Staff',
                        type: tx.status === 'refunded' ? 'Full Refund' : Number(tx.refundedAmount || 0) > 0 ? 'Partial Refund' : 'Discount',
                        disc: fmt(tx.discount || 0),
                        ref: fmt(tx.status === 'refunded' ? tx.total : (tx.refundedAmount || 0))
                    }))
                };
            } else {
                payload = {
                    title: reportTab === 'zreport' ? 'End-of-Day Z-Report' : 'Executive Sales & VAT Report',
                    subtitle: 'Certified Daily Store Performance Summary',
                    filename: `FreshMart-${reportTab === 'zreport' ? 'ZReport' : 'Executive'}-${new Date().toISOString().slice(0, 10)}`,
                    branchName: activeBranchName || 'All Branches',
                    periodLabel: timeframe.toUpperCase(),
                    stampStatus: reportTab === 'zreport' ? 'Z-REPORT CLOSED' : 'CERTIFIED',
                    kpis: [
                        { label: 'Net Revenue', value: fmt(analytics.revenue) },
                        { label: 'Gross Profit', value: fmt(analytics.grossProfit), sub: `${analytics.marginPct}% margin` },
                        { label: 'Output VAT', value: fmt(analytics.outputVat) },
                        { label: 'Total Orders', value: String(totalTx) },
                        { label: 'Refunds', value: fmt(analytics.refundedTotal) }
                    ],
                    columns: [
                        { label: 'Cashier', key: 'name', width: 180 },
                        { label: 'Orders', key: 'orders', width: 70, align: 'right' },
                        { label: 'Avg Ticket', key: 'avg', width: 120, align: 'right' },
                        { label: 'Total Revenue', key: 'rev', width: 130, align: 'right' }
                    ],
                    rows: (analytics.topCashiers || []).map(c => ({
                        name: c.name,
                        orders: String(c.orders),
                        avg: fmt(c.orders > 0 ? c.revenue / c.orders : 0),
                        rev: fmt(c.revenue)
                    })),
                    summaryLines: [
                        { label: 'Cash Collections', value: fmt(analytics.paymentMix.Cash || 0) },
                        { label: 'M-Pesa Collections', value: fmt(analytics.paymentMix['M-Pesa'] || 0) },
                        { label: 'Card & Bank Collections', value: fmt((analytics.paymentMix.Card || 0) + (analytics.paymentMix.Bank || 0)) },
                        { label: 'Total Output VAT (16%)', value: fmt(analytics.outputVat), highlight: true }
                    ]
                };
            }
            await window.opsSync.downloadEmeraldReportPdf(payload);
            setPdfNotice('Downloaded emerald PDF report with corporate round seal.');
            setTimeout(() => setPdfNotice(''), 3000);
        } catch (err) {
            setPdfNotice(err?.message || 'PDF export failed.');
            setTimeout(() => setPdfNotice(''), 3500);
        }
    };

    return (
        <div className="h-full overflow-y-auto bg-slate-100/90 p-5 sm:p-6 custom-scrollbar dash-enter">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* Header */}
                <div className="flex flex-wrap justify-between items-center gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shadow-md shrink-0">
                            <div className="icon-chart-pie text-xl"></div>
                        </div>
                        <div>
                            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Reports &amp; Executive Analytics</h2>
                            <p className="text-xs text-slate-500 mt-0.5">{activeBranchName || 'All Branches'} · Live revenue trends, VAT filing summary, cashier leaderboard &amp; stock valuation</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex bg-white border border-slate-200 p-1 rounded-xl">
                            {[
                                { id: 'all', label: 'All Time' },
                                { id: '24h', label: '24H' },
                                { id: '7d', label: '7D' },
                                { id: '30d', label: '30D' }
                            ].map(opt => (
                                <button key={opt.id} type="button" onClick={() => setTimeframe(opt.id)} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${timeframe === opt.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                        <button type="button" onClick={handleDownloadEmeraldPdf} className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-file-down text-sm"></div>
                            <span>Emerald PDF</span>
                        </button>
                        <button type="button" onClick={handlePrintExecutiveReport} className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-printer text-sm text-indigo-600"></div>
                            <span>Print</span>
                        </button>
                        <button type="button" onClick={handleDownloadCsv} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-download text-sm"></div>
                            <span>Export CSV</span>
                        </button>
                    </div>
                </div>

                {pdfNotice && (
                    <div className="px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">{pdfNotice}</div>
                )}

                {/* Report Sub-Tabs */}
                <div className="inline-flex flex-wrap bg-slate-200/80 p-1 rounded-xl gap-1">
                    {[
                        { id: 'analytics', label: 'Sales Analytics', icon: 'chart-pie' },
                        { id: 'zreport', label: 'EOD Z-Report', icon: 'file-check-2' },
                        { id: 'audit', label: 'Void & Discount Audit', icon: 'shield-alert' },
                        { id: 'hq', label: 'Multi-Branch HQ', icon: 'building-2' }
                    ].map(t => (
                        <button key={t.id} type="button" onClick={() => setReportTab(t.id)} className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${reportTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                            <div className={`icon-${t.icon} text-xs`}></div><span>{t.label}</span>
                        </button>
                    ))}
                </div>

                {/* Persistent Cumulative Total Sales Ledger Banner */}
                {(() => {
                    const cumGross = Number(salesTotals?.grossTotalSales ?? 0);
                    const cumNet = Number(salesTotals?.netTotalSales ?? (timeframe === 'all' ? analytics.revenue : cumGross));
                    const cumRefunds = Number(salesTotals?.totalRefunds ?? analytics.refundedTotal);
                    const cumCount = Number(salesTotals?.totalSalesCount ?? history.length);
                    const todayAmt = Number(salesTotals?.todayTotalSales ?? 0);
                    const todayCnt = Number(salesTotals?.todaySalesCount ?? 0);
                    return (
                        <div className="bg-emerald-950 text-white rounded-2xl border-2 border-emerald-800 border-b-4 border-b-orange-500 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                            <div>
                                <div className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase tracking-wider text-orange-300">
                                    <span className="icon-database text-xs"></span>
                                    <span>Saved Cumulative Total Sales Ledger (Auto-Accumulates Per Sale)</span>
                                </div>
                                <div className="text-2xl sm:text-3xl font-black font-checkout-mono tabular-nums mt-1 text-white">
                                    {fmt(cumNet > 0 || cumCount > 0 ? cumNet : analytics.revenue)}
                                </div>
                                <div className="text-xs text-emerald-200 font-checkout-mono mt-1">
                                    Gross: {fmt(cumGross || analytics.revenue)} · Refunds: {fmt(cumRefunds)} · {cumCount || history.length} total receipts
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs shrink-0">
                                <div className="bg-emerald-900 border border-emerald-700 rounded-xl px-3 py-2">
                                    <div className="text-[10px] font-bold uppercase text-orange-300">Today Saved</div>
                                    <div className="font-black font-checkout-mono tabular-nums mt-0.5">{fmt(todayAmt)}</div>
                                    <div className="text-[10px] text-emerald-200">{todayCnt} orders</div>
                                </div>
                                <div className="bg-emerald-900 border border-emerald-700 rounded-xl px-3 py-2">
                                    <div className="text-[10px] font-bold uppercase text-emerald-300">Cash Total</div>
                                    <div className="font-black font-checkout-mono tabular-nums mt-0.5">{fmt(salesTotals?.cashTotal ?? analytics.paymentMix.Cash)}</div>
                                </div>
                                <div className="bg-emerald-900 border border-emerald-700 rounded-xl px-3 py-2">
                                    <div className="text-[10px] font-bold uppercase text-emerald-300">M-Pesa Total</div>
                                    <div className="font-black font-checkout-mono tabular-nums mt-0.5">{fmt(salesTotals?.mpesaTotal ?? analytics.paymentMix['M-Pesa'])}</div>
                                </div>
                                <div className="bg-emerald-900 border border-emerald-700 rounded-xl px-3 py-2">
                                    <div className="text-[10px] font-bold uppercase text-emerald-300">Card / Bank / Cr</div>
                                    <div className="font-black font-checkout-mono tabular-nums mt-0.5">
                                        {fmt((salesTotals?.cardTotal ?? analytics.paymentMix.Card) + (salesTotals?.bankTotal ?? analytics.paymentMix.Bank) + (salesTotals?.creditTotal ?? analytics.paymentMix.Credit))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {/* KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-slate-900 rounded-2xl p-5 text-white dash-card-rise dash-stagger-1 dash-card-hover">
                        <div className="flex justify-between items-center"><span className="text-emerald-300 text-xs font-semibold">Net Revenue</span><div className="icon-trending-up text-emerald-400"></div></div>
                        <h3 className="text-2xl font-extrabold font-checkout-mono mt-2">{fmt(analytics.revenue)}</h3>
                        <p className="text-xs text-slate-300 font-checkout-mono mt-2">{totalTx} orders · Avg {fmt(avgTicket)}</p>
                    </div>
                    <div className="bg-white rounded-2xl p-5 border border-slate-200 dash-card-rise dash-stagger-2 dash-card-hover">
                        <div className="flex justify-between items-center"><span className="text-slate-500 text-xs font-semibold">Gross Profit</span><div className="icon-badge-percent text-emerald-600"></div></div>
                        <h3 className={`text-2xl font-extrabold font-checkout-mono mt-2 ${analytics.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{fmt(analytics.grossProfit)}</h3>
                        <p className="text-xs text-slate-600 font-checkout-mono mt-2">Margin {analytics.marginPct}% · COGS {fmt(analytics.cogs)}</p>
                    </div>
                    <div className="bg-white rounded-2xl p-5 border border-slate-200 dash-card-rise dash-stagger-3 dash-card-hover">
                        <div className="flex justify-between items-center"><span className="text-slate-500 text-xs font-semibold">Wholesale vs Retail</span><div className="icon-layers text-indigo-600"></div></div>
                        <h3 className="text-2xl font-extrabold font-checkout-mono text-indigo-700 mt-2">{fmt(analytics.wholesaleRev)}</h3>
                        <p className="text-xs text-slate-500 font-checkout-mono mt-2">Retail: {fmt(analytics.retailRev)}</p>
                    </div>
                    <div className="bg-white rounded-2xl p-5 border border-slate-200 dash-card-rise dash-stagger-4 dash-card-hover">
                        <div className="flex justify-between items-center"><span className="text-slate-500 text-xs font-semibold">Stock Valuation</span><div className="icon-boxes text-amber-500"></div></div>
                        <h3 className="text-2xl font-extrabold font-checkout-mono text-slate-900 mt-2">{fmt(inventoryStats.retailVal)}</h3>
                        <p className={`text-xs mt-2 font-checkout-mono ${inventoryStats.lowCount > 0 ? 'text-orange-600 font-semibold' : 'text-slate-500'}`}>
                            Cost {fmt(inventoryStats.costVal)} · {inventoryStats.lowCount} low
                        </p>
                    </div>
                </div>

                {reportTab === 'analytics' && (
                <>
                {/* Daily Revenue Trends Chart (Chart.js) */}
                {typeof SalesAnalytics === 'function' && (
                    <SalesAnalytics history={history} activeBranchName={activeBranchName} formatPrice={fmt} />
                )}

                {/* 3 Analytics Charts Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200">
                        <h3 className="text-sm font-extrabold text-slate-900 mb-3 flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center"><span className="icon-chart-bar text-sm"></span></span>
                            <span>Revenue by Category</span>
                        </h3>
                        <div className="relative h-[250px] w-full">
                            {Object.keys(analytics.categorySales).length === 0 ? (
                                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">No sales recorded in timeframe</div>
                            ) : <canvas ref={catCanvasRef}></canvas>}
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200">
                        <h3 className="text-sm font-extrabold text-slate-900 mb-3 flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center"><span className="icon-wallet text-sm"></span></span>
                            <span>Payment Channel Mix</span>
                        </h3>
                        <div className="relative h-[250px] w-full">
                            {Object.values(analytics.paymentMix).every(v => v === 0) ? (
                                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">No settlements yet</div>
                            ) : <canvas ref={payCanvasRef}></canvas>}
                        </div>
                    </div>
                </div>

                {/* Hourly Activity + KRA Tax Summary */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200">
                        <h3 className="text-sm font-extrabold text-slate-900 mb-3 flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center"><span className="icon-clock text-sm"></span></span>
                            <span>Peak Trading Hours (06:00 – 21:00)</span>
                        </h3>
                        <div className="relative h-[220px] w-full">
                            {analytics.hourly.every(v => v === 0) ? (
                                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">Complete sales to track peak hours</div>
                            ) : <canvas ref={hourlyCanvasRef}></canvas>}
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center"><span className="icon-landmark text-sm"></span></span>
                            <span>KRA eTIMS VAT Summary</span>
                        </h3>
                        <div className="space-y-2 text-xs font-checkout-mono">
                            {['A', 'Z', 'E'].map(code => {
                                const b = analytics.taxBuckets[code];
                                return (
                                    <div key={code} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                                        <div className="flex justify-between font-bold text-slate-900">
                                            <span>Code {code} · {b.label}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-600 mt-1">
                                            <span>Taxable {fmt(b.taxable)}</span>
                                            <span className="text-emerald-700 font-bold">Tax {fmt(b.tax)}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Leaderboards: Top Products & Cashiers */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200">
                        <h3 className="text-sm font-extrabold text-slate-900 mb-3">Top Selling Products</h3>
                        <div className="space-y-2.5">
                            {analytics.topProducts.length === 0 ? (
                                <p className="text-xs text-slate-400 py-6 text-center">No product sales yet</p>
                            ) : analytics.topProducts.map((p, idx) => {
                                const maxRev = analytics.topProducts[0]?.revenue || 1;
                                const pct = Math.max(8, Math.round((p.revenue / maxRev) * 100));
                                return (
                                    <div key={p.name} className="space-y-1 text-xs">
                                        <div className="flex justify-between">
                                            <span className="font-bold text-slate-800 truncate">{idx + 1}. {p.name} <span className="text-slate-400 font-normal">({p.qty} sold)</span></span>
                                            <span className="font-checkout-mono font-bold text-emerald-700 shrink-0 ml-2">{fmt(p.revenue)}</span>
                                        </div>
                                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-emerald-600 rounded-full bar-fill-anim" style={{ width: `${pct}%` }}></div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200">
                        <h3 className="text-sm font-extrabold text-slate-900 mb-3">Cashier Performance Leaderboard</h3>
                        <div className="space-y-2.5">
                            {analytics.topCashiers.length === 0 ? (
                                <p className="text-xs text-slate-400 py-6 text-center">No cashier activity yet</p>
                            ) : analytics.topCashiers.map((c, idx) => {
                                const maxRev = analytics.topCashiers[0]?.revenue || 1;
                                const pct = Math.max(8, Math.round((c.revenue / maxRev) * 100));
                                return (
                                    <div key={c.name} className="space-y-1 text-xs">
                                        <div className="flex justify-between">
                                            <span className="font-bold text-slate-800 truncate">{idx + 1}. {c.name} <span className="text-slate-400 font-normal">({c.orders} sales)</span></span>
                                            <span className="font-checkout-mono font-bold text-indigo-700 shrink-0 ml-2">{fmt(c.revenue)}</span>
                                        </div>
                                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-indigo-600 rounded-full bar-fill-anim" style={{ width: `${pct}%` }}></div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
                </>
                )}

                {/* EOD Z-REPORT VIEW */}
                {reportTab === 'zreport' && (
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                            <div>
                                <h3 className="text-base font-extrabold text-slate-900">End-of-Day Z-Report Summary</h3>
                                <p className="text-xs text-slate-500">Tender reconciliation, KRA eTIMS tax classes, refunds &amp; cashier close totals</p>
                            </div>
                            <button type="button" onClick={handleDownloadEmeraldPdf} className="px-3.5 py-2 bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer">Download Z-Report PDF</button>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                            {Object.entries(analytics.paymentMix).map(([k, v]) => (
                                <div key={k} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                                    <div className="text-[10px] uppercase font-bold text-slate-500">{k}</div>
                                    <div className="text-sm font-black font-checkout-mono text-slate-900 mt-1">{fmt(v)}</div>
                                </div>
                            ))}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500"><tr><th className="px-3 text-left">Cashier</th><th className="px-3 text-right">Orders</th><th className="px-3 text-right">Avg Ticket</th><th className="px-3 text-right">Total Collected</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(analytics.topCashiers || []).map(c => (
                                        <tr key={c.name}><td className="px-3 font-bold text-slate-800">{c.name}</td><td className="px-3 text-right font-checkout-mono">{c.orders}</td><td className="px-3 text-right font-checkout-mono">{fmt(c.orders > 0 ? c.revenue / c.orders : 0)}</td><td className="px-3 text-right font-checkout-mono font-bold text-emerald-700">{fmt(c.revenue)}</td></tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* VOID & DISCOUNT AUDIT TRAIL */}
                {reportTab === 'audit' && (() => {
                    const auditRows = filteredHistory.filter(tx => tx.status === 'refunded' || Number(tx.refundedAmount || 0) > 0 || Number(tx.discount || 0) > 0);
                    return (
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                                <div><h3 className="text-sm font-extrabold text-slate-900">Void, Refund &amp; Discount Audit Log ({auditRows.length})</h3><p className="text-xs text-slate-500">Monitor high-risk discounts, partial returns &amp; full reversals</p></div>
                                <button type="button" onClick={handleDownloadEmeraldPdf} className="px-3 py-1.5 bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer">Export Audit PDF</button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs pos-dense">
                                    <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500"><tr><th className="px-4 text-left">Receipt #</th><th className="px-3 text-left">Date</th><th className="px-3 text-left">Cashier</th><th className="px-3 text-left">Event Type</th><th className="px-3 text-right">Discount</th><th className="px-4 text-right">Refunded</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {auditRows.map(tx => (
                                            <tr key={tx.id}><td className="px-4 font-checkout-mono font-bold text-slate-900">{tx.id}</td><td className="px-3 font-checkout-mono text-slate-500">{String(tx.date || '').slice(0, 10)}</td><td className="px-3 font-semibold text-slate-800">{tx.cashier || 'Staff'}</td><td className="px-3"><span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${tx.status === 'refunded' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>{tx.status === 'refunded' ? 'Full Refund' : Number(tx.refundedAmount || 0) > 0 ? 'Partial Refund' : 'Discount'}</span></td><td className="px-3 text-right font-checkout-mono">{fmt(tx.discount || 0)}</td><td className="px-4 text-right font-checkout-mono font-bold text-rose-700">{fmt(tx.status === 'refunded' ? tx.total : (tx.refundedAmount || 0))}</td></tr>
                                        ))}
                                        {auditRows.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-slate-400">No refunds, voids, or discounts flagged in this period.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    );
                })()}

                {/* MULTI-BRANCH HQ COMPARISON */}
                {reportTab === 'hq' && (() => {
                    const branchList = typeof BRANCHES !== 'undefined' ? BRANCHES : [
                        { id: 'L1', name: 'Main Store (CBD)' },
                        { id: 'L2', name: 'Warehouse A' },
                        { id: 'L3', name: 'Westlands Branch' }
                    ];
                    return (
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                                <div><h3 className="text-sm font-extrabold text-slate-900">Multi-Branch HQ Consolidated Matrix</h3><p className="text-xs text-slate-500">Side-by-side revenue, orders, stock units &amp; valuation across all stores</p></div>
                                <button type="button" onClick={handleDownloadEmeraldPdf} className="px-3 py-1.5 bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer">Export HQ PDF</button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs pos-dense">
                                    <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500"><tr><th className="px-4 text-left">Branch</th><th className="px-3 text-right">Orders</th><th className="px-3 text-right">Revenue</th><th className="px-3 text-right">Stock Units</th><th className="px-4 text-right">Retail Valuation</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {branchList.map(b => {
                                            const bSales = filteredHistory.filter(tx => (tx.branchId || 'L1') === b.id && tx.status !== 'refunded');
                                            const bRev = bSales.reduce((s, tx) => s + Number(tx.total || 0), 0);
                                            const bUnits = (products || []).reduce((s, p) => s + Number(p.branchStock?.[b.id] ?? (b.id === 'L1' ? p.stock : 0) ?? 0), 0);
                                            const bVal = (products || []).reduce((s, p) => s + Number(p.branchStock?.[b.id] ?? (b.id === 'L1' ? p.stock : 0) ?? 0) * Number(p.price || 0), 0);
                                            return (
                                                <tr key={b.id}><td className="px-4 font-bold text-slate-900">{b.name}</td><td className="px-3 text-right font-checkout-mono">{bSales.length}</td><td className="px-3 text-right font-checkout-mono font-bold text-emerald-700">{fmt(bRev)}</td><td className="px-3 text-right font-checkout-mono">{bUnits.toLocaleString('en-KE')}</td><td className="px-4 text-right font-checkout-mono font-bold">{fmt(bVal)}</td></tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    );
                })()}
            </div>
        </div>
    );
}