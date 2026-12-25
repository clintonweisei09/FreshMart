function ShiftModal({
    activeShift,
    shiftHistory = [],
    currentUser,
    cashDrawerTotal,
    onCloseShift,
    onStartNewShift,
    onClose,
    formatPrice
}) {
    const fmt = (val) => (formatPrice ? formatPrice(val) : formatCurrency(val));
    const [viewTab, setViewTab] = React.useState('active'); // 'active' | 'summary' | 'history'
    const [blindCounts, setBlindCounts] = React.useState({
        1000: '',
        500: '',
        200: '',
        100: '',
        50: '',
        40: '',
        20: '',
        10: '',
        5: '',
        1: ''
    });
    const [directCountOverride, setDirectCountOverride] = React.useState('');
    const [handoverTo, setHandoverTo] = React.useState('');
    const [shiftNotes, setShiftNotes] = React.useState('');
    const [closedReport, setClosedReport] = React.useState(null);
    const [notice, setNotice] = React.useState('');

    const denomList = [1000, 500, 200, 100, 50, 40, 20, 10, 5, 1];
    const countedFromDenoms = denomList.reduce(
        (sum, d) => sum + d * (Math.max(0, parseInt(blindCounts[d], 10) || 0)),
        0
    );
    const hasEnteredDenoms = denomList.some((d) => blindCounts[d] !== '');
    const countedCash = directCountOverride !== ''
        ? Math.max(0, parseFloat(directCountOverride) || 0)
        : countedFromDenoms;

    const handleSubmitBlindClose = (e) => {
        e.preventDefault();
        if (!hasEnteredDenoms && directCountOverride === '') {
            setNotice('Enter physical note/coin counts or total counted cash before closing shift.');
            return;
        }
        const report = onCloseShift({
            countedCash,
            blindCounts: { ...blindCounts },
            handoverTo: handoverTo.trim(),
            notes: shiftNotes.trim()
        });
        if (report) {
            setClosedReport(report);
            setViewTab('summary');
            setNotice('');
        }
    };

    const renderVarianceBadge = (variance) => {
        const v = Number(variance || 0);
        if (Math.abs(v) < 0.01) {
            return <span className="font-bold text-emerald-700">Balanced (KES 0.00)</span>;
        }
        if (v > 0) {
            return <span className="font-bold text-amber-700">Over +{fmt(v)}</span>;
        }
        return <span className="font-bold text-rose-700">Short -{fmt(Math.abs(v))}</span>;
    };

    return (
        <div
            className="fixed inset-0 bg-slate-950/75 z-50 flex items-center justify-center backdrop-blur-sm p-4 overflow-y-auto"
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div className="bg-white rounded-2xl w-full max-w-4xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
                            <div className="icon-clipboard-check text-lg"></div>
                        </div>
                        <div>
                            <h3 className="text-base font-extrabold tracking-tight">Shift Management &amp; Z-Report</h3>
                            <p className="text-xs text-slate-300">
                                Cashier: {currentUser?.name || 'Admin'} · Shift {activeShift?.id || 'Closed'}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="inline-flex bg-white/10 p-1 rounded-lg border border-white/15">
                            <button
                                type="button"
                                onClick={() => setViewTab(closedReport ? 'summary' : 'active')}
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                                    viewTab !== 'history' ? 'bg-emerald-500 text-slate-950' : 'text-slate-200 hover:text-white'
                                }`}
                            >
                                {closedReport ? 'Closing Z-Report' : 'Blind Count & Close'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewTab('history')}
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                                    viewTab === 'history' ? 'bg-emerald-500 text-slate-950' : 'text-slate-200 hover:text-white'
                                }`}
                            >
                                Past Z-Reports ({shiftHistory.length})
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors"
                        >
                            <div className="icon-x text-base"></div>
                        </button>
                    </div>
                </div>

                {/* BODY */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 bg-slate-50">
                    {viewTab === 'active' && (
                        <form onSubmit={handleSubmitBlindClose} className="space-y-5">
                            {/* Shift Metadata (Expected Drawer Cash is intentionally hidden for Blind Count integrity) */}
                            <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-4">
                                <div>
                                    <div className="text-[11px] text-slate-500">Shift Opened</div>
                                    <div className="text-sm font-bold font-checkout-mono text-slate-900 mt-0.5">
                                        {activeShift?.openedAt ? new Date(activeShift.openedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-slate-500">Opening Float</div>
                                    <div className="text-sm font-bold font-checkout-mono text-slate-900 mt-0.5">
                                        {fmt(activeShift?.openingFloat || 0)}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-slate-500">Shift Orders</div>
                                    <div className="text-sm font-bold font-checkout-mono text-slate-900 mt-0.5">
                                        {activeShift?.salesCount || 0} sales
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-slate-500">Digital (M-Pesa / Card / Bank)</div>
                                    <div className="text-sm font-bold font-checkout-mono text-emerald-700 mt-0.5">
                                        {fmt((activeShift?.mpesaSalesTotal || 0) + (activeShift?.cardSalesTotal || 0) + (activeShift?.bankSalesTotal || 0))}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-slate-500">Credit / B2B Sales</div>
                                    <div className="text-sm font-bold font-checkout-mono text-sky-700 mt-0.5">
                                        {fmt(activeShift?.creditSalesTotal || 0)}
                                    </div>
                                </div>
                            </div>

                            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 flex items-center gap-2.5">
                                <div className="icon-eye-off text-base text-amber-700 shrink-0"></div>
                                <span>
                                    <strong>Blind Cash Count Active:</strong> Expected cash total stays hidden until you submit your physical note and coin count to prevent forced balancing.
                                </span>
                            </div>

                            {/* Denomination Blind Count Grid */}
                            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-xs font-bold text-slate-800">Count Physical Cash Inside Drawer</h4>
                                    <button
                                        type="button"
                                        onClick={() => setDirectCountOverride(String(Math.round(cashDrawerTotal || 0)))}
                                        className="text-xs font-semibold text-slate-600 hover:text-emerald-700"
                                    >
                                        Quick-Fill Exact Drawer ({fmt(cashDrawerTotal || 0)})
                                    </button>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                    {denomList.map((d) => (
                                        <div key={d} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                                            <div className="flex items-center justify-between text-xs mb-1">
                                                <span className="font-bold font-checkout-mono text-slate-800">
                                                    {d >= 50 ? `KES ${d} Note` : `KES ${d} Coin`}
                                                </span>
                                            </div>
                                            <input
                                                type="number"
                                                min="0"
                                                placeholder="Qty"
                                                value={blindCounts[d]}
                                                onChange={(e) => {
                                                    setDirectCountOverride('');
                                                    setNotice('');
                                                    setBlindCounts((prev) => ({ ...prev, [d]: e.target.value }));
                                                }}
                                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-checkout-mono text-sm font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                                            Or Direct Counted Total (KES)
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            placeholder={String(countedFromDenoms)}
                                            value={directCountOverride}
                                            onChange={(e) => {
                                                setNotice('');
                                                setDirectCountOverride(e.target.value);
                                            }}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-checkout-mono text-sm font-bold text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                                            Handover To (Next Cashier)
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Brian Ochieng"
                                            value={handoverTo}
                                            onChange={(e) => setHandoverTo(e.target.value)}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                                            Shift Handover Notes
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Optional remarks..."
                                            value={shiftNotes}
                                            onChange={(e) => setShiftNotes(e.target.value)}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            {notice && (
                                <div className="text-xs font-semibold text-rose-600 flex items-center gap-1.5">
                                    <span className="icon-circle-alert"></span>
                                    <span>{notice}</span>
                                </div>
                            )}

                            <div className="flex items-center justify-between gap-3 pt-2">
                                <div className="text-sm">
                                    <span className="text-slate-500">Counted Total: </span>
                                    <span className="font-checkout-mono tabular-nums font-extrabold text-slate-900 text-lg">
                                        {fmt(countedCash)}
                                    </span>
                                </div>
                                <button
                                    type="submit"
                                    className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap"
                                >
                                    <div className="icon-lock text-sm text-emerald-400"></div>
                                    <span>Submit Blind Count &amp; Generate Z-Report</span>
                                </button>
                            </div>
                        </form>
                    )}

                    {viewTab === 'summary' && closedReport && (
                        <div className="space-y-5">
                            <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                                <div>
                                    <div className="text-xs text-emerald-300 font-semibold">Shift Closed · {closedReport.id}</div>
                                    <h4 className="text-xl font-extrabold mt-0.5">Z-Report Reconciliation Complete</h4>
                                    <p className="text-xs text-slate-300 mt-0.5">
                                        Cashier: {closedReport.cashierName} · Closed {new Date(closedReport.closedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <div className="text-xs text-slate-300">Gross Shift Sales</div>
                                    <div className="text-2xl font-black font-checkout-mono tabular-nums text-emerald-400">
                                        {fmt(closedReport.grossSalesTotal)}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div className="bg-white border border-slate-200 rounded-xl p-4">
                                    <div className="text-xs text-slate-500">Expected Drawer Cash</div>
                                    <div className="text-xl font-extrabold font-checkout-mono tabular-nums text-slate-900 mt-1">
                                        {fmt(closedReport.expectedCash)}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-1">
                                        Float + Cash Sales + Pay-Ins - Drops - Refunds
                                    </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-4">
                                    <div className="text-xs text-slate-500">Blind Counted Cash</div>
                                    <div className="text-xl font-extrabold font-checkout-mono tabular-nums text-slate-900 mt-1">
                                        {fmt(closedReport.countedCash)}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-1">
                                        Verified physical till count
                                    </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-xl p-4">
                                    <div className="text-xs text-slate-500">Cash Variance</div>
                                    <div className="text-xl font-checkout-mono tabular-nums mt-1">
                                        {renderVarianceBadge(closedReport.variance)}
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-1">
                                        {closedReport.handoverTo ? `Handover to ${closedReport.handoverTo}` : 'Shift logged to Z-Report archive'}
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 items-center text-xs relative overflow-hidden">
                                <div>
                                    <span className="text-slate-500">Cash Sales</span>
                                    <div className="font-checkout-mono font-bold text-slate-900 text-sm mt-0.5">{fmt(closedReport.cashSalesTotal)}</div>
                                </div>
                                <div>
                                    <span className="text-slate-500">M-Pesa Sales</span>
                                    <div className="font-checkout-mono font-bold text-emerald-700 text-sm mt-0.5">{fmt(closedReport.mpesaSalesTotal)}</div>
                                </div>
                                <div>
                                    <span className="text-slate-500">Card Sales</span>
                                    <div className="font-checkout-mono font-bold text-indigo-700 text-sm mt-0.5">{fmt(closedReport.cardSalesTotal)}</div>
                                </div>
                                <div>
                                    <span className="text-slate-500">Bank Transfers</span>
                                    <div className="font-checkout-mono font-bold text-teal-700 text-sm mt-0.5">{fmt(closedReport.bankSalesTotal || 0)}</div>
                                </div>
                                <div>
                                    <span className="text-slate-500">Credit / B2B</span>
                                    <div className="font-checkout-mono font-bold text-sky-700 text-sm mt-0.5">{fmt(closedReport.creditSalesTotal || 0)}</div>
                                </div>
                                <div>
                                    <span className="text-slate-500">Refunds &amp; Drops</span>
                                    <div className="font-checkout-mono font-bold text-rose-700 text-sm mt-0.5">
                                        {fmt((closedReport.cashRefundsTotal || 0) + (closedReport.safeDropsTotal || 0))}
                                    </div>
                                </div>
                                {typeof OfficialStamp === 'function' && (
                                    <div className="col-span-2 sm:col-span-3 lg:col-span-1 flex justify-end">
                                        <OfficialStamp
                                            title="Z-REPORT"
                                            subtitle={Math.abs(Number(closedReport.variance || 0)) < 0.01 ? 'BALANCED' : 'AUDITED'}
                                            line1="FRESHMART TILL 1"
                                            line2=""
                                            phone="TEL: +254792505624"
                                            date={closedReport.closedAt}
                                            size="sm"
                                            tilt="-rotate-6"
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => typeof printShiftZReport === 'function' && printShiftZReport(closedReport)}
                                    className="px-5 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-2"
                                >
                                    <div className="icon-printer text-sm"></div>
                                    <span>Print 80mm Z-Report</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        onStartNewShift(closedReport.countedCash);
                                        setClosedReport(null);
                                        setViewTab('active');
                                    }}
                                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2"
                                >
                                    <div className="icon-play text-sm"></div>
                                    <span>Open Next Shift</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {viewTab === 'history' && (
                        <div className="space-y-3">
                            {shiftHistory.length === 0 ? (
                                <div className="py-12 text-center text-slate-400">
                                    <p className="text-sm font-bold text-slate-700">No Closed Shifts Yet</p>
                                    <p className="text-xs text-slate-500 mt-1">Completed Z-Reports will appear here after closing a shift.</p>
                                </div>
                            ) : (
                                shiftHistory.map((rep) => (
                                    <div key={rep.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                                        <div>
                                            <div className="flex items-center gap-2 text-xs">
                                                <span className="font-checkout-mono font-bold text-slate-900">{rep.id}</span>
                                                <span className="text-slate-300">·</span>
                                                <span className="font-semibold text-slate-800">{rep.cashierName}</span>
                                                <span className="text-slate-300">·</span>
                                                <span className="text-slate-500">{new Date(rep.closedAt).toLocaleString()}</span>
                                            </div>
                                            <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-3 font-checkout-mono tabular-nums">
                                                <span>Sales: {fmt(rep.grossSalesTotal)}</span>
                                                <span>Expected: {fmt(rep.expectedCash)}</span>
                                                <span>Counted: {fmt(rep.countedCash)}</span>
                                                {renderVarianceBadge(rep.variance)}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => typeof printShiftZReport === 'function' && printShiftZReport(rep)}
                                            className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                                        >
                                            <div className="icon-printer text-xs"></div>
                                            <span>Reprint Z-Report</span>
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
