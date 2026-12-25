function SuccessPopup({ message, subtext, details, durationMs = 25000, onViewReceipt, onClose }) {
    const isReceiptToast = Boolean(details);
    const totalSeconds = Math.max(1, Math.ceil((Number(durationMs) || 25000) / 1000));
    const [remainingSec, setRemainingSec] = React.useState(totalSeconds);
    const [paused, setPaused] = React.useState(false);
    const remainingMsRef = React.useRef(Number(durationMs) || 25000);
    const lastTickRef = React.useRef(Date.now());
    const onCloseRef = React.useRef(onClose);

    React.useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    React.useEffect(() => {
        const initialMs = isReceiptToast ? (Number(durationMs) || 25000) : (Number(durationMs) || 3500);
        remainingMsRef.current = initialMs;
        lastTickRef.current = Date.now();
        setRemainingSec(Math.max(1, Math.ceil(initialMs / 1000)));
        setPaused(false);
    }, [message, subtext, details?.receiptId, durationMs, isReceiptToast]);

    React.useEffect(() => {
        if (!isReceiptToast) return;
        const interval = setInterval(() => {
            const now = Date.now();
            if (paused) {
                lastTickRef.current = now;
                return;
            }
            const delta = Math.max(0, now - lastTickRef.current);
            lastTickRef.current = now;
            remainingMsRef.current = Math.max(0, remainingMsRef.current - delta);
            const nextSec = Math.ceil(remainingMsRef.current / 1000);
            setRemainingSec(nextSec);
            if (remainingMsRef.current <= 0) {
                clearInterval(interval);
                if (typeof onCloseRef.current === 'function') {
                    onCloseRef.current();
                }
            }
        }, 200);
        return () => clearInterval(interval);
    }, [isReceiptToast, paused, message, details?.receiptId]);

    if (isReceiptToast) {
        const effectiveDuration = Number(durationMs) || 25000;
        const progressPct = Math.max(0, Math.min(100, (remainingMsRef.current / effectiveDuration) * 100));
        return (
            <div
                className="font-checkout fixed bottom-4 right-4 left-4 sm:left-auto z-[115] sm:w-[420px] toast-slide-up"
                onMouseEnter={() => { lastTickRef.current = Date.now(); setPaused(true); }}
                onMouseLeave={() => { lastTickRef.current = Date.now(); setPaused(false); }}
                role="status"
                aria-live="polite"
            >
                <div className="rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.45)] overflow-hidden border border-emerald-300/80 bg-white">
                    {/* Header */}
                    <div className="bg-emerald-600 px-4 py-3 text-white flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white text-emerald-700 flex items-center justify-center shrink-0 shadow-sm">
                            <div className="icon-circle-check text-xl"></div>
                        </div>
                        <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-sm leading-tight truncate">{message || 'Payment Successful'}</h3>
                            {subtext && <p className="text-emerald-50 text-[11px] mt-0.5 truncate">{subtext}</p>}
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close receipt confirmation"
                            title="Close receipt confirmation"
                            className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/30 text-white transition-colors shrink-0 cursor-pointer"
                        >
                            <div className="icon-x text-base"></div>
                        </button>
                    </div>

                    {/* Receipt Summary Body */}
                    <div className="px-4 py-3 bg-white space-y-2.5 text-xs">
                        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                            <div className="min-w-0">
                                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Customer / Payer</div>
                                <div className="font-bold text-slate-900 truncate">{details.payerName || 'Walk-in Customer'}</div>
                            </div>
                            <div className="min-w-0 text-right">
                                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Amount Paid</div>
                                <div className="font-extrabold font-checkout-mono tabular-nums text-emerald-700 text-sm">{details.amountFormatted}</div>
                            </div>
                            <div className="min-w-0">
                                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Receipt / Method</div>
                                <div className="font-semibold font-checkout-mono text-slate-800 truncate">
                                    {details.receiptId ? `${details.receiptId} · ` : ''}{details.paymentMethod || details.phoneNumber || 'Paid'}
                                </div>
                            </div>
                            <div className="min-w-0 text-right">
                                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Time</div>
                                <div className="font-semibold font-checkout-mono text-slate-700 truncate">{details.timeFormatted}</div>
                            </div>
                        </div>

                        {details.phoneNumber && (
                            <div className="flex items-center justify-between text-[11px] bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                                <span className="text-slate-500">Mobile / Contact</span>
                                <span className="font-checkout-mono font-semibold text-slate-800">{details.phoneNumber}</span>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                            <span className="text-[11px] font-checkout-mono text-slate-500 tabular-nums">
                                {paused ? `Paused · ${remainingSec}s left` : `Auto-closes in ${remainingSec}s`}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {details.whatsappHref && (
                                    <a
                                        href={details.whatsappHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors whitespace-nowrap"
                                        title="Send receipt via WhatsApp"
                                    >
                                        WA
                                    </a>
                                )}
                                {details.smsHref && (
                                    <a
                                        href={details.smsHref}
                                        className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold transition-colors whitespace-nowrap"
                                        title="Send receipt via SMS"
                                    >
                                        SMS
                                    </a>
                                )}
                                {typeof onViewReceipt === 'function' && (
                                    <button
                                        type="button"
                                        onClick={onViewReceipt}
                                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                    >
                                        <div className="icon-receipt text-xs text-emerald-300"></div>
                                        <span>View Receipt</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Smooth Countdown Progress Bar */}
                    <div className="h-1.5 w-full bg-slate-100 overflow-hidden">
                        <div
                            className="h-full bg-emerald-500 transition-[width] duration-200 ease-linear"
                            style={{ width: `${progressPct}%` }}
                        ></div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="font-checkout fixed top-20 left-1/2 -translate-x-1/2 z-[115] dash-modal-in">
            <div className="bg-emerald-600 text-white rounded-2xl shadow-2xl px-5 py-3 flex items-center gap-3 min-w-[290px] max-w-md border border-emerald-400/50">
                <div className="w-9 h-9 rounded-xl bg-white text-emerald-600 flex items-center justify-center shrink-0 shadow">
                    <div className="icon-check text-lg"></div>
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-sm leading-tight truncate">{message}</h3>
                    {subtext && <p className="text-emerald-50 text-xs mt-0.5 truncate">{subtext}</p>}
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Dismiss notification"
                    className="ml-auto w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/20 transition-colors shrink-0 cursor-pointer"
                >
                    <div className="icon-x text-sm"></div>
                </button>
            </div>
        </div>
    );
}