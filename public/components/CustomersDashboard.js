function CustomersDashboard({
    customers = [],
    setCustomers,
    history = [],
    debtors = [],
    setDebtors,
    onCollectDebtorPayment,
    currentUser = null,
    formatPrice
}) {
    const [activeSubTab, setActiveSubTab] = React.useState('directory'); // 'directory' | 'reminders' | 'loyalty'
    const [searchQuery, setSearchQuery] = React.useState('');
    const [tierFilter, setTierFilter] = React.useState('all');
    const [sortBy, setSortBy] = React.useState('spend'); // 'spend' | 'points' | 'credit' | 'name'
    const [notice, setNotice] = React.useState(null);

    const [selectedCustomerId, setSelectedCustomerId] = React.useState(null);
    const [showEditor, setShowEditor] = React.useState(false);
    const [editingCustomer, setEditingCustomer] = React.useState(null);
    const [pendingDeleteId, setPendingDeleteId] = React.useState(null);

    const [pointsDelta, setPointsDelta] = React.useState('50');
    const [payingDebtor, setPayingDebtor] = React.useState(null);
    const [payAmount, setPayAmount] = React.useState('');
    const [payMethod, setPayMethod] = React.useState('M-Pesa');

    // Unified loyalty rules shared across CRM, Settings, Checkout & PaymentModal
    const [loyaltyRules, setLoyaltyRules] = React.useState(() => {
        if (typeof getLoyaltyRules === 'function') return getLoyaltyRules();
        try {
            const raw = localStorage.getItem('smartshop_loyalty_rules');
            if (raw) return JSON.parse(raw);
        } catch {}
        return {
            spendPerPoint: 100,
            kesPerPointRedeem: 1,
            minRedeemPoints: 20,
            maxRedeemPercent: 50,
            welcomePoints: 25,
            visitBonusEvery: 5,
            visitBonusPoints: 30,
            highSpendThreshold: 5000,
            highSpendBonusPoints: 40,
            silverMin: 200,
            goldMin: 600,
            vipMin: 1500,
            silverMinSpend: 20000,
            goldMinSpend: 60000,
            vipMinSpend: 150000,
            bronzeMultiplier: 1.0,
            silverMultiplier: 1.25,
            goldMultiplier: 1.5,
            vipMultiplier: 2.0,
            tierMode: 'either',
            autoRecalcFromHistory: true
        };
    });

    const saveLoyaltyRules = (next) => {
        const saved = typeof saveLoyaltyRulesConfig === 'function' ? saveLoyaltyRulesConfig(next) : next;
        setLoyaltyRules(saved);
        if (typeof saveLoyaltyRulesConfig !== 'function') {
            try { localStorage.setItem('smartshop_loyalty_rules', JSON.stringify(saved)); } catch {}
        }
        setNotice({ ok: true, text: 'Automated loyalty rules & reward tiers saved and recalculated.' });
    };

    const handleResetLoyaltyDefaults = () => {
        const defaults = typeof DEFAULT_LOYALTY_RULES !== 'undefined' ? { ...DEFAULT_LOYALTY_RULES } : loyaltyRules;
        saveLoyaltyRules(defaults);
        setNotice({ ok: true, text: 'Loyalty rules restored to FreshMart defaults.' });
    };

    const fmt = (val) => typeof formatPrice === 'function' ? formatPrice(val) : `KES ${Math.round(Number(val) || 0).toLocaleString('en-KE')}`;
    const safeDate = (val) => {
        if (!val) return '—';
        const d = new Date(val);
        return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-KE', { dateStyle: 'medium' });
    };
    const isManagerOrAdmin = typeof canPerformAction === 'function' ? canPerformAction(currentUser, 'manage-customers') : true;

    const getTier = (points, totalSpend = 0) => {
        if (typeof resolveCustomerTier === 'function') return resolveCustomerTier(points, totalSpend, loyaltyRules);
        const pts = Number(points || 0);
        if (pts >= Number(loyaltyRules.vipMin || 1500)) return 'VIP';
        if (pts >= Number(loyaltyRules.goldMin || 600)) return 'Gold';
        if (pts >= Number(loyaltyRules.silverMin || 200)) return 'Silver';
        return 'Bronze';
    };

    const tierColor = (tier) => {
        if (tier === 'VIP') return 'text-amber-800 bg-amber-100';
        if (tier === 'Gold') return 'text-yellow-800 bg-yellow-100';
        if (tier === 'Silver') return 'text-slate-700 bg-slate-200';
        return 'text-orange-800 bg-orange-100';
    };

    const tierAccentBorder = (tier) => {
        if (tier === 'VIP') return 'border-amber-400';
        if (tier === 'Gold') return 'border-yellow-400';
        if (tier === 'Silver') return 'border-slate-300';
        return 'border-orange-300';
    };

    const getCustomerTxHistory = React.useCallback((cust) => {
        if (!cust) return [];
        const cId = String(cust.id || '');
        const cName = String(cust.name || '').toLowerCase();
        const cPhone = String(cust.phone || '').replace(/[^\d]/g, '').slice(-9);
        return (history || []).filter(tx => {
            if (!tx) return false;
            if (cId && String(tx.customerId || '') === cId) return true;
            if (cName && cName !== 'walk-in customer' && String(tx.customerName || '').toLowerCase() === cName) return true;
            const txPhone = String(tx.customerPhone || tx.mpesaPhone || '').replace(/[^\d]/g, '').slice(-9);
            return cPhone && cPhone.length >= 8 && txPhone === cPhone;
        }).sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
    }, [history]);

    const enrichedCustomers = React.useMemo(() => {
        return (Array.isArray(customers) ? customers : []).map(c => {
            const txs = getCustomerTxHistory(c);
            const calc = typeof calculateCustomerLoyaltyFromHistory === 'function'
                ? calculateCustomerLoyaltyFromHistory(c, txs, loyaltyRules)
                : {
                    txCount: txs.filter(t => t.status !== 'refunded').length,
                    totalSpend: txs.filter(t => t.status !== 'refunded').reduce((s, t) => s + Number(t.total || 0), 0),
                    avgBasket: 0,
                    lastVisit: txs[0]?.date || c.lastVisit || null,
                    welcomeBonus: Number(loyaltyRules.welcomePoints || 0),
                    basePoints: 0,
                    multiplierBonus: 0,
                    visitBonus: 0,
                    highSpendBonus: 0,
                    highSpendTxCount: 0,
                    redeemedPoints: 0,
                    manualAdjustment: Number(c.loyaltyAdjustment || 0),
                    calculatedPoints: Number(c.points || 0),
                    storedPoints: Number(c.points || 0),
                    effectivePoints: Number(c.points || 0),
                    pointsDiff: 0,
                    tier: getTier(c.points || 0, 0),
                    multiplier: 1,
                    perks: '',
                    nextTier: null,
                    progressPct: 0,
                    pointsToNext: 0,
                    spendToNext: 0,
                    rewardValueKes: Number(c.points || 0) * Number(loyaltyRules.kesPerPointRedeem || 1)
                };

            return {
                ...c,
                ...calc,
                points: calc.effectivePoints,
                tier: calc.tier,
                storedTier: c.tier || 'Bronze',
                tierChanged: calc.tier !== (c.tier || getTier(calc.storedPoints, 0)),
                creditBalance: Number(c.creditBalance || 0)
            };
        });
    }, [customers, getCustomerTxHistory, loyaltyRules]);

    const selectedCustomer = React.useMemo(
        () => enrichedCustomers.find(c => c.id === selectedCustomerId) || null,
        [enrichedCustomers, selectedCustomerId]
    );

    const outOfSyncCount = React.useMemo(
        () => enrichedCustomers.filter(c => c.pointsDiff !== 0 || c.tierChanged).length,
        [enrichedCustomers]
    );

    const getDebtorStatus = (d) => {
        if (!d) return 'paid';
        if (Number(d.amount || 0) <= 0 || d.status === 'paid') return 'paid';
        if (d.due) {
            const dueMs = new Date(d.due).setHours(23, 59, 59, 999);
            if (!Number.isNaN(dueMs) && dueMs < Date.now()) return 'overdue';
        }
        return d.status === 'overdue' ? 'overdue' : 'active';
    };

    const getDaysOverdue = (due) => {
        if (!due) return 0;
        const diff = Math.floor((Date.now() - new Date(due).getTime()) / 86400000);
        return diff > 0 ? diff : 0;
    };

    const unpaidDebtors = React.useMemo(
        () => (Array.isArray(debtors) ? debtors : []).filter(d => getDebtorStatus(d) !== 'paid'),
        [debtors]
    );

    const kpis = React.useMemo(() => {
        const totalPoints = enrichedCustomers.reduce((s, c) => s + Number(c.points || 0), 0);
        const loyaltyMembers = enrichedCustomers.filter(c => Number(c.points || 0) > 0).length;
        const repeatBuyers = enrichedCustomers.filter(c => c.txCount >= 2).length;
        const creditTotal = unpaidDebtors.reduce((s, d) => s + Number(d.amount || 0), 0);
        const overdueCount = unpaidDebtors.filter(d => getDebtorStatus(d) === 'overdue').length;
        return {
            total: enrichedCustomers.length,
            loyaltyMembers,
            totalPoints,
            repeatBuyers,
            creditTotal,
            overdueCount
        };
    }, [enrichedCustomers, unpaidDebtors]);

    const filteredCustomers = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const rows = enrichedCustomers.filter(c => {
            if (tierFilter !== 'all' && String(c.tier || 'Bronze').toLowerCase() !== tierFilter) return false;
            if (!q) return true;
            return `${c.name || ''} ${c.phone || ''} ${c.email || ''} ${c.id || ''} ${c.kraPin || c.taxPin || ''}`.toLowerCase().includes(q);
        });
        return rows.slice().sort((a, b) => {
            if (sortBy === 'points') return b.points - a.points;
            if (sortBy === 'credit') return b.creditBalance - a.creditBalance;
            if (sortBy === 'name') return String(a.name || '').localeCompare(String(b.name || ''));
            return b.totalSpend - a.totalSpend;
        });
    }, [enrichedCustomers, searchQuery, tierFilter, sortBy]);

    const copyText = (txt, label = 'Message copied.') => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).catch(() => {});
        } else {
            const ta = document.createElement('textarea');
            ta.value = txt;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); } catch {}
            ta.remove();
        }
        setNotice({ ok: true, text: label });
    };

    const handleSyncAllFromHistory = () => {
        if (!setCustomers) return;
        const byId = new Map(enrichedCustomers.map(c => [c.id, c]));
        let updated = 0;
        setCustomers(prev => (prev || []).map(c => {
            const calc = byId.get(c.id);
            if (!calc) return c;
            const nextPts = calc.calculatedPoints;
            const nextTier = getTier(nextPts, calc.totalSpend);
            if (Number(c.points || 0) !== nextPts || (c.tier || 'Bronze') !== nextTier) {
                updated += 1;
                return { ...c, points: nextPts, tier: nextTier, lastVisit: calc.lastVisit || c.lastVisit || null };
            }
            return c;
        }));
        setNotice({
            ok: true,
            text: updated > 0
                ? `Synced ${updated} customer profile(s) with purchase-history loyalty points & reward tiers.`
                : 'All customer points & reward tiers are already up to date with purchase history.'
        });
    };

    const handleOpenNew = () => {
        setEditingCustomer({
            id: `CUST-${Date.now().toString().slice(-5)}`,
            name: '',
            phone: '',
            email: '',
            address: '',
            kraPin: '',
            creditLimit: 20000,
            creditBalance: 0,
            points: Number(loyaltyRules.welcomePoints || 0),
            loyaltyAdjustment: 0
        });
        setShowEditor(true);
    };

    const handleSaveCustomer = (e) => {
        e.preventDefault();
        if (!setCustomers) return;
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) return;
        const enteredPoints = Math.max(0, parseInt(fd.get('points'), 10) || 0);
        const existingMatch = enrichedCustomers.find(c => c.id === editingCustomer.id);
        const manualAdj = existingMatch
            ? Number(existingMatch.manualAdjustment || 0) + (enteredPoints - Number(existingMatch.calculatedPoints || 0))
            : Math.max(0, enteredPoints - Number(loyaltyRules.welcomePoints || 0));
        const nextTier = getTier(enteredPoints, existingMatch?.totalSpend || 0);
        const updated = {
            ...editingCustomer,
            name,
            phone: String(fd.get('phone') || '').trim(),
            email: String(fd.get('email') || '').trim(),
            address: String(fd.get('address') || '').trim(),
            kraPin: String(fd.get('kraPin') || '').trim().toUpperCase(),
            taxPin: String(fd.get('kraPin') || '').trim().toUpperCase(),
            creditLimit: Math.max(0, Number(fd.get('creditLimit') || 0)),
            points: enteredPoints,
            tier: nextTier,
            loyaltyAdjustment: manualAdj
        };
        setCustomers(prev => {
            const exists = (prev || []).some(c => c.id === updated.id);
            return exists ? prev.map(c => c.id === updated.id ? updated : c) : [updated, ...(prev || [])];
        });
        setShowEditor(false);
        setEditingCustomer(null);
        setNotice({ ok: true, text: `Saved customer "${updated.name}" (${updated.tier} · ${updated.points} pts).` });
    };

    const handleAdjustPoints = (cust, delta) => {
        if (!setCustomers || !cust) return;
        const amount = parseInt(pointsDelta, 10) || 0;
        if (amount <= 0) return;
        const signed = delta > 0 ? amount : -amount;
        const nextPts = Math.max(0, Number(cust.points || 0) + signed);
        const actualDelta = nextPts - Number(cust.points || 0);
        const nextAdj = Number(cust.manualAdjustment || 0) + actualDelta;
        const nextTier = getTier(nextPts, cust.totalSpend || 0);
        setCustomers(prev => prev.map(c => c.id === cust.id ? { ...c, points: nextPts, tier: nextTier, loyaltyAdjustment: nextAdj } : c));
        setNotice({ ok: true, text: `${signed > 0 ? 'Awarded' : 'Redeemed'} ${Math.abs(actualDelta)} pts for ${cust.name}. Balance: ${nextPts} pts (${nextTier}).` });
    };

    const handleRecordDebtorPayment = (e) => {
        e.preventDefault();
        if (!payingDebtor) return;
        const amt = Math.min(Number(payingDebtor.amount || 0), Math.max(0, parseFloat(payAmount) || 0));
        if (amt <= 0) return;
        if (typeof onCollectDebtorPayment === 'function') {
            onCollectDebtorPayment(payingDebtor.id, amt, payMethod);
        } else if (typeof setDebtors === 'function') {
            setDebtors(prev => prev.map(d => d.id === payingDebtor.id ? { ...d, amount: Math.max(0, Number(d.amount || 0) - amt), status: Number(d.amount || 0) - amt <= 0 ? 'paid' : d.status } : d));
        }
        setNotice({ ok: true, text: `Collected ${fmt(amt)} via ${payMethod} from ${payingDebtor.name}.` });
        setPayingDebtor(null);
        setPayAmount('');
    };

    const exportCsv = (filename, headers, dataRows) => {
        const csv = [headers, ...dataRows].map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    };

    const handleExportDebtorsCsv = () => {
        exportCsv(
            `freshmart-debtor-reminders-${new Date().toISOString().slice(0, 10)}.csv`,
            ['Debtor Name', 'Phone', 'Ref', 'Due Date', 'Days Overdue', 'Balance (KES)', 'Status'],
            unpaidDebtors.map(d => [d.name || '', d.phone || '', d.ref || '', d.due || '', getDaysOverdue(d.due), Math.round(Number(d.amount || 0)), getDebtorStatus(d)])
        );
        setNotice({ ok: true, text: 'Debtor reminders CSV downloaded.' });
    };

    const handleExportLoyaltyCsv = () => {
        exportCsv(
            `freshmart-loyalty-standings-${new Date().toISOString().slice(0, 10)}.csv`,
            ['Customer', 'Phone', 'Tier', 'Multiplier', 'Visits', 'Lifetime Spend (KES)', 'Welcome Pts', 'Base Pts', 'Tier Bonus Pts', 'Visit Bonus Pts', 'High-Spend Bonus Pts', 'Redeemed Pts', 'Manual Adj', 'Calculated Pts', 'Reward Value (KES)'],
            enrichedCustomers.map(c => [
                c.name, c.phone || '', c.tier, `${c.multiplier}x`, c.txCount, Math.round(c.totalSpend),
                c.welcomeBonus, c.basePoints, c.multiplierBonus, c.visitBonus, c.highSpendBonus, c.redeemedPoints,
                c.manualAdjustment, c.calculatedPoints, Math.round(c.rewardValueKes)
            ])
        );
        setNotice({ ok: true, text: 'Loyalty standings CSV downloaded.' });
    };

    return (
        <div className="h-full overflow-y-auto bg-slate-100/90 p-5 sm:p-6 custom-scrollbar dash-enter">
            <div className="max-w-[1600px] mx-auto space-y-5 pb-10">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-md shrink-0">
                            <div className="icon-users text-xl"></div>
                        </div>
                        <div>
                            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Customers, Loyalty &amp; Reminders</h2>
                            <p className="text-xs text-slate-500 mt-0.5">Automated purchase-history loyalty calculations, reward tiers, credit tracking, and WhatsApp/SMS reminders</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {isManagerOrAdmin && (
                            <button
                                type="button"
                                onClick={handleSyncAllFromHistory}
                                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                                <div className="icon-refresh-cw text-xs"></div>
                                <span>Recalculate from History{outOfSyncCount > 0 ? ` (${outOfSyncCount})` : ''}</span>
                            </button>
                        )}
                        <button type="button" onClick={handleExportDebtorsCsv} className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                            <div className="icon-download text-xs text-rose-600"></div>
                            <span>Export Reminders CSV</span>
                        </button>
                        <button type="button" onClick={handleOpenNew} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow-sm cursor-pointer whitespace-nowrap">
                            + Add Customer
                        </button>
                    </div>
                </div>

                {notice && (
                    <div className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between dash-modal-in ${notice.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                        <span>{notice.text}</span>
                        <button type="button" onClick={() => setNotice(null)} className="font-bold opacity-70 hover:opacity-100 cursor-pointer">Dismiss</button>
                    </div>
                )}

                {/* 6 KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
                    <div className="bg-slate-900 text-white rounded-2xl p-4 dash-card-rise dash-stagger-1 dash-card-hover">
                        <div className="text-[11px] font-semibold text-rose-200">Total Customers</div>
                        <div className="text-2xl font-extrabold font-checkout-mono tabular-nums mt-1.5">{kpis.total}</div>
                        <div className="text-[10px] text-rose-200/80 mt-1">CRM accounts</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-2 dash-card-hover">
                        <div className="text-[11px] font-semibold text-slate-500">Loyalty Members</div>
                        <div className="text-2xl font-extrabold font-checkout-mono tabular-nums text-indigo-700 mt-1.5">{kpis.loyaltyMembers}</div>
                        <div className="text-[10px] text-slate-400 mt-1">Active points holders</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-amber-200 dash-card-rise dash-stagger-3 dash-card-hover">
                        <div className="text-[11px] font-semibold text-amber-700">Points Pool</div>
                        <div className="text-2xl font-extrabold font-checkout-mono tabular-nums text-amber-700 mt-1.5">{kpis.totalPoints.toLocaleString('en-KE')}</div>
                        <div className="text-[10px] text-slate-400 mt-1">Worth {fmt(kpis.totalPoints * Number(loyaltyRules.kesPerPointRedeem || 1))}</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-4 dash-card-hover">
                        <div className="text-[11px] font-semibold text-slate-500">Repeat Buyers</div>
                        <div className="text-2xl font-extrabold font-checkout-mono tabular-nums text-emerald-700 mt-1.5">{kpis.repeatBuyers}</div>
                        <div className="text-[10px] text-slate-400 mt-1">2+ completed visits</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-5 dash-card-hover">
                        <div className="text-[11px] font-semibold text-slate-500">Credit Outstanding</div>
                        <div className="text-lg font-extrabold font-checkout-mono tabular-nums text-slate-900 mt-2 truncate">{fmt(kpis.creditTotal)}</div>
                        <div className="text-[10px] text-slate-400 mt-1">{unpaidDebtors.length} unpaid account(s)</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-rose-200 dash-card-rise dash-stagger-6 dash-card-hover">
                        <div className="text-[11px] font-semibold text-rose-700">Overdue Debtors</div>
                        <div className="text-2xl font-extrabold font-checkout-mono tabular-nums text-rose-600 mt-1.5">{kpis.overdueCount}</div>
                        <div className="text-[10px] text-slate-400 mt-1">Send reminders now</div>
                    </div>
                </div>

                {/* Sub-Tabs */}
                <div className="inline-flex flex-wrap bg-slate-200/80 p-1 rounded-xl gap-1">
                    {[
                        { id: 'directory', label: `CRM Directory (${filteredCustomers.length})`, icon: 'users' },
                        { id: 'reminders', label: `Debtor Reminders (${unpaidDebtors.length})`, icon: 'message-circle' },
                        { id: 'loyalty', label: 'Automated Loyalty & Tiers', icon: 'award' }
                    ].map(t => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveSubTab(t.id)}
                            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                                activeSubTab === t.id ? 'bg-white text-rose-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <div className={`icon-${t.icon} text-xs`}></div>
                            <span>{t.label}</span>
                        </button>
                    ))}
                </div>

                {/* DIRECTORY */}
                {activeSubTab === 'directory' && (
                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm dash-enter">
                        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search customer name, phone, email, KRA PIN..." className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs w-72" />
                            <div className="flex flex-wrap gap-2">
                                <select value={tierFilter} onChange={e => setTierFilter(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold">
                                    <option value="all">All Tiers</option>
                                    <option value="vip">VIP</option>
                                    <option value="gold">Gold</option>
                                    <option value="silver">Silver</option>
                                    <option value="bronze">Bronze</option>
                                </select>
                                <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold">
                                    <option value="spend">Sort: Total Spend</option>
                                    <option value="points">Sort: Loyalty Points</option>
                                    <option value="credit">Sort: Credit Balance</option>
                                    <option value="name">Sort: Name</option>
                                </select>
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3">Customer</th>
                                        <th className="px-4 py-3">Tier &amp; Multiplier</th>
                                        <th className="px-4 py-3 text-right">Points</th>
                                        <th className="px-4 py-3">Next Tier Progress</th>
                                        <th className="px-4 py-3 text-right">Visits</th>
                                        <th className="px-4 py-3 text-right">Total Spend</th>
                                        <th className="px-4 py-3 text-right">Credit Balance</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredCustomers.length === 0 ? (
                                        <tr><td colSpan="8" className="px-4 py-12 text-center text-slate-400">No customers match your filters.</td></tr>
                                    ) : filteredCustomers.map(c => {
                                        const greetMsg = `Hello ${c.name}, thank you for shopping at FreshMart Supermarket! Tier: ${c.tier} (${c.multiplier}x points). Balance: ${c.points} pts (worth ${fmt(c.rewardValueKes)}). Call +254792505624 for assistance.`;
                                        return (
                                            <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                                                <td className="px-4 py-3">
                                                    <div className="font-bold text-slate-900">{c.name}</div>
                                                    <div className="text-[10px] font-checkout-mono text-slate-500">{c.phone || 'No phone'}{c.email ? ` · ${c.email}` : ''}</div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-bold text-xs flex items-center gap-1.5">
                                                        <span className={`px-2 py-0.5 rounded-md text-[10px] ${tierColor(c.tier)}`}>{c.tier}</span>
                                                        <span className="font-checkout-mono text-[10px] text-slate-500">{c.multiplier}×</span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-right font-checkout-mono tabular-nums">
                                                    <div className="font-extrabold text-amber-700">{c.points.toLocaleString('en-KE')}</div>
                                                    {c.pointsDiff !== 0 && (
                                                        <div className="text-[10px] text-slate-400">
                                                            calc {c.calculatedPoints} ({c.pointsDiff > 0 ? `+${c.pointsDiff}` : c.pointsDiff})
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 min-w-[140px]">
                                                    {c.nextTier ? (
                                                        <div className="space-y-1">
                                                            <div className="flex justify-between text-[10px] font-checkout-mono text-slate-500">
                                                                <span>to {c.nextTier}</span>
                                                                <span>{c.progressPct}%</span>
                                                            </div>
                                                            <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                                                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${c.progressPct}%` }}></div>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="text-[11px] font-bold text-amber-700">Top Tier Reached</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right font-checkout-mono tabular-nums">{c.txCount}</td>
                                                <td className="px-4 py-3 text-right font-checkout-mono tabular-nums font-bold text-slate-900">{fmt(c.totalSpend)}</td>
                                                <td className={`px-4 py-3 text-right font-checkout-mono tabular-nums font-bold ${c.creditBalance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{fmt(c.creditBalance)}</td>
                                                <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                                                    <button type="button" onClick={() => setSelectedCustomerId(c.id)} className="px-2 py-1 bg-slate-900 text-white rounded-lg text-[11px] font-bold cursor-pointer">Profile</button>
                                                    {c.phone && typeof buildWhatsAppLink === 'function' && (
                                                        <a href={buildWhatsAppLink(c.phone, greetMsg)} target="_blank" rel="noopener noreferrer" className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold inline-block">WA</a>
                                                    )}
                                                    {c.phone && typeof buildSmsLink === 'function' && (
                                                        <a href={buildSmsLink(c.phone, greetMsg)} className="px-2 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-[11px] font-bold inline-block">SMS</a>
                                                    )}
                                                    {isManagerOrAdmin && (
                                                        <button type="button" onClick={() => { setEditingCustomer({ ...c, kraPin: c.kraPin || c.taxPin || '' }); setShowEditor(true); }} className="text-indigo-700 font-bold hover:underline px-1 cursor-pointer">Edit</button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* DEBTOR REMINDERS HUB */}
                {activeSubTab === 'reminders' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 dash-enter">
                        {unpaidDebtors.length === 0 ? (
                            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 text-xs">All customer credit accounts are fully settled!</div>
                        ) : unpaidDebtors.map(d => {
                            const st = getDebtorStatus(d);
                            const overdueDays = getDaysOverdue(d.due);
                            const reminderMsg = typeof buildDebtorReminderMessage === 'function'
                                ? buildDebtorReminderMessage(d)
                                : `Reminder from FreshMart: Balance KES ${d.amount} due ${d.due}. Pay Till 1878889.`;
                            return (
                                <div key={d.id} className={`bg-white rounded-2xl border p-5 space-y-3 dash-card-hover ${st === 'overdue' ? 'border-rose-300' : 'border-slate-200'}`}>
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="font-extrabold text-sm text-slate-900">{d.name}</div>
                                            <div className="text-[11px] font-checkout-mono text-slate-500">{d.phone || 'No mobile'} · {d.ref || 'Tab'}</div>
                                        </div>
                                        <span className={`text-[11px] font-bold ${st === 'overdue' ? 'text-rose-600' : 'text-amber-700'}`}>
                                            {st === 'overdue' ? `${overdueDays}d Overdue` : 'Active'}
                                        </span>
                                    </div>
                                    <div className="flex items-baseline justify-between pt-2 border-t border-slate-100">
                                        <span className="text-xs text-slate-500">Due {safeDate(d.due)}</span>
                                        <span className="text-xl font-extrabold font-checkout-mono tabular-nums text-rose-700">{fmt(d.amount)}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        <a href={typeof buildWhatsAppLink === 'function' ? buildWhatsAppLink(d.phone, reminderMsg) : '#'} target="_blank" rel="noopener noreferrer" className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold text-center">WhatsApp</a>
                                        <a href={typeof buildSmsLink === 'function' ? buildSmsLink(d.phone, reminderMsg) : '#'} className="flex-1 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold text-center">SMS</a>
                                        <button type="button" onClick={() => copyText(reminderMsg, `Copied reminder for ${d.name}.`)} className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer">Copy</button>
                                        {isManagerOrAdmin && (
                                            <button type="button" onClick={() => { setPayingDebtor(d); setPayAmount(String(d.amount)); }} className="w-full py-2 bg-slate-900 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer">Record Payment</button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* AUTOMATED LOYALTY RULES & REWARD TIERS */}
                {activeSubTab === 'loyalty' && (
                    <div className="space-y-5 dash-enter">
                        {/* Reward Tiers Strip */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                            {['Bronze', 'Silver', 'Gold', 'VIP'].map(tier => {
                                const info = typeof getTierDetails === 'function'
                                    ? getTierDetails(tier, loyaltyRules)
                                    : { name: tier, multiplier: 1, minPts: 0, minSpend: 0, perks: '' };
                                const count = enrichedCustomers.filter(c => c.tier === tier).length;
                                const pct = enrichedCustomers.length ? Math.round((count / enrichedCustomers.length) * 100) : 0;
                                return (
                                    <div key={tier} className={`bg-white rounded-2xl border p-5 space-y-3 ${tierAccentBorder(tier)}`}>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className={`px-2.5 py-0.5 rounded-md text-xs font-extrabold ${tierColor(tier)}`}>{tier}</span>
                                            <span className="font-checkout-mono tabular-nums text-sm font-black text-slate-900">{info.multiplier}× pts</span>
                                        </div>
                                        <div className="text-[11px] font-checkout-mono text-slate-600 space-y-0.5">
                                            <div>Min Points: <strong className="text-slate-900">{info.minPts.toLocaleString()}</strong></div>
                                            <div>Min Spend: <strong className="text-slate-900">{fmt(info.minSpend)}</strong></div>
                                        </div>
                                        <p className="text-[11px] text-slate-500 leading-snug">{info.perks}</p>
                                        <div className="pt-2 border-t border-slate-100 space-y-1">
                                            <div className="flex justify-between text-[11px] font-checkout-mono text-slate-600">
                                                <span>{count} member(s)</span>
                                                <span>{pct}%</span>
                                            </div>
                                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                                <div className="h-full bg-rose-500 rounded-full" style={{ width: `${pct}%` }}></div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Automated Rules Configuration */}
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                            <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                    <div>
                                        <h3 className="font-extrabold text-sm text-slate-900">Automated Calculation &amp; Bonus Rules</h3>
                                        <p className="text-[11px] text-slate-500">Synced live with checkout, Payment screen, and Settings dashboard</p>
                                    </div>
                                    <button type="button" onClick={handleResetLoyaltyDefaults} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer">
                                        Reset Defaults
                                    </button>
                                </div>

                                <div className="flex items-center justify-between gap-4 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
                                    <div>
                                        <div className="text-xs font-extrabold text-emerald-950">Auto-Calculate Points &amp; Tiers from Purchase History</div>
                                        <div className="text-[11px] text-emerald-800">Automatically computes base points, tier multipliers, visit &amp; big-basket bonuses minus redemptions</div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => saveLoyaltyRules({ ...loyaltyRules, autoRecalcFromHistory: !loyaltyRules.autoRecalcFromHistory })}
                                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${loyaltyRules.autoRecalcFromHistory ? 'bg-emerald-600' : 'bg-slate-300'}`}
                                    >
                                        <span className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${loyaltyRules.autoRecalcFromHistory ? 'translate-x-5' : ''}`}></span>
                                    </button>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">KES Spent per 1 Base Pt</label>
                                        <input type="number" min="1" value={loyaltyRules.spendPerPoint} onChange={e => saveLoyaltyRules({ ...loyaltyRules, spendPerPoint: Number(e.target.value) || 100 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">KES Value per 1 Pt</label>
                                        <input type="number" step="0.25" min="0.25" value={loyaltyRules.kesPerPointRedeem} onChange={e => saveLoyaltyRules({ ...loyaltyRules, kesPerPointRedeem: Number(e.target.value) || 1 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">Tier Qualification Mode</label>
                                        <select value={loyaltyRules.tierMode || 'either'} onChange={e => saveLoyaltyRules({ ...loyaltyRules, tierMode: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold bg-white">
                                            <option value="either">Points OR Spend</option>
                                            <option value="points">Points Only</option>
                                            <option value="spend">Lifetime Spend Only</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">Min Pts to Redeem</label>
                                        <input type="number" min="0" value={loyaltyRules.minRedeemPoints} onChange={e => saveLoyaltyRules({ ...loyaltyRules, minRedeemPoints: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">Max Bill % via Points</label>
                                        <input type="number" min="5" max="100" value={loyaltyRules.maxRedeemPercent} onChange={e => saveLoyaltyRules({ ...loyaltyRules, maxRedeemPercent: Number(e.target.value) || 50 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">Welcome Bonus (pts)</label>
                                        <input type="number" min="0" value={loyaltyRules.welcomePoints} onChange={e => saveLoyaltyRules({ ...loyaltyRules, welcomePoints: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">Visit Milestone (Every N)</label>
                                        <input type="number" min="0" value={loyaltyRules.visitBonusEvery} onChange={e => saveLoyaltyRules({ ...loyaltyRules, visitBonusEvery: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">Visit Bonus (pts)</label>
                                        <input type="number" min="0" value={loyaltyRules.visitBonusPoints} onChange={e => saveLoyaltyRules({ ...loyaltyRules, visitBonusPoints: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                    </div>
                                    <div>
                                        <label className="block font-bold text-slate-600 mb-1">High-Spend Bonus (pts)</label>
                                        <input type="number" min="0" value={loyaltyRules.highSpendBonusPoints} onChange={e => saveLoyaltyRules({ ...loyaltyRules, highSpendBonusPoints: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                    </div>
                                    <div className="col-span-2 sm:col-span-3">
                                        <label className="block font-bold text-slate-600 mb-1">High-Spend Single Receipt Trigger (KES)</label>
                                        <input type="number" min="0" step="500" value={loyaltyRules.highSpendThreshold} onChange={e => saveLoyaltyRules({ ...loyaltyRules, highSpendThreshold: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                    </div>
                                </div>
                            </div>

                            {/* Tier Thresholds & Multipliers */}
                            <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                                <h3 className="font-extrabold text-sm text-slate-900 border-b border-slate-100 pb-3">Tier Thresholds &amp; Earn Multipliers</h3>
                                <div className="space-y-3 text-xs">
                                    {[
                                        { label: 'Bronze', multKey: 'bronzeMultiplier', ptsKey: null, spendKey: null },
                                        { label: 'Silver', multKey: 'silverMultiplier', ptsKey: 'silverMin', spendKey: 'silverMinSpend' },
                                        { label: 'Gold', multKey: 'goldMultiplier', ptsKey: 'goldMin', spendKey: 'goldMinSpend' },
                                        { label: 'VIP', multKey: 'vipMultiplier', ptsKey: 'vipMin', spendKey: 'vipMinSpend' }
                                    ].map(t => (
                                        <div key={t.label} className="grid grid-cols-12 gap-2 items-center py-2 border-b border-slate-100 last:border-b-0">
                                            <div className="col-span-3 font-extrabold text-slate-900">{t.label}</div>
                                            <div className="col-span-3">
                                                <label className="block text-[10px] text-slate-400">Multiplier</label>
                                                <input type="number" step="0.25" min="1" value={loyaltyRules[t.multKey]} onChange={e => saveLoyaltyRules({ ...loyaltyRules, [t.multKey]: Number(e.target.value) || 1 })} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-checkout-mono font-bold" />
                                            </div>
                                            <div className="col-span-3">
                                                <label className="block text-[10px] text-slate-400">Min Pts</label>
                                                {t.ptsKey ? (
                                                    <input type="number" min="1" value={loyaltyRules[t.ptsKey]} onChange={e => saveLoyaltyRules({ ...loyaltyRules, [t.ptsKey]: Number(e.target.value) || 1 })} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-checkout-mono" />
                                                ) : (
                                                    <div className="px-2 py-1.5 text-slate-400 font-checkout-mono">0</div>
                                                )}
                                            </div>
                                            <div className="col-span-3">
                                                <label className="block text-[10px] text-slate-400">Min KES</label>
                                                {t.spendKey ? (
                                                    <input type="number" step="1000" min="1000" value={loyaltyRules[t.spendKey]} onChange={e => saveLoyaltyRules({ ...loyaltyRules, [t.spendKey]: Number(e.target.value) || 1000 })} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-checkout-mono" />
                                                ) : (
                                                    <div className="px-2 py-1.5 text-slate-400 font-checkout-mono">0</div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <p className="text-[10px] font-checkout-mono text-slate-400 pt-2">FreshMart CRM · Tel: +254792505624 · ***System Developed by clinton weisei***</p>
                            </div>
                        </div>

                        {/* Live Automated Calculation Audit Table */}
                        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h4 className="font-extrabold text-sm text-slate-900">Purchase-History Calculation Breakdown</h4>
                                    <p className="text-[11px] text-slate-500">Live preview of how every customer's points &amp; reward tier are computed from completed receipts</p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" onClick={handleExportLoyaltyCsv} className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-bold cursor-pointer">Export Loyalty CSV</button>
                                    {isManagerOrAdmin && (
                                        <button type="button" onClick={handleSyncAllFromHistory} className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer">Apply All ({outOfSyncCount} pending)</button>
                                    )}
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold">
                                        <tr>
                                            <th className="px-4 py-2.5">Customer</th>
                                            <th className="px-4 py-2.5 text-right">Visits</th>
                                            <th className="px-4 py-2.5 text-right">Spend</th>
                                            <th className="px-4 py-2.5 text-right">Base</th>
                                            <th className="px-4 py-2.5 text-right">Tier Bonus</th>
                                            <th className="px-4 py-2.5 text-right">Visit / Big</th>
                                            <th className="px-4 py-2.5 text-right">Redeemed</th>
                                            <th className="px-4 py-2.5 text-right">Calculated</th>
                                            <th className="px-4 py-2.5">Auto Tier</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-checkout-mono tabular-nums">
                                        {enrichedCustomers.map(c => (
                                            <tr key={c.id} className="hover:bg-slate-50">
                                                <td className="px-4 py-2.5 font-sans font-bold text-slate-900">{c.name}</td>
                                                <td className="px-4 py-2.5 text-right">{c.txCount}</td>
                                                <td className="px-4 py-2.5 text-right">{fmt(c.totalSpend)}</td>
                                                <td className="px-4 py-2.5 text-right">{c.basePoints}</td>
                                                <td className="px-4 py-2.5 text-right text-indigo-700">+{c.multiplierBonus}</td>
                                                <td className="px-4 py-2.5 text-right text-emerald-700">+{c.visitBonus + c.highSpendBonus}</td>
                                                <td className="px-4 py-2.5 text-right text-rose-600">-{c.redeemedPoints}</td>
                                                <td className="px-4 py-2.5 text-right font-extrabold text-amber-700">
                                                    {c.calculatedPoints}
                                                    {c.pointsDiff !== 0 && <span className="ml-1 text-[10px] text-slate-400">({c.pointsDiff > 0 ? `+${c.pointsDiff}` : c.pointsDiff})</span>}
                                                </td>
                                                <td className="px-4 py-2.5 font-sans">
                                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tierColor(c.tier)}`}>{c.tier}</span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* CUSTOMER PROFILE MODAL */}
                {selectedCustomer && (
                    <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4 backdrop-blur-xs" onClick={e => { if (e.target === e.currentTarget) setSelectedCustomerId(null); }}>
                        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden dash-modal-in">
                            <div className="bg-slate-900 px-5 py-4 text-white flex justify-between items-center">
                                <div>
                                    <h3 className="font-extrabold text-base">{selectedCustomer.name}</h3>
                                    <p className="text-xs text-rose-100 font-checkout-mono">{selectedCustomer.phone || 'No phone'} · Tier: {selectedCustomer.tier} ({selectedCustomer.multiplier}× pts)</p>
                                </div>
                                <button type="button" onClick={() => setSelectedCustomerId(null)} className="cursor-pointer"><div className="icon-x"></div></button>
                            </div>
                            <div className="p-5 space-y-4 text-xs max-h-[78vh] overflow-y-auto custom-scrollbar">
                                <div className="grid grid-cols-3 gap-2 text-center font-checkout-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl p-3">
                                    <div><div className="text-[10px] text-slate-500">Points</div><div className="font-extrabold text-amber-700 text-base">{selectedCustomer.points}</div><div className="text-[10px] text-slate-400">Worth {fmt(selectedCustomer.rewardValueKes)}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Lifetime Spend</div><div className="font-extrabold text-slate-900 text-sm">{fmt(selectedCustomer.totalSpend)}</div><div className="text-[10px] text-slate-400">Avg {fmt(selectedCustomer.avgBasket)}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Credit Due</div><div className="font-extrabold text-rose-600 text-sm">{fmt(selectedCustomer.creditBalance)}</div><div className="text-[10px] text-slate-400">{selectedCustomer.txCount} visit(s)</div></div>
                                </div>

                                {/* Automated Tier Progress */}
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
                                    <div className="flex justify-between font-bold text-slate-800">
                                        <span>Reward Tier: {selectedCustomer.tier}</span>
                                        <span className="font-checkout-mono text-amber-700">{selectedCustomer.nextTier ? `${selectedCustomer.progressPct}% to ${selectedCustomer.nextTier}` : 'Highest Tier Unlocked'}</span>
                                    </div>
                                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${selectedCustomer.progressPct}%` }}></div>
                                    </div>
                                    <p className="text-[11px] text-slate-500">{selectedCustomer.perks}</p>
                                    {selectedCustomer.nextTier && (
                                        <p className="text-[10px] font-checkout-mono text-slate-500">
                                            Need {selectedCustomer.pointsToNext} more pts{loyaltyRules.tierMode !== 'points' ? ` or ${fmt(selectedCustomer.spendToNext)} spend` : ''} for {selectedCustomer.nextTier}.
                                        </p>
                                    )}
                                </div>

                                {/* Automated Calculation Breakdown */}
                                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-1.5 font-checkout-mono tabular-nums text-[11px]">
                                    <div className="font-sans font-extrabold text-amber-900 mb-1">Automated Points Formula Breakdown</div>
                                    <div className="flex justify-between"><span>Welcome Bonus</span><span>+{selectedCustomer.welcomeBonus}</span></div>
                                    <div className="flex justify-between"><span>Base Purchase Points (Spend ÷ {loyaltyRules.spendPerPoint})</span><span>+{selectedCustomer.basePoints}</span></div>
                                    <div className="flex justify-between text-indigo-700"><span>Tier Multiplier Bonus ({selectedCustomer.multiplier}×)</span><span>+{selectedCustomer.multiplierBonus}</span></div>
                                    <div className="flex justify-between text-emerald-700"><span>Visit Milestone Bonus ({selectedCustomer.txCount} visits)</span><span>+{selectedCustomer.visitBonus}</span></div>
                                    <div className="flex justify-between text-emerald-700"><span>High-Spend Receipts ({selectedCustomer.highSpendTxCount}× ≥ {fmt(loyaltyRules.highSpendThreshold)})</span><span>+{selectedCustomer.highSpendBonus}</span></div>
                                    <div className="flex justify-between text-rose-600"><span>Points Redeemed in History</span><span>-{selectedCustomer.redeemedPoints}</span></div>
                                    {selectedCustomer.manualAdjustment !== 0 && (
                                        <div className="flex justify-between text-slate-700"><span>Manual Adjustments</span><span>{selectedCustomer.manualAdjustment > 0 ? `+${selectedCustomer.manualAdjustment}` : selectedCustomer.manualAdjustment}</span></div>
                                    )}
                                    <div className="flex justify-between font-extrabold text-amber-900 pt-1.5 border-t border-amber-200">
                                        <span>Total Calculated Balance</span>
                                        <span>{selectedCustomer.calculatedPoints} pts</span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                                    <input type="number" min="1" value={pointsDelta} onChange={e => setPointsDelta(e.target.value)} className="w-20 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-checkout-mono font-bold" />
                                    <button type="button" onClick={() => handleAdjustPoints(selectedCustomer, 1)} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold cursor-pointer">+ Award Points</button>
                                    <button type="button" onClick={() => handleAdjustPoints(selectedCustomer, -1)} className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold cursor-pointer">- Redeem</button>
                                </div>

                                <div>
                                    <h4 className="font-bold text-slate-900 mb-2">Recent Purchases</h4>
                                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-44 overflow-y-auto custom-scrollbar">
                                        {getCustomerTxHistory(selectedCustomer).length === 0 ? (
                                            <div className="p-4 text-center text-slate-400">No linked transactions yet.</div>
                                        ) : getCustomerTxHistory(selectedCustomer).slice(0, 10).map(tx => (
                                            <div key={tx.id} className="px-3 py-2 flex justify-between font-checkout-mono">
                                                <span>{tx.id} · {safeDate(tx.date)}{tx.status === 'refunded' ? ' (refunded)' : ''}</span>
                                                <span className="font-bold">{fmt(tx.total)}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {isManagerOrAdmin && pendingDeleteId === selectedCustomer.id ? (
                                    <div className="flex items-center justify-between bg-rose-50 border border-rose-200 rounded-xl p-3">
                                        <span className="font-bold text-rose-800">Delete customer record?</span>
                                        <div className="flex gap-2">
                                            <button type="button" onClick={() => setPendingDeleteId(null)} className="px-3 py-1 bg-white rounded-lg font-bold cursor-pointer">Cancel</button>
                                            <button type="button" onClick={() => { const name = selectedCustomer.name; setCustomers(prev => prev.filter(c => c.id !== selectedCustomer.id)); setSelectedCustomerId(null); setPendingDeleteId(null); setNotice({ ok: true, text: `Deleted customer "${name}".` }); }} className="px-3 py-1 bg-rose-600 text-white rounded-lg font-bold cursor-pointer">Confirm</button>
                                        </div>
                                    </div>
                                ) : isManagerOrAdmin ? (
                                    <button type="button" onClick={() => setPendingDeleteId(selectedCustomer.id)} className="text-rose-600 font-bold hover:underline cursor-pointer">Delete Customer</button>
                                ) : null}
                            </div>
                        </div>
                    </div>
                )}

                {/* ADD / EDIT CUSTOMER MODAL */}
                {showEditor && editingCustomer && (
                    <div className="fixed inset-0 bg-slate-950/65 z-[95] flex items-center justify-center p-4 backdrop-blur-xs" onClick={e => { if (e.target === e.currentTarget) setShowEditor(false); }}>
                        <form onSubmit={handleSaveCustomer} className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden dash-modal-in">
                            <div className="bg-slate-900 px-5 py-4 text-white flex justify-between items-center">
                                <h3 className="font-extrabold text-sm">{customers.some(c => c.id === editingCustomer.id) ? 'Edit Customer' : 'New Customer Account'}</h3>
                                <button type="button" onClick={() => setShowEditor(false)} className="cursor-pointer"><div className="icon-x"></div></button>
                            </div>
                            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
                                <div className="col-span-2">
                                    <label className="block font-bold text-slate-600 mb-1">Full Name *</label>
                                    <input name="name" defaultValue={editingCustomer.name} required className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-600 mb-1">Phone</label>
                                    <input name="phone" defaultValue={editingCustomer.phone} placeholder="+2547..." className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-600 mb-1">Email</label>
                                    <input name="email" type="email" defaultValue={editingCustomer.email} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-600 mb-1">KRA PIN</label>
                                    <input name="kraPin" defaultValue={editingCustomer.kraPin} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono uppercase" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-600 mb-1">Loyalty Points</label>
                                    <input name="points" type="number" min="0" defaultValue={editingCustomer.points || 0} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-600 mb-1">Credit Limit (KES)</label>
                                    <input name="creditLimit" type="number" min="0" defaultValue={editingCustomer.creditLimit || 20000} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-600 mb-1">Address</label>
                                    <input name="address" defaultValue={editingCustomer.address} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                                </div>
                                <div className="col-span-2 flex gap-2 pt-2">
                                    <button type="button" onClick={() => setShowEditor(false)} className="flex-1 py-2.5 bg-slate-100 text-slate-700 rounded-xl font-bold cursor-pointer">Cancel</button>
                                    <button type="submit" className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold cursor-pointer">Save Customer</button>
                                </div>
                            </div>
                        </form>
                    </div>
                )}

                {/* COLLECT DEBTOR PAYMENT MODAL */}
                {payingDebtor && (
                    <div className="fixed inset-0 bg-slate-950/65 z-[95] flex items-center justify-center p-4 backdrop-blur-xs" onClick={e => { if (e.target === e.currentTarget) setPayingDebtor(null); }}>
                        <form onSubmit={handleRecordDebtorPayment} className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden dash-modal-in">
                            <div className="bg-emerald-700 px-5 py-4 text-white flex justify-between items-center">
                                <h3 className="font-extrabold text-sm">Record Payment · {payingDebtor.name}</h3>
                                <button type="button" onClick={() => setPayingDebtor(null)} className="cursor-pointer"><div className="icon-x"></div></button>
                            </div>
                            <div className="p-5 space-y-3 text-xs">
                                <div>
                                    <label className="block font-bold text-slate-600 mb-1">Amount Collected (Max {fmt(payingDebtor.amount)})</label>
                                    <input type="number" step="0.01" min="1" max={payingDebtor.amount} value={payAmount} onChange={e => setPayAmount(e.target.value)} required className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-600 mb-1">Payment Method</label>
                                    <select value={payMethod} onChange={e => setPayMethod(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold">
                                        <option value="M-Pesa">M-Pesa</option>
                                        <option value="Cash">Cash</option>
                                        <option value="Bank Transfer">Bank Transfer</option>
                                        <option value="Card">Card</option>
                                    </select>
                                </div>
                                <div className="flex gap-2 pt-2">
                                    <button type="button" onClick={() => setPayingDebtor(null)} className="flex-1 py-2.5 bg-slate-100 rounded-xl font-bold cursor-pointer">Cancel</button>
                                    <button type="submit" className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl font-extrabold cursor-pointer">Confirm</button>
                                </div>
                            </div>
                        </form>
                    </div>
                )}

                <div className="text-center font-checkout-mono text-[11px] font-bold text-slate-400 pt-2">
                    FreshMart CRM &amp; Loyalty · Tel: +254792505624 · ***System Developed by clinton weisei***
                </div>
            </div>
        </div>
    );
}
