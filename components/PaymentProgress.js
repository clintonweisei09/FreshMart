function PaymentProgress({
    stage = 'pending',
    elapsedSeconds = 0,
    maxSeconds = 75,
    phoneNumber = '',
    amount = 0,
    merchantName = 'FreshMart Supermarket',
    accountReference = '1878889',
    statusMessage = ''
}) {
    const isSending = stage === 'sending';
    const clampedElapsed = Math.max(0, Math.min(maxSeconds, Number(elapsedSeconds) || 0));
    const remainingSeconds = Math.max(0, maxSeconds - clampedElapsed);
    const percent = isSending
        ? 18
        : Math.max(8, Math.min(100, Math.round((clampedElapsed / maxSeconds) * 100)));

    const radius = 26;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (percent / 100) * circumference;

    const steps = [
        {
            id: 1,
            label: 'Gateway Dispatch',
            state: isSending ? 'active' : 'done'
        },
        {
            id: 2,
            label: 'Handset PIN Entry',
            state: isSending ? 'upcoming' : 'active'
        },
        {
            id: 3,
            label: 'Payment Confirmed',
            state: 'upcoming'
        }
    ];

    return (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-4">
            {/* Top row: Circular Progress Ring + Headline + Countdown */}
            <div className="flex items-center gap-4">
                <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                    <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                        <circle
                            cx="32"
                            cy="32"
                            r={radius}
                            fill="none"
                            stroke="#D1FAE5"
                            strokeWidth="4.5"
                        />
                        <circle
                            cx="32"
                            cy="32"
                            r={radius}
                            fill="none"
                            stroke="#059669"
                            strokeWidth="4.5"
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            strokeDashoffset={strokeDashoffset}
                            style={{ transition: 'stroke-dashoffset 0.5s cubic-bezier(0.16, 1, 0.3, 1)' }}
                        />
                    </svg>

                    <div
                        className="absolute inset-0 rounded-full border-2 border-transparent border-t-teal-500 animate-spin"
                        style={{ animationDuration: isSending ? '0.85s' : '1.7s' }}
                        aria-hidden="true"
                    ></div>

                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                        {isSending ? (
                            <div className="icon-send text-base text-emerald-700"></div>
                        ) : (
                            <span className="text-xs font-extrabold font-checkout-mono text-slate-900">
                                {remainingSeconds}s
                            </span>
                        )}
                    </div>
                </div>

                {/* Headline & Progress Bar */}
                <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h4 className="text-sm font-extrabold text-slate-900 truncate">
                            {isSending ? 'Connecting to Safaricom Daraja' : 'Waiting for Customer M-Pesa PIN'}
                        </h4>
                        <span className="text-xs font-bold font-checkout-mono text-emerald-700 whitespace-nowrap">
                            {isSending ? 'Sending...' : `${clampedElapsed}s / ${maxSeconds}s`}
                        </span>
                    </div>

                    <div
                        role="progressbar"
                        aria-label={isSending ? 'Sending STK Push request' : 'Waiting for customer M-Pesa PIN'}
                        aria-valuemin={0}
                        aria-valuemax={maxSeconds}
                        aria-valuenow={isSending ? 0 : clampedElapsed}
                        className="w-full h-2.5 bg-emerald-100 rounded-full overflow-hidden"
                    >
                        <div
                            className={`h-full bg-emerald-500 rounded-full ${isSending ? 'animate-pulse' : ''}`}
                            style={{
                                width: `${percent}%`,
                                transition: 'width 0.5s cubic-bezier(0.16, 1, 0.3, 1)'
                            }}
                        ></div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <span className="truncate font-medium">
                            {statusMessage || (isSending ? 'Authorizing STK request...' : 'Keep window open until PIN entry completes...')}
                        </span>
                        <span className="font-checkout-mono font-bold text-emerald-800 shrink-0">
                            KES {Math.max(1, Math.round(Number(amount) || 0)).toLocaleString()}
                        </span>
                    </div>
                </div>
            </div>

            {/* 3-Step Progression Bar */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-emerald-200/70">
                {steps.map((step) => {
                    const isDone = step.state === 'done';
                    const isActive = step.state === 'active';
                    return (
                        <div key={step.id} className="flex items-center gap-2 min-w-0">
                            <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-checkout-mono shrink-0 transition-colors ${
                                    isDone
                                        ? 'bg-emerald-600 text-white'
                                        : isActive
                                        ? 'bg-slate-900 text-white'
                                        : 'bg-white border border-slate-300 text-slate-400'
                                }`}
                            >
                                {isDone ? <div className="icon-check text-xs"></div> : step.id}
                            </div>
                            <span
                                className={`text-xs truncate ${
                                    isDone
                                        ? 'font-semibold text-emerald-700'
                                        : isActive
                                        ? 'font-bold text-slate-900'
                                        : 'text-slate-400'
                                }`}
                            >
                                {step.label}
                            </span>
                        </div>
                    );
                })}
            </div>

            {/* Lock & Target Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200/60 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-slate-800">{merchantName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-checkout-mono">Account {accountReference}</span>
                    {phoneNumber && (
                        <>
                            <span aria-hidden="true">·</span>
                            <span className="font-checkout-mono">{phoneNumber}</span>
                        </>
                    )}
                </div>
                <span className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                    <span className="icon-lock text-xs"></span>
                    <span>Screen stays open until confirmed</span>
                </span>
            </div>
        </div>
    );
}
