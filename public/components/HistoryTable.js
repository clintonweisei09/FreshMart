function HistoryTable({ history = [], voidLogs = [], onView, onRefund }) {
    const [tab, setTab] = React.useState('sales'); // 'sales' | 'voids'

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex bg-white border border-slate-200 p-1 rounded-xl">
                    <button
                        type="button"
                        onClick={() => setTab('sales')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                            tab === 'sales' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        Sales Receipts ({history.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('voids')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                            tab === 'voids' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        Void &amp; Refund Audit Log ({voidLogs.length})
                    </button>
                </div>
            </div>

            {tab === 'sales' ? (
                history.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 flex flex-col items-center justify-center h-64 text-slate-400">
                        <div className="icon-history text-4xl mb-2"></div>
                        <p className="font-semibold text-slate-600">No transactions yet</p>
                    </div>
                ) : (
                    <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
                            <h3 className="font-bold text-slate-800">Recent Transactions</h3>
                            <div className="text-xs text-slate-500">Showing {history.length} sales</div>
                        </div>
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-500 font-semibold text-xs border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3">Trans ID</th>
                                    <th className="px-4 py-3">Time</th>
                                    <th className="px-4 py-3">Items</th>
                                    <th className="px-4 py-3">Total</th>
                                    <th className="px-4 py-3">Method</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {history.map(tx => {
                                    const isRefunded = tx.status === 'refunded';
                                    const isPartial = tx.status === 'partial_refund';
                                    return (
                                        <tr key={tx.id} className={`hover:bg-slate-50 transition-colors ${isRefunded ? 'bg-rose-50/50' : ''}`}>
                                            <td className="px-4 py-3 font-checkout-mono text-slate-700 text-xs font-semibold">{tx.id}</td>
                                            <td className="px-4 py-3 text-slate-500 font-checkout-mono text-xs">{new Date(tx.date).toLocaleTimeString()}</td>
                                            <td className="px-4 py-3 text-slate-900 text-xs font-medium">
                                                {(Array.isArray(tx.items) ? tx.items : []).reduce((s, i) => s + Number(i?.quantity || 1), 0)} items
                                            </td>
                                            <td className={`px-4 py-3 font-checkout-mono tabular-nums font-bold ${isRefunded ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                                                <div>{formatCurrency(tx.total)}</div>
                                                {isPartial && tx.refundedAmount > 0 && (
                                                    <div className="text-[11px] font-semibold text-rose-600">
                                                        -{formatCurrency(tx.refundedAmount)} returned
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                                                {tx.paymentMethod || tx.method || 'Cash'}
                                                {tx.splitBreakdown && (
                                                    <div className="text-[10px] text-slate-500 font-checkout-mono">
                                                        {[
                                                            tx.splitBreakdown.cash > 0 ? `Cash ${formatCurrency(tx.splitBreakdown.cash)}` : null,
                                                            tx.splitBreakdown.mpesa > 0 ? `M-Pesa ${formatCurrency(tx.splitBreakdown.mpesa)}` : null,
                                                            tx.splitBreakdown.card > 0 ? `Card ${formatCurrency(tx.splitBreakdown.card)}` : null,
                                                            tx.splitBreakdown.bank > 0 ? `Bank ${formatCurrency(tx.splitBreakdown.bank)}` : null
                                                        ].filter(Boolean).join(' · ')}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs font-bold">
                                                {isRefunded ? (
                                                    <span className="text-rose-600">Refunded</span>
                                                ) : isPartial ? (
                                                    <span className="text-amber-700">Partial Return</span>
                                                ) : (
                                                    <span className="text-emerald-700">Paid</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="flex justify-end gap-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => onView(tx)}
                                                        className="text-emerald-700 hover:underline text-xs font-semibold cursor-pointer"
                                                    >
                                                        View
                                                    </button>
                                                    {!isRefunded && onRefund && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onRefund(tx)}
                                                            className="text-slate-600 hover:text-rose-600 text-xs font-semibold cursor-pointer"
                                                            title="Partial / Full Refund with Supervisor PIN"
                                                        >
                                                            Refund / Return
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )
            ) : (
                voidLogs.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 flex flex-col items-center justify-center h-64 text-slate-400">
                        <div className="icon-shield-check text-4xl mb-2 opacity-60"></div>
                        <p className="font-semibold text-slate-600">No Voids or Refunds Logged</p>
                        <p className="text-xs text-slate-500 mt-1">All partial refunds, cart voids, and discarded parked orders appear here.</p>
                    </div>
                ) : (
                    <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
                            <h3 className="font-bold text-slate-800">Void &amp; Refund Audit Trail</h3>
                            <div className="text-xs text-slate-500">{voidLogs.length} audit events</div>
                        </div>
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-500 font-semibold text-xs border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3">Time</th>
                                    <th className="px-4 py-3">Type</th>
                                    <th className="px-4 py-3">Reference</th>
                                    <th className="px-4 py-3">Items / Reason</th>
                                    <th className="px-4 py-3">Amount</th>
                                    <th className="px-4 py-3">Cashier</th>
                                    <th className="px-4 py-3">Authorized By</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-xs">
                                {voidLogs.map(log => (
                                    <tr key={log.id} className="hover:bg-slate-50">
                                        <td className="px-4 py-3 font-checkout-mono text-slate-500 whitespace-nowrap">
                                            {new Date(log.timestamp).toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3 font-bold text-rose-700 whitespace-nowrap">{log.type}</td>
                                        <td className="px-4 py-3 font-checkout-mono text-slate-800">{log.refId}</td>
                                        <td className="px-4 py-3 text-slate-700">
                                            <div className="font-semibold">{log.reason}</div>
                                            {log.itemsSummary && <div className="text-slate-500">{log.itemsSummary}</div>}
                                        </td>
                                        <td className="px-4 py-3 font-checkout-mono tabular-nums font-bold text-rose-700">
                                            {formatCurrency(log.amount || 0)}
                                        </td>
                                        <td className="px-4 py-3 text-slate-700">{log.cashier}</td>
                                        <td className="px-4 py-3 font-semibold text-emerald-700">{log.approvedBy || 'Self / Cashier'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )
            )}
        </div>
    );
}