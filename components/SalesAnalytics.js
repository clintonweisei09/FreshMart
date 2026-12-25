function SalesAnalytics({ history = [], activeBranchName = '', formatPrice }) {
    const canvasRef = React.useRef(null);
    const chartRef = React.useRef(null);
    const [rangeDays, setRangeDays] = React.useState('14'); // '7' | '14' | '30' | 'all'
    const [chartType, setChartType] = React.useState('line'); // 'line' | 'bar'
    const [chartUnavailable, setChartUnavailable] = React.useState(false);

    const fmt = (val) => {
        const num = Number(val || 0);
        if (typeof formatPrice === 'function') return formatPrice(num);
        if (typeof formatCurrency === 'function') return formatCurrency(num);
        return 'KES ' + num.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const toDateKey = (input) => {
        const d = new Date(input);
        if (Number.isNaN(d.getTime())) return '';
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };

    const formatShortLabel = (dateKey) => {
        const parts = String(dateKey).split('-');
        if (parts.length !== 3) return dateKey;
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString('en-KE', { month: 'short', day: 'numeric' });
    };

    const dailySeries = React.useMemo(() => {
        const byDay = {};
        (history || []).forEach((tx) => {
            const key = toDateKey(tx?.date);
            if (!key) return;
            if (!byDay[key]) {
                byDay[key] = {
                    dateKey: key,
                    label: formatShortLabel(key),
                    orders: 0,
                    grossRevenue: 0,
                    refunds: 0,
                    discounts: 0,
                    netRevenue: 0,
                    cash: 0,
                    mpesa: 0,
                    card: 0,
                    bank: 0
                };
            }
            const bucket = byDay[key];
            const total = Number(tx.total || 0);
            const refunded = tx.status === 'refunded' ? total : Number(tx.refundedAmount || 0);
            const net = Math.max(0, total - refunded);

            bucket.orders += 1;
            bucket.grossRevenue += total;
            bucket.refunds += refunded;
            bucket.discounts += Number(tx.discount || 0);
            bucket.netRevenue += net;

            if (tx.status !== 'refunded') {
                const ratio = total > 0 ? net / total : 0;
                if (tx.splitBreakdown) {
                    bucket.cash += Number(tx.splitBreakdown.cash || 0) * ratio;
                    bucket.mpesa += Number(tx.splitBreakdown.mpesa || 0) * ratio;
                    bucket.card += Number(tx.splitBreakdown.card || 0) * ratio;
                    bucket.bank += Number(tx.splitBreakdown.bank || 0) * ratio;
                } else {
                    const m = String(tx.paymentMethod || tx.method || 'Cash').toLowerCase();
                    if (m.includes('m-pesa') || m.includes('mpesa')) bucket.mpesa += net;
                    else if (m.includes('card')) bucket.card += net;
                    else if (m.includes('bank')) bucket.bank += net;
                    else bucket.cash += net;
                }
            }
        });

        let keys = [];
        if (rangeDays === 'all') {
            keys = Object.keys(byDay).sort();
        } else {
            const count = Number(rangeDays) || 14;
            const today = new Date();
            for (let i = count - 1; i >= 0; i--) {
                const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
                keys.push(toDateKey(d));
            }
        }

        const rows = keys.map((key) => byDay[key] || {
            dateKey: key,
            label: formatShortLabel(key),
            orders: 0,
            grossRevenue: 0,
            refunds: 0,
            discounts: 0,
            netRevenue: 0,
            cash: 0,
            mpesa: 0,
            card: 0,
            bank: 0
        });

        return rows.map((row, idx) => {
            const start = Math.max(0, idx - 2);
            const slice = rows.slice(start, idx + 1);
            const movingAvg = slice.reduce((s, r) => s + r.netRevenue, 0) / slice.length;
            return {
                ...row,
                movingAvg: Math.round(movingAvg * 100) / 100
            };
        });
    }, [history, rangeDays]);

    const summary = React.useMemo(() => {
        let totalNet = 0;
        let totalOrders = 0;
        let totalRefunds = 0;
        let totalDiscounts = 0;
        let peakDay = null;
        let activeDays = 0;

        dailySeries.forEach((d) => {
            totalNet += d.netRevenue;
            totalOrders += d.orders;
            totalRefunds += d.refunds;
            totalDiscounts += d.discounts;
            if (d.orders > 0) activeDays += 1;
            if (!peakDay || d.netRevenue > peakDay.netRevenue) {
                peakDay = d;
            }
        });

        const avgDaily = dailySeries.length > 0 ? totalNet / dailySeries.length : 0;
        return {
            totalNet,
            totalOrders,
            totalRefunds,
            totalDiscounts,
            avgDaily,
            activeDays,
            peakDay
        };
    }, [dailySeries]);

    React.useEffect(() => {
        const ChartCtor = typeof window !== 'undefined' ? (window.ChartJS || window.Chart) : null;
        if (!ChartCtor) {
            setChartUnavailable(true);
            return;
        }
        setChartUnavailable(false);

        if (!canvasRef.current || dailySeries.length === 0) {
            if (chartRef.current) {
                chartRef.current.destroy();
                chartRef.current = null;
            }
            return;
        }

        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;

        if (chartRef.current) {
            chartRef.current.destroy();
            chartRef.current = null;
        }

        const labels = dailySeries.map((d) => d.label);
        const revenueData = dailySeries.map((d) => Math.round(d.netRevenue * 100) / 100);
        const movingAvgData = dailySeries.map((d) => d.movingAvg);
        const refundData = dailySeries.map((d) => Math.round(d.refunds * 100) / 100);
        const hasRefunds = refundData.some((v) => v > 0);


        const datasets = [
            {
                type: chartType,
                label: 'Daily Net Revenue (KES)',
                data: revenueData,
                borderColor: '#059669',
                backgroundColor: chartType === 'line' ? 'rgba(5, 150, 105, 0.14)' : 'rgba(5, 150, 105, 0.88)',
                borderWidth: 2.5,
                fill: chartType === 'line',
                tension: 0.3,
                borderRadius: chartType === 'bar' ? 6 : 0,
                pointRadius: chartType === 'line' ? 3.5 : 0,
                pointHoverRadius: 6,
                pointBackgroundColor: '#059669'
            },
            {
                type: 'line',
                label: '3-Day Trend Avg (KES)',
                data: movingAvgData,
                borderColor: '#f97316',
                backgroundColor: 'rgba(249, 115, 22, 0.12)',
                borderWidth: 2,
                borderDash: [5, 4],
                fill: false,
                tension: 0.35,
                pointRadius: 2,
                pointHoverRadius: 5,
                pointBackgroundColor: '#f97316'
            }
        ];

        if (hasRefunds) {
            datasets.push({
                type: 'bar',
                label: 'Refunds / Returns (KES)',
                data: refundData,
                backgroundColor: 'rgba(220, 38, 38, 0.78)',
                borderColor: '#dc2626',
                borderWidth: 1,
                borderRadius: 4,
                barPercentage: 0.4
            });
        }

        chartRef.current = new ChartCtor(ctx, {
            type: chartType,
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        align: 'end',
                        labels: {
                            boxWidth: 12,
                            usePointStyle: true,
                            font: { size: 11, weight: '600' },
                            color: '#475569'
                        }
                    },
                    tooltip: {
                        backgroundColor: '#0f172a',
                        padding: 12,
                        cornerRadius: 8,
                        titleFont: { size: 12, weight: '700' },
                        bodyFont: { size: 12 },
                        callbacks: {
                            label: (context) => `${context.dataset.label}: ${fmt(context.parsed.y)}`
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(15, 23, 42, 0.06)' },
                        border: { display: false },
                        ticks: {
                            color: '#64748b',
                            font: { size: 11 },
                            callback: (value) => `KES ${Number(value).toLocaleString()}`
                        }
                    },
                    x: {
                        grid: { display: false },
                        border: { display: false },
                        ticks: {
                            color: '#64748b',
                            font: { size: 11 },
                            maxRotation: 0,
                            autoSkip: true
                        }
                    }
                }
            }
        });

        return () => {
            if (chartRef.current) {
                chartRef.current.destroy();
                chartRef.current = null;
            }
        };
    }, [dailySeries, chartType]);

    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
            {/* Header & Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <span className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                            <span className="icon-trending-up text-base"></span>
                        </span>
                        <span>Daily Revenue Trends</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                        {activeBranchName ? `${activeBranchName} · ` : ''}Net daily revenue, 3-day moving trend, and refund impact
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex bg-slate-100 p-1 rounded-lg">
                        {[
                            { id: '7', label: '7D' },
                            { id: '14', label: '14D' },
                            { id: '30', label: '30D' },
                            { id: 'all', label: 'All Days' }
                        ].map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setRangeDays(opt.id)}
                                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                    rangeDays === opt.id
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    <div className="inline-flex bg-slate-100 p-1 rounded-lg">
                        <button
                            type="button"
                            onClick={() => setChartType('line')}
                            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                chartType === 'line'
                                    ? 'bg-slate-900 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            Line
                        </button>
                        <button
                            type="button"
                            onClick={() => setChartType('bar')}
                            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                chartType === 'bar'
                                    ? 'bg-slate-900 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            Bars
                        </button>
                    </div>
                </div>
            </div>

            {/* Period KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 bg-slate-50/50">
                <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500">Period Net Revenue</div>
                    <div className="text-base font-bold text-emerald-700 font-checkout-mono tabular-nums mt-0.5">
                        {fmt(summary.totalNet)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 font-checkout-mono tabular-nums">
                        {summary.totalOrders} sales across {summary.activeDays} active days
                    </div>
                </div>
                <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500">Daily Average</div>
                    <div className="text-base font-bold text-slate-900 font-checkout-mono tabular-nums mt-0.5">
                        {fmt(summary.avgDaily)}
                    </div>
                    <div className="text-[11px] text-orange-600 font-medium mt-0.5">
                        {summary.peakDay && summary.peakDay.netRevenue > 0
                            ? `Peak: ${summary.peakDay.label} (${fmt(summary.peakDay.netRevenue)})`
                            : 'Waiting for sales'}
                    </div>
                </div>
                <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500">Discounts Granted</div>
                    <div className="text-base font-bold text-orange-600 font-checkout-mono tabular-nums mt-0.5">
                        {fmt(summary.totalDiscounts)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Promotional &amp; till markdowns</div>
                </div>
                <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500">Refunds &amp; Returns</div>
                    <div className={`text-base font-bold font-checkout-mono tabular-nums mt-0.5 ${summary.totalRefunds > 0 ? 'text-red-600' : 'text-slate-700'}`}>
                        {fmt(summary.totalRefunds)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                        {summary.totalRefunds > 0 ? 'Deducted from gross revenue' : 'Zero returns in window'}
                    </div>
                </div>
            </div>

            {/* Chart.js Canvas */}
            <div className="relative w-full h-[290px]">
                {dailySeries.length === 0 ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                        <div className="icon-chart-line text-4xl mb-2 opacity-40"></div>
                        <p className="text-sm font-semibold text-slate-600">No transaction data available for daily trend chart</p>
                        <p className="text-xs text-slate-500 mt-1">Complete sales on the Register tab to track daily revenue trends.</p>
                    </div>
                ) : chartUnavailable ? (
                    <div className="overflow-x-auto h-full border border-slate-200 rounded-xl p-3">
                        <p className="text-xs text-orange-600 font-semibold mb-2">
                            Chart engine offline — showing tabular daily revenue trends
                        </p>
                        <div className="space-y-2">
                            {dailySeries.slice(-10).map((d) => (
                                <div key={d.dateKey} className="flex items-center justify-between text-xs font-checkout-mono tabular-nums border-b border-slate-100 pb-1">
                                    <span className="text-slate-700">{d.label}</span>
                                    <span className="font-bold text-slate-900">{fmt(d.netRevenue)}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <canvas ref={canvasRef} aria-label="Daily revenue trend chart"></canvas>
                )}
            </div>
        </div>
    );
}
