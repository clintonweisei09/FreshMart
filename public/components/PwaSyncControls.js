function PwaSyncControls() {
    const [isOnline, setIsOnline] = React.useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [queueCount, setQueueCount] = React.useState(() => (window.opsSync ? window.opsSync.readQueue().length : 0));
    const [syncing, setSyncing] = React.useState(false);
    const [showQueuePanel, setShowQueuePanel] = React.useState(false);
    const [syncMsg, setSyncMsg] = React.useState('');

    // PWA Install state
    const [deferredPrompt, setDeferredPrompt] = React.useState(null);
    const [isInstalled, setIsInstalled] = React.useState(false);
    const [isIOS, setIsIOS] = React.useState(false);
    const [showIosGuide, setShowIosGuide] = React.useState(false);

    React.useEffect(() => {
        const onOnline = () => setIsOnline(true);
        const onOffline = () => setIsOnline(false);
        const onQueueChange = (e) => {
            if (e && e.detail && typeof e.detail.count === 'number') setQueueCount(e.detail.count);
            else if (window.opsSync) setQueueCount(window.opsSync.readQueue().length);
        };
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        window.addEventListener('freshmart-queue-change', onQueueChange);

        const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
            || window.navigator.standalone === true;
        setIsInstalled(Boolean(standalone));
        setIsIOS(/iphone|ipad|ipod/.test((window.navigator.userAgent || '').toLowerCase()));

        const onBip = (e) => { e.preventDefault(); setDeferredPrompt(e); };
        const onInstalled = () => { setIsInstalled(true); setDeferredPrompt(null); };
        window.addEventListener('beforeinstallprompt', onBip);
        window.addEventListener('appinstalled', onInstalled);

        return () => {
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
            window.removeEventListener('freshmart-queue-change', onQueueChange);
            window.removeEventListener('beforeinstallprompt', onBip);
            window.removeEventListener('appinstalled', onInstalled);
        };
    }, []);

    const handleSyncNow = async () => {
        if (!window.opsSync || syncing) return;
        setSyncing(true);
        setSyncMsg('');
        try {
            const res = await window.opsSync.flushOfflineQueue();
            setQueueCount(res.remaining || 0);
            setSyncMsg(res.offline ? 'Still offline' : res.flushed > 0 ? `Synced ${res.flushed} item${res.flushed === 1 ? '' : 's'}` : 'All up to date');
        } catch {
            setSyncMsg('Sync retry needed');
        } finally {
            setSyncing(false);
            setTimeout(() => setSyncMsg(''), 3000);
        }
    };

    const handleInstallClick = async () => {
        if (deferredPrompt) {
            await deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') {
                setIsInstalled(true);
                setDeferredPrompt(null);
            }
            return;
        }
        if (isIOS) setShowIosGuide(true);
    };

    const queueItems = window.opsSync ? window.opsSync.readQueue() : [];

    return (
        <div className="flex items-center gap-1.5 relative">
            {/* Sync / Offline Queue Badge */}
            <button
                type="button"
                onClick={() => setShowQueuePanel(prev => !prev)}
                className={`px-2 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    !isOnline
                        ? 'bg-amber-600 text-white border-amber-500'
                        : queueCount > 0
                            ? 'bg-sky-700 text-white border-sky-500'
                            : 'bg-slate-800 text-emerald-300 border-slate-700 hover:bg-slate-700'
                }`}
                title="Offline Sync Status"
            >
                <div className={`icon-${!isOnline ? 'wifi-off' : syncing ? 'refresh-cw' : 'cloud-check'} text-xs ${syncing ? 'animate-spin' : ''}`}></div>
                <span className="hidden xl:inline">{!isOnline ? 'Offline' : queueCount > 0 ? `Queue (${queueCount})` : 'Synced'}</span>
                {queueCount > 0 && <span className="xl:hidden font-checkout-mono">{queueCount}</span>}
            </button>

            {/* In-App Install PWA Button */}
            {!isInstalled && (deferredPrompt || isIOS) && (
                <button
                    type="button"
                    onClick={handleInstallClick}
                    className="px-2 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-600 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Install FreshMart POS App"
                >
                    <div className="icon-download text-xs"></div>
                    <span className="hidden xl:inline">Install</span>
                </button>
            )}

            {/* Queue Popover */}
            {showQueuePanel && (
                <div className="absolute right-0 top-11 w-72 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-xl p-3 z-50 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <div className="font-extrabold">Offline Sync Queue</div>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                            {isOnline ? 'Online' : 'Offline'}
                        </span>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1.5">
                        {queueItems.length === 0 ? (
                            <div className="text-slate-400 text-center py-3">All local &amp; SQLite records are synced.</div>
                        ) : queueItems.map(q => (
                            <div key={q.id} className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                                <span className="font-semibold truncate">{q.label || q.collection || q.type}</span>
                                <span className="font-checkout-mono text-[9px] text-slate-400 shrink-0">{String(q.createdAt || '').slice(11, 16)}</span>
                            </div>
                        ))}
                    </div>
                    {syncMsg && <div className="text-[11px] font-bold text-emerald-700">{syncMsg}</div>}
                    <div className="flex gap-2">
                        <button
                            type="button"
                            disabled={!isOnline || syncing}
                            onClick={handleSyncNow}
                            className="flex-1 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white rounded-lg font-bold cursor-pointer"
                        >
                            {syncing ? 'Syncing...' : 'Sync Now'}
                        </button>
                        <button type="button" onClick={() => setShowQueuePanel(false)} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold cursor-pointer">
                            Close
                        </button>
                    </div>
                </div>
            )}

            {/* iOS Install Guide */}
            {showIosGuide && (
                <div className="fixed inset-0 bg-slate-950/70 z-[100] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowIosGuide(false); }}>
                    <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 max-w-sm w-full p-5 space-y-3 text-xs">
                        <h3 className="text-base font-extrabold">Install FreshMart on iPhone / iPad</h3>
                        <p className="text-slate-600 leading-relaxed">
                            1. Tap the <strong>Share</strong> icon in Safari toolbar.<br />
                            2. Scroll down and select <strong>Add to Home Screen</strong>.<br />
                            3. Tap <strong>Add</strong> for full-screen offline POS mode.
                        </p>
                        <button type="button" onClick={() => setShowIosGuide(false)} className="w-full py-2 bg-emerald-700 text-white rounded-xl font-bold cursor-pointer">Got It</button>
                    </div>
                </div>
            )}
        </div>
    );
}
