function ParkedCartsModal({
    parkedCarts = [],
    hasActiveCart = false,
    onResume,
    onDiscard,
    onClose,
    formatPrice
}) {
    const fmt = (val) => (formatPrice ? formatPrice(val) : formatCurrency(val));

    return (
        <div
            className="fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center backdrop-blur-sm p-4"
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div className="bg-white rounded-2xl w-full max-w-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
                <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
                            <div className="icon-circle-pause text-lg"></div>
                        </div>
                        <div>
                            <h3 className="text-base font-extrabold tracking-tight">Held / Parked Orders</h3>
                            <p className="text-xs text-slate-400">
                                {parkedCarts.length} {parkedCarts.length === 1 ? 'basket' : 'baskets'} waiting at register
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors"
                        aria-label="Close parked carts"
                    >
                        <div className="icon-x text-base"></div>
                    </button>
                </div>

                {hasActiveCart && parkedCarts.length > 0 && (
                    <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 font-medium flex items-center gap-2 shrink-0">
                        <div className="icon-info text-sm text-amber-700 shrink-0"></div>
                        <span>Resuming a parked order will automatically hold your current active cart so no items are lost.</span>
                    </div>
                )}

                <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-3 bg-slate-50">
                    {parkedCarts.length === 0 ? (
                        <div className="py-12 text-center text-slate-400">
                            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-300">
                                <div className="icon-shopping-basket text-2xl"></div>
                            </div>
                            <p className="text-sm font-bold text-slate-700">No Parked Orders</p>
                            <p className="text-xs text-slate-500 mt-1">
                                Use the Hold button in the Current Order bar to suspend a customer basket while ringing up another buyer.
                            </p>
                        </div>
                    ) : (
                        parkedCarts.map((order) => {
                            const orderItems = Array.isArray(order.items) ? order.items : [];
                            const itemCount = orderItems.reduce((s, i) => s + Number(i?.quantity || 1), 0);
                            return (
                                <div
                                    key={order.id}
                                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-emerald-300 transition-colors"
                                >
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-checkout-mono text-xs font-bold text-slate-900">{order.id}</span>
                                            <span className="text-slate-300" aria-hidden="true">·</span>
                                            <span className="text-sm font-bold text-slate-900 truncate">
                                                {order.customer?.name || 'Walk-in Customer'}
                                            </span>
                                            {order.note && (
                                                <span className="text-xs text-emerald-700 font-medium">({order.note})</span>
                                            )}
                                        </div>
                                        <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                                            <span>{itemCount} items</span>
                                            <span aria-hidden="true">·</span>
                                            <span>Parked at {new Date(order.parkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                            <span aria-hidden="true">·</span>
                                            <span>By {order.cashier || 'Cashier'}</span>
                                        </div>
                                        <div className="text-xs text-slate-600 truncate max-w-md">
                                            {orderItems.slice(0, 4).map(i => `${i?.quantity || 1}x ${i?.name || 'Item'}`).join(', ')}
                                            {orderItems.length > 4 ? ` +${orderItems.length - 4} more` : ''}
                                        </div>
                                    </div>

                                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                                        <div className="font-checkout-mono tabular-nums text-base font-extrabold text-slate-900">
                                            {fmt(order.total || 0)}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => onDiscard(order)}
                                                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-xs font-semibold transition-colors whitespace-nowrap"
                                            >
                                                Discard
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onResume(order)}
                                                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5"
                                            >
                                                <div className="icon-play text-xs"></div>
                                                <span>Resume Order</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex justify-end shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                    >
                        Back to Register
                    </button>
                </div>
            </div>
        </div>
    );
}
