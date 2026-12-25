function DrawerModal({
    denominations,
    totalCash,
    transactionCount,
    cashierName,
    onUpdateDenominations,
    onResetFloat,
    onCashMovement,
    onClose
}) {
    const [drawerPhase, setDrawerPhase] = React.useState('opening'); // 'opening' | 'open' | 'closing'
    const [latchKickCount, setLatchKickCount] = React.useState(0);
    const [pulsedDenom, setPulsedDenom] = React.useState(null); // { value, delta, key }
    const [actionMode, setActionMode] = React.useState(null); // null | 'payin' | 'safedrop'
    const [actionAmount, setActionAmount] = React.useState('');
    const [actionNote, setActionNote] = React.useState('');
    const [drawerNotice, setDrawerNotice] = React.useState(null);
    const [activityLog, setActivityLog] = React.useState([]);

    const [brokenImages, setBrokenImages] = React.useState({});
    const closeTimerRef = React.useRef(null);
    const pulseTimerRef = React.useRef(null);

    const noteSpecs = [
        {
            value: 1000,
            label: 'KES 1,000',
            short: '1000',
            image: './assets/aistudio/image_6728ec35.png',
            gradient: 'bg-amber-200',
            border: 'border-amber-600/60',
            accent: 'bg-amber-800 text-amber-50',
            ink: 'text-amber-950',
            stripe: 'bg-amber-600/40',
            motif: 'Shilingi Elfu Moja'
        },
        {
            value: 500,
            label: 'KES 500',
            short: '500',
            image: './assets/aistudio/image_a812c7fb.png',
            gradient: 'bg-emerald-200',
            border: 'border-emerald-700/60',
            accent: 'bg-emerald-800 text-emerald-50',
            ink: 'text-emerald-950',
            stripe: 'bg-emerald-600/40',
            motif: 'Shilingi Mia Tano'
        },
        {
            value: 200,
            label: 'KES 200',
            short: '200',
            image: './assets/aistudio/image_a6b4d535.png',
            gradient: 'bg-sky-200',
            border: 'border-sky-700/60',
            accent: 'bg-sky-800 text-sky-50',
            ink: 'text-sky-950',
            stripe: 'bg-sky-600/40',
            motif: 'Shilingi Mia Mbili'
        },
        {
            value: 100,
            label: 'KES 100',
            short: '100',
            image: './assets/aistudio/image_be96fb68.png',
            gradient: 'bg-violet-200',
            border: 'border-violet-700/60',
            accent: 'bg-violet-800 text-violet-50',
            ink: 'text-violet-950',
            stripe: 'bg-violet-600/40',
            motif: 'Shilingi Mia Moja'
        },
        {
            value: 50,
            label: 'KES 50',
            short: '50',
            image: './assets/aistudio/image_3357973e.png',
            gradient: 'bg-rose-200',
            border: 'border-rose-700/60',
            accent: 'bg-rose-800 text-rose-50',
            ink: 'text-rose-950',
            stripe: 'bg-rose-600/40',
            motif: 'Shilingi Hamsini'
        }
    ];

    const coinSpecs = [
        {
            value: 40,
            label: 'KES 40',
            outer: 'bg-amber-400',
            inner: 'bg-slate-200',
            text: 'text-slate-900',
            size: 'w-14 h-14'
        },
        {
            value: 20,
            label: 'KES 20',
            image: './assets/aistudio/image_c78d493a.png',
            outer: 'bg-amber-500',
            inner: 'bg-slate-200',
            text: 'text-slate-900',
            size: 'w-14 h-14'
        },
        {
            value: 10,
            label: 'KES 10',
            image: './assets/aistudio/image_7015b601.png',
            outer: 'bg-slate-300',
            inner: 'bg-amber-300',
            text: 'text-amber-950',
            size: 'w-[52px] h-[52px]'
        },
        {
            value: 5,
            label: 'KES 5',
            image: './assets/aistudio/image_b3f02e63.png',
            outer: 'bg-slate-300',
            inner: 'bg-amber-300',
            text: 'text-amber-950',
            size: 'w-12 h-12'
        },
        {
            value: 1,
            label: 'KES 1',
            outer: 'bg-slate-300',
            inner: 'bg-slate-200',
            text: 'text-slate-800',
            size: 'w-11 h-11'
        }
    ];

    const handleCloseDrawer = React.useCallback(() => {
        if (drawerPhase === 'closing') return;
        setDrawerPhase('closing');
        if (typeof playCashDrawerSound === 'function') {
            playCashDrawerSound('close');
        }
        closeTimerRef.current = setTimeout(() => {
            onClose();
        }, 390);
    }, [drawerPhase, onClose]);

    React.useEffect(() => {
        if (typeof playCashDrawerSound === 'function') {
            playCashDrawerSound('open');
        }
        const openTimer = setTimeout(() => {
            setDrawerPhase((prev) => (prev === 'opening' ? 'open' : prev));
        }, 560);
        return () => {
            clearTimeout(openTimer);
            if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
            if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
        };
    }, []);

    React.useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') handleCloseDrawer();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleCloseDrawer]);

    const showFeedback = (text, tone = 'emerald') => {
        setDrawerNotice({ text, tone });
        setTimeout(() => setDrawerNotice(null), 2600);
    };

    const safeDenoms = denominations || {};
    const notesSubtotal = noteSpecs.reduce((s, n) => s + n.value * Math.max(0, parseInt(safeDenoms[n.value], 10) || 0), 0);
    const coinsSubtotal = coinSpecs.reduce((s, c) => s + c.value * Math.max(0, parseInt(safeDenoms[c.value], 10) || 0), 0);
    const totalNotesCount = noteSpecs.reduce((s, n) => s + Math.max(0, parseInt(safeDenoms[n.value], 10) || 0), 0);
    const totalCoinsCount = coinSpecs.reduce((s, c) => s + Math.max(0, parseInt(safeDenoms[c.value], 10) || 0), 0);

    const handleAdjustDenom = (denomValue, delta) => {
        if (!onUpdateDenominations || drawerPhase === 'closing') return;
        const current = Math.max(0, parseInt(safeDenoms[denomValue], 10) || 0);
        const nextCount = Math.max(0, current + delta);
        if (nextCount === current) return;
        onUpdateDenominations({
            ...safeDenoms,
            [denomValue]: nextCount
        });
        if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
        setPulsedDenom({ value: denomValue, delta, key: Date.now() });
        pulseTimerRef.current = setTimeout(() => setPulsedDenom(null), 650);
    };

    const handleQuickCashSubmit = (e) => {
        e.preventDefault();
        const amt = Math.round(parseFloat(actionAmount) || 0);
        if (amt <= 0) {
            showFeedback('Enter a valid amount greater than KES 0.', 'amber');
            return;
        }
        if (actionMode === 'safedrop' && amt > totalCash) {
            showFeedback('Safe drop amount cannot exceed cash inside drawer.', 'amber');
            return;
        }
        const delta = actionMode === 'payin' ? amt : -amt;
        if (typeof applyCashDeltaToDenominations === 'function' && onUpdateDenominations) {
            const nextDenoms = applyCashDeltaToDenominations(safeDenoms, delta);
            onUpdateDenominations(nextDenoms);
            setActivityLog(prev => [{
                id: Date.now(),
                type: actionMode === 'payin' ? 'Pay In' : 'Safe Drop',
                amount: amt,
                note: actionNote.trim() || (actionMode === 'payin' ? 'Added float cash' : 'Manager safe drop'),
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }, ...prev].slice(0, 4));
            showFeedback(
                `${actionMode === 'payin' ? 'Added' : 'Dropped'} ${formatCurrency(amt)} ${actionMode === 'payin' ? 'into till' : 'from till'}.`,
                'emerald'
            );
            if (onCashMovement) {
                onCashMovement({
                    type: actionMode,
                    amount: amt,
                    note: actionNote.trim()
                });
            }
        }
        setActionMode(null);
        setActionAmount('');
        setActionNote('');
    };

    const handlePopLatch = () => {
        if (drawerPhase === 'closing') return;
        if (typeof playCashDrawerSound === 'function') playCashDrawerSound('open');
        setLatchKickCount((c) => c + 1);
        showFeedback('Solenoid triggered — drawer latch popped forward.', 'emerald');
    };

    const handlePrintReport = () => {
        if (typeof printCashDrawerXReport === 'function') {
            const ok = printCashDrawerXReport({
                denominations: safeDenoms,
                totalCash,
                transactionCount,
                cashierName,
                openingFloat: 82250
            });
            if (ok) {
                showFeedback('Cash Drawer X-Report sent to printer.', 'emerald');
            }
        }
    };

    const isClosing = drawerPhase === 'closing';
    const isLatchReleased = drawerPhase !== 'closing';

    return (
        <div
            className={`fixed inset-0 bg-slate-950/78 z-50 flex items-start sm:items-center justify-center backdrop-blur-sm p-3 sm:p-5 overflow-y-auto ${
                isClosing ? 'animate-drawer-backdrop-out' : 'animate-drawer-backdrop-in'
            }`}
            onClick={(e) => { if (e.target === e.currentTarget) handleCloseDrawer(); }}
        >
            <div className="w-full max-w-5xl my-auto">
                {/* Brushed Steel Under-Counter Register Housing Chassis (Stationary Mouth) */}
                <div className="relative z-20 mx-1 sm:mx-2 rounded-t-2xl bg-slate-800 border border-b-0 border-slate-600/80 px-4 sm:px-5 py-2.5 shadow-lg flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        {/* Mechanical Lock Cylinder & Key */}
                        <div
                            className="w-7 h-7 rounded-full bg-slate-600 border border-slate-300/60 shadow-inner flex items-center justify-center"
                            title={isLatchReleased ? 'Key Lock: Released' : 'Key Lock: Engaging'}
                        >
                            <div
                                className={`w-3.5 h-1 rounded-full bg-slate-950 transition-transform duration-300 ${
                                    isLatchReleased ? 'rotate-90' : 'rotate-0'
                                }`}
                            ></div>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-300">
                            <span>RJ11 Till Housing</span>
                            <span aria-hidden="true" className="text-slate-500">·</span>
                            <span className={isClosing ? 'text-amber-300' : 'text-emerald-400'}>
                                {isClosing ? 'Sliding Shut...' : drawerPhase === 'opening' ? 'Popping Open...' : 'Tray Extended'}
                            </span>
                        </div>
                    </div>

                    {/* Sliding Solenoid Latch Bolt Visual */}
                    <div className="flex items-center gap-2">
                        <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400">
                            <span>Solenoid Pin</span>
                            <div className="w-10 h-2.5 rounded-full bg-slate-950 border border-slate-700 p-0.5 flex items-center">
                                <div
                                    className={`h-1.5 w-4 rounded-full transition-transform duration-300 ${
                                        isLatchReleased ? 'translate-x-4 bg-emerald-400' : 'translate-x-0 bg-amber-400'
                                    }`}
                                ></div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Recessed Steel Drawer Slot Lip */}
                <div className="relative z-10 h-2.5 mx-0.5 bg-slate-950 border-x border-slate-700/80 shadow-inner"></div>

                {/* Clipped Slide Stage so the Tray Physically Slides Out From Inside the Housing */}
                <div className="overflow-hidden px-0.5 pb-3 -mt-0.5">
                    <div
                        key={latchKickCount > 0 ? `kick-${latchKickCount}` : 'tray-base'}
                        className={`relative w-full rounded-b-2xl rounded-t-sm bg-slate-900 border-x border-b border-slate-700/80 shadow-2xl overflow-hidden ${
                            isClosing
                                ? 'animate-drawer-close'
                                : latchKickCount > 0
                                    ? 'animate-drawer-kick'
                                    : 'animate-drawer-open'
                        }`}
                    >
                        {/* Left & Right Telescopic Ball-Bearing Steel Drawer Rails */}
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-slate-600/30 z-30"
                        ></div>
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 right-0 w-1.5 bg-slate-600/30 z-30"
                        ></div>

                        {/* Brushed Steel Drawer Housing Header */}
                        <div className="bg-slate-900 px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3.5">
                                <button
                                    type="button"
                                    onClick={handleCloseDrawer}
                                    className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-emerald-600 border border-slate-700 text-slate-200 hover:text-white flex items-center justify-center transition-colors shrink-0"
                                    title="Back to Register"
                                    aria-label="Back to Register"
                                >
                                    <div className="icon-arrow-left text-base"></div>
                                </button>
                                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                                    <div className="icon-vault text-xl"></div>
                                </div>
                                <div>
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                        <h3 className="text-lg font-extrabold text-white tracking-tight">Kenyan Cash Drawer Open</h3>
                                        <span className="text-xs font-semibold text-emerald-400">Latch Released · Till 1</span>
                                    </div>
                                    <p className="text-xs text-slate-400 mt-0.5">
                                        Cashier: {cashierName || 'Admin'} · {totalNotesCount} Banknotes · {totalCoinsCount} Coins
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-5">
                                <div className="text-right">
                                    <div className="text-[11px] font-semibold text-slate-400">Total Cash Inside Drawer</div>
                                    <div className="text-2xl sm:text-3xl font-black font-checkout-mono tabular-nums text-emerald-400 tracking-tight">
                                        {formatCurrency(totalCash)}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleCloseDrawer}
                                    className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                                    aria-label="Close Cash Drawer"
                                >
                                    <div className="icon-x text-lg"></div>
                                </button>
                            </div>
                        </div>

                {/* Live Subtotals + Action Strip */}
                <div className="bg-slate-900/95 px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-5 text-xs">
                        <div>
                            <span className="text-slate-400">Notes Tray: </span>
                            <span className="font-checkout-mono tabular-nums font-bold text-slate-100">{formatCurrency(notesSubtotal)}</span>
                        </div>
                        <span className="text-slate-700">·</span>
                        <div>
                            <span className="text-slate-400">Coin Cups: </span>
                            <span className="font-checkout-mono tabular-nums font-bold text-amber-300">{formatCurrency(coinsSubtotal)}</span>
                        </div>
                        <span className="text-slate-700">·</span>
                        <div>
                            <span className="text-slate-400">Cash Sales: </span>
                            <span className="font-checkout-mono tabular-nums font-bold text-emerald-300">{transactionCount}</span>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handlePopLatch}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-95"
                        >
                            <div className="icon-key-round text-xs text-emerald-400"></div>
                            <span>Pop Latch</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActionMode(actionMode === 'payin' ? null : 'payin')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                                actionMode === 'payin'
                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-emerald-300'
                            }`}
                        >
                            <div className="icon-plus text-xs"></div>
                            <span>Pay In Float</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActionMode(actionMode === 'safedrop' ? null : 'safedrop')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                                actionMode === 'safedrop'
                                    ? 'bg-amber-600 text-white border-amber-500'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-300'
                            }`}
                        >
                            <div className="icon-arrow-down-to-line text-xs"></div>
                            <span>Safe Drop</span>
                        </button>
                    </div>
                </div>

                {/* Inline Pay-In / Safe Drop Bar */}
                {actionMode && (
                    <form
                        onSubmit={handleQuickCashSubmit}
                        className="bg-slate-800/90 border-b border-slate-700 px-5 py-3 flex flex-wrap items-center gap-3"
                    >
                        <span className="text-xs font-bold text-white">
                            {actionMode === 'payin' ? 'Add Cash to Drawer:' : 'Remove Cash for Safe Drop:'}
                        </span>
                        <input
                            type="number"
                            min="1"
                            step="1"
                            placeholder="Amount (KES)"
                            value={actionAmount}
                            onChange={(e) => setActionAmount(e.target.value)}
                            className="w-36 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-checkout-mono focus:outline-none focus:border-emerald-500"
                            autoFocus
                        />
                        <input
                            type="text"
                            placeholder={actionMode === 'payin' ? 'Note (e.g., Petty cash top-up)' : 'Note (e.g., Mid-shift bank drop)'}
                            value={actionNote}
                            onChange={(e) => setActionNote(e.target.value)}
                            className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-emerald-500"
                        />
                        <button
                            type="submit"
                            className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                        >
                            Confirm
                        </button>
                        <button
                            type="button"
                            onClick={() => setActionMode(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold transition-colors"
                        >
                            Cancel
                        </button>
                    </form>
                )}

                {drawerNotice && (
                    <div className={`px-5 py-2 text-xs font-semibold border-b ${
                        drawerNotice.tone === 'amber'
                            ? 'bg-amber-950/80 border-amber-800 text-amber-200'
                            : 'bg-emerald-950/80 border-emerald-800 text-emerald-200'
                    }`}>
                        {drawerNotice.text}
                    </div>
                )}

                {/* Molded Physical Till Tray Interior */}
                <div className="p-4 sm:p-5 bg-slate-950 space-y-5">
                    {/* Upper Section: 5 Banknote Slots with Stacked Bills & Spring Clips */}
                    <div>
                        <div className="flex items-center justify-between mb-2.5">
                            <h4 className="text-xs font-bold text-slate-300 tracking-wide">Banknote Compartments (Notes)</h4>
                            <span className="text-[11px] text-slate-400">Click stack to add bill or adjust with +/-</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {noteSpecs.map((note, slotIdx) => {
                                const count = Math.max(0, parseInt(safeDenoms[note.value], 10) || 0);
                                const subtotal = count * note.value;
                                const visibleLayers = count === 0 ? 0 : Math.min(6, Math.max(2, Math.ceil(count / 10)));
                                const isPulsing = pulsedDenom && pulsedDenom.value === note.value;

                                return (
                                    <div
                                        key={note.value}
                                        style={{ animationDelay: `${80 + slotIdx * 45}ms` }}
                                        className={`relative bg-slate-950/90 rounded-xl border border-slate-800 p-2.5 flex flex-col justify-between shadow-inner animate-drawer-slot ${
                                            isPulsing ? 'animate-bill-pop border-emerald-500/50' : ''
                                        }`}
                                    >
                                        {isPulsing && (
                                            <span
                                                key={pulsedDenom.key}
                                                className={`pointer-events-none absolute -top-2 right-3 z-30 px-1.5 py-0.5 rounded text-[10px] font-black font-checkout-mono shadow animate-denom-delta ${
                                                    pulsedDenom.delta > 0 ? 'bg-emerald-500 text-slate-950' : 'bg-red-500 text-white'
                                                }`}
                                            >
                                                {pulsedDenom.delta > 0 ? '+1' : '-1'}
                                            </span>
                                        )}
                                        {/* Deep Pocket holding stacked Kenyan Shilling banknotes */}
                                        <button
                                            type="button"
                                            onClick={() => handleAdjustDenom(note.value, 1)}
                                            className="relative h-36 w-full rounded-lg bg-slate-900/90 border border-slate-800/90 p-2 overflow-hidden group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                            title={`Add 1x ${note.label} note`}
                                        >
                                            {count === 0 ? (
                                                <div className="h-full flex flex-col items-center justify-center text-slate-600 text-xs">
                                                    <div className="icon-banknote text-xl mb-1 opacity-40"></div>
                                                    <span>Empty Slot ({note.label})</span>
                                                </div>
                                            ) : (
                                                <div className="relative w-full h-full">
                                                    {/* Stacked Kenyan Banknote Layers */}
                                                    {Array.from({ length: visibleLayers }).map((_, idx) => {
                                                        const isTop = idx === visibleLayers - 1;
                                                        const offsetY = idx * 4;
                                                        const usePhoto = Boolean(note.image && !brokenImages[`note-${note.value}`]);
                                                        return (
                                                            <div
                                                                key={idx}
                                                                style={{ top: `${offsetY}px` }}
                                                                className={`absolute inset-x-0.5 h-[100px] rounded-md overflow-hidden border ${note.border} shadow-md transition-transform duration-150 ${
                                                                    usePhoto ? 'bg-slate-950' : note.gradient
                                                                } ${isTop ? 'group-hover:-translate-y-1 group-active:translate-y-0.5' : 'opacity-90 brightness-75'}`}
                                                            >
                                                                {usePhoto ? (
                                                                    <div className="relative w-full h-full">
                                                                        <img
                                                                            src={note.image}
                                                                            alt={`${note.label} Kenyan Shilling Note`}
                                                                            onError={() => setBrokenImages(prev => ({ ...prev, [`note-${note.value}`]: true }))}
                                                                            className="w-full h-full object-cover"
                                                                        />
                                                                        {isTop && (
                                                                            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-black font-checkout-mono border border-white/20 shadow-sm">
                                                                                {note.label}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    isTop && (
                                                                        <div className="relative h-full p-2 flex flex-col justify-between text-left overflow-hidden">
                                                                            <div className={`absolute top-0 bottom-0 right-5 w-1.5 ${note.stripe}`}></div>
                                                                            <div className="flex items-start justify-between relative z-10">
                                                                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-black font-checkout-mono ${note.accent}`}>
                                                                                    {note.short}
                                                                                </span>
                                                                                <span className={`text-[9px] font-bold tracking-tight ${note.ink} opacity-80`}>KES</span>
                                                                            </div>
                                                                            <div className="relative z-10">
                                                                                <div className={`text-[9px] font-bold ${note.ink} opacity-75 truncate`}>{note.motif}</div>
                                                                                <div className={`text-sm font-black font-checkout-mono leading-tight ${note.ink}`}>{note.label}</div>
                                                                            </div>
                                                                        </div>
                                                                    )
                                                                )}
                                                            </div>
                                                        );
                                                    })}

                                                    {/* Spring-loaded dark steel bill retainer clip */}
                                                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-3 bg-slate-600 rounded-b-md border border-slate-400/50 shadow z-20 flex items-center justify-center">
                                                        <div className="w-4 h-0.5 bg-slate-900 rounded-full"></div>
                                                    </div>
                                                </div>
                                            )}
                                        </button>

                                        {/* Slot Controls & Subtotal */}
                                        <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-1">
                                            <div>
                                                <div className="text-[11px] font-bold font-checkout-mono tabular-nums text-white">
                                                    {count} notes
                                                </div>
                                                <div className="text-[11px] font-checkout-mono tabular-nums text-emerald-400 font-semibold">
                                                    {formatCurrency(subtotal)}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleAdjustDenom(note.value, -1)}
                                                    disabled={count <= 0}
                                                    className="w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 font-bold text-sm flex items-center justify-center transition-colors"
                                                    aria-label={`Remove one ${note.label} note`}
                                                >
                                                    -
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleAdjustDenom(note.value, 1)}
                                                    className="w-7 h-7 rounded-md bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white font-bold text-sm flex items-center justify-center transition-colors"
                                                    aria-label={`Add one ${note.label} note`}
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Lower Section: 5 Molded Coin Cups */}
                    <div>
                        <div className="flex items-center justify-between mb-2.5">
                            <h4 className="text-xs font-bold text-slate-300 tracking-wide">Coin Cups (Coins)</h4>
                            <span className="text-[11px] text-slate-400">Bi-metallic &amp; nickel coins ready for change</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {coinSpecs.map((coin, coinIdx) => {
                                const count = Math.max(0, parseInt(safeDenoms[coin.value], 10) || 0);
                                const subtotal = count * coin.value;
                                const pileCount = count === 0 ? 0 : Math.min(7, Math.max(2, Math.ceil(count / 15)));
                                const isCoinPulsing = pulsedDenom && pulsedDenom.value === coin.value;

                                return (
                                    <div
                                        key={coin.value}
                                        style={{ animationDelay: `${220 + coinIdx * 45}ms` }}
                                        className={`relative bg-slate-950/90 rounded-xl border border-slate-800 p-2.5 flex flex-col justify-between animate-drawer-slot ${
                                            isCoinPulsing ? 'animate-bill-pop border-amber-400/50' : ''
                                        }`}
                                    >
                                        {isCoinPulsing && (
                                            <span
                                                key={pulsedDenom.key}
                                                className={`pointer-events-none absolute -top-2 right-3 z-30 px-1.5 py-0.5 rounded text-[10px] font-black font-checkout-mono shadow animate-denom-delta ${
                                                    pulsedDenom.delta > 0 ? 'bg-amber-400 text-slate-950' : 'bg-red-500 text-white'
                                                }`}
                                            >
                                                {pulsedDenom.delta > 0 ? '+1' : '-1'}
                                            </span>
                                        )}
                                        {/* Curved Coin Cup Basin holding Kenyan Shilling Coins */}
                                        <button
                                            type="button"
                                            onClick={() => handleAdjustDenom(coin.value, 1)}
                                            className="relative h-28 w-full rounded-b-2xl rounded-t-lg bg-slate-900 border border-slate-800 flex items-center justify-center overflow-hidden group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                                            title={`Add 1x ${coin.label} coin`}
                                        >
                                            <span className="absolute top-1.5 left-1.5 z-20 px-1.5 py-0.5 rounded bg-slate-950/80 text-amber-300 text-[9.5px] font-bold font-checkout-mono border border-slate-700">
                                                {coin.label}
                                            </span>
                                            {count === 0 ? (
                                                <span className="text-xs text-slate-600">Empty Cup</span>
                                            ) : (
                                                <div className="relative flex items-center justify-center w-full h-full pt-3">
                                                    {Array.from({ length: pileCount }).map((_, idx) => {
                                                        const spreadX = (idx - Math.floor(pileCount / 2)) * 8;
                                                        const spreadY = ((idx % 2) === 0 ? -3 : 3) - idx * 0.6;
                                                        const isTop = idx === pileCount - 1;
                                                        const useCoinPhoto = Boolean(coin.image && !brokenImages[`coin-${coin.value}`]);
                                                        return useCoinPhoto ? (
                                                            <div
                                                                key={idx}
                                                                style={{ transform: `translate(${spreadX}px, ${spreadY}px)` }}
                                                                className={`absolute ${coin.size} rounded-full overflow-hidden shadow-lg border border-amber-300/60 bg-slate-900 transition-transform duration-150 ${
                                                                    isTop ? 'group-hover:scale-110 group-active:scale-95' : 'opacity-90 brightness-75'
                                                                }`}
                                                            >
                                                                <img
                                                                    src={coin.image}
                                                                    alt={`${coin.label} Kenyan Coin`}
                                                                    onError={() => setBrokenImages(prev => ({ ...prev, [`coin-${coin.value}`]: true }))}
                                                                    className="w-full h-full object-cover scale-[1.08]"
                                                                />
                                                            </div>
                                                        ) : (
                                                            <div
                                                                key={idx}
                                                                style={{ transform: `translate(${spreadX}px, ${spreadY}px)` }}
                                                                className={`absolute ${coin.size} rounded-full ${coin.outer} p-[3px] shadow-md border border-black/30 transition-transform duration-150 ${
                                                                    isTop ? 'group-hover:scale-105' : 'opacity-90'
                                                                }`}
                                                            >
                                                                <div className={`w-full h-full rounded-full ${coin.inner} flex items-center justify-center border border-black/15`}>
                                                                    {isTop && (
                                                                        <span className={`font-checkout-mono font-black text-xs ${coin.text}`}>
                                                                            {coin.value}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </button>

                                        <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-1">
                                            <div>
                                                <div className="text-[11px] font-bold font-checkout-mono tabular-nums text-white">
                                                    {count} coins
                                                </div>
                                                <div className="text-[11px] font-checkout-mono tabular-nums text-amber-300 font-semibold">
                                                    {formatCurrency(subtotal)}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleAdjustDenom(coin.value, -1)}
                                                    disabled={count <= 0}
                                                    className="w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 font-bold text-sm flex items-center justify-center transition-colors"
                                                    aria-label={`Remove one ${coin.label} coin`}
                                                >
                                                    -
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleAdjustDenom(coin.value, 1)}
                                                    className="w-7 h-7 rounded-md bg-slate-800 hover:bg-amber-500 text-slate-200 hover:text-slate-950 font-bold text-sm flex items-center justify-center transition-colors"
                                                    aria-label={`Add one ${coin.label} coin`}
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Recent Till Activity (if Pay In / Safe Drop performed) */}
                    {activityLog.length > 0 && (
                        <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs">
                            <span className="font-bold text-slate-300">Drawer Activity:</span>
                            {activityLog.map(entry => (
                                <span key={entry.id} className="text-slate-400">
                                    <span className={entry.type === 'Pay In' ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                                        {entry.type}
                                    </span>
                                    {' '}
                                    <span className="font-checkout-mono text-slate-200">{formatCurrency(entry.amount)}</span>
                                    {' '}· {entry.note} ({entry.time})
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                    {/* Front Steel Drawer Lip / Handle & Footer Actions */}
                    <div className="bg-slate-950 px-5 py-3.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={handleCloseDrawer}
                            className="hidden sm:flex items-center gap-2.5 text-xs text-slate-400 hover:text-emerald-300 transition-colors group"
                            title="Push handle to slide drawer shut"
                        >
                            <div className="w-24 h-2.5 rounded-full bg-slate-700 border border-slate-500/60 shadow-inner group-hover:scale-95 transition-transform"></div>
                            <span>Push Handle to Close</span>
                        </button>

                        <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                            {onResetFloat && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onResetFloat();
                                        showFeedback('Restored standard opening float (KES 82,250).', 'emerald');
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap"
                                >
                                    Reset Standard Float
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handlePrintReport}
                                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
                            >
                                <div className="icon-printer text-sm text-emerald-400"></div>
                                <span>Print X-Report</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleCloseDrawer}
                                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-bold shadow-lg shadow-emerald-950/50 transition-all whitespace-nowrap"
                            >
                                {isClosing ? 'Closing...' : 'Close Drawer'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        </div>
    );
}