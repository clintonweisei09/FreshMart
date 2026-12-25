function PartialRefundModal({
    transaction,
    currentUser,
    onConfirmRefund,
    onClose,
    formatPrice
}) {
    const fmt = (val) => (formatPrice ? formatPrice(val) : formatCurrency(val));
    const items = transaction?.items || [];

    const [returnQtys, setReturnQtys] = React.useState(() => {
        const initial = {};
        items.forEach((item) => {
            const remaining = Math.max(0, (item.quantity || 1) - (item.returnedQty || 0));
            initial[item.id] = remaining > 0 ? 1 : 0;
        });
        return initial;
    });
    const [refundMethod, setRefundMethod] = React.useState(() => {
        const pm = transaction?.paymentMethod || transaction?.method || 'Cash';
        return pm === 'Cash' ? 'Cash' : pm === 'Split' ? 'Cash' : 'M-Pesa Reversal';
    });
    const [reason, setReason] = React.useState('Damaged / Expired');
    const [exchangeToCart, setExchangeToCart] = React.useState(false);
    const [supervisorPin, setSupervisorPin] = React.useState('');
    const [pinError, setPinError] = React.useState('');

    if (!transaction) return null;

    const remainingTotalItems = items.reduce(
        (sum, item) => sum + Math.max(0, (item.quantity || 1) - (item.returnedQty || 0)),
        0
    );

    const selectedReturnCount = items.reduce((sum, item) => sum + (returnQtys[item.id] || 0), 0);

    // Proportional refund amount preserving receipt tax / discount ratio
    const origItemsGross = items.reduce((s, i) => s + (i.price * (i.quantity || 1)), 0) || 1;
    const taxMultiplier = (transaction.total || origItemsGross) / origItemsGross;
    const rawReturnSubtotal = items.reduce((sum, item) => {
        const qty = returnQtys[item.id] || 0;
        return sum + (item.price * qty);
    }, 0);
    const refundAmount = Math.min(
        Math.max(0, (transaction.total || 0) - (transaction.refundedAmount || 0)),
        Math.round(rawReturnSubtotal * taxMultiplier * 100) / 100
    );

    const handleQtyChange = (itemId, maxAvail, delta) => {
        setPinError('');
        setReturnQtys((prev) => {
            const cur = prev[itemId] || 0;
            const next = Math.max(0, Math.min(maxAvail, cur + delta));
            return { ...prev, [itemId]: next };
        });
    };

    const handleSelectAllRemaining = () => {
        const all = {};
        items.forEach((item) => {
            all[item.id] = Math.max(0, (item.quantity || 1) - (item.returnedQty || 0));
        });
        setReturnQtys(all);
    };

    const [authorizedSupervisor, setAuthorizedSupervisor] = React.useState(null);
    const [verifyingPin, setVerifyingPin] = React.useState(false);

    const handleAuthorizeSubmit = async (e) => {
        e.preventDefault();
        if (selectedReturnCount <= 0) {
            setPinError('Select at least 1 item quantity to refund or exchange.');
            return;
        }
        const pin = supervisorPin.trim();
        if (pin.length < 4) {
            setPinError('Enter Admin or Manager 4-digit PIN.');
            return;
        }
        setVerifyingPin(true);
        setPinError('');
        try {
            let supervisor = null;
            if (typeof apiRequest === 'function') {
                const res = await apiRequest('/api/auth/verify-supervisor', {
                    method: 'POST',
                    body: { pin }
                });
                if (!res.ok || !res.data?.success || !res.data?.supervisor) {
                    setPinError(res.data?.error || 'Invalid Supervisor PIN. Enter an Admin or Manager PIN.');
                    setVerifyingPin(false);
                    return;
                }
                supervisor = res.data.supervisor;
            } else if (currentUser && (currentUser.role === 'admin' || currentUser.role === 'manager')) {
                supervisor = currentUser;
            } else {
                setPinError('Server supervisor verification unavailable.');
                setVerifyingPin(false);
                return;
            }

            setAuthorizedSupervisor(supervisor);
            const returnedItems = items
                .map((item) => ({
                    id: item.id,
                    name: item.name,
                    price: item.price,
                    qty: returnQtys[item.id] || 0
                }))
                .filter((r) => r.qty > 0);

            onConfirmRefund({
                transactionId: transaction.id,
                returnedItems,
                refundAmount,
                refundMethod: exchangeToCart ? 'Store Exchange' : refundMethod,
                reason,
                exchangeToCart,
                supervisorPin: pin,
                approvedBy: `${supervisor.name} (${String(supervisor.role || 'SUPERVISOR').toUpperCase()})`,
                cashier: currentUser?.name || 'Cashier'
            });
        } finally {
            setVerifyingPin(false);
        }
    };

    return (
        <div
            className="fixed inset-0 bg-slate-950/75 z-50 flex items-center justify-center backdrop-blur-sm p-4 overflow-y-auto"
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <form
                onSubmit={handleAuthorizeSubmit}
                className="bg-white rounded-2xl w-full max-w-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
                {/* Header */}
                <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/30 text-rose-300 flex items-center justify-center">
                            <div className="icon-rotate-ccw text-lg"></div>
                        </div>
                        <div>
                            <h3 className="text-base font-extrabold tracking-tight">Partial Refund &amp; Exchange</h3>
                            <p className="text-xs text-slate-300">
                                Receipt {transaction.id} · {transaction.customerName || 'Walk-in Customer'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors"
                    >
                        <div className="icon-x text-base"></div>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5 bg-slate-50">
                    {/* Line Items Selector */}
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                            <span className="text-xs font-bold text-slate-800">Select Items &amp; Quantities to Return</span>
                            <button
                                type="button"
                                onClick={handleSelectAllRemaining}
                                disabled={remainingTotalItems === 0}
                                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 disabled:opacity-40 whitespace-nowrap"
                            >
                                Select Full Receipt ({remainingTotalItems})
                            </button>
                        </div>
                        <div className="divide-y divide-slate-100">
                            {items.map((item) => {
                                const alreadyReturned = item.returnedQty || 0;
                                const remaining = Math.max(0, (item.quantity || 1) - alreadyReturned);
                                const selected = returnQtys[item.id] || 0;
                                return (
                                    <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="text-sm font-bold text-slate-900 truncate">{item.name}</div>
                                            <div className="text-xs text-slate-500 font-checkout-mono tabular-nums">
                                                {fmt(item.price)} each · Bought {item.quantity}
                                                {alreadyReturned > 0 && ` · Returned ${alreadyReturned}`}
                                            </div>
                                        </div>

                                        {remaining === 0 ? (
                                            <span className="text-xs font-semibold text-slate-400">Fully Returned</span>
                                        ) : (
                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => handleQtyChange(item.id, remaining, -1)}
                                                    disabled={selected <= 0}
                                                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-35 font-bold text-slate-800 flex items-center justify-center"
                                                >
                                                    -
                                                </button>
                                                <span className="w-10 text-center font-checkout-mono tabular-nums text-sm font-bold text-slate-900">
                                                    {selected}/{remaining}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleQtyChange(item.id, remaining, 1)}
                                                    disabled={selected >= remaining}
                                                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-emerald-100 hover:text-emerald-800 disabled:opacity-35 font-bold text-slate-800 flex items-center justify-center"
                                                >
                                                    +
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Refund Channel, Reason & Exchange Option */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                            <label className="block text-xs font-bold text-slate-700">Refund Channel</label>
                            <select
                                value={refundMethod}
                                onChange={(e) => setRefundMethod(e.target.value)}
                                disabled={exchangeToCart}
                                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm font-medium text-slate-900 disabled:opacity-50"
                            >
                                <option value="Cash">Cash (Deduct from Till)</option>
                                <option value="M-Pesa Reversal">M-Pesa Reversal</option>
                                <option value="Card Reversal">Card Reversal</option>
                            </select>
                            <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={exchangeToCart}
                                    onChange={(e) => setExchangeToCart(e.target.checked)}
                                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                                />
                                <span className="font-medium">Return to Register for Immediate Exchange</span>
                            </label>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                            <label className="block text-xs font-bold text-slate-700">Audit Reason</label>
                            <select
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm font-medium text-slate-900"
                            >
                                <option value="Damaged / Expired">Damaged / Expired</option>
                                <option value="Wrong Item Scanned">Wrong Item Scanned</option>
                                <option value="Customer Changed Mind">Customer Changed Mind</option>
                                <option value="Price Discrepancy">Price Discrepancy</option>
                                <option value="Item Exchange">Item Exchange</option>
                            </select>
                            <div className="pt-1 flex items-center justify-between text-xs">
                                <span className="text-slate-500">Refund Total:</span>
                                <span className="font-checkout-mono tabular-nums text-base font-extrabold text-rose-700">
                                    {fmt(refundAmount)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Supervisor PIN Authorization */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                    <div className="icon-shield-check text-sm text-emerald-700"></div>
                                    <span>Supervisor PIN Approval Required</span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Enter Admin or Manager 4-digit PIN to authorize stock restoration &amp; void log entry
                                </p>
                            </div>
                            {authorizedSupervisor && (
                                <span className="text-xs font-bold text-emerald-700">
                                    Authorized: {authorizedSupervisor.name}
                                </span>
                            )}
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                            <div className="flex-1 space-y-2">
                                <input
                                    type="password"
                                    maxLength={32}
                                    value={supervisorPin}
                                    onChange={(e) => {
                                        setPinError('');
                                        setSupervisorPin(e.target.value.slice(0, 32));
                                    }}
                                    placeholder="Enter Supervisor PIN or password"
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-checkout-mono text-lg font-bold tracking-[0.2em] text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                    autoFocus
                                />

                                {pinError && (
                                    <p className="text-xs font-semibold text-rose-600 flex items-center gap-1.5">
                                        <span className="icon-circle-alert"></span>
                                        <span>{pinError}</span>
                                    </p>
                                )}
                            </div>
                            {typeof OfficialStamp === 'function' && (
                                <div className="flex justify-center shrink-0">
                                    <OfficialStamp
                                        title="REFUND AUDIT"
                                        subtitle={authorizedSupervisor ? 'PIN APPROVED' : 'CREDIT NOTE'}
                                        line1="MOI AVENUE, NAIROBI"
                                        line2=""
                                        phone="TEL: +254792505624"
                                        size="sm"
                                        tilt="-rotate-6"
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={selectedReturnCount <= 0 || verifyingPin}
                        className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap"
                    >
                        <div className="icon-shield-check text-sm"></div>
                        <span>{verifyingPin ? 'Verifying Supervisor PIN...' : `Authorize & Refund ${fmt(refundAmount)}`}</span>
                    </button>
                </div>
            </form>
        </div>
    );
}
