function TransactionHistory({
    history = [],
    salesTotals = null,
    voidLogs = [],
    onView,
    onRefund,
    activeBranchName = '',
    formatPrice,
    onBackToPos
}) {
    const [activeSection, setActiveSection] = React.useState('sales'); // 'sales' | 'voids'
    const [datePreset, setDatePreset] = React.useState('all'); // 'all' | 'today' | '7d' | '30d' | 'month' | 'custom'
    const [fromDate, setFromDate] = React.useState('');
    const [toDate, setToDate] = React.useState('');
    const [methodFilter, setMethodFilter] = React.useState('all'); // 'all' | 'cash' | 'mpesa' | 'card' | 'bank' | 'split' | 'credit'
    const [statusFilter, setStatusFilter] = React.useState('all'); // 'all' | 'paid' | 'partial_refund' | 'refunded' | 'credit'
    const [searchQuery, setSearchQuery] = React.useState('');
    const [sortBy, setSortBy] = React.useState('date_desc'); // 'date_desc' | 'date_asc' | 'total_desc' | 'total_asc'
    const [expandedTxId, setExpandedTxId] = React.useState(null);

    const fmt = (val) => {
        const num = Number(val || 0);
        if (typeof formatPrice === 'function') return formatPrice(num);
        if (typeof formatCurrency === 'function') return formatCurrency(num);
        return 'KES ' + num.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const toLocalDateKey = (input) => {
        if (!input) return '';
        const d = new Date(input);
        if (Number.isNaN(d.getTime())) return '';
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    };

    const applyPreset = (preset) => {
        setDatePreset(preset);
        const now = new Date();
        const todayKey = toLocalDateKey(now);

        if (preset === 'all') {
            setFromDate('');
            setToDate('');
            return;
        }
        if (preset === 'today') {
            setFromDate(todayKey);
            setToDate(todayKey);
            return;
        }
        if (preset === '7d') {
            const start = new Date(now);
            start.setDate(start.getDate() - 6);
            setFromDate(toLocalDateKey(start));
            setToDate(todayKey);
            return;
        }
        if (preset === '30d') {
            const start = new Date(now);
            start.setDate(start.getDate() - 29);
            setFromDate(toLocalDateKey(start));
            setToDate(todayKey);
            return;
        }
        if (preset === 'month') {
            const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
            setFromDate(toLocalDateKey(monthStart));
            setToDate(todayKey);
        }
    };

    const handleCustomFromChange = (val) => {
        setFromDate(val);
        setDatePreset(val || toDate ? 'custom' : 'all');
    };

    const handleCustomToChange = (val) => {
        setToDate(val);
        setDatePreset(fromDate || val ? 'custom' : 'all');
    };

    const resetAllFilters = () => {
        setDatePreset('all');
        setFromDate('');
        setToDate('');
        setMethodFilter('all');
        setStatusFilter('all');
        setSearchQuery('');
    };

    const normalizeMethodCategory = (tx) => {
        const raw = String(tx?.paymentMethod || tx?.method || 'Cash').toLowerCase();
        if (raw.includes('split') || tx?.splitBreakdown) return 'split';
        if (raw.includes('m-pesa') || raw.includes('mpesa')) return 'mpesa';
        if (raw.includes('bank')) return 'bank';
        if (raw.includes('card')) return 'card';
        if (raw.includes('credit')) return 'credit';
        return 'cash';
    };

    const matchesDateBounds = (isoOrDate) => {
        if (!fromDate && !toDate) return true;
        const key = toLocalDateKey(isoOrDate);
        if (!key) return false;
        if (fromDate && key < fromDate) return false;
        if (toDate && key > toDate) return false;
        return true;
    };

    const filteredSales = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const matched = (history || []).filter((tx) => {
            if (!matchesDateBounds(tx.date)) return false;

            const methodCat = normalizeMethodCategory(tx);
            if (methodFilter !== 'all' && methodCat !== methodFilter) return false;

            const txStatus = tx.status || 'paid';
            if (statusFilter !== 'all' && txStatus !== statusFilter) return false;

            if (q) {
                const haystack = [
                    tx.id,
                    tx.customerName,
                    tx.payerName,
                    tx.cashier,
                    tx.mpesaReceipt,
                    tx.phoneNumber,
                    tx.etims?.cuin,
                    tx.fiscalSerial,
                    tx.paymentMethod,
                    tx.method,
                    ...(Array.isArray(tx.items) ? tx.items : []).map((i) => i?.name)
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });

        return [...matched].sort((a, b) => {
            const ta = new Date(a.date || 0).getTime();
            const tb = new Date(b.date || 0).getTime();
            const va = Number(a.total || 0);
            const vb = Number(b.total || 0);
            if (sortBy === 'date_asc') return ta - tb;
            if (sortBy === 'total_desc') return vb - va;
            if (sortBy === 'total_asc') return va - vb;
            return tb - ta;
        });
    }, [history, fromDate, toDate, methodFilter, statusFilter, searchQuery, sortBy]);

    const filteredVoidLogs = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return (voidLogs || []).filter((log) => {
            if (!matchesDateBounds(log.timestamp)) return false;
            if (!q) return true;
            const hay = [log.refId, log.type, log.reason, log.itemsSummary, log.cashier, log.approvedBy]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(q);
        });
    }, [voidLogs, fromDate, toDate, searchQuery]);

    const summary = React.useMemo(() => {
        let grossSales = 0;
        let refundedTotal = 0;
        let taxTotal = 0;
        let discountTotal = 0;
        const methods = {
            cash: { label: 'Cash', amount: 0, count: 0 },
            mpesa: { label: 'M-Pesa', amount: 0, count: 0 },
            card: { label: 'Card', amount: 0, count: 0 },
            bank: { label: 'Bank', amount: 0, count: 0 },
            credit: { label: 'Credit', amount: 0, count: 0 },
            split: { label: 'Split', amount: 0, count: 0 }
        };

        filteredSales.forEach((tx) => {
            const total = Number(tx.total || 0);
            const refunded = tx.status === 'refunded' ? total : Number(tx.refundedAmount || 0);
            const activeRatio = total > 0 ? Math.max(0, (total - refunded) / total) : 0;

            grossSales += total;
            refundedTotal += refunded;
            taxTotal += Number(tx.taxAmount || 0) * activeRatio;
            discountTotal += Number(tx.discount || 0);

            if (tx.status === 'refunded') return;

            const cat = normalizeMethodCategory(tx);
            if (cat === 'split' && tx.splitBreakdown) {
                methods.split.count += 1;
                methods.split.amount += Math.max(0, total - refunded);
                methods.cash.amount += Number(tx.splitBreakdown.cash || 0) * activeRatio;
                methods.mpesa.amount += Number(tx.splitBreakdown.mpesa || 0) * activeRatio;
                methods.card.amount += Number(tx.splitBreakdown.card || 0) * activeRatio;
                methods.bank.amount += Number(tx.splitBreakdown.bank || 0) * activeRatio;
            } else if (methods[cat]) {
                methods[cat].count += 1;
                methods[cat].amount += Math.max(0, total - refunded);
            }
        });

        const netCollected = Math.max(0, grossSales - refundedTotal);
        return {
            count: filteredSales.length,
            grossSales,
            refundedTotal,
            netCollected,
            taxTotal,
            discountTotal,
            methods
        };
    }, [filteredSales]);

    const hasActiveFilters =
        datePreset !== 'all' ||
        Boolean(fromDate) ||
        Boolean(toDate) ||
        methodFilter !== 'all' ||
        statusFilter !== 'all' ||
        Boolean(searchQuery.trim());

    const handleDownloadCsv = () => {
        if (filteredSales.length === 0) return;
        const headers = [
            'Receipt ID',
            'Date',
            'Time',
            'Branch',
            'Cashier',
            'Customer',
            'Items',
            'Payment Method',
            'Payment Ref',
            'Net Subtotal',
            'VAT',
            'Discount',
            'Total',
            'Status',
            'CUIN'
        ];
        const escapeCell = (val) => {
            const str = String(val ?? '');
            return `"${str.replace(/"/g, '""')}"`;
        };
        const rows = filteredSales.map((tx) => {
            const d = new Date(tx.date);
            const itemCount = (Array.isArray(tx.items) ? tx.items : []).reduce((s, i) => s + Number(i?.quantity || 1), 0);
            const netSub = Number(tx.netSubtotal ?? tx.subtotal ?? Number(tx.total || 0) / 1.16).toFixed(2);
            const vat = Number(tx.taxAmount ?? Number(tx.total || 0) - Number(netSub)).toFixed(2);
            const splitDetail = tx.splitBreakdown
                ? `Cash:${Number(tx.splitBreakdown.cash || 0)} M-Pesa:${Number(tx.splitBreakdown.mpesa || 0)} Card:${Number(tx.splitBreakdown.card || 0)}${tx.splitBreakdown.bank ? ` Bank:${Number(tx.splitBreakdown.bank)}` : ''}`
                : '';
            return [
                tx.id,
                toLocalDateKey(tx.date),
                Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString(),
                tx.branchName || activeBranchName || 'Main Store',
                tx.cashier || 'Cashier',
                tx.customerName || tx.payerName || 'Walk-in',
                itemCount,
                tx.paymentMethod || tx.method || 'Cash',
                tx.mpesaReceipt || tx.paymentReference || splitDetail || '',
                netSub,
                vat,
                Number(tx.discount || 0).toFixed(2),
                Number(tx.total || 0).toFixed(2),
                tx.status || 'paid',
                tx.etims?.cuin || ''
            ].map(escapeCell).join(',');
        });
        const csv = [headers.map(escapeCell).join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `sales-history-${fromDate || 'all'}-to-${toDate || 'now'}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const getStatusLabel = (tx) => {
        if (tx.status === 'refunded') return { text: 'Refunded', cls: 'text-rose-700' };
        if (tx.status === 'partial_refund') return { text: 'Partial Return', cls: 'text-amber-700' };
        if (tx.status === 'credit' || tx.paymentMethod === 'Credit Account') return { text: 'Credit Open', cls: 'text-sky-700' };
        return { text: 'Paid', cls: 'text-emerald-700' };
    };

    const renderMethodSummary = (tx) => {
        const method = tx.paymentMethod || tx.method || 'Cash';
        if (tx.splitBreakdown) {
            const legs = [
                tx.splitBreakdown.cash > 0 ? `Cash ${fmt(tx.splitBreakdown.cash)}` : null,
                tx.splitBreakdown.mpesa > 0 ? `M-Pesa ${fmt(tx.splitBreakdown.mpesa)}` : null,
                tx.splitBreakdown.card > 0 ? `Card ${fmt(tx.splitBreakdown.card)}` : null,
                tx.splitBreakdown.bank > 0 ? `Bank ${fmt(tx.splitBreakdown.bank)}` : null
            ].filter(Boolean);
            return (
                <div>
                    <div className="font-semibold text-slate-900">Split Payment</div>
                    {legs.length > 0 && (
                        <div className="text-[11px] text-slate-500 font-checkout-mono tabular-nums">
                            {legs.join(' · ')}
                        </div>
                    )}
                </div>
            );
        }
        if (method.toLowerCase().includes('m-pesa') || method.toLowerCase().includes('mpesa')) {
            return (
                <div>
                    <div className="font-semibold text-emerald-700">{method}</div>
                    <div className="text-[11px] text-slate-500 font-checkout-mono">
                        {tx.mpesaReceipt ? `Ref ${tx.mpesaReceipt}` : (tx.phoneNumber || 'Mobile settlement')}
                    </div>
                </div>
            );
        }
        if (method.toLowerCase().includes('credit')) {
            return (
                <div>
                    <div className="font-semibold text-sky-700">Credit Account</div>
                    <div className="text-[11px] text-slate-500 font-checkout-mono">
                        {tx.creditDueDate ? `Due ${tx.creditDueDate}` : 'B2B / Tab Invoice'}
                    </div>
                </div>
            );
        }
        if (method.toLowerCase().includes('bank')) {
            return (
                <div>
                    <div className="font-semibold text-teal-700">{method}</div>
                    <div className="text-[11px] text-slate-500 font-checkout-mono">
                        {tx.paymentReference ? `Ref ${tx.paymentReference}` : (tx.bankName || 'EFT / RTGS Transfer')}
                    </div>
                </div>
            );
        }
        if (method.toLowerCase().includes('card')) {
            return (
                <div>
                    <div className="font-semibold text-indigo-700">{method}</div>
                    <div className="text-[11px] text-slate-500">
                        {tx.paymentReference ? `Auth ${tx.paymentReference}` : 'Terminal card authorization'}
                    </div>
                </div>
            );
        }
        return (
            <div>
                <div className="font-semibold text-slate-900">{method}</div>
                {Number(tx.amountPaid || 0) > 0 && (
                    <div className="text-[11px] text-slate-500 font-checkout-mono tabular-nums">
                        Tendered {fmt(tx.amountPaid)}{Number(tx.change || 0) > 0 ? ` · Change ${fmt(tx.change)}` : ''}
                    </div>
                )}
            </div>
        );
    };

    const datePresets = [
        { id: 'all', label: 'All Dates' },
        { id: 'today', label: 'Today' },
        { id: '7d', label: 'Last 7 Days' },
        { id: '30d', label: 'Last 30 Days' },
        { id: 'month', label: 'This Month' }
    ];

    const methodOptions = [
        { id: 'all', label: 'All Methods' },
        { id: 'cash', label: 'Cash' },
        { id: 'mpesa', label: 'M-Pesa' },
        { id: 'card', label: 'Card' },
        { id: 'bank', label: 'Bank' },
        { id: 'split', label: 'Split' },
        { id: 'credit', label: 'Credit' }
    ];

    return (
        <div className="max-w-7xl mx-auto space-y-5 dash-enter">
            {/* Header & Primary Action Row */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-md shrink-0">
                        <div className="icon-history text-xl"></div>
                    </div>
                    <div>
                        <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Transaction History</h2>
                        <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                            <span>{activeBranchName || 'All Registers'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-checkout-mono tabular-nums font-semibold text-slate-700">{summary.count} sales shown</span>
                            {fromDate || toDate ? (
                                <React.Fragment>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-checkout-mono tabular-nums text-rose-700 font-semibold">
                                        {fromDate || 'Start'} to {toDate || 'Today'}
                                    </span>
                                </React.Fragment>
                            ) : null}
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex bg-white border border-slate-200 p-1 rounded-xl">
                        <button
                            type="button"
                            onClick={() => setActiveSection('sales')}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                activeSection === 'sales' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            Completed Sales ({filteredSales.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveSection('voids')}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                activeSection === 'voids' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            Void &amp; Refund Log ({filteredVoidLogs.length})
                        </button>
                    </div>

                    {activeSection === 'sales' && (
                        <button
                            type="button"
                            onClick={handleDownloadCsv}
                            disabled={filteredSales.length === 0}
                            className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                        >
                            <div className="icon-download text-sm"></div>
                            <span>Download CSV</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Filter Toolbar: Date Presets, From/To Date Pickers, Method & Search */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
                        {datePresets.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => applyPreset(p.id)}
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                    datePreset === p.id
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1.5 text-xs text-slate-600">
                            <span className="font-medium">From</span>
                            <input
                                type="date"
                                value={fromDate}
                                onChange={(e) => handleCustomFromChange(e.target.value)}
                                aria-label="Filter from date"
                                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-checkout-mono text-slate-800 focus:outline-none focus:border-emerald-600"
                            />
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-slate-600">
                            <span className="font-medium">To</span>
                            <input
                                type="date"
                                value={toDate}
                                onChange={(e) => handleCustomToChange(e.target.value)}
                                aria-label="Filter to date"
                                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-checkout-mono text-slate-800 focus:outline-none focus:border-emerald-600"
                            />
                        </label>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={resetAllFilters}
                                className="px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                                Reset
                            </button>
                        )}
                    </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative min-w-[240px] flex-1 sm:flex-initial">
                            <div className="icon-search text-xs text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"></div>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search receipt, cashier, M-Pesa ref, item..."
                                aria-label="Search transactions"
                                className="w-full sm:w-72 pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                            />
                        </div>

                        {activeSection === 'sales' && (
                            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
                                {methodOptions.map((m) => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setMethodFilter(m.id)}
                                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                            methodFilter === m.id
                                                ? 'bg-white text-slate-900 shadow-sm'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        {m.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {activeSection === 'sales' && (
                        <div className="flex items-center gap-2">
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                aria-label="Filter by sale status"
                                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-emerald-600"
                            >
                                <option value="all">All Statuses</option>
                                <option value="paid">Paid</option>
                                <option value="partial_refund">Partial Return</option>
                                <option value="refunded">Refunded</option>
                                <option value="credit">Credit Open</option>
                            </select>

                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                aria-label="Sort transactions"
                                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-emerald-600"
                            >
                                <option value="date_desc">Newest First</option>
                                <option value="date_asc">Oldest First</option>
                                <option value="total_desc">Highest Amount</option>
                                <option value="total_asc">Lowest Amount</option>
                            </select>
                        </div>
                    )}
                </div>
            </div>

            {/* Persistent Saved Total Sales Accumulator Strip */}
            {activeSection === 'sales' && salesTotals && (Number(salesTotals.totalSalesCount || 0) > 0 || Number(salesTotals.netTotalSales || 0) > 0) && (
                <div className="bg-emerald-950 text-white rounded-2xl border border-emerald-800 border-l-4 border-l-orange-500 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-800 text-orange-300 flex items-center justify-center shrink-0">
                            <span className="icon-database text-base"></span>
                        </div>
                        <div>
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-orange-300">Cumulative Total Sales Saved</div>
                            <div className="text-lg font-black font-checkout-mono tabular-nums">{fmt(salesTotals.netTotalSales)}</div>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[11px] font-checkout-mono">
                        <span>Gross: <strong className="text-emerald-200">{fmt(salesTotals.grossTotalSales)}</strong></span>
                        <span>Refunds: <strong className="text-orange-300">{fmt(salesTotals.totalRefunds)}</strong></span>
                        <span>Today: <strong className="text-emerald-200">{fmt(salesTotals.todayTotalSales)}</strong> ({Number(salesTotals.todaySalesCount || 0)})</span>
                        <span>All-Time Orders: <strong>{Number(salesTotals.totalSalesCount || 0)}</strong></span>
                    </div>
                </div>
            )}

            {/* Colorful Live KPI Cards Strip */}
            {activeSection === 'sales' && (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="bg-slate-900 text-white rounded-2xl p-3.5 dash-card-rise dash-stagger-1 dash-card-hover">
                        <div className="text-[11px] font-semibold text-rose-200">Net Sales ({summary.count})</div>
                        <div className="text-base font-extrabold font-checkout-mono tabular-nums mt-1">
                            {fmt(summary.netCollected)}
                        </div>
                        <div className="text-[10px] text-slate-300 font-checkout-mono tabular-nums mt-1">
                            VAT {fmt(summary.taxTotal)}{summary.discountTotal > 0 ? ` · -${fmt(summary.discountTotal)}` : ''}
                        </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 dash-card-rise dash-stagger-2 dash-card-hover">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                            <span>Cash</span><span className="icon-banknote text-slate-600"></span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 font-checkout-mono tabular-nums mt-1">
                            {fmt(summary.methods.cash.amount)}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1">
                            {summary.methods.cash.count} direct cash
                        </div>
                    </div>
                    <div className="bg-white border border-emerald-200/80 rounded-2xl p-3.5 dash-card-rise dash-stagger-3 dash-card-hover">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700">
                            <span>M-Pesa</span><span className="icon-smartphone text-emerald-600"></span>
                        </div>
                        <div className="text-sm font-extrabold text-emerald-700 font-checkout-mono tabular-nums mt-1">
                            {fmt(summary.methods.mpesa.amount)}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1">
                            {summary.methods.mpesa.count} mobile sales
                        </div>
                    </div>
                    <div className="bg-white border border-indigo-200/80 rounded-2xl p-3.5 dash-card-rise dash-stagger-4 dash-card-hover">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-700">
                            <span>Card &amp; Bank</span><span className="icon-credit-card text-indigo-600"></span>
                        </div>
                        <div className="text-sm font-extrabold text-indigo-700 font-checkout-mono tabular-nums mt-1">
                            {fmt(summary.methods.card.amount + summary.methods.bank.amount)}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1">
                            {summary.methods.card.count} card · {summary.methods.bank.count} bank
                        </div>
                    </div>
                    <div className="bg-white border border-amber-200/80 rounded-2xl p-3.5 dash-card-rise dash-stagger-5 dash-card-hover">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-amber-700">
                            <span>Split Sales</span><span className="icon-split text-amber-600"></span>
                        </div>
                        <div className="text-sm font-extrabold text-amber-800 font-checkout-mono tabular-nums mt-1">
                            {fmt(summary.methods.split.amount)}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1">
                            {summary.methods.split.count} multi-method
                        </div>
                    </div>
                    <div className="bg-white border border-rose-200/80 rounded-2xl p-3.5 dash-card-rise dash-stagger-6 dash-card-hover">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-sky-700">
                            <span>Credit &amp; Returns</span><span className="icon-undo-2 text-rose-500"></span>
                        </div>
                        <div className="text-sm font-extrabold text-sky-700 font-checkout-mono tabular-nums mt-1">
                            {fmt(summary.methods.credit.amount)}
                        </div>
                        <div className="text-[10px] text-rose-700 font-checkout-mono tabular-nums mt-1 font-semibold">
                            Refunded {fmt(summary.refundedTotal)}
                        </div>
                    </div>
                </div>
            )}

            {/* Main Table Area */}
            {activeSection === 'sales' ? (
                history.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center py-16 px-6 text-center">
                        <div className="icon-history text-3xl text-slate-300 mb-3"></div>
                        <p className="font-semibold text-slate-800 text-sm">No completed sales recorded yet</p>
                        <p className="text-xs text-slate-500 mt-1 max-w-sm">
                            Completed cash, M-Pesa, card, split, and credit checkouts will appear here with full tax and payment breakdowns.
                        </p>
                        {typeof onBackToPos === 'function' && (
                            <button
                                type="button"
                                onClick={onBackToPos}
                                className="mt-4 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
                            >
                                Go to Register
                            </button>
                        )}
                    </div>
                ) : filteredSales.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center py-14 px-6 text-center">
                        <div className="icon-funnel text-3xl text-slate-300 mb-3"></div>
                        <p className="font-semibold text-slate-800 text-sm">No sales match your selected date range or filters</p>
                        <p className="text-xs text-slate-500 mt-1">
                            Try widening your date filter or clearing the payment method / search query.
                        </p>
                        <button
                            type="button"
                            onClick={resetAllFilters}
                            className="mt-4 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                            Clear Filters
                        </button>
                    </div>
                ) : (
                    <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3 whitespace-nowrap">Receipt &amp; Date</th>
                                    <th className="px-4 py-3 whitespace-nowrap">Customer / Cashier</th>
                                    <th className="px-4 py-3 whitespace-nowrap">Items</th>
                                    <th className="px-4 py-3 whitespace-nowrap">Payment Method</th>
                                    <th className="px-4 py-3 text-right whitespace-nowrap">Net &amp; VAT</th>
                                    <th className="px-4 py-3 text-right whitespace-nowrap">Total Amount</th>
                                    <th className="px-4 py-3 whitespace-nowrap">Status</th>
                                    <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredSales.map((tx) => {
                                    const isExpanded = expandedTxId === tx.id;
                                    const isRefunded = tx.status === 'refunded';
                                    const isPartial = tx.status === 'partial_refund';
                                    const txDate = new Date(tx.date);
                                    const txItems = Array.isArray(tx.items) ? tx.items : [];
                                    const itemCount = txItems.reduce((s, i) => s + Number(i?.quantity || 1), 0);
                                    const netAmt = Number(tx.netSubtotal ?? tx.subtotal ?? Number(tx.total || 0) / 1.16);
                                    const vatAmt = Number(tx.taxAmount ?? Math.max(0, Number(tx.total || 0) - netAmt));
                                    const discAmt = Number(tx.discount || 0);
                                    const statusInfo = getStatusLabel(tx);
                                    const itemsPreview = txItems
                                        .slice(0, 2)
                                        .map((i) => `${i?.quantity || 1}x ${i?.name || 'Item'}`)
                                        .join(', ');

                                    return (
                                        <React.Fragment key={tx.id}>
                                            <tr
                                                onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                                                className={`cursor-pointer transition-colors ${
                                                    isRefunded ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50'
                                                }`}
                                            >
                                                <td className="px-4 py-3 align-top">
                                                    <div className="font-checkout-mono font-bold text-slate-900">{tx.id}</div>
                                                    <div className="text-[11px] text-slate-500 font-checkout-mono tabular-nums mt-0.5">
                                                        {Number.isNaN(txDate.getTime())
                                                            ? '—'
                                                            : `${txDate.toLocaleDateString()} · ${txDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                                                    </div>
                                                    {tx.etims?.cuin && (
                                                        <div className="text-[10px] text-slate-400 font-checkout-mono mt-0.5">
                                                            CUIN {tx.etims.cuin}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 align-top">
                                                    <div className="font-semibold text-slate-900">
                                                        {tx.customerName || tx.payerName || 'Walk-in Customer'}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                                        Served by {tx.cashier || 'Cashier'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 align-top max-w-[200px]">
                                                    <div className="font-semibold text-slate-800 font-checkout-mono tabular-nums">
                                                        {itemCount} {itemCount === 1 ? 'item' : 'items'}
                                                    </div>
                                                    {itemsPreview && (
                                                        <div className="text-[11px] text-slate-500 truncate mt-0.5" title={itemsPreview}>
                                                            {itemsPreview}{txItems.length > 2 ? ` +${txItems.length - 2} more` : ''}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 align-top">
                                                    {renderMethodSummary(tx)}
                                                </td>
                                                <td className="px-4 py-3 align-top text-right font-checkout-mono tabular-nums">
                                                    <div className="text-slate-700">{fmt(netAmt)}</div>
                                                    <div className="text-[11px] text-slate-500 mt-0.5">VAT {fmt(vatAmt)}</div>
                                                    {discAmt > 0 && (
                                                        <div className="text-[11px] text-rose-700 mt-0.5">Disc -{fmt(discAmt)}</div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 align-top text-right font-checkout-mono tabular-nums">
                                                    <div className={`text-sm font-bold ${isRefunded ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                                                        {fmt(tx.total)}
                                                    </div>
                                                    {isPartial && Number(tx.refundedAmount || 0) > 0 && (
                                                        <div className="text-[11px] font-semibold text-rose-700 mt-0.5">
                                                            -{fmt(tx.refundedAmount)} returned
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 align-top whitespace-nowrap">
                                                    <span className={`font-semibold ${statusInfo.cls}`}>
                                                        {statusInfo.text}
                                                    </span>
                                                </td>
                                                <td
                                                    className="px-4 py-3 align-top text-right whitespace-nowrap"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <div className="inline-flex items-center gap-3">
                                                        <button
                                                            type="button"
                                                            onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                                                            className="text-slate-600 hover:text-slate-900 font-semibold whitespace-nowrap"
                                                        >
                                                            {isExpanded ? 'Hide' : 'Details'}
                                                        </button>
                                                        {onView && (
                                                            <button
                                                                type="button"
                                                                onClick={() => onView(tx)}
                                                                className="text-emerald-700 hover:underline font-semibold whitespace-nowrap"
                                                            >
                                                                Receipt
                                                            </button>
                                                        )}
                                                        {!isRefunded && onRefund && (
                                                            <button
                                                                type="button"
                                                                onClick={() => onRefund(tx)}
                                                                className="text-slate-600 hover:text-rose-700 font-semibold whitespace-nowrap"
                                                                title="Partial or full refund with Supervisor PIN"
                                                            >
                                                                Refund
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>

                                            {isExpanded && (
                                                <tr className="bg-slate-50/90">
                                                    <td colSpan="8" className="px-6 py-4 border-t border-slate-200">
                                                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                                            <div className="lg:col-span-2">
                                                                <div className="text-xs font-bold text-slate-800 mb-2">
                                                                    Purchased Line Items
                                                                </div>
                                                                <table className="w-full text-xs border border-slate-200 bg-white rounded-lg overflow-hidden">
                                                                    <thead className="bg-slate-100 text-slate-600">
                                                                        <tr>
                                                                            <th className="px-3 py-2 text-left">Item</th>
                                                                            <th className="px-3 py-2 text-right">Qty</th>
                                                                            <th className="px-3 py-2 text-right">Unit Price</th>
                                                                            <th className="px-3 py-2 text-right">Tax</th>
                                                                            <th className="px-3 py-2 text-right">Line Total</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody className="divide-y divide-slate-100 font-checkout-mono tabular-nums">
                                                                        {txItems.map((item, idx) => {
                                                                            const qty = Number(item.quantity || 1);
                                                                            const price = Number(item.price || item.effectivePrice || 0);
                                                                            return (
                                                                                <tr key={item.id || idx}>
                                                                                    <td className="px-3 py-2 font-checkout text-slate-900 font-medium">
                                                                                        {item.name}
                                                                                        {item.returnedQty > 0 && (
                                                                                            <span className="ml-2 text-rose-700 font-semibold">
                                                                                                ({item.returnedQty} returned)
                                                                                            </span>
                                                                                        )}
                                                                                    </td>
                                                                                    <td className="px-3 py-2 text-right text-slate-700">
                                                                                        {qty}{item.unitMode === 'pack' ? ' pk' : ''}
                                                                                    </td>
                                                                                    <td className="px-3 py-2 text-right text-slate-700">{fmt(price)}</td>
                                                                                    <td className="px-3 py-2 text-right text-slate-500">Code {item.taxClass || 'A'}</td>
                                                                                    <td className="px-3 py-2 text-right font-semibold text-slate-900">
                                                                                        {fmt(price * qty)}
                                                                                    </td>
                                                                                </tr>
                                                                            );
                                                                        })}
                                                                    </tbody>
                                                                </table>
                                                            </div>

                                                            <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs">
                                                                <div className="font-bold text-slate-800 border-b border-slate-100 pb-1.5">
                                                                    Settlement &amp; Tax Breakdown
                                                                </div>
                                                                <div className="flex justify-between text-slate-600 font-checkout-mono tabular-nums">
                                                                    <span>Net Taxable</span>
                                                                    <span>{fmt(netAmt)}</span>
                                                                </div>
                                                                <div className="flex justify-between text-slate-600 font-checkout-mono tabular-nums">
                                                                    <span>VAT Tax</span>
                                                                    <span>{fmt(vatAmt)}</span>
                                                                </div>
                                                                {discAmt > 0 && (
                                                                    <div className="flex justify-between text-rose-700 font-checkout-mono tabular-nums">
                                                                        <span>Discount Applied</span>
                                                                        <span>-{fmt(discAmt)}</span>
                                                                    </div>
                                                                )}
                                                                {Number(tx.pointsValue || 0) > 0 && (
                                                                    <div className="flex justify-between text-emerald-700 font-checkout-mono tabular-nums">
                                                                        <span>Loyalty Redeemed</span>
                                                                        <span>-{fmt(tx.pointsValue)}</span>
                                                                    </div>
                                                                )}
                                                                <div className="flex justify-between font-bold text-slate-900 border-t border-slate-100 pt-1.5 font-checkout-mono tabular-nums">
                                                                    <span>Final Total</span>
                                                                    <span>{fmt(tx.total)}</span>
                                                                </div>
                                                                <div className="border-t border-slate-100 pt-2 space-y-1 text-[11px] text-slate-600">
                                                                    <div className="flex justify-between">
                                                                        <span>Method</span>
                                                                        <span className="font-semibold text-slate-900">{tx.paymentMethod || tx.method || 'Cash'}</span>
                                                                    </div>
                                                                    {Number(tx.amountPaid || 0) > 0 && (
                                                                        <div className="flex justify-between font-checkout-mono tabular-nums">
                                                                            <span>Amount Paid</span>
                                                                            <span>{fmt(tx.amountPaid)}</span>
                                                                        </div>
                                                                    )}
                                                                    {Number(tx.change || 0) > 0 && (
                                                                        <div className="flex justify-between font-checkout-mono tabular-nums">
                                                                            <span>Change Given</span>
                                                                            <span>{fmt(tx.change)}</span>
                                                                        </div>
                                                                    )}
                                                                    {tx.mpesaReceipt && (
                                                                        <div className="flex justify-between font-checkout-mono">
                                                                            <span>M-Pesa Receipt</span>
                                                                            <span className="font-semibold text-emerald-700">{tx.mpesaReceipt}</span>
                                                                        </div>
                                                                    )}
                                                                    <div className="flex justify-between">
                                                                        <span>Branch</span>
                                                                        <span>{tx.branchName || activeBranchName || 'Main Store'}</span>
                                                                    </div>
                                                                    <div className="flex justify-between font-checkout-mono">
                                                                        <span>Fiscal Serial</span>
                                                                        <span>{tx.fiscalSerial || 'KRA-PENDING'}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )
            ) : filteredVoidLogs.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center py-14 px-6 text-center">
                    <div className="icon-shield-check text-3xl text-slate-300 mb-3"></div>
                    <p className="font-semibold text-slate-800 text-sm">
                        {voidLogs.length === 0 ? 'No voids or refunds logged' : 'No audit logs match the selected filters'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                        Partial refunds, cart voids, and discarded parked orders appear here.
                    </p>
                </div>
            ) : (
                <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-3 whitespace-nowrap">Date &amp; Time</th>
                                <th className="px-4 py-3 whitespace-nowrap">Type</th>
                                <th className="px-4 py-3 whitespace-nowrap">Reference</th>
                                <th className="px-4 py-3 whitespace-nowrap">Items / Reason</th>
                                <th className="px-4 py-3 text-right whitespace-nowrap">Amount</th>
                                <th className="px-4 py-3 whitespace-nowrap">Cashier</th>
                                <th className="px-4 py-3 whitespace-nowrap">Authorized By</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredVoidLogs.map((log) => (
                                <tr key={log.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-3 font-checkout-mono tabular-nums text-slate-600 whitespace-nowrap">
                                        {new Date(log.timestamp).toLocaleString()}
                                    </td>
                                    <td className="px-4 py-3 font-semibold text-rose-700 whitespace-nowrap">{log.type}</td>
                                    <td className="px-4 py-3 font-checkout-mono text-slate-800 whitespace-nowrap">{log.refId}</td>
                                    <td className="px-4 py-3 text-slate-700">
                                        <div className="font-semibold text-slate-900">{log.reason}</div>
                                        {log.itemsSummary && <div className="text-slate-500 mt-0.5">{log.itemsSummary}</div>}
                                    </td>
                                    <td className="px-4 py-3 text-right font-checkout-mono tabular-nums font-bold text-rose-700 whitespace-nowrap">
                                        {fmt(log.amount || 0)}
                                    </td>
                                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{log.cashier}</td>
                                    <td className="px-4 py-3 font-semibold text-emerald-700 whitespace-nowrap">
                                        {log.approvedBy || 'Self / Cashier'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
