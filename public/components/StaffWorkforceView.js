function StaffWorkforceView({
    currentUser = null,
    history = [],
    activeBranchName = 'Main Store (CBD)',
    formatPrice
}) {
    const [tab, setTab] = React.useState('clock'); // clock | schedules | commissions
    const [staffList, setStaffList] = React.useState([]);
    const [notice, setNotice] = React.useState('');
    const [nowTick, setNowTick] = React.useState(Date.now());
    const hydratedRef = React.useRef(false);

    const DEFAULT_STATE = {
        logs: [],
        schedules: {},
        commissionConfig: {
            ratePct: 1.5,
            targetBonusThreshold: 50000,
            targetBonusAmount: 2500
        }
    };

    const [workforce, setWorkforce] = React.useState(() => {
        if (window.opsSync) {
            const local = window.opsSync.opsLoadLocal('freshmart_staff_attendance_v1', DEFAULT_STATE);
            return local && typeof local === 'object' ? { ...DEFAULT_STATE, ...local } : DEFAULT_STATE;
        }
        return DEFAULT_STATE;
    });

    const fmt = (n) => (formatPrice ? formatPrice(n) : `KES ${Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    const showToast = (msg) => { setNotice(msg); setTimeout(() => setNotice(''), 3000); };

    React.useEffect(() => {
        const iv = setInterval(() => setNowTick(Date.now()), 30000);
        return () => clearInterval(iv);
    }, []);

    React.useEffect(() => {
        let active = true;
        (async () => {
            try {
                const res = await fetch('/api/auth/staff');
                if (res.ok) {
                    const json = await res.json();
                    if (active && Array.isArray(json?.staff)) setStaffList(json.staff);
                }
            } catch {}
            if (window.opsSync) {
                const serverData = await window.opsSync.opsFetchFromServer('staff_attendance');
                if (active && serverData && typeof serverData === 'object') {
                    const merged = { ...DEFAULT_STATE, ...serverData, commissionConfig: { ...DEFAULT_STATE.commissionConfig, ...(serverData.commissionConfig || {}) } };
                    setWorkforce(merged);
                    try { localStorage.setItem('freshmart_staff_attendance_v1', JSON.stringify(merged)); } catch {}
                }
            }
            if (active) hydratedRef.current = true;
        })();
        return () => { active = false; };
    }, []);

    const persistWorkforce = (next) => {
        setWorkforce(next);
        if (window.opsSync) window.opsSync.opsSave('staff_attendance', 'freshmart_staff_attendance_v1', next);
        else try { localStorage.setItem('freshmart_staff_attendance_v1', JSON.stringify(next)); } catch {}
    };

    const roster = React.useMemo(() => {
        if (staffList.length > 0) return staffList;
        return currentUser ? [currentUser] : [{ id: 'CSH06', name: 'Clinton Weisei', role: 'admin' }];
    }, [staffList, currentUser]);

    const logs = Array.isArray(workforce.logs) ? workforce.logs : [];
    const activeMyShift = currentUser
        ? logs.find(l => String(l.staffId) === String(currentUser.id) && !l.clockOut)
        : null;

    const handleClockIn = (member) => {
        const target = member || currentUser;
        if (!target) return;
        const already = logs.find(l => String(l.staffId) === String(target.id) && !l.clockOut);
        if (already) { showToast(`${target.name} is already clocked in.`); return; }
        const entry = {
            id: `ATT-${Date.now()}`,
            staffId: target.id,
            staffName: target.name,
            role: target.role || 'cashier',
            branchName: activeBranchName,
            date: new Date().toISOString().slice(0, 10),
            clockIn: new Date().toISOString(),
            breakStart: null,
            breakMinutes: 0,
            clockOut: null,
            totalMinutes: 0
        };
        persistWorkforce({ ...workforce, logs: [entry, ...logs] });
        if (window.promoEngine) window.promoEngine.logSecurityAudit('STAFF_CLOCK_IN', 'info', target.name, { branch: activeBranchName });
        showToast(`${target.name} clocked in.`);
    };

    const handleToggleBreak = (logEntry) => {
        const nowIso = new Date().toISOString();
        const nextLogs = logs.map(l => {
            if (l.id !== logEntry.id) return l;
            if (!l.breakStart) return { ...l, breakStart: nowIso };
            const added = Math.max(1, Math.round((Date.now() - new Date(l.breakStart).getTime()) / 60000));
            return { ...l, breakStart: null, breakMinutes: Number(l.breakMinutes || 0) + added };
        });
        persistWorkforce({ ...workforce, logs: nextLogs });
        showToast(logEntry.breakStart ? 'Returned from break.' : 'Break started.');
    };

    const handleClockOut = (logEntry) => {
        const nowMs = Date.now();
        const extraBreak = logEntry.breakStart ? Math.round((nowMs - new Date(logEntry.breakStart).getTime()) / 60000) : 0;
        const totalBreak = Number(logEntry.breakMinutes || 0) + extraBreak;
        const rawMins = Math.max(1, Math.round((nowMs - new Date(logEntry.clockIn).getTime()) / 60000));
        const workedMins = Math.max(0, rawMins - totalBreak);
        const nextLogs = logs.map(l => l.id === logEntry.id
            ? { ...l, clockOut: new Date(nowMs).toISOString(), breakStart: null, breakMinutes: totalBreak, totalMinutes: workedMins }
            : l);
        persistWorkforce({ ...workforce, logs: nextLogs });
        if (window.promoEngine) window.promoEngine.logSecurityAudit('STAFF_CLOCK_OUT', 'info', logEntry.staffName, { workedMinutes: workedMins });
        showToast(`${logEntry.staffName} clocked out (${(workedMins / 60).toFixed(1)} hrs).`);
    };

    const SHIFT_OPTIONS = ['Off', 'Morning (07-15)', 'Mid (10-18)', 'Evening (13-21)'];
    const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const setScheduleCell = (staffId, day, shiftVal) => {
        const sched = { ...(workforce.schedules || {}) };
        sched[staffId] = { ...(sched[staffId] || {}), [day]: shiftVal };
        persistWorkforce({ ...workforce, schedules: sched });
    };

    const cfg = workforce.commissionConfig || DEFAULT_STATE.commissionConfig;
    const updateCommissionCfg = (field, val) => {
        const num = Math.max(0, parseFloat(val) || 0);
        persistWorkforce({ ...workforce, commissionConfig: { ...cfg, [field]: num } });
    };

    // Compute live commissions from synced sales history
    const commissionRows = React.useMemo(() => {
        const sales = Array.isArray(history) ? history : [];
        const byName = new Map();
        roster.forEach(s => byName.set(String(s.name).toLowerCase(), {
            id: s.id, name: s.name, role: s.role || 'cashier', orders: 0, salesTotal: 0, hoursWorked: 0
        }));
        sales.forEach(tx => {
            if (tx.status === 'refunded' || tx.type === 'refund') return;
            const key = String(tx.cashier || '').trim().toLowerCase();
            if (!key) return;
            if (!byName.has(key)) byName.set(key, { id: '-', name: tx.cashier, role: 'cashier', orders: 0, salesTotal: 0, hoursWorked: 0 });
            const row = byName.get(key);
            row.orders += 1;
            row.salesTotal += Math.max(0, Number(tx.total || 0) - Number(tx.refundedAmount || 0));
        });
        logs.forEach(l => {
            const key = String(l.staffName || '').trim().toLowerCase();
            if (byName.has(key)) byName.get(key).hoursWorked += Number(l.totalMinutes || 0) / 60;
        });
        return Array.from(byName.values()).map(r => {
            const baseComm = Math.round((r.salesTotal * (Number(cfg.ratePct || 0) / 100)) * 100) / 100;
            const bonus = (Number(cfg.targetBonusThreshold || 0) > 0 && r.salesTotal >= Number(cfg.targetBonusThreshold))
                ? Number(cfg.targetBonusAmount || 0)
                : 0;
            return { ...r, baseComm, bonus, totalPayout: baseComm + bonus };
        }).sort((a, b) => b.salesTotal - a.salesTotal);
    }, [history, roster, logs, cfg]);

    const totalCommissionPayout = commissionRows.reduce((s, r) => s + r.totalPayout, 0);
    const activeShiftCount = logs.filter(l => !l.clockOut).length;

    const handleExportPdf = async () => {
        if (!window.opsSync) return;
        try {
            await window.opsSync.downloadEmeraldReportPdf({
                title: 'Staff Attendance & Commissions Summary',
                subtitle: 'Certified Payroll Bonus & Shift Hours Schedule',
                filename: `FreshMart-Commissions-${new Date().toISOString().slice(0, 10)}`,
                branchName: activeBranchName,
                periodLabel: `${cfg.ratePct}% COMM`,
                stampStatus: 'PAYROLL VERIFIED',
                kpis: [
                    { label: 'Active Staff', value: String(roster.length) },
                    { label: 'Clocked In Now', value: String(activeShiftCount) },
                    { label: 'Comm. Rate', value: `${cfg.ratePct}%` },
                    { label: 'Total Payout', value: fmt(totalCommissionPayout) }
                ],
                columns: [
                    { label: 'Staff Member', key: 'name', width: 150 },
                    { label: 'Orders', key: 'orders', width: 55, align: 'right' },
                    { label: 'Hours', key: 'hours', width: 55, align: 'right' },
                    { label: 'Sales Total', key: 'sales', width: 110, align: 'right' },
                    { label: 'Total Comm.', key: 'comm', width: 110, align: 'right' }
                ],
                rows: commissionRows.map(r => ({
                    name: `${r.name} (${r.role})`,
                    orders: String(r.orders),
                    hours: r.hoursWorked.toFixed(1),
                    sales: fmt(r.salesTotal),
                    comm: fmt(r.totalPayout)
                })),
                summaryLines: [
                    { label: 'Target Bonus Threshold', value: fmt(cfg.targetBonusThreshold) },
                    { label: 'Total Commission & Bonus Payout', value: fmt(totalCommissionPayout), highlight: true }
                ]
            });
            showToast('Downloaded emerald PDF payroll report with corporate seal.');
        } catch (err) {
            showToast(err?.message || 'PDF export failed.');
        }
    };

    const handleExportCsv = () => {
        if (!window.opsSync) return;
        window.opsSync.downloadCsvReport(
            `FreshMart-Commissions-${new Date().toISOString().slice(0, 10)}`,
            ['Staff', 'Role', 'Orders', 'Hours Worked', 'Sales (KES)', 'Base Commission', 'Bonus', 'Total Payout'],
            commissionRows.map(r => [r.name, r.role, r.orders, r.hoursWorked.toFixed(2), r.salesTotal.toFixed(2), r.baseComm.toFixed(2), r.bonus.toFixed(2), r.totalPayout.toFixed(2)])
        );
        showToast('Exported commissions CSV.');
    };

    return (
        <div className="h-full overflow-y-auto bg-slate-50 custom-scrollbar p-4 sm:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                    <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-xl bg-emerald-800 text-white flex items-center justify-center shrink-0">
                            <div className="icon-clock text-xl"></div>
                        </div>
                        <div>
                            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">Staff Workforce &amp; Commissions</h1>
                            <p className="text-xs text-slate-500 mt-0.5">{activeShiftCount} clocked in · {roster.length} staff members · {activeBranchName}</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {activeMyShift ? (
                            <button type="button" onClick={() => handleClockOut(activeMyShift)} className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                                <div className="icon-log-out text-xs"></div><span>Clock Out ({currentUser?.name?.split(' ')[0]})</span>
                            </button>
                        ) : (
                            <button type="button" onClick={() => handleClockIn(currentUser)} className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                                <div className="icon-log-in text-xs"></div><span>Clock In Now</span>
                            </button>
                        )}
                        <button type="button" onClick={handleExportPdf} className="px-3 py-2 bg-emerald-900 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-file-down text-xs"></div><span>Emerald PDF</span>
                        </button>
                        <button type="button" onClick={handleExportCsv} className="px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-download text-xs"></div><span>CSV</span>
                        </button>
                    </div>
                </div>

                {notice && (
                    <div className="px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">{notice}</div>
                )}

                {/* Sub-tabs */}
                <div className="inline-flex bg-slate-200/80 p-1 rounded-xl gap-1">
                    {[
                        { id: 'clock', label: 'Time Clock', icon: 'clock' },
                        { id: 'schedules', label: 'Shift Schedules', icon: 'calendar-days' },
                        { id: 'commissions', label: 'Sales Commissions', icon: 'badge-percent' }
                    ].map(t => (
                        <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                            <div className={`icon-${t.icon} text-xs`}></div><span>{t.label}</span>
                        </button>
                    ))}
                </div>

                {tab === 'clock' && (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-extrabold text-slate-900">Attendance &amp; Break Log</h2>
                                <p className="text-xs text-slate-500">Live clock-in/out records synced to SQLite</p>
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                                    <tr>
                                        <th className="px-4 text-left">Staff</th>
                                        <th className="px-3 text-left">Date</th>
                                        <th className="px-3 text-left">Clock In</th>
                                        <th className="px-3 text-left">Clock Out</th>
                                        <th className="px-3 text-right">Break (m)</th>
                                        <th className="px-3 text-right">Hours</th>
                                        <th className="px-4 text-right">Status / Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {logs.slice(0, 60).map(l => {
                                        const liveMins = l.clockOut
                                            ? l.totalMinutes
                                            : Math.max(0, Math.round((nowTick - new Date(l.clockIn).getTime()) / 60000) - Number(l.breakMinutes || 0));
                                        return (
                                            <tr key={l.id}>
                                                <td className="px-4 font-bold text-slate-900">{l.staffName} <span className="text-[10px] font-normal uppercase text-slate-400">({l.role})</span></td>
                                                <td className="px-3 font-checkout-mono text-slate-600">{l.date}</td>
                                                <td className="px-3 font-checkout-mono">{new Date(l.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                                                <td className="px-3 font-checkout-mono">{l.clockOut ? new Date(l.clockOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                                                <td className="px-3 text-right font-checkout-mono">{l.breakMinutes || 0}</td>
                                                <td className="px-3 text-right font-checkout-mono font-bold">{(liveMins / 60).toFixed(1)}h</td>
                                                <td className="px-4 text-right space-x-1">
                                                    {!l.clockOut ? (
                                                        <>
                                                            <button type="button" onClick={() => handleToggleBreak(l)} className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${l.breakStart ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 text-slate-800'}`}>
                                                                {l.breakStart ? 'End Break' : 'Break'}
                                                            </button>
                                                            <button type="button" onClick={() => handleClockOut(l)} className="px-2 py-0.5 rounded bg-rose-700 text-white text-[10px] font-bold cursor-pointer">
                                                                Clock Out
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">Completed</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {logs.length === 0 && (
                                        <tr><td colSpan={7} className="py-8 text-center text-slate-400">No attendance punches yet. Click &ldquo;Clock In Now&rdquo; above to begin tracking shifts.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {tab === 'schedules' && (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-200">
                            <h2 className="text-sm font-extrabold text-slate-900">Weekly Shift Roster</h2>
                            <p className="text-xs text-slate-500">Assign Morning, Mid, Evening, or Off shifts across the store team</p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                                    <tr>
                                        <th className="px-4 text-left">Staff Member</th>
                                        {DAYS.map(d => <th key={d} className="px-2 text-center">{d}</th>)}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {roster.map(s => (
                                        <tr key={s.id}>
                                            <td className="px-4 font-bold text-slate-900 whitespace-nowrap">{s.name} <span className="text-[10px] text-slate-400 uppercase">{s.role}</span></td>
                                            {DAYS.map(d => {
                                                const val = workforce.schedules?.[s.id]?.[d] || 'Off';
                                                return (
                                                    <td key={d} className="px-1.5 text-center">
                                                        <select
                                                            value={val}
                                                            onChange={(e) => setScheduleCell(s.id, d, e.target.value)}
                                                            className={`text-[10px] font-bold rounded px-1.5 py-1 border outline-none cursor-pointer ${val === 'Off' ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-emerald-50 border-emerald-300 text-emerald-900'}`}
                                                        >
                                                            {SHIFT_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                                        </select>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {tab === 'commissions' && (
                    <div className="space-y-4">
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            <label className="space-y-1">
                                <span className="font-bold text-slate-700">Flat Commission Rate (%)</span>
                                <input type="number" step="0.1" min="0" value={cfg.ratePct} onChange={(e) => updateCommissionCfg('ratePct', e.target.value)} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-checkout-mono font-bold" />
                            </label>
                            <label className="space-y-1">
                                <span className="font-bold text-slate-700">Bonus Sales Target (KES)</span>
                                <input type="number" step="1000" min="0" value={cfg.targetBonusThreshold} onChange={(e) => updateCommissionCfg('targetBonusThreshold', e.target.value)} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-checkout-mono font-bold" />
                            </label>
                            <label className="space-y-1">
                                <span className="font-bold text-slate-700">Target Hit Bonus (KES)</span>
                                <input type="number" step="100" min="0" value={cfg.targetBonusAmount} onChange={(e) => updateCommissionCfg('targetBonusAmount', e.target.value)} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-checkout-mono font-bold" />
                            </label>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                                <div>
                                    <h2 className="text-sm font-extrabold text-slate-900">Commission Payout Ledger</h2>
                                    <p className="text-xs text-slate-500">Total accrued payout: <strong className="font-checkout-mono text-emerald-700">{fmt(totalCommissionPayout)}</strong></p>
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs pos-dense">
                                    <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                                        <tr>
                                            <th className="px-4 text-left">Staff</th>
                                            <th className="px-3 text-right">Orders</th>
                                            <th className="px-3 text-right">Hours</th>
                                            <th className="px-3 text-right">Net Sales</th>
                                            <th className="px-3 text-right">Base Comm.</th>
                                            <th className="px-3 text-right">Bonus</th>
                                            <th className="px-4 text-right">Total Payout</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {commissionRows.map(r => (
                                            <tr key={r.name}>
                                                <td className="px-4 font-bold text-slate-900">{r.name} <span className="text-[10px] text-slate-400 uppercase">({r.role})</span></td>
                                                <td className="px-3 text-right font-checkout-mono">{r.orders}</td>
                                                <td className="px-3 text-right font-checkout-mono">{r.hoursWorked.toFixed(1)}h</td>
                                                <td className="px-3 text-right font-checkout-mono">{fmt(r.salesTotal)}</td>
                                                <td className="px-3 text-right font-checkout-mono">{fmt(r.baseComm)}</td>
                                                <td className="px-3 text-right font-checkout-mono text-indigo-700">{fmt(r.bonus)}</td>
                                                <td className="px-4 text-right font-checkout-mono font-black text-emerald-700">{fmt(r.totalPayout)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
