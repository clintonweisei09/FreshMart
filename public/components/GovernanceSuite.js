// Unified Governance Suite: Promotions & Coupons, Security Audit Log, SQLite Backup/Restore, Daily Z-Report Alerts & ESC/POS Test
function GovernanceSuite({ mode = 'promotions', activeBranchName = 'Main Store (CBD)' }) {
    const [notice, setNotice] = React.useState('');
    const [errorMsg, setErrorMsg] = React.useState('');
    const flash = (msg, isErr = false) => {
        if (isErr) { setErrorMsg(msg); setTimeout(() => setErrorMsg(''), 4000); }
        else { setNotice(msg); setTimeout(() => setNotice(''), 3200); }
    };

    // ==================== PROMOTIONS & COUPONS ====================
    const [promos, setPromos] = React.useState(() =>
        window.promoEngine ? window.promoEngine.loadPromotionsLocal() : []
    );
    const [promoForm, setPromoForm] = React.useState({
        name: '', type: 'coupon', couponCode: '', discountKind: 'percent',
        value: '10', minSpend: '0', minQty: '1', targetCategory: '', startHour: '0', endHour: '23'
    });

    React.useEffect(() => {
        if (mode !== 'promotions' || !window.opsSync) return;
        window.opsSync.opsFetchFromServer('promotions').then(data => {
            if (Array.isArray(data) && data.length > 0) {
                setPromos(data);
                try { localStorage.setItem('freshmart_promotions_v1', JSON.stringify(data)); } catch {}
            }
        });
    }, [mode]);

    const savePromosList = async (next) => {
        setPromos(next);
        if (window.promoEngine) await window.promoEngine.savePromotions(next);
        try { window.dispatchEvent(new CustomEvent('freshmart-promos-updated', { detail: next })); } catch {}
    };

    const handleAddPromo = async (e) => {
        e.preventDefault();
        if (!promoForm.name.trim()) { flash('Promotion name is required.', true); return; }
        const rec = {
            id: `PRM-${Date.now().toString().slice(-6)}`,
            name: promoForm.name.trim(),
            type: promoForm.type,
            couponCode: promoForm.type === 'coupon' ? promoForm.couponCode.trim().toUpperCase() : '',
            discountKind: promoForm.discountKind,
            value: Number(promoForm.value || 0),
            minSpend: Number(promoForm.minSpend || 0),
            minQty: Number(promoForm.minQty || 1),
            targetCategory: promoForm.targetCategory.trim(),
            startHour: Number(promoForm.startHour || 0),
            endHour: Number(promoForm.endHour || 23),
            activeDays: [0, 1, 2, 3, 4, 5, 6],
            active: true,
            stackable: true,
            redemptions: 0
        };
        await savePromosList([rec, ...promos]);
        setPromoForm({ name: '', type: 'coupon', couponCode: '', discountKind: 'percent', value: '10', minSpend: '0', minQty: '1', targetCategory: '', startHour: '0', endHour: '23' });
        flash(`Saved promotion "${rec.name}" to SQLite.`);
    };

    const togglePromoActive = async (id) => {
        await savePromosList(promos.map(p => p.id === id ? { ...p, active: !p.active } : p));
    };

    const deletePromo = async (id) => {
        await savePromosList(promos.filter(p => p.id !== id));
        flash('Promotion removed.');
    };

    // ==================== SECURITY AUDIT LOG ====================
    const [auditEvents, setAuditEvents] = React.useState([]);
    const [auditSeverity, setAuditSeverity] = React.useState('all');
    const [auditQuery, setAuditQuery] = React.useState('');
    const [auditLoading, setAuditLoading] = React.useState(false);

    const fetchAudit = React.useCallback(async () => {
        setAuditLoading(true);
        try {
            const headers = typeof getAuthHeaders === 'function' ? getAuthHeaders({ Accept: 'application/json' }) : {};
            const params = new URLSearchParams({ limit: '200' });
            if (auditSeverity !== 'all') params.set('severity', auditSeverity);
            if (auditQuery.trim()) params.set('q', auditQuery.trim());
            const res = await fetch(`/api/admin/audit?${params.toString()}`, { headers });
            const json = await res.json();
            if (res.ok && Array.isArray(json?.events)) setAuditEvents(json.events);
            else flash(json?.error || 'Supervisor access required to view audit log.', true);
        } catch {
            flash('Could not load audit log.', true);
        } finally {
            setAuditLoading(false);
        }
    }, [auditSeverity, auditQuery]);

    React.useEffect(() => {
        if (mode === 'audit') fetchAudit();
    }, [mode, fetchAudit]);

    const exportAuditPdf = async () => {
        if (!window.opsSync) return;
        try {
            await window.opsSync.downloadEmeraldReportPdf({
                title: 'Security & Operations Audit Trail',
                subtitle: 'Immutable Log of Auth Events, Overrides, Backups & Config Changes',
                filename: `FreshMart-Security-Audit-${new Date().toISOString().slice(0, 10)}`,
                branchName: activeBranchName,
                periodLabel: `${auditEvents.length} EVENTS`,
                stampStatus: 'AUDIT VERIFIED',
                kpis: [
                    { label: 'Total Events', value: String(auditEvents.length) },
                    { label: 'Critical', value: String(auditEvents.filter(e => e.severity === 'critical').length) },
                    { label: 'Warnings', value: String(auditEvents.filter(e => e.severity === 'warning').length) },
                    { label: 'Info', value: String(auditEvents.filter(e => e.severity === 'info').length) }
                ],
                columns: [
                    { label: 'Time', key: 'time', width: 95 },
                    { label: 'Actor', key: 'actor', width: 105 },
                    { label: 'Action', key: 'action', width: 145 },
                    { label: 'Severity', key: 'sev', width: 65 },
                    { label: 'Target', key: 'target', width: 90 }
                ],
                rows: auditEvents.slice(0, 80).map(e => ({
                    time: String(e.eventTime || '').replace('T', ' ').slice(0, 16),
                    actor: `${e.actorName} (${e.actorRole})`,
                    action: e.action,
                    sev: String(e.severity || 'info').toUpperCase(),
                    target: e.target || '-'
                }))
            });
            flash('Downloaded emerald PDF audit report with round seal.');
        } catch (err) {
            flash(err?.message || 'PDF export failed.', true);
        }
    };

    // ==================== SQLITE BACKUP & RESTORE ====================
    const [backupBusy, setBackupBusy] = React.useState(false);
    const [lastBackupMeta, setLastBackupMeta] = React.useState(null);
    const [restoreResult, setRestoreResult] = React.useState(null);

    const handleDownloadBackup = async () => {
        setBackupBusy(true);
        try {
            const headers = typeof getAuthHeaders === 'function' ? getAuthHeaders() : {};
            const res = await fetch('/api/admin/backup', { headers });
            if (!res.ok) {
                const errJson = await res.json().catch(() => ({}));
                throw new Error(errJson?.error || 'Admin permission required to download backup.');
            }
            const checksum = res.headers.get('X-Backup-Checksum') || '';
            const text = await res.text();
            const blob = new Blob([text], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `FreshMart-SQLite-Backup-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1200);
            setLastBackupMeta({ at: new Date().toLocaleTimeString(), checksum: checksum.slice(0, 16), sizeKb: Math.round(text.length / 1024) });
            flash('SQLite backup downloaded with SHA-256 checksum.');
        } catch (err) {
            flash(err?.message || 'Backup download failed.', true);
        } finally {
            setBackupBusy(false);
        }
    };

    const handleRestoreFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setBackupBusy(true);
        setRestoreResult(null);
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const headers = typeof getAuthHeaders === 'function' ? getAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' };
            const res = await fetch('/api/admin/restore', {
                method: 'POST',
                headers,
                body: JSON.stringify(parsed)
            });
            const json = await res.json();
            if (!res.ok || !json?.success) throw new Error(json?.error || 'Restore failed.');
            setRestoreResult(json);
            flash('Database restored cleanly! Safety backup saved on server.');
        } catch (err) {
            flash(err?.message || 'Could not restore backup file.', true);
        } finally {
            setBackupBusy(false);
            e.target.value = '';
        }
    };

    // ==================== SCHEDULED DAILY Z-REPORT ALERTS ====================
    const DEFAULT_ZCFG = {
        enabled: true,
        closeTime: '20:00',
        activeDays: [0, 1, 2, 3, 4, 5, 6],
        recipientNote: 'Owner (+254792505624)',
        lastAcknowledgedDate: null
    };
    const [zCfg, setZCfg] = React.useState(() =>
        window.opsSync ? { ...DEFAULT_ZCFG, ...(window.opsSync.opsLoadLocal('freshmart_zreport_alerts_v1', DEFAULT_ZCFG) || {}) } : DEFAULT_ZCFG
    );
    const [zStatus, setZStatus] = React.useState(null);

    React.useEffect(() => {
        if (mode !== 'zreport-alerts') return;
        if (window.opsSync) {
            window.opsSync.opsFetchFromServer('zreport_alerts').then(d => {
                if (d && typeof d === 'object') setZCfg({ ...DEFAULT_ZCFG, ...d });
            });
        }
        const headers = typeof getAuthHeaders === 'function' ? getAuthHeaders({ Accept: 'application/json' }) : {};
        fetch('/api/alerts/zreport-check', { headers })
            .then(r => r.json())
            .then(j => { if (j?.success) setZStatus(j); })
            .catch(() => {});
    }, [mode]);

    const saveZCfg = async (next) => {
        setZCfg(next);
        if (window.opsSync) await window.opsSync.opsSave('zreport_alerts', 'freshmart_zreport_alerts_v1', next);
        flash('Daily Z-Report alert schedule saved.');
    };

    // ==================== RENDER MODES ====================
    if (mode === 'promotions') {
        return (
            <div className="space-y-4">
                <div>
                    <h3 className="text-lg font-extrabold text-slate-900">Promotions, Bundles &amp; Coupon Engine</h3>
                    <p className="text-xs text-slate-500">Rules auto-apply inside the checkout cart during peak hours with zero extra clicks.</p>
                </div>
                {notice && <div className="px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">{notice}</div>}
                {errorMsg && <div className="px-3.5 py-2 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800">{errorMsg}</div>}

                <form onSubmit={handleAddPromo} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <label className="space-y-1 sm:col-span-2">
                        <span className="font-bold text-slate-700">Promotion Name</span>
                        <input type="text" required placeholder="e.g. Weekend Dairy BOGO" value={promoForm.name} onChange={e => setPromoForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg" />
                    </label>
                    <label className="space-y-1">
                        <span className="font-bold text-slate-700">Rule Type</span>
                        <select value={promoForm.type} onChange={e => setPromoForm(p => ({ ...p, type: e.target.value }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white">
                            <option value="coupon">Coupon Code</option>
                            <option value="bundle">Category Bundle</option>
                            <option value="percent">Percent / Happy Hour</option>
                            <option value="fixed">Fixed KES Discount</option>
                            <option value="bogo">Buy X Get 1 Free (BOGO)</option>
                        </select>
                    </label>
                    <label className="space-y-1">
                        <span className="font-bold text-slate-700">Coupon Code (optional)</span>
                        <input type="text" placeholder="FRESH100" value={promoForm.couponCode} onChange={e => setPromoForm(p => ({ ...p, couponCode: e.target.value.toUpperCase() }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-checkout-mono uppercase" />
                    </label>
                    <label className="space-y-1">
                        <span className="font-bold text-slate-700">Discount Mode</span>
                        <select value={promoForm.discountKind} onChange={e => setPromoForm(p => ({ ...p, discountKind: e.target.value }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white">
                            <option value="percent">Percent (%)</option>
                            <option value="fixed">Fixed (KES)</option>
                        </select>
                    </label>
                    <label className="space-y-1">
                        <span className="font-bold text-slate-700">Value (% or KES)</span>
                        <input type="number" min="0" step="1" value={promoForm.value} onChange={e => setPromoForm(p => ({ ...p, value: e.target.value }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-checkout-mono font-bold" />
                    </label>
                    <label className="space-y-1">
                        <span className="font-bold text-slate-700">Min Spend / Min Qty</span>
                        <div className="flex gap-1.5">
                            <input type="number" min="0" placeholder="KES" value={promoForm.minSpend} onChange={e => setPromoForm(p => ({ ...p, minSpend: e.target.value }))} className="w-1/2 px-2 py-1.5 border border-slate-300 rounded-lg font-checkout-mono" />
                            <input type="number" min="1" placeholder="Qty" value={promoForm.minQty} onChange={e => setPromoForm(p => ({ ...p, minQty: e.target.value }))} className="w-1/2 px-2 py-1.5 border border-slate-300 rounded-lg font-checkout-mono" />
                        </div>
                    </label>
                    <label className="space-y-1">
                        <span className="font-bold text-slate-700">Target Category (optional)</span>
                        <input type="text" placeholder="Beverages / Dairy" value={promoForm.targetCategory} onChange={e => setPromoForm(p => ({ ...p, targetCategory: e.target.value }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg" />
                    </label>
                    <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                        <button type="submit" className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer">+ Add Promotion Rule</button>
                    </div>
                </form>

                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <table className="w-full text-xs pos-dense">
                        <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                            <tr>
                                <th className="px-4 text-left">Rule</th>
                                <th className="px-3 text-left">Type / Code</th>
                                <th className="px-3 text-left">Benefit</th>
                                <th className="px-3 text-left">Conditions</th>
                                <th className="px-4 text-right">Status / Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {promos.map(p => (
                                <tr key={p.id}>
                                    <td className="px-4 font-bold text-slate-900">{p.name}</td>
                                    <td className="px-3 uppercase font-checkout-mono text-[11px]">{p.type}{p.couponCode ? ` · ${p.couponCode}` : ''}</td>
                                    <td className="px-3 font-checkout-mono font-bold text-emerald-700">
                                        {p.type === 'bogo' ? `Buy ${p.minQty} Get 1` : p.discountKind === 'fixed' ? `KES ${p.value} off` : `${p.value}% off`}
                                    </td>
                                    <td className="px-3 text-slate-600">
                                        {p.targetCategory || 'All'} · Min KES {p.minSpend || 0} / {p.minQty || 1}+ qty · {p.startHour}:00-{p.endHour}:00
                                    </td>
                                    <td className="px-4 text-right space-x-1.5">
                                        <button type="button" onClick={() => togglePromoActive(p.id)} className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${p.active ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
                                            {p.active ? 'Active' : 'Paused'}
                                        </button>
                                        <button type="button" onClick={() => deletePromo(p.id)} className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold cursor-pointer">Delete</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        );
    }

    if (mode === 'audit') {
        return (
            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-lg font-extrabold text-slate-900">Security &amp; Operations Audit Log</h3>
                        <p className="text-xs text-slate-500">Immutable server log of logins, failed PINs, backups, restores, clock-ins &amp; M-Pesa matches.</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={exportAuditPdf} className="px-3 py-1.5 bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer">Emerald PDF</button>
                        <button type="button" onClick={fetchAudit} className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer">{auditLoading ? 'Loading...' : 'Refresh'}</button>
                    </div>
                </div>
                {notice && <div className="px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">{notice}</div>}
                {errorMsg && <div className="px-3.5 py-2 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800">{errorMsg}</div>}
                <div className="flex flex-wrap gap-2 text-xs">
                    <select value={auditSeverity} onChange={e => setAuditSeverity(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-bold">
                        <option value="all">All Severities</option>
                        <option value="critical">Critical</option>
                        <option value="warning">Warning</option>
                        <option value="info">Info</option>
                    </select>
                    <input type="text" placeholder="Search actor, action, target..." value={auditQuery} onChange={e => setAuditQuery(e.target.value)} className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-300 rounded-lg" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs pos-dense">
                            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                                <tr>
                                    <th className="px-4 text-left">Timestamp</th>
                                    <th className="px-3 text-left">Actor</th>
                                    <th className="px-3 text-left">Action</th>
                                    <th className="px-3 text-left">Target</th>
                                    <th className="px-4 text-right">Severity</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {auditEvents.map(ev => (
                                    <tr key={ev.id}>
                                        <td className="px-4 font-checkout-mono text-slate-500 whitespace-nowrap">{String(ev.eventTime || '').replace('T', ' ').slice(0, 19)}</td>
                                        <td className="px-3 font-bold text-slate-900">{ev.actorName} <span className="text-[10px] uppercase text-slate-400">({ev.actorRole})</span></td>
                                        <td className="px-3 font-checkout-mono text-slate-800">{ev.action}</td>
                                        <td className="px-3 text-slate-600">{ev.target || '-'}</td>
                                        <td className="px-4 text-right">
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${ev.severity === 'critical' ? 'bg-rose-700 text-white' : ev.severity === 'warning' ? 'bg-amber-400 text-slate-950' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
                                                {ev.severity}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                                {auditEvents.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-slate-400">No audit events matching filter yet.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        );
    }

    if (mode === 'sqlite-backup') {
        return (
            <div className="space-y-4">
                <div>
                    <h3 className="text-lg font-extrabold text-slate-900">SQLite Backup &amp; Safe Restore</h3>
                    <p className="text-xs text-slate-500">Download a checksum-verified snapshot of every SQLite table, or restore safely with an automatic pre-restore rollback copy.</p>
                </div>
                {notice && <div className="px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">{notice}</div>}
                {errorMsg && <div className="px-3.5 py-2 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800">{errorMsg}</div>}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                        <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900"><span className="icon-download text-emerald-700"></span><span>One-Click Database Backup</span></div>
                        <p className="text-xs text-slate-600">Exports products, sales, customers, suppliers, purchase orders, GRNs, journals, batches, promotions, attendance, and C2B records with a SHA-256 integrity checksum.</p>
                        <button type="button" disabled={backupBusy} onClick={handleDownloadBackup} className="px-4 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-bold cursor-pointer">
                            {backupBusy ? 'Working...' : 'Download Full SQLite Backup (.json)'}
                        </button>
                        {lastBackupMeta && (
                            <div className="text-[11px] font-checkout-mono text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                                Last exported: {lastBackupMeta.at} · {lastBackupMeta.sizeKb} KB · SHA256: {lastBackupMeta.checksum}...
                            </div>
                        )}
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                        <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900"><span className="icon-upload text-indigo-700"></span><span>Restore Verified Snapshot</span></div>
                        <p className="text-xs text-slate-600">Validates the SHA-256 checksum before importing and saves an automatic pre-restore backup inside the server backups folder first.</p>
                        <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer">
                            <span className="icon-upload text-xs"></span>
                            <span>Choose Backup File to Restore</span>
                            <input type="file" accept="application/json,.json" onChange={handleRestoreFile} className="hidden" disabled={backupBusy} />
                        </label>
                        {restoreResult && (
                            <div className="text-[11px] font-checkout-mono text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg p-2.5">
                                Restored at {String(restoreResult.restoredAt).slice(11, 19)} · Safety copy: {restoreResult.safetyBackupFile}
                            </div>
                        )}
                    </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="text-xs font-extrabold text-slate-900">Direct ESC/POS Thermal Printer &amp; Cash Drawer Check</div>
                        <div className="text-[11px] text-slate-500">Test raw WebSerial/WebUSB printing and RJ11 drawer kick pulse.</div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={async () => {
                            if (!window.escPos) return;
                            const slip = window.escPos.encodeTestSlip({ paperWidth: '80mm' });
                            const res = await window.escPos.sendBytesViaWebSerial(slip, 9600);
                            flash(res.ok ? 'Test ESC/POS slip sent!' : res.error, !res.ok);
                        }} className="px-3 py-1.5 bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer">Test ESC/POS Print</button>
                        <button type="button" onClick={async () => {
                            if (!window.escPos) return;
                            const res = await window.escPos.kickCashDrawer('serial');
                            flash(res.ok ? 'Cash drawer pulse sent!' : res.error, !res.ok);
                        }} className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer">Kick Drawer</button>
                    </div>
                </div>
            </div>
        );
    }

    // ==================== SCHEDULED DAILY Z-REPORT ALERTS ====================
    return (
        <div className="space-y-4">
            <div>
                <h3 className="text-lg font-extrabold text-slate-900">Scheduled Daily Z-Report Summary Alerts</h3>
                <p className="text-xs text-slate-500">Automatically alert managers when daily store closeout time passes without a finalized Z-Report.</p>
            </div>
            {notice && <div className="px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">{notice}</div>}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
                <label className="flex items-center gap-2.5 font-bold text-slate-900 cursor-pointer">
                    <input type="checkbox" checked={Boolean(zCfg.enabled)} onChange={e => saveZCfg({ ...zCfg, enabled: e.target.checked })} />
                    <span>Enable Daily Z-Report Closeout Reminder Banner</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                        <span className="font-bold text-slate-700">Target Closeout Time (24h)</span>
                        <input type="time" value={zCfg.closeTime || '20:00'} onChange={e => saveZCfg({ ...zCfg, closeTime: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-checkout-mono font-bold" />
                    </label>
                    <label className="space-y-1">
                        <span className="font-bold text-slate-700">Recipient / Manager Contact Note</span>
                        <input type="text" value={zCfg.recipientNote || ''} onChange={e => setZCfg(p => ({ ...p, recipientNote: e.target.value }))} onBlur={() => saveZCfg(zCfg)} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg" />
                    </label>
                </div>
                {zStatus && (
                    <div className={`p-3.5 rounded-xl border ${zStatus.dueNow ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                        <div className="font-extrabold">
                            {zStatus.closedToday ? 'Today’s Z-Report is closed.' : zStatus.dueNow ? `Z-Report closeout due (scheduled ${zStatus.closeTime}).` : `On schedule — next reminder at ${zStatus.closeTime}.`}
                        </div>
                        <div className="text-[11px] font-checkout-mono mt-1">
                            Today: {zStatus.ordersToday} orders · KES {Number(zStatus.revenueToday || 0).toLocaleString()}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
