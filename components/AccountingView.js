function AccountingView({
    bankTotal = 0,
    cashTotal = 0,
    history = [],
    salesTotals = null,
    expenses = [],
    setExpenses,
    debtors = [],
    setDebtors,
    onCollectDebtorPayment
}) {
    const [tab, setTab] = React.useState('overview'); // overview | ledger | pl | expenses | ar | recon | lookup
    const [period, setPeriod] = React.useState('30d'); // today | 7d | 30d | month | all
    const [searchQuery, setSearchQuery] = React.useState('');
    const [ledgerFilter, setLedgerFilter] = React.useState('all');
    const [fiscalQuery, setFiscalQuery] = React.useState('');
    const [selectedFiscalTx, setSelectedFiscalTx] = React.useState(null);
    const [notice, setNotice] = React.useState('');

    // Persistent accounting extensions synced to SQLite via window.opsSync
    const opsHydratedRef = React.useRef(false);
    const [manualJournals, setManualJournals] = React.useState(() => {
        if (window.opsSync) return window.opsSync.opsLoadLocal('freshmart_manual_journals_v1', []);
        try {
            const parsed = JSON.parse(localStorage.getItem('freshmart_manual_journals_v1') || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch { return []; }
    });
    const [expenseMeta, setExpenseMeta] = React.useState(() => {
        if (window.opsSync) return window.opsSync.opsLoadLocal('freshmart_expense_meta_v1', {});
        try {
            const parsed = JSON.parse(localStorage.getItem('freshmart_expense_meta_v1') || '{}');
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch { return {}; }
    });
    const [debtorPayments, setDebtorPayments] = React.useState(() => {
        if (window.opsSync) return window.opsSync.opsLoadLocal('freshmart_debtor_payments_v1', []);
        try {
            const parsed = JSON.parse(localStorage.getItem('freshmart_debtor_payments_v1') || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch { return []; }
    });
    const [reconState, setReconState] = React.useState(() => {
        if (window.opsSync) return window.opsSync.opsLoadLocal('freshmart_recon_state_v1', { counts: {}, checkedIds: [], notes: '' });
        try {
            const parsed = JSON.parse(localStorage.getItem('freshmart_recon_state_v1') || '{}');
            return parsed && typeof parsed === 'object' ? parsed : { counts: {}, checkedIds: [], notes: '' };
        } catch { return { counts: {}, checkedIds: [], notes: '' }; }
    });

    React.useEffect(() => {
        let active = true;
        if (!window.opsSync) { opsHydratedRef.current = true; return; }
        (async () => {
            try {
                const [mj, em, dp, rs] = await Promise.all([
                    window.opsSync.opsFetchFromServer('manual_journals'),
                    window.opsSync.opsFetchFromServer('expense_meta'),
                    window.opsSync.opsFetchFromServer('debtor_payments'),
                    window.opsSync.opsFetchFromServer('recon_state')
                ]);
                if (!active) return;
                if (Array.isArray(mj)) { setManualJournals(mj); try { localStorage.setItem('freshmart_manual_journals_v1', JSON.stringify(mj)); } catch {} }
                if (em && typeof em === 'object' && !Array.isArray(em)) { setExpenseMeta(em); try { localStorage.setItem('freshmart_expense_meta_v1', JSON.stringify(em)); } catch {} }
                if (Array.isArray(dp)) { setDebtorPayments(dp); try { localStorage.setItem('freshmart_debtor_payments_v1', JSON.stringify(dp)); } catch {} }
                if (rs && typeof rs === 'object' && !Array.isArray(rs)) { setReconState(rs); try { localStorage.setItem('freshmart_recon_state_v1', JSON.stringify(rs)); } catch {} }
            } finally {
                if (active) opsHydratedRef.current = true;
            }
        })();
        return () => { active = false; };
    }, []);

    React.useEffect(() => {
        if (!opsHydratedRef.current) return;
        if (window.opsSync) window.opsSync.opsSave('manual_journals', 'freshmart_manual_journals_v1', manualJournals);
        else try { localStorage.setItem('freshmart_manual_journals_v1', JSON.stringify(manualJournals)); } catch {}
    }, [manualJournals]);
    React.useEffect(() => {
        if (!opsHydratedRef.current) return;
        if (window.opsSync) window.opsSync.opsSave('expense_meta', 'freshmart_expense_meta_v1', expenseMeta);
        else try { localStorage.setItem('freshmart_expense_meta_v1', JSON.stringify(expenseMeta)); } catch {}
    }, [expenseMeta]);
    React.useEffect(() => {
        if (!opsHydratedRef.current) return;
        if (window.opsSync) window.opsSync.opsSave('debtor_payments', 'freshmart_debtor_payments_v1', debtorPayments);
        else try { localStorage.setItem('freshmart_debtor_payments_v1', JSON.stringify(debtorPayments)); } catch {}
    }, [debtorPayments]);
    React.useEffect(() => {
        if (!opsHydratedRef.current) return;
        if (window.opsSync) window.opsSync.opsSave('recon_state', 'freshmart_recon_state_v1', reconState);
        else try { localStorage.setItem('freshmart_recon_state_v1', JSON.stringify(reconState)); } catch {}
    }, [reconState]);

    // Modals
    const [showExpenseModal, setShowExpenseModal] = React.useState(false);
    const [showJournalModal, setShowJournalModal] = React.useState(false);
    const [showDebtorModal, setShowDebtorModal] = React.useState(false);
    const [payingDebtor, setPayingDebtor] = React.useState(null);
    const [payAmount, setPayAmount] = React.useState('');
    const [payMethod, setPayMethod] = React.useState('M-Pesa');
    const [payRef, setPayRef] = React.useState('');

    const [expenseForm, setExpenseForm] = React.useState({
        category: 'Utilities', description: '', payee: '', reference: '',
        amount: '', date: new Date().toISOString().slice(0, 10),
        method: 'M-Pesa', taxDeductible: true, recurring: false, status: 'Approved'
    });
    const [journalForm, setJournalForm] = React.useState({
        date: new Date().toISOString().slice(0, 10),
        debitAccount: '5100 · Rent & Premises',
        creditAccount: '1010 · Bank Account',
        amount: '', reference: '', memo: ''
    });
    const [debtorForm, setDebtorForm] = React.useState({
        name: '', phone: '', ref: '', amount: '', due: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
    });

    const trendCanvasRef = React.useRef(null);
    const catCanvasRef = React.useRef(null);
    const channelCanvasRef = React.useRef(null);
    const chartRefs = React.useRef({});

    const showToast = (msg) => {
        setNotice(msg);
        setTimeout(() => setNotice(''), 3200);
    };

    const fmt = (n) => `KES ${Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmtShort = (n) => `KES ${Math.round(Number(n || 0)).toLocaleString('en-KE')}`;

    const periodStartMs = React.useMemo(() => {
        const now = new Date();
        if (period === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        if (period === '7d') return Date.now() - 7 * 86400000;
        if (period === '30d') return Date.now() - 30 * 86400000;
        if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        return 0;
    }, [period]);

    const inPeriod = (dateVal) => {
        if (period === 'all') return true;
        const ms = new Date(dateVal || 0).getTime();
        return Number.isFinite(ms) && ms >= periodStartMs;
    };

    const safeHistory = Array.isArray(history) ? history : [];
    const safeExpenses = Array.isArray(expenses) ? expenses : [];
    const safeDebtors = Array.isArray(debtors) ? debtors : [];

    const periodSales = React.useMemo(() => safeHistory.filter(tx => inPeriod(tx.date)), [safeHistory, periodStartMs, period]);
    const enrichedExpenses = React.useMemo(() => safeExpenses.map((ex, idx) => {
        const meta = expenseMeta[ex.id] || {};
        return {
            ...ex,
            voucherNo: meta.voucherNo || `VCH-${String(ex.id || idx + 1).replace(/\D/g, '').slice(-5) || (1000 + idx)}`,
            payee: meta.payee || ex.payee || ex.vendor || 'Store Vendor',
            reference: meta.reference || ex.reference || '-',
            method: meta.method || ex.method || 'Cash',
            taxDeductible: meta.taxDeductible !== undefined ? meta.taxDeductible : (ex.category !== 'Drawings'),
            recurring: Boolean(meta.recurring || ex.recurring),
            status: meta.status || ex.status || 'Paid',
            amount: Number(ex.amount || 0)
        };
    }).sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()), [safeExpenses, expenseMeta]);

    const periodExpenses = React.useMemo(() => enrichedExpenses.filter(ex => inPeriod(ex.date)), [enrichedExpenses, periodStartMs, period]);

    // Financial aggregations
    const metrics = React.useMemo(() => {
        let grossSales = 0, refunds = 0, discounts = 0, estCogs = 0;
        const channels = { Cash: 0, 'M-Pesa': 0, Card: 0, Bank: 0, Credit: 0 };
        const taxClasses = { A: { net: 0, vat: 0, gross: 0 }, Z: { net: 0, vat: 0, gross: 0 }, E: { net: 0, vat: 0, gross: 0 } };

        periodSales.forEach(tx => {
            const amt = Number(tx.total || 0);
            const isRefund = tx.type === 'refund' || tx.status === 'Refunded' || amt < 0;
            if (isRefund) {
                refunds += Math.abs(amt);
            } else {
                grossSales += amt;
                discounts += Number(tx.discount || 0);
                const m = String(tx.paymentMethod || 'Cash');
                const key = /mpesa|m-pesa/i.test(m) ? 'M-Pesa' : /card/i.test(m) ? 'Card' : /bank/i.test(m) ? 'Bank' : /credit|debt/i.test(m) ? 'Credit' : 'Cash';
                channels[key] += amt;

                const items = Array.isArray(tx.items) ? tx.items : [];
                if (items.length > 0) {
                    items.forEach(it => {
                        const qty = Number(it.quantity || it.qty || 1);
                        const price = Number(it.price || it.unitPrice || 0);
                        const lineGross = qty * price;
                        const cost = Number(it.costPrice || it.cost || price * 0.72);
                        estCogs += qty * cost;
                        const tc = ['Z', 'E'].includes(String(it.taxClass || 'A').toUpperCase()) ? String(it.taxClass).toUpperCase() : 'A';
                        const lineVat = tc === 'A' ? (lineGross - lineGross / 1.16) : 0;
                        taxClasses[tc].gross += lineGross;
                        taxClasses[tc].vat += lineVat;
                        taxClasses[tc].net += lineGross - lineVat;
                    });
                } else {
                    estCogs += amt * 0.72;
                    const v = amt - amt / 1.16;
                    taxClasses.A.gross += amt;
                    taxClasses.A.vat += v;
                    taxClasses.A.net += amt - v;
                }
            }
        });

        const netRevenue = Math.max(0, grossSales - refunds);
        const grossProfit = netRevenue - estCogs;
        const opEx = periodExpenses.reduce((s, e) => s + e.amount, 0);
        const netProfit = grossProfit - opEx;
        const outputVat = taxClasses.A.vat;
        const inputVat = periodExpenses.filter(e => e.taxDeductible).reduce((s, e) => s + (e.amount - e.amount / 1.16), 0);
        const netVatPayable = outputVat - inputVat;

        const grossMargin = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;
        const netMargin = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;
        const opExRatio = netRevenue > 0 ? (opEx / netRevenue) * 100 : 0;

        const totalReceivables = safeDebtors.reduce((s, d) => s + Number(d.amount || 0), 0);
        const overdueDebtors = safeDebtors.filter(d => d.due && new Date(d.due).getTime() < Date.now() && Number(d.amount || 0) > 0).length;
        const liquidity = Number(bankTotal || 0) + Number(cashTotal || 0);
        const collectedTotal = debtorPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
        const collectionRate = (totalReceivables + collectedTotal) > 0 ? (collectedTotal / (totalReceivables + collectedTotal)) * 100 : 100;
        const cashRatio = opEx > 0 ? (liquidity / opEx) : liquidity > 0 ? 9.9 : 0;

        // Category breakdown
        const expCats = {};
        periodExpenses.forEach(e => {
            const c = e.category || 'General';
            expCats[c] = (expCats[c] || 0) + e.amount;
        });

        return {
            grossSales, refunds, discounts, netRevenue, estCogs, grossProfit, opEx, netProfit,
            outputVat, inputVat, netVatPayable, taxClasses, channels, expCats,
            grossMargin, netMargin, opExRatio, totalReceivables, overdueDebtors,
            liquidity, collectionRate, cashRatio
        };
    }, [periodSales, periodExpenses, safeDebtors, bankTotal, cashTotal, debtorPayments]);

    // AR Aging Buckets
    const arAging = React.useMemo(() => {
        const b = { current: 0, d30: 0, d60: 0, d60plus: 0 };
        safeDebtors.forEach(d => {
            const amt = Number(d.amount || 0);
            if (amt <= 0) return;
            const daysLate = d.due ? Math.floor((Date.now() - new Date(d.due).getTime()) / 86400000) : 0;
            if (daysLate <= 0) b.current += amt;
            else if (daysLate <= 30) b.d30 += amt;
            else if (daysLate <= 60) b.d60 += amt;
            else b.d60plus += amt;
        });
        return b;
    }, [safeDebtors]);

    // Unified Double-Entry General Ledger
    const ledgerEntries = React.useMemo(() => {
        const rows = [];
        periodSales.slice(0, 120).forEach(tx => {
            const amt = Math.abs(Number(tx.total || 0));
            const isRef = tx.type === 'refund' || tx.status === 'Refunded' || Number(tx.total || 0) < 0;
            const m = String(tx.paymentMethod || 'Cash');
            const assetAcct = /mpesa|m-pesa/i.test(m) ? '1020 · M-Pesa Till' : /card|bank/i.test(m) ? '1010 · Bank Account' : /credit|debt/i.test(m) ? '1100 · Accounts Receivable' : '1000 · Cash on Hand';
            rows.push({
                id: `GL-${tx.id}`,
                date: tx.date || new Date().toISOString(),
                type: isRef ? 'refund' : 'sale',
                ref: tx.id,
                memo: `${isRef ? 'Refund' : 'POS Sale'} · ${tx.customerName || 'Walk-in'} (${m})`,
                debitAccount: isRef ? '4100 · Sales Returns' : assetAcct,
                creditAccount: isRef ? assetAcct : '4000 · Retail Sales Revenue',
                amount: amt
            });
        });
        periodExpenses.forEach(ex => {
            rows.push({
                id: `GL-${ex.id}`,
                date: ex.date || new Date().toISOString(),
                type: 'expense',
                ref: ex.voucherNo,
                memo: `${ex.category}: ${ex.description || ex.payee}`,
                debitAccount: `5000 · ${ex.category} Expense`,
                creditAccount: ex.method === 'Cash' ? '1000 · Cash on Hand' : '1010 · Bank Account',
                amount: ex.amount
            });
        });
        debtorPayments.forEach(dp => {
            if (!inPeriod(dp.date)) return;
            rows.push({
                id: `GL-${dp.id}`,
                date: dp.date,
                type: 'collection',
                ref: dp.reference || dp.id,
                memo: `AR Settlement · ${dp.name}`,
                debitAccount: dp.method === 'Cash' ? '1000 · Cash on Hand' : dp.method === 'M-Pesa' ? '1020 · M-Pesa Till' : '1010 · Bank Account',
                creditAccount: '1100 · Accounts Receivable',
                amount: Number(dp.amount || 0)
            });
        });
        manualJournals.forEach(mj => {
            if (!inPeriod(mj.date)) return;
            rows.push({
                id: mj.id,
                date: mj.date,
                type: 'manual',
                ref: mj.reference || mj.id,
                memo: mj.memo || 'Manual Journal Entry',
                debitAccount: mj.debitAccount,
                creditAccount: mj.creditAccount,
                amount: Number(mj.amount || 0)
            });
        });
        return rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [periodSales, periodExpenses, debtorPayments, manualJournals, periodStartMs, period]);

    const filteredLedger = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return ledgerEntries.filter(r => {
            if (ledgerFilter !== 'all' && r.type !== ledgerFilter) return false;
            if (!q) return true;
            return String(r.ref || '').toLowerCase().includes(q)
                || String(r.memo || '').toLowerCase().includes(q)
                || String(r.debitAccount || '').toLowerCase().includes(q)
                || String(r.creditAccount || '').toLowerCase().includes(q);
        });
    }, [ledgerEntries, ledgerFilter, searchQuery]);

    // Build 7/14/30-day lively series for Chart.js
    const dailyTrend = React.useMemo(() => {
        const days = period === 'today' ? 1 : period === '7d' ? 7 : 14;
        const buckets = {};
        const labels = [];
        for (let i = days - 1; i >= 0; i--) {
            const d = new Date(Date.now() - i * 86400000);
            const key = d.toISOString().slice(0, 10);
            buckets[key] = { rev: 0, exp: 0 };
            labels.push(d.toLocaleDateString('en-KE', { month: 'short', day: 'numeric' }));
        }
        periodSales.forEach(tx => {
            const key = String(tx.date || '').slice(0, 10);
            const amt = Number(tx.total || 0);
            if (buckets[key] && !(tx.type === 'refund' || amt < 0)) buckets[key].rev += amt;
        });
        periodExpenses.forEach(ex => {
            const key = String(ex.date || '').slice(0, 10);
            if (buckets[key]) buckets[key].exp += ex.amount;
        });
        const keys = Object.keys(buckets).sort();
        return {
            labels,
            rev: keys.map(k => Math.round(buckets[k].rev)),
            exp: keys.map(k => Math.round(buckets[k].exp))
        };
    }, [periodSales, periodExpenses, period]);

    // Render 3 solid-fill Chart.js charts (NO createLinearGradient!)
    React.useEffect(() => {
        if (tab !== 'overview' || typeof window === 'undefined' || !window.Chart) return;
        const Chart = window.Chart;
        const destroyAll = () => {
            Object.values(chartRefs.current).forEach(ch => { try { ch && ch.destroy(); } catch {} });
            chartRefs.current = {};
        };
        destroyAll();

        if (trendCanvasRef.current) {
            chartRefs.current.trend = new Chart(trendCanvasRef.current.getContext('2d'), {
                type: 'line',
                data: {
                    labels: dailyTrend.labels,
                    datasets: [
                        {
                            label: 'Revenue (KES)',
                            data: dailyTrend.rev,
                            borderColor: '#059669',
                            backgroundColor: 'rgba(5, 150, 105, 0.14)',
                            borderWidth: 2.5,
                            fill: true,
                            tension: 0.32,
                            pointRadius: 3,
                            pointBackgroundColor: '#059669'
                        },
                        {
                            label: 'Expenses (KES)',
                            data: dailyTrend.exp,
                            borderColor: '#e11d48',
                            backgroundColor: 'rgba(225, 29, 72, 0.10)',
                            borderWidth: 2,
                            fill: true,
                            tension: 0.32,
                            pointRadius: 3,
                            pointBackgroundColor: '#e11d48'
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11, weight: 'bold' } } } },
                    scales: { y: { beginAtZero: true, grid: { color: '#f1f5f9' } }, x: { grid: { display: false } } }
                }
            });
        }

        if (catCanvasRef.current) {
            const catKeys = Object.keys(metrics.expCats);
            const catVals = catKeys.map(k => Math.round(metrics.expCats[k]));
            chartRefs.current.cat = new Chart(catCanvasRef.current.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: catKeys.length ? catKeys : ['No Expenses'],
                    datasets: [{
                        data: catVals.length ? catVals : [1],
                        backgroundColor: catVals.length ? ['#059669', '#0284c7', '#d97706', '#e11d48', '#4f46e5', '#475569'] : ['#e2e8f0'],
                        borderWidth: 2,
                        borderColor: '#ffffff'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '64%',
                    plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }
                }
            });
        }

        if (channelCanvasRef.current) {
            chartRefs.current.channel = new Chart(channelCanvasRef.current.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: Object.keys(metrics.channels),
                    datasets: [{
                        label: 'Collections (KES)',
                        data: Object.values(metrics.channels).map(v => Math.round(v)),
                        backgroundColor: ['#0f172a', '#059669', '#0284c7', '#4f46e5', '#d97706'],
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { beginAtZero: true, grid: { color: '#f1f5f9' } }, x: { grid: { display: false } } }
                }
            });
        }

        return destroyAll;
    }, [tab, dailyTrend, metrics.expCats, metrics.channels]);

    // --- Actions ---
    const handleAddExpense = (e) => {
        e.preventDefault();
        const amt = Number(expenseForm.amount || 0);
        if (amt <= 0) return;
        const id = `EXP-${Date.now().toString().slice(-6)}`;
        const voucherNo = `VCH-${Date.now().toString().slice(-5)}`;
        const newExp = {
            id, category: expenseForm.category, description: expenseForm.description.trim() || expenseForm.category,
            amount: amt, date: expenseForm.date || new Date().toISOString()
        };
        if (setExpenses) setExpenses(prev => [newExp, ...prev]);
        setExpenseMeta(prev => ({
            ...prev,
            [id]: {
                voucherNo, payee: expenseForm.payee.trim() || 'Store Payee',
                reference: expenseForm.reference.trim() || '-', method: expenseForm.method,
                taxDeductible: expenseForm.taxDeductible, recurring: expenseForm.recurring,
                status: expenseForm.status
            }
        }));
        setShowExpenseModal(false);
        setExpenseForm({ category: 'Utilities', description: '', payee: '', reference: '', amount: '', date: new Date().toISOString().slice(0, 10), method: 'M-Pesa', taxDeductible: true, recurring: false, status: 'Approved' });
        setTab('expenses');
        showToast(`Logged expense voucher ${voucherNo} (${fmt(amt)})`);
    };

    const updateExpenseStatus = (id, status) => {
        setExpenseMeta(prev => ({ ...prev, [id]: { ...(prev[id] || {}), status } }));
        showToast(`Voucher updated to ${status}`);
    };

    const deleteExpense = (id) => {
        if (setExpenses) setExpenses(prev => prev.filter(e => String(e.id) !== String(id)));
        showToast('Removed expense voucher');
    };

    const handlePostJournal = (e) => {
        e.preventDefault();
        const amt = Number(journalForm.amount || 0);
        if (amt <= 0 || journalForm.debitAccount === journalForm.creditAccount) {
            showToast('Enter a positive amount and choose distinct Debit/Credit accounts.');
            return;
        }
        const mj = {
            id: `MJ-${Date.now().toString().slice(-6)}`,
            date: journalForm.date || new Date().toISOString(),
            debitAccount: journalForm.debitAccount,
            creditAccount: journalForm.creditAccount,
            amount: amt,
            reference: journalForm.reference.trim() || `JV-${Date.now().toString().slice(-4)}`,
            memo: journalForm.memo.trim() || 'Manual adjustment'
        };
        setManualJournals(prev => [mj, ...prev]);
        setShowJournalModal(false);
        setJournalForm(p => ({ ...p, amount: '', reference: '', memo: '' }));
        setTab('ledger');
        showToast(`Posted balanced journal ${mj.id} (${fmt(amt)})`);
    };

    const handleAddDebtor = (e) => {
        e.preventDefault();
        const amt = Number(debtorForm.amount || 0);
        if (!debtorForm.name.trim() || amt <= 0) return;
        const newD = {
            id: `DBT-${Date.now().toString().slice(-6)}`,
            name: debtorForm.name.trim(), phone: debtorForm.phone.trim() || '+254700000000',
            ref: debtorForm.ref.trim() || `INV-${Date.now().toString().slice(-4)}`,
            amount: amt, due: debtorForm.due
        };
        if (setDebtors) setDebtors(prev => [newD, ...prev]);
        setShowDebtorModal(false);
        setDebtorForm({ name: '', phone: '', ref: '', amount: '', due: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10) });
        showToast(`Added receivable account for ${newD.name}`);
    };

    const handleConfirmDebtorPayment = (e) => {
        e.preventDefault();
        if (!payingDebtor) return;
        const amt = Math.min(Number(payingDebtor.amount || 0), Math.max(0.01, Number(payAmount || 0)));
        const rec = {
            id: `RCP-${Date.now().toString().slice(-6)}`,
            debtorId: payingDebtor.id, name: payingDebtor.name,
            amount: amt, method: payMethod, reference: payRef.trim() || `COL-${Date.now().toString().slice(-4)}`,
            date: new Date().toISOString()
        };
        setDebtorPayments(prev => [rec, ...prev]);
        if (typeof onCollectDebtorPayment === 'function') {
            onCollectDebtorPayment(payingDebtor.id, amt, payMethod);
        } else if (setDebtors) {
            setDebtors(prev => prev.map(d => String(d.id) === String(payingDebtor.id) ? { ...d, amount: Math.max(0, Number(d.amount || 0) - amt) } : d).filter(d => d.amount > 0.01));
        }
        setPayingDebtor(null);
        showToast(`Collected ${fmt(amt)} from ${rec.name} via ${payMethod}`);
    };

    const handleExportLedgerCsv = () => {
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = [['Date', 'Type', 'Reference', 'Memo', 'Debit Account', 'Credit Account', 'Amount (KES)']];
        ledgerEntries.forEach(r => rows.push([String(r.date).slice(0, 10), r.type, r.ref, r.memo, r.debitAccount, r.creditAccount, r.amount.toFixed(2)]));
        const blob = new Blob([rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `FreshMart-General-Ledger-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Exported General Ledger CSV.');
    };

    const handleExportEmeraldPdf = async () => {
        if (!window.opsSync) { showToast('PDF exporter unavailable.'); return; }
        try {
            const today = new Date().toISOString().slice(0, 10);
            let payload;
            if (tab === 'pl') {
                payload = {
                    title: 'Income Statement (P&L) & KRA VAT Summary',
                    subtitle: 'Certified Financial Performance & Tax Filing Schedule',
                    filename: `FreshMart-PL-VAT-${today}`,
                    periodLabel: period.toUpperCase(),
                    stampStatus: 'AUDITED P&L',
                    kpis: [
                        { label: 'Net Revenue', value: fmtShort(metrics.netRevenue) },
                        { label: 'Gross Profit', value: fmtShort(metrics.grossProfit), sub: `${metrics.grossMargin.toFixed(1)}%` },
                        { label: 'Operating Exp.', value: fmtShort(metrics.opEx) },
                        { label: 'Net Profit', value: fmtShort(metrics.netProfit), sub: `${metrics.netMargin.toFixed(1)}%` },
                        { label: 'Net VAT', value: fmtShort(metrics.netVatPayable) }
                    ],
                    columns: [
                        { label: 'Line Item / Tax Class', key: 'line', width: 220 },
                        { label: 'Category', key: 'cat', width: 140 },
                        { label: 'Amount (KES)', key: 'amt', width: 140, align: 'right' }
                    ],
                    rows: [
                        { line: 'Gross Retail Sales', cat: 'Revenue', amt: fmt(metrics.grossSales) },
                        { line: 'Less: Refunds & Returns', cat: 'Contra Revenue', amt: `-${fmt(metrics.refunds)}` },
                        { line: 'Net Revenue', cat: 'Revenue', amt: fmt(metrics.netRevenue) },
                        { line: 'Less: Estimated COGS', cat: 'Cost of Sales', amt: `-${fmt(metrics.estCogs)}` },
                        { line: 'Gross Profit', cat: 'Margin', amt: fmt(metrics.grossProfit) },
                        { line: 'Less: Operating Expenses', cat: 'OpEx', amt: `-${fmt(metrics.opEx)}` },
                        { line: 'Net Operating Profit', cat: 'Bottom Line', amt: fmt(metrics.netProfit) },
                        { line: 'VAT Class A (16% Taxable)', cat: 'Output VAT', amt: fmt(metrics.outputVat) },
                        { line: 'Deductible Expense VAT', cat: 'Input VAT', amt: fmt(metrics.inputVat) },
                        { line: 'Net KRA VAT Payable', cat: 'Tax Liability', amt: fmt(metrics.netVatPayable) }
                    ],
                    summaryLines: [
                        { label: 'Liquidity (Cash + Bank)', value: fmt(metrics.liquidity) },
                        { label: 'Accounts Receivable', value: fmt(metrics.totalReceivables) },
                        { label: 'NET OPERATING PROFIT', value: fmt(metrics.netProfit), highlight: true }
                    ]
                };
            } else if (tab === 'expenses') {
                payload = {
                    title: 'Operating Expenses Voucher Schedule',
                    subtitle: 'Approved Store Expenditures & Tax Deductibility',
                    filename: `FreshMart-Expenses-${today}`,
                    periodLabel: period.toUpperCase(),
                    stampStatus: 'VERIFIED',
                    kpis: [
                        { label: 'Total OpEx', value: fmtShort(metrics.opEx) },
                        { label: 'Vouchers', value: String(periodExpenses.length) },
                        { label: 'OpEx Ratio', value: `${metrics.opExRatio.toFixed(1)}%` },
                        { label: 'Input VAT', value: fmtShort(metrics.inputVat) }
                    ],
                    columns: [
                        { label: 'Voucher #', key: 'vch', width: 85 },
                        { label: 'Date', key: 'date', width: 75 },
                        { label: 'Category', key: 'cat', width: 95 },
                        { label: 'Payee / Desc', key: 'desc', width: 155 },
                        { label: 'Amount', key: 'amt', width: 90, align: 'right' }
                    ],
                    rows: periodExpenses.slice(0, 80).map(ex => ({
                        vch: ex.voucherNo,
                        date: String(ex.date || '').slice(0, 10),
                        cat: ex.category || 'General',
                        desc: `${ex.payee}${ex.description ? ` - ${ex.description}` : ''}`,
                        amt: fmt(ex.amount)
                    }))
                };
            } else if (tab === 'ar') {
                payload = {
                    title: 'Accounts Receivable (AR) Aging Report',
                    subtitle: 'Customer Credit Balances & Overdue Reminders',
                    filename: `FreshMart-AR-Aging-${today}`,
                    periodLabel: `${safeDebtors.length} ACCOUNTS`,
                    stampStatus: 'AR CERTIFIED',
                    kpis: [
                        { label: 'Total AR', value: fmtShort(metrics.totalReceivables) },
                        { label: 'Current', value: fmtShort(arAging.current) },
                        { label: '1-30 Days', value: fmtShort(arAging.d30) },
                        { label: '31-60 Days', value: fmtShort(arAging.d60) },
                        { label: '60+ Days', value: fmtShort(arAging.d60plus) }
                    ],
                    columns: [
                        { label: 'Customer', key: 'name', width: 160 },
                        { label: 'Phone', key: 'phone', width: 100 },
                        { label: 'Reference', key: 'ref', width: 85 },
                        { label: 'Due Date', key: 'due', width: 75 },
                        { label: 'Balance', key: 'amt', width: 80, align: 'right' }
                    ],
                    rows: safeDebtors.slice(0, 80).map(d => ({
                        name: d.name || 'Customer',
                        phone: d.phone || '-',
                        ref: d.ref || '-',
                        due: d.due ? String(d.due).slice(0, 10) : '-',
                        amt: fmt(d.amount || 0)
                    }))
                };
            } else {
                payload = {
                    title: 'General Ledger Journal Register',
                    subtitle: 'Double-Entry Sales, Expenses, Refunds & Manual Journals',
                    filename: `FreshMart-General-Ledger-${today}`,
                    periodLabel: period.toUpperCase(),
                    stampStatus: 'LEDGER CLOSED',
                    kpis: [
                        { label: 'Entries', value: String(ledgerEntries.length) },
                        { label: 'Net Revenue', value: fmtShort(metrics.netRevenue) },
                        { label: 'Total OpEx', value: fmtShort(metrics.opEx) },
                        { label: 'Net Profit', value: fmtShort(metrics.netProfit) }
                    ],
                    columns: [
                        { label: 'Date', key: 'date', width: 70 },
                        { label: 'Ref', key: 'ref', width: 75 },
                        { label: 'Debit Account', key: 'dr', width: 135 },
                        { label: 'Credit Account', key: 'cr', width: 135 },
                        { label: 'Amount', key: 'amt', width: 85, align: 'right' }
                    ],
                    rows: ledgerEntries.slice(0, 80).map(r => ({
                        date: String(r.date || '').slice(0, 10),
                        ref: r.ref || '-',
                        dr: r.debitAccount,
                        cr: r.creditAccount,
                        amt: fmt(r.amount)
                    }))
                };
            }
            await window.opsSync.downloadEmeraldReportPdf(payload);
            showToast('Downloaded emerald PDF financial report with corporate seal.');
        } catch (err) {
            showToast(err?.message || 'PDF export failed.');
        }
    };

    const printOfficialDoc = (title, bodyHtml, subtitle = 'CERTIFIED COPY') => {
        const area = document.getElementById('print-area');
        if (!area) return;
        const stampHtml = typeof buildOfficialStampHtml === 'function'
            ? buildOfficialStampHtml({ title: 'FRESHMART', subtitle, line1: 'FINANCE & ACCOUNTS', line2: 'NAIROBI HQ', phone: '+254792505624', date: new Date().toISOString() })
            : '';
        area.innerHTML = `
            <div style="font-family:'Inter',sans-serif;max-width:740px;margin:0 auto;padding:28px;color:#0f172a;">
                <div style="border-bottom:3px solid #064e3b;padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end;">
                    <div>
                        <h1 style="margin:0;font-size:21px;font-weight:900;color:#064e3b;">FRESHMART SUPERMARKET LTD</h1>
                        <p style="margin:3px 0 0;font-size:12px;color:#475569;">${title} · Tel: +254792505624 · KRA PIN: P051234567Z</p>
                    </div>
                    <div style="font-family:monospace;font-size:11px;color:#475569;">Issued: ${new Date().toLocaleString('en-KE')}</div>
                </div>
                ${bodyHtml}
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:24px;">
                    <div style="font-size:11px;color:#64748b;border-top:1px solid #94a3b8;padding-top:6px;width:240px;">Finance Controller / Authorized Signatory</div>
                    <div>${stampHtml}</div>
                </div>
                <p style="text-align:center;font-family:monospace;font-size:10px;color:#475569;margin-top:18px;border-top:1px dashed #cbd5e1;padding-top:10px;">***System Developed by clinton weisei***</p>
            </div>
        `;
        window.print();
    };

    const waterfallItems = [
        { label: 'Net Revenue', value: metrics.netRevenue, color: 'bg-emerald-600' },
        { label: 'Est. COGS', value: -metrics.estCogs, color: 'bg-slate-600' },
        { label: 'Gross Profit', value: metrics.grossProfit, color: 'bg-teal-600' },
        { label: 'Operating Exp.', value: -metrics.opEx, color: 'bg-rose-600' },
        { label: 'Net Profit', value: metrics.netProfit, color: metrics.netProfit >= 0 ? 'bg-emerald-800' : 'bg-rose-800' }
    ];
    const wfMax = Math.max(1, ...waterfallItems.map(w => Math.abs(w.value)));

    const fiscalResults = React.useMemo(() => {
        const q = fiscalQuery.trim().toLowerCase();
        if (!q) return safeHistory.slice(0, 12);
        return safeHistory.filter(tx =>
            String(tx.id || '').toLowerCase().includes(q)
            || String(tx.cuin || tx.etimsCuin || '').toLowerCase().includes(q)
            || String(tx.mpesaReceipt || '').toLowerCase().includes(q)
            || String(tx.customerName || '').toLowerCase().includes(q)
        ).slice(0, 20);
    }, [safeHistory, fiscalQuery]);

    const tabsList = [
        { id: 'overview', label: 'Overview', icon: 'layout-dashboard' },
        { id: 'ledger', label: 'General Ledger', icon: 'book-open', badge: ledgerEntries.length },
        { id: 'pl', label: 'P&L & KRA VAT', icon: 'file-spreadsheet' },
        { id: 'expenses', label: 'Expenses', icon: 'receipt', badge: periodExpenses.length },
        { id: 'ar', label: 'Receivables (AR)', icon: 'users', badge: safeDebtors.length },
        { id: 'recon', label: 'Bank & Cash Recon', icon: 'scale' },
        { id: 'lookup', label: 'Fiscal Lookup', icon: 'shield-check' }
    ];

    const reconChannels = [
        { id: 'cash', label: 'Cash Till Drawer', system: Number(cashTotal || 0) },
        { id: 'mpesa', label: 'M-Pesa Till / Paybill', system: metrics.channels['M-Pesa'] || 0 },
        { id: 'bank', label: 'Bank Account Balance', system: Number(bankTotal || 0) },
        { id: 'card', label: 'Card POS Settlement', system: metrics.channels.Card || 0 }
    ];

    return (
        <div className="h-full overflow-y-auto bg-slate-50 custom-scrollbar p-4 sm:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* Header */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                            <div className="icon-landmark text-xl"></div>
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">Accounting &amp; Finance Suite</h1>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                {periodSales.length} transactions · {periodExpenses.length} expense vouchers · Net VAT {fmtShort(metrics.netVatPayable)}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                            {[['today', 'Today'], ['7d', '7D'], ['30d', '30D'], ['month', 'Month'], ['all', 'All']].map(([id, lbl]) => (
                                <button key={id} type="button" onClick={() => setPeriod(id)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${period === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}>{lbl}</button>
                            ))}
                        </div>
                        <button type="button" onClick={handleExportEmeraldPdf} className="px-3 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-file-down text-xs"></div><span>Emerald PDF</span>
                        </button>
                        <button type="button" onClick={handleExportLedgerCsv} className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-download text-xs"></div><span>CSV</span>
                        </button>
                        <button type="button" onClick={() => setShowJournalModal(true)} className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-book-plus text-xs"></div><span>+ Journal</span>
                        </button>
                        <button type="button" onClick={() => setShowExpenseModal(true)} className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-plus text-xs"></div><span>Log Expense</span>
                        </button>
                    </div>
                </div>

                {notice && (
                    <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-2">
                        <div className="icon-circle-check text-sm shrink-0"></div><span>{notice}</span>
                    </div>
                )}

                {/* 6 Uniform Solid KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                    <div className="bg-emerald-900 text-white rounded-2xl p-3.5 border border-emerald-950 border-b-2 border-b-orange-500">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                            {period === 'all' ? 'Total Sales (Saved)' : 'Net Revenue'}
                        </div>
                        <div className="text-base sm:text-lg font-black font-checkout-mono tabular-nums mt-1">
                            {fmtShort(period === 'all' && salesTotals && Number(salesTotals.netTotalSales || 0) >= metrics.netRevenue ? salesTotals.netTotalSales : metrics.netRevenue)}
                        </div>
                        <div className="text-[10px] text-orange-200 mt-0.5">
                            {salesTotals ? `All-time ${fmtShort(salesTotals.netTotalSales)}` : `Refunds ${fmtShort(metrics.refunds)}`}
                        </div>
                    </div>
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Gross Profit</div>
                        <div className="text-base sm:text-lg font-black font-checkout-mono tabular-nums text-emerald-700 mt-1">{fmtShort(metrics.grossProfit)}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{metrics.grossMargin.toFixed(1)}% margin</div>
                    </div>
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Operating Exp.</div>
                        <div className="text-base sm:text-lg font-black font-checkout-mono tabular-nums text-rose-700 mt-1">{fmtShort(metrics.opEx)}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{metrics.opExRatio.toFixed(1)}% of rev</div>
                    </div>
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Net Profit</div>
                        <div className={`text-base sm:text-lg font-black font-checkout-mono tabular-nums mt-1 ${metrics.netProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'}`}>{fmtShort(metrics.netProfit)}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{metrics.netMargin.toFixed(1)}% net margin</div>
                    </div>
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Cash &amp; Bank</div>
                        <div className="text-base sm:text-lg font-black font-checkout-mono tabular-nums text-slate-900 mt-1">{fmtShort(metrics.liquidity)}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">Till {fmtShort(cashTotal)}</div>
                    </div>
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Receivables (AR)</div>
                        <div className="text-base sm:text-lg font-black font-checkout-mono tabular-nums text-amber-700 mt-1">{fmtShort(metrics.totalReceivables)}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{metrics.overdueDebtors} overdue</div>
                    </div>
                </div>

                {/* Tab Navigation */}
                <div className="flex overflow-x-auto gap-1 bg-slate-200/80 p-1 rounded-xl">
                    {tabsList.map(t => (
                        <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                            <div className={`icon-${t.icon} text-xs`}></div>
                            <span>{t.label}</span>
                            {t.badge !== undefined && <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-checkout-mono">{t.badge}</span>}
                        </button>
                    ))}
                </div>

                {/* TAB 1: OVERVIEW */}
                {tab === 'overview' && (
                    <div className="space-y-4">
                        {/* Financial Ratios Strip */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-white border border-slate-200 rounded-2xl p-3.5 text-center">
                            <div><div className="text-[10px] uppercase font-bold text-slate-400">Gross Margin</div><div className="font-checkout-mono font-black text-emerald-700 text-sm">{metrics.grossMargin.toFixed(1)}%</div></div>
                            <div><div className="text-[10px] uppercase font-bold text-slate-400">Net Margin</div><div className={`font-checkout-mono font-black text-sm ${metrics.netMargin >= 0 ? 'text-emerald-800' : 'text-rose-700'}`}>{metrics.netMargin.toFixed(1)}%</div></div>
                            <div><div className="text-[10px] uppercase font-bold text-slate-400">OpEx Ratio</div><div className="font-checkout-mono font-black text-slate-800 text-sm">{metrics.opExRatio.toFixed(1)}%</div></div>
                            <div><div className="text-[10px] uppercase font-bold text-slate-400">Collection Rate</div><div className="font-checkout-mono font-black text-sky-700 text-sm">{metrics.collectionRate.toFixed(1)}%</div></div>
                            <div className="col-span-2 sm:col-span-1"><div className="text-[10px] uppercase font-bold text-slate-400">Cash Cover</div><div className="font-checkout-mono font-black text-indigo-700 text-sm">{metrics.cashRatio.toFixed(1)}×</div></div>
                        </div>

                        {/* Trend Chart + Waterfall */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5">
                                <div className="flex items-center justify-between mb-3">
                                    <div>
                                        <h2 className="text-sm font-extrabold text-slate-900">Revenue vs Expenses Cashflow Trend</h2>
                                        <p className="text-xs text-slate-500">Solid daily performance curve for selected period</p>
                                    </div>
                                </div>
                                <div className="h-60 relative"><canvas ref={trendCanvasRef}></canvas></div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                                <h2 className="text-sm font-extrabold text-slate-900">Profit &amp; Loss Waterfall</h2>
                                <div className="space-y-3">
                                    {waterfallItems.map(w => (
                                        <div key={w.label} className="space-y-1">
                                            <div className="flex justify-between text-xs">
                                                <span className="font-semibold text-slate-700">{w.label}</span>
                                                <span className={`font-checkout-mono font-bold tabular-nums ${w.value < 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                                                    {w.value < 0 ? '-' : ''}{fmtShort(Math.abs(w.value))}
                                                </span>
                                            </div>
                                            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                                <div className={`h-full rounded-full ${w.color}`} style={{ width: `${Math.max(4, Math.round((Math.abs(w.value) / wfMax) * 100))}%` }}></div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Expense Doughnut + Payment Channel Bar */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div className="bg-white border border-slate-200 rounded-2xl p-5">
                                <h2 className="text-sm font-extrabold text-slate-900 mb-3">Operating Expenses by Category</h2>
                                <div className="h-56 relative"><canvas ref={catCanvasRef}></canvas></div>
                            </div>
                            <div className="bg-white border border-slate-200 rounded-2xl p-5">
                                <h2 className="text-sm font-extrabold text-slate-900 mb-3">Revenue by Payment Channel</h2>
                                <div className="h-56 relative"><canvas ref={channelCanvasRef}></canvas></div>
                            </div>
                        </div>

                        {/* Recent Unified Financial Activity */}
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                                <h2 className="text-sm font-extrabold text-slate-900">Recent Financial Activity</h2>
                                <button type="button" onClick={() => setTab('ledger')} className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer">Open Full Ledger</button>
                            </div>
                            <div className="divide-y divide-slate-100 text-xs">
                                {ledgerEntries.slice(0, 7).map(r => (
                                    <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="font-bold text-slate-800 truncate">{r.memo}</div>
                                            <div className="text-[10px] font-checkout-mono text-slate-400">{String(r.date).slice(0, 10)} · {r.ref} · DR {r.debitAccount.split('·')[1] || r.debitAccount}</div>
                                        </div>
                                        <div className={`font-checkout-mono font-bold tabular-nums shrink-0 ${r.type === 'expense' || r.type === 'refund' ? 'text-rose-700' : 'text-emerald-700'}`}>
                                            {r.type === 'expense' || r.type === 'refund' ? '-' : '+'}{fmt(r.amount)}
                                        </div>
                                    </div>
                                ))}
                                {ledgerEntries.length === 0 && <div className="p-8 text-center text-slate-400">No financial transactions in this period.</div>}
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB 2: GENERAL LEDGER */}
                {tab === 'ledger' && (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap gap-1.5">
                                {['all', 'sale', 'refund', 'expense', 'collection', 'manual'].map(f => (
                                    <button key={f} type="button" onClick={() => setLedgerFilter(f)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border uppercase cursor-pointer ${ledgerFilter === f ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}>{f}</button>
                                ))}
                            </div>
                            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search account, ref, memo..." className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs w-64 outline-none focus:border-emerald-600" />
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-3 px-4 text-left">Date / Ref</th>
                                        <th className="py-3 px-3 text-left">Description</th>
                                        <th className="py-3 px-3 text-left">Debit Account</th>
                                        <th className="py-3 px-3 text-left">Credit Account</th>
                                        <th className="py-3 px-4 text-right">Amount (DR=CR)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredLedger.slice(0, 80).map(r => (
                                        <tr key={r.id} className="hover:bg-slate-50">
                                            <td className="py-2.5 px-4 font-checkout-mono">
                                                <div className="font-bold text-slate-900">{r.ref}</div>
                                                <div className="text-[10px] text-slate-400">{String(r.date).slice(0, 10)}</div>
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-700 font-medium">{r.memo}</td>
                                            <td className="py-2.5 px-3 font-checkout-mono text-[11px] text-emerald-800">{r.debitAccount}</td>
                                            <td className="py-2.5 px-3 font-checkout-mono text-[11px] text-indigo-800">{r.creditAccount}</td>
                                            <td className="py-2.5 px-4 text-right font-checkout-mono font-bold text-slate-900 tabular-nums">{fmt(r.amount)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 3: P&L & KRA VAT RETURN */}
                {tab === 'pl' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                                <div><h2 className="text-sm font-extrabold text-slate-900">Income Statement (Profit &amp; Loss)</h2><p className="text-xs text-slate-500">Formal managerial statement for period: {period.toUpperCase()}</p></div>
                                <button type="button" onClick={() => printOfficialDoc('Income Statement (P&L)', `<table style="width:100%;border-collapse:collapse;font-size:13px;"><tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Gross Retail Sales</td><td style="padding:7px;text-align:right;font-family:monospace;">${fmt(metrics.grossSales)}</td></tr><tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Less: Refunds &amp; Returns</td><td style="padding:7px;text-align:right;font-family:monospace;color:#b91c1c;">-${fmt(metrics.refunds)}</td></tr><tr style="font-weight:800;background:#f8fafc;"><td style="padding:8px;">Net Revenue</td><td style="padding:8px;text-align:right;font-family:monospace;">${fmt(metrics.netRevenue)}</td></tr><tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Less: Estimated COGS</td><td style="padding:7px;text-align:right;font-family:monospace;">-${fmt(metrics.estCogs)}</td></tr><tr style="font-weight:800;background:#ecfdf5;"><td style="padding:8px;">Gross Profit (${metrics.grossMargin.toFixed(1)}%)</td><td style="padding:8px;text-align:right;font-family:monospace;">${fmt(metrics.grossProfit)}</td></tr><tr><td style="padding:7px;border-bottom:1px solid #e2e8f0;">Less: Operating Expenses</td><td style="padding:7px;text-align:right;font-family:monospace;color:#b91c1c;">-${fmt(metrics.opEx)}</td></tr><tr style="font-weight:900;background:#064e3b;color:#fff;"><td style="padding:10px;">NET OPERATING PROFIT</td><td style="padding:10px;text-align:right;font-family:monospace;">${fmt(metrics.netProfit)}</td></tr></table>`, 'AUDITED P&L')} className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer">Print P&amp;L</button>
                            </div>
                            <div className="space-y-2 text-xs font-checkout-mono">
                                <div className="flex justify-between py-1.5 border-b border-slate-100"><span>Gross Retail Sales</span><strong>{fmt(metrics.grossSales)}</strong></div>
                                <div className="flex justify-between py-1.5 border-b border-slate-100 text-rose-700"><span>Less: Refunds &amp; Returns</span><strong>-{fmt(metrics.refunds)}</strong></div>
                                <div className="flex justify-between py-2 bg-slate-50 px-2.5 rounded-lg font-extrabold"><span>Net Revenue</span><span>{fmt(metrics.netRevenue)}</span></div>
                                <div className="flex justify-between py-1.5 border-b border-slate-100 text-slate-600"><span>Less: Cost of Goods Sold (est.)</span><span>-{fmt(metrics.estCogs)}</span></div>
                                <div className="flex justify-between py-2 bg-emerald-50 px-2.5 rounded-lg font-extrabold text-emerald-900"><span>Gross Profit ({metrics.grossMargin.toFixed(1)}%)</span><span>{fmt(metrics.grossProfit)}</span></div>
                                <div className="flex justify-between py-1.5 border-b border-slate-100 text-rose-700"><span>Less: Operating Expenses</span><strong>-{fmt(metrics.opEx)}</strong></div>
                                <div className={`flex justify-between py-3 px-3 rounded-xl text-white font-black text-sm ${metrics.netProfit >= 0 ? 'bg-emerald-800' : 'bg-rose-800'}`}><span>Net Operating Profit</span><span>{fmt(metrics.netProfit)}</span></div>
                            </div>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                                <div><h2 className="text-sm font-extrabold text-slate-900">KRA VAT Return Summary</h2><p className="text-xs text-slate-500">Output VAT by eTIMS class less Input VAT</p></div>
                                <button type="button" onClick={() => printOfficialDoc('KRA VAT Return Working Schedule', `<p style="font-size:12px;">Output VAT (16%): <strong>${fmt(metrics.outputVat)}</strong><br/>Input VAT (Claimable): <strong>${fmt(metrics.inputVat)}</strong><br/>Net VAT Payable: <strong>${fmt(metrics.netVatPayable)}</strong></p>`, 'TAX VERIFIED')} className="px-3 py-1.5 bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer">Print VAT</button>
                            </div>
                            <table className="w-full text-xs font-checkout-mono pos-dense">
                                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="py-2 px-2 text-left">Class</th><th className="py-2 px-2 text-right">Net</th><th className="py-2 px-2 text-right">VAT</th><th className="py-2 px-2 text-right">Gross</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    <tr><td className="py-2 px-2 font-bold">A (16% Standard)</td><td className="py-2 px-2 text-right">{fmtShort(metrics.taxClasses.A.net)}</td><td className="py-2 px-2 text-right text-emerald-700 font-bold">{fmtShort(metrics.taxClasses.A.vat)}</td><td className="py-2 px-2 text-right">{fmtShort(metrics.taxClasses.A.gross)}</td></tr>
                                    <tr><td className="py-2 px-2 font-bold">Z (0% Zero-Rated)</td><td className="py-2 px-2 text-right">{fmtShort(metrics.taxClasses.Z.net)}</td><td className="py-2 px-2 text-right">KES 0</td><td className="py-2 px-2 text-right">{fmtShort(metrics.taxClasses.Z.gross)}</td></tr>
                                    <tr><td className="py-2 px-2 font-bold">E (VAT Exempt)</td><td className="py-2 px-2 text-right">{fmtShort(metrics.taxClasses.E.net)}</td><td className="py-2 px-2 text-right">KES 0</td><td className="py-2 px-2 text-right">{fmtShort(metrics.taxClasses.E.gross)}</td></tr>
                                </tbody>
                            </table>
                            <div className="space-y-2 text-xs font-checkout-mono bg-slate-50 border border-slate-200 rounded-xl p-3">
                                <div className="flex justify-between"><span>Total Output VAT Collected</span><strong>{fmt(metrics.outputVat)}</strong></div>
                                <div className="flex justify-between text-emerald-700"><span>Less: Deductible Input VAT</span><strong>-{fmt(metrics.inputVat)}</strong></div>
                                <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-black text-slate-900"><span>Net VAT Payable to KRA</span><span>{fmt(metrics.netVatPayable)}</span></div>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB 4: EXPENSES */}
                {tab === 'expenses' && (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                            <h2 className="text-sm font-extrabold text-slate-900">Expense Vouchers ({periodExpenses.length})</h2>
                            <button type="button" onClick={() => setShowExpenseModal(true)} className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer">+ New Voucher</button>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                                    <tr><th className="py-3 px-4 text-left">Voucher #</th><th className="py-3 px-3 text-left">Category / Payee</th><th className="py-3 px-3 text-left">Method / Ref</th><th className="py-3 px-3 text-left">Status</th><th className="py-3 px-3 text-right">Amount</th><th className="py-3 px-4 text-right">Actions</th></tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {periodExpenses.map(ex => (
                                        <tr key={ex.id} className="hover:bg-slate-50">
                                            <td className="py-3 px-4 font-checkout-mono"><div className="font-bold text-slate-900">{ex.voucherNo}</div><div className="text-[10px] text-slate-400">{String(ex.date).slice(0, 10)}</div></td>
                                            <td className="py-3 px-3"><div className="font-bold text-slate-800">{ex.category} {ex.recurring && <span className="ml-1 text-[9px] bg-sky-50 text-sky-700 px-1.5 py-0.5 rounded font-bold">REC</span>}</div><div className="text-[11px] text-slate-500">{ex.description} · {ex.payee}</div></td>
                                            <td className="py-3 px-3 font-checkout-mono text-slate-600">{ex.method} · {ex.reference}</td>
                                            <td className="py-3 px-3"><span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${ex.status === 'Paid' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : ex.status === 'Approved' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>{ex.status}</span></td>
                                            <td className="py-3 px-3 text-right font-checkout-mono font-bold text-rose-700 tabular-nums">{fmt(ex.amount)}</td>
                                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                                                {ex.status !== 'Paid' && <button type="button" onClick={() => updateExpenseStatus(ex.id, 'Paid')} className="px-2 py-1 bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer">Mark Paid</button>}
                                                <button type="button" onClick={() => printOfficialDoc(`Payment Voucher ${ex.voucherNo}`, `<p style="font-size:13px;"><strong>Payee:</strong> ${ex.payee}<br/><strong>Category:</strong> ${ex.category}<br/><strong>Description:</strong> ${ex.description}<br/><strong>Method / Ref:</strong> ${ex.method} · ${ex.reference}<br/><strong>Amount Paid:</strong> ${fmt(ex.amount)}</p>`, 'PAID VOUCHER')} className="px-2 py-1 bg-slate-100 text-slate-700 rounded text-[10px] font-bold cursor-pointer">Print</button>
                                                <button type="button" onClick={() => deleteExpense(ex.id)} className="px-2 py-1 bg-rose-50 text-rose-700 rounded text-[10px] font-bold cursor-pointer">Del</button>
                                            </td>
                                        </tr>
                                    ))}
                                    {periodExpenses.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-slate-400">No expense vouchers logged in this period.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 5: RECEIVABLES (AR) */}
                {tab === 'ar' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4"><div className="text-[10px] uppercase font-bold text-emerald-700">Current</div><div className="text-lg font-black font-checkout-mono text-emerald-900 mt-1">{fmtShort(arAging.current)}</div></div>
                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4"><div className="text-[10px] uppercase font-bold text-amber-800">1–30 Days Late</div><div className="text-lg font-black font-checkout-mono text-amber-900 mt-1">{fmtShort(arAging.d30)}</div></div>
                            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4"><div className="text-[10px] uppercase font-bold text-orange-800">31–60 Days Late</div><div className="text-lg font-black font-checkout-mono text-orange-900 mt-1">{fmtShort(arAging.d60)}</div></div>
                            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4"><div className="text-[10px] uppercase font-bold text-rose-700">60+ Days Late</div><div className="text-lg font-black font-checkout-mono text-rose-900 mt-1">{fmtShort(arAging.d60plus)}</div></div>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                                <h2 className="text-sm font-extrabold text-slate-900">Customer Credit Accounts ({safeDebtors.length})</h2>
                                <button type="button" onClick={() => setShowDebtorModal(true)} className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-bold cursor-pointer">+ Add Debtor</button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs pos-dense">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500"><tr><th className="py-3 px-4 text-left">Customer / Ref</th><th className="py-3 px-3 text-left">Phone</th><th className="py-3 px-3 text-left">Due Date</th><th className="py-3 px-3 text-right">Balance Due</th><th className="py-3 px-4 text-right">Actions</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {safeDebtors.map(d => {
                                            const reminder = `Hello ${d.name}, friendly reminder from FreshMart Supermarket regarding balance of ${fmt(d.amount)} (Ref: ${d.ref || d.id}) due ${d.due || 'soon'}. Call +254792505624 for help.`;
                                            return (
                                                <tr key={d.id} className="hover:bg-slate-50">
                                                    <td className="py-3 px-4"><div className="font-bold text-slate-900">{d.name}</div><div className="text-[10px] font-checkout-mono text-slate-400">{d.ref || d.id}</div></td>
                                                    <td className="py-3 px-3 font-checkout-mono text-slate-600">{d.phone || '-'}</td>
                                                    <td className="py-3 px-3 font-checkout-mono text-slate-600">{d.due || '-'}</td>
                                                    <td className="py-3 px-3 text-right font-checkout-mono font-bold text-amber-800">{fmt(d.amount)}</td>
                                                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                                                        <button type="button" onClick={() => { setPayingDebtor(d); setPayAmount(String(Number(d.amount || 0).toFixed(2))); setPayRef(''); }} className="px-2.5 py-1 bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer">Collect</button>
                                                        <a href={`https://wa.me/${String(d.phone || '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(reminder)}`} target="_blank" rel="noopener noreferrer" className="px-2 py-1 bg-emerald-50 text-emerald-800 rounded text-[10px] font-bold inline-block">WA</a>
                                                        <a href={`sms:${String(d.phone || '').replace(/[^\d+]/g, '')}?body=${encodeURIComponent(reminder)}`} className="px-2 py-1 bg-sky-50 text-sky-800 rounded text-[10px] font-bold inline-block">SMS</a>
                                                        <button type="button" onClick={() => printOfficialDoc(`Customer Account Statement - ${d.name}`, `<p style="font-size:13px;"><strong>Account:</strong> ${d.name}<br/><strong>Phone:</strong> ${d.phone}<br/><strong>Invoice Ref:</strong> ${d.ref || d.id}<br/><strong>Due Date:</strong> ${d.due}<br/><strong>Outstanding Balance:</strong> ${fmt(d.amount)}</p>`, 'STATEMENT')} className="px-2 py-1 bg-slate-100 text-slate-700 rounded text-[10px] font-bold cursor-pointer">Stmt</button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {safeDebtors.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-slate-400">No active credit receivables.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB 6: BANK & CASH RECONCILIATION */}
                {tab === 'recon' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                            {reconChannels.map(ch => {
                                const physRaw = reconState.counts?.[ch.id];
                                const phys = physRaw !== undefined && physRaw !== '' ? Number(physRaw) : ch.system;
                                const variance = phys - ch.system;
                                return (
                                    <div key={ch.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs">
                                        <div className="font-extrabold text-slate-900">{ch.label}</div>
                                        <div className="flex justify-between text-slate-500"><span>System Expected</span><strong className="font-checkout-mono text-slate-900">{fmtShort(ch.system)}</strong></div>
                                        <div>
                                            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Physical / Statement Count</label>
                                            <input type="number" step="0.01" value={physRaw ?? ch.system.toFixed(2)} onChange={e => setReconState(p => ({ ...p, counts: { ...(p.counts || {}), [ch.id]: e.target.value } }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-checkout-mono font-bold" />
                                        </div>
                                        <div className={`px-2.5 py-1.5 rounded-lg font-checkout-mono font-bold flex justify-between ${Math.abs(variance) < 0.01 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
                                            <span>Variance</span><span>{variance >= 0 ? '+' : ''}{fmtShort(variance)}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                            <h2 className="text-sm font-extrabold text-slate-900">Recent Transactions Reconciliation Checklist</h2>
                            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
                                {periodSales.slice(0, 20).map(tx => {
                                    const checked = (reconState.checkedIds || []).includes(tx.id);
                                    return (
                                        <label key={tx.id} className="py-2 flex items-center justify-between gap-3 cursor-pointer">
                                            <div className="flex items-center gap-2.5">
                                                <input type="checkbox" checked={checked} onChange={() => setReconState(p => {
                                                    const list = p.checkedIds || [];
                                                    return { ...p, checkedIds: checked ? list.filter(x => x !== tx.id) : [...list, tx.id] };
                                                })} />
                                                <span className="font-checkout-mono font-bold text-slate-800">{tx.id}</span>
                                                <span className="text-slate-500">{tx.paymentMethod} · {String(tx.date || '').slice(0, 10)}</span>
                                            </div>
                                            <strong className={`font-checkout-mono ${checked ? 'text-emerald-700' : 'text-slate-900'}`}>{fmt(tx.total)}</strong>
                                        </label>
                                    );
                                })}
                            </div>
                            <textarea rows={2} placeholder="Reconciliation sign-off notes..." value={reconState.notes || ''} onChange={e => setReconState(p => ({ ...p, notes: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs outline-none focus:border-emerald-600" />
                        </div>
                    </div>
                )}

                {/* TAB 7: FISCAL LOOKUP */}
                {tab === 'lookup' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                            <input type="text" value={fiscalQuery} onChange={e => setFiscalQuery(e.target.value)} placeholder="Search Receipt #, eTIMS CUIN, M-Pesa Ref, or Customer..." className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-checkout-mono outline-none focus:border-emerald-600" />
                            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
                                {fiscalResults.map(tx => (
                                    <button key={tx.id} type="button" onClick={() => setSelectedFiscalTx(tx)} className={`w-full py-2.5 px-2 text-left flex items-center justify-between hover:bg-slate-50 rounded-lg cursor-pointer ${selectedFiscalTx?.id === tx.id ? 'bg-emerald-50' : ''}`}>
                                        <div>
                                            <div className="font-checkout-mono font-bold text-slate-900">{tx.id} <span className="text-emerald-700 font-normal">{tx.mpesaReceipt || ''}</span></div>
                                            <div className="text-[10px] text-slate-500">{new Date(tx.date || Date.now()).toLocaleString('en-KE')} · {tx.customerName || 'Walk-in'}</div>
                                        </div>
                                        <strong className="font-checkout-mono text-slate-900">{fmt(tx.total)}</strong>
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
                            <h3 className="font-extrabold text-sm text-slate-900">Fiscal Audit Certificate</h3>
                            {selectedFiscalTx ? (
                                <div className="space-y-2.5">
                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 font-checkout-mono space-y-1">
                                        <div><strong>Receipt #:</strong> {selectedFiscalTx.id}</div>
                                        <div><strong>Method:</strong> {selectedFiscalTx.paymentMethod}</div>
                                        <div><strong>Total:</strong> {fmt(selectedFiscalTx.total)}</div>
                                        <div><strong>CUIN:</strong> {selectedFiscalTx.cuin || selectedFiscalTx.etimsCuin || 'VERIFIED'}</div>
                                    </div>
                                    <button type="button" onClick={() => printOfficialDoc(`Fiscal Audit Certificate - ${selectedFiscalTx.id}`, `<p style="font-size:13px;"><strong>Receipt #:</strong> ${selectedFiscalTx.id}<br/><strong>Date:</strong> ${new Date(selectedFiscalTx.date || Date.now()).toLocaleString('en-KE')}<br/><strong>Customer:</strong> ${selectedFiscalTx.customerName || 'Walk-in'}<br/><strong>Payment:</strong> ${selectedFiscalTx.paymentMethod}<br/><strong>Amount:</strong> ${fmt(selectedFiscalTx.total)}<br/><strong>CUIN:</strong> ${selectedFiscalTx.cuin || selectedFiscalTx.etimsCuin || 'VERIFIED'}</p>`, 'FISCAL VERIFIED')} className="w-full py-2.5 bg-emerald-700 text-white rounded-xl font-bold cursor-pointer">Print Audit Certificate</button>
                                </div>
                            ) : <p className="text-slate-400">Select a receipt on the left to inspect its fiscal audit certificate.</p>}
                        </div>
                    </div>
                )}
            </div>

            {/* LOG EXPENSE MODAL */}
            {showExpenseModal && (
                <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowExpenseModal(false); }}>
                    <form onSubmit={handleAddExpense} className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
                        <div className="bg-emerald-800 text-white px-5 py-4 flex items-center justify-between">
                            <h3 className="font-extrabold text-base">Log Expense Voucher</h3>
                            <button type="button" onClick={() => setShowExpenseModal(false)} className="w-8 h-8 rounded-lg bg-emerald-900 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                        </div>
                        <div className="p-5 grid grid-cols-2 gap-3 text-xs">
                            <div><label className="block font-bold text-slate-700 mb-1">Category</label><select value={expenseForm.category} onChange={e => setExpenseForm(p => ({ ...p, category: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl"><option>Utilities</option><option>Rent</option><option>Payroll</option><option>Transport</option><option>Stock Purchase</option><option>Maintenance</option><option>Marketing</option><option>Misc</option></select></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Amount (KES)</label><input type="number" step="0.01" min="1" required value={expenseForm.amount} onChange={e => setExpenseForm(p => ({ ...p, amount: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" /></div>
                            <div className="col-span-2"><label className="block font-bold text-slate-700 mb-1">Description</label><input type="text" required value={expenseForm.description} onChange={e => setExpenseForm(p => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Payee</label><input type="text" value={expenseForm.payee} onChange={e => setExpenseForm(p => ({ ...p, payee: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Reference #</label><input type="text" value={expenseForm.reference} onChange={e => setExpenseForm(p => ({ ...p, reference: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Date</label><input type="date" value={expenseForm.date} onChange={e => setExpenseForm(p => ({ ...p, date: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Method</label><select value={expenseForm.method} onChange={e => setExpenseForm(p => ({ ...p, method: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl"><option>M-Pesa</option><option>Cash</option><option>Bank Transfer</option><option>Card</option></select></div>
                            <label className="flex items-center gap-2 font-semibold text-slate-700"><input type="checkbox" checked={expenseForm.taxDeductible} onChange={e => setExpenseForm(p => ({ ...p, taxDeductible: e.target.checked }))} /> Tax-Deductible (VAT)</label>
                            <label className="flex items-center gap-2 font-semibold text-slate-700"><input type="checkbox" checked={expenseForm.recurring} onChange={e => setExpenseForm(p => ({ ...p, recurring: e.target.checked }))} /> Recurring Monthly</label>
                            <button type="submit" className="col-span-2 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-extrabold cursor-pointer">Save Expense Voucher</button>
                        </div>
                    </form>
                </div>
            )}

            {/* MANUAL JOURNAL MODAL */}
            {showJournalModal && (
                <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowJournalModal(false); }}>
                    <form onSubmit={handlePostJournal} className="bg-white rounded-2xl border border-slate-200 w-full max-w-md overflow-hidden">
                        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                            <h3 className="font-extrabold text-base">Post Manual Journal Entry</h3>
                            <button type="button" onClick={() => setShowJournalModal(false)} className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                        </div>
                        <div className="p-5 space-y-3 text-xs">
                            <div><label className="block font-bold text-slate-700 mb-1">Debit Account (DR)</label><select value={journalForm.debitAccount} onChange={e => setJournalForm(p => ({ ...p, debitAccount: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl"><option>5100 · Rent &amp; Premises</option><option>5200 · Salaries &amp; Wages</option><option>1000 · Cash on Hand</option><option>1010 · Bank Account</option><option>1020 · M-Pesa Till</option><option>1200 · Inventory Asset</option></select></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Credit Account (CR)</label><select value={journalForm.creditAccount} onChange={e => setJournalForm(p => ({ ...p, creditAccount: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl"><option>1010 · Bank Account</option><option>1000 · Cash on Hand</option><option>1020 · M-Pesa Till</option><option>2000 · Accounts Payable</option><option>3000 · Owner Equity</option><option>4000 · Retail Sales Revenue</option></select></div>
                            <div className="grid grid-cols-2 gap-2">
                                <div><label className="block font-bold text-slate-700 mb-1">Amount (KES)</label><input type="number" step="0.01" min="0.01" required value={journalForm.amount} onChange={e => setJournalForm(p => ({ ...p, amount: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" /></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Date</label><input type="date" value={journalForm.date} onChange={e => setJournalForm(p => ({ ...p, date: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" /></div>
                            </div>
                            <div><label className="block font-bold text-slate-700 mb-1">Memo / Narrative</label><input type="text" required value={journalForm.memo} onChange={e => setJournalForm(p => ({ ...p, memo: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></div>
                            <button type="submit" className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-extrabold cursor-pointer">Post Balanced Entry</button>
                        </div>
                    </form>
                </div>
            )}

            {/* ADD DEBTOR MODAL */}
            {showDebtorModal && (
                <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowDebtorModal(false); }}>
                    <form onSubmit={handleAddDebtor} className="bg-white rounded-2xl border border-slate-200 w-full max-w-md overflow-hidden">
                        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                            <h3 className="font-extrabold text-base">Add Credit Receivable</h3>
                            <button type="button" onClick={() => setShowDebtorModal(false)} className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                        </div>
                        <div className="p-5 space-y-3 text-xs">
                            <div><label className="block font-bold text-slate-700 mb-1">Customer / Business Name</label><input type="text" required value={debtorForm.name} onChange={e => setDebtorForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></div>
                            <div className="grid grid-cols-2 gap-2">
                                <div><label className="block font-bold text-slate-700 mb-1">Phone</label><input type="text" value={debtorForm.phone} onChange={e => setDebtorForm(p => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" /></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Amount (KES)</label><input type="number" step="0.01" min="1" required value={debtorForm.amount} onChange={e => setDebtorForm(p => ({ ...p, amount: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" /></div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div><label className="block font-bold text-slate-700 mb-1">Invoice Ref</label><input type="text" value={debtorForm.ref} onChange={e => setDebtorForm(p => ({ ...p, ref: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" /></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Due Date</label><input type="date" value={debtorForm.due} onChange={e => setDebtorForm(p => ({ ...p, due: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" /></div>
                            </div>
                            <button type="submit" className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-extrabold cursor-pointer">Save Account</button>
                        </div>
                    </form>
                </div>
            )}

            {/* COLLECT DEBTOR MODAL */}
            {payingDebtor && (
                <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setPayingDebtor(null); }}>
                    <form onSubmit={handleConfirmDebtorPayment} className="bg-white rounded-2xl border border-slate-200 w-full max-w-md overflow-hidden">
                        <div className="bg-emerald-700 px-5 py-4 text-white flex items-center justify-between">
                            <div><h3 className="font-extrabold text-base">Collect Receivable</h3><p className="text-xs text-emerald-100">{payingDebtor.name} · Bal {fmt(payingDebtor.amount)}</p></div>
                            <button type="button" onClick={() => setPayingDebtor(null)} className="w-8 h-8 rounded-lg bg-emerald-800 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                        </div>
                        <div className="p-5 space-y-3 text-xs">
                            <div><label className="block font-bold text-slate-700 mb-1">Amount (KES)</label><input type="number" step="0.01" min="0.01" max={payingDebtor.amount} required value={payAmount} onChange={e => setPayAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Settlement Method</label><select value={payMethod} onChange={e => setPayMethod(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl"><option>M-Pesa</option><option>Cash</option><option>Bank</option><option>Card</option></select></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Reference #</label><input type="text" value={payRef} onChange={e => setPayRef(e.target.value)} placeholder="Optional receipt / M-Pesa ref" className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" /></div>
                            <button type="submit" className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-extrabold cursor-pointer">Confirm Collection</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}