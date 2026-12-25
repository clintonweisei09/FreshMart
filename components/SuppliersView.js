function SuppliersView({
    suppliers = [],
    setSuppliers,
    purchaseOrders = [],
    setPurchaseOrders,
    products = [],
    activeBranchId = 'L1',
    onReceivePO
}) {
    const [tab, setTab] = React.useState('overview'); // overview | orders | vendors | grn | payables | reorder
    const [searchQuery, setSearchQuery] = React.useState('');
    const [poStatusFilter, setPoStatusFilter] = React.useState('all');
    const [vendorStatusFilter, setVendorStatusFilter] = React.useState('all');
    const [notice, setNotice] = React.useState('');

    // Extra procurement state persisted in SQLite via window.opsSync with offline localStorage fallback
    const opsHydratedRef = React.useRef(false);
    const [grnLogs, setGrnLogs] = React.useState(() => {
        if (window.opsSync) return window.opsSync.opsLoadLocal('freshmart_grn_logs_v1', []);
        try {
            const raw = localStorage.getItem('freshmart_grn_logs_v1');
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });
    const [vendorPayments, setVendorPayments] = React.useState(() => {
        if (window.opsSync) return window.opsSync.opsLoadLocal('freshmart_vendor_payments_v1', []);
        try {
            const raw = localStorage.getItem('freshmart_vendor_payments_v1');
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });
    const [vendorMetaMap, setVendorMetaMap] = React.useState(() => {
        if (window.opsSync) return window.opsSync.opsLoadLocal('freshmart_supplier_meta_v1', {});
        try {
            const raw = localStorage.getItem('freshmart_supplier_meta_v1');
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    });
    const [poMetaMap, setPoMetaMap] = React.useState(() => {
        if (window.opsSync) return window.opsSync.opsLoadLocal('freshmart_po_meta_v1', {});
        try {
            const raw = localStorage.getItem('freshmart_po_meta_v1');
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    });

    React.useEffect(() => {
        let active = true;
        if (!window.opsSync) { opsHydratedRef.current = true; return; }
        (async () => {
            try {
                const [g, vp, sm, pm] = await Promise.all([
                    window.opsSync.opsFetchFromServer('grn_logs'),
                    window.opsSync.opsFetchFromServer('vendor_payments'),
                    window.opsSync.opsFetchFromServer('supplier_meta'),
                    window.opsSync.opsFetchFromServer('po_meta')
                ]);
                if (!active) return;
                if (Array.isArray(g)) { setGrnLogs(g); try { localStorage.setItem('freshmart_grn_logs_v1', JSON.stringify(g)); } catch {} }
                if (Array.isArray(vp)) { setVendorPayments(vp); try { localStorage.setItem('freshmart_vendor_payments_v1', JSON.stringify(vp)); } catch {} }
                if (sm && typeof sm === 'object' && !Array.isArray(sm)) { setVendorMetaMap(sm); try { localStorage.setItem('freshmart_supplier_meta_v1', JSON.stringify(sm)); } catch {} }
                if (pm && typeof pm === 'object' && !Array.isArray(pm)) { setPoMetaMap(pm); try { localStorage.setItem('freshmart_po_meta_v1', JSON.stringify(pm)); } catch {} }
            } finally {
                if (active) opsHydratedRef.current = true;
            }
        })();
        return () => { active = false; };
    }, []);

    React.useEffect(() => {
        if (!opsHydratedRef.current) return;
        if (window.opsSync) window.opsSync.opsSave('grn_logs', 'freshmart_grn_logs_v1', grnLogs);
        else try { localStorage.setItem('freshmart_grn_logs_v1', JSON.stringify(grnLogs)); } catch {}
    }, [grnLogs]);
    React.useEffect(() => {
        if (!opsHydratedRef.current) return;
        if (window.opsSync) window.opsSync.opsSave('vendor_payments', 'freshmart_vendor_payments_v1', vendorPayments);
        else try { localStorage.setItem('freshmart_vendor_payments_v1', JSON.stringify(vendorPayments)); } catch {}
    }, [vendorPayments]);
    React.useEffect(() => {
        if (!opsHydratedRef.current) return;
        if (window.opsSync) window.opsSync.opsSave('supplier_meta', 'freshmart_supplier_meta_v1', vendorMetaMap);
        else try { localStorage.setItem('freshmart_supplier_meta_v1', JSON.stringify(vendorMetaMap)); } catch {}
    }, [vendorMetaMap]);
    React.useEffect(() => {
        if (!opsHydratedRef.current) return;
        if (window.opsSync) window.opsSync.opsSave('po_meta', 'freshmart_po_meta_v1', poMetaMap);
        else try { localStorage.setItem('freshmart_po_meta_v1', JSON.stringify(poMetaMap)); } catch {}
    }, [poMetaMap]);

    // Modals
    const [showVendorModal, setShowVendorModal] = React.useState(false);
    const [editingVendor, setEditingVendor] = React.useState(null);
    const [selectedVendorDetail, setSelectedVendorDetail] = React.useState(null);
    const [showPoModal, setShowPoModal] = React.useState(false);
    const [receivingPo, setReceivingPo] = React.useState(null);
    const [payingPo, setPayingPo] = React.useState(null);
    const [selectedReorderIds, setSelectedReorderIds] = React.useState([]);

    const [vendorForm, setVendorForm] = React.useState({
        name: '', contact: '', phone: '', email: '', address: '',
        kraPin: '', paybill: '', bankAccount: '', terms: 'Net 30',
        leadTimeDays: '2', creditLimit: '250000', rating: '4.5',
        category: 'General', status: 'Active', notes: ''
    });

    const [poForm, setPoForm] = React.useState({
        supplierId: '', expectedDate: '', priority: 'Normal',
        terms: 'Net 30', vatRate: '16', discount: '0', notes: '',
        lines: []
    });
    const [poLineDraft, setPoLineDraft] = React.useState({ productId: '', name: '', qty: '10', cost: '' });

    const [grnForm, setGrnForm] = React.useState({
        invoiceNo: '', waybillNo: '', driverName: '', vehiclePlate: '',
        receivedBy: 'Store Manager', notes: '', lines: []
    });

    const [payForm, setPayForm] = React.useState({
        amount: '', method: 'Bank Transfer', reference: '', date: new Date().toISOString().slice(0, 10), notes: ''
    });

    const showToast = (msg) => {
        setNotice(msg);
        setTimeout(() => setNotice(''), 3200);
    };

    const fmt = (n) => `KES ${Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmtShort = (n) => `KES ${Math.round(Number(n || 0)).toLocaleString('en-KE')}`;
    const daysBetween = (dateStr) => {
        if (!dateStr) return 0;
        const d = new Date(dateStr).getTime();
        if (!Number.isFinite(d)) return 0;
        return Math.floor((Date.now() - d) / 86400000);
    };

    // Enrich suppliers with persistent metadata & computed spend/AP
    const enrichedSuppliers = React.useMemo(() => {
        const defaultTerms = ['Net 14', 'Net 30', 'COD', 'Net 45'];
        return (Array.isArray(suppliers) ? suppliers : []).map((s, idx) => {
            const meta = vendorMetaMap[s.id] || {};
            const myPos = (Array.isArray(purchaseOrders) ? purchaseOrders : []).filter(p => String(p.supplierId) === String(s.id) || String(p.supplierName || '').toLowerCase() === String(s.name || '').toLowerCase());
            const totalSpend = myPos.filter(p => p.status !== 'Cancelled').reduce((sum, p) => sum + Number(p.totalCost || p.total || 0), 0);
            const receivedPos = myPos.filter(p => p.status === 'Received' || p.status === 'Partially Received');
            const paidForVendor = vendorPayments.filter(vp => String(vp.supplierId) === String(s.id)).reduce((sum, vp) => sum + Number(vp.amount || 0), 0);
            const billedTotal = receivedPos.reduce((sum, p) => sum + Number(p.totalCost || p.total || 0), 0);
            const openPayable = Math.max(0, billedTotal - paidForVendor);
            const creditLimit = Number(meta.creditLimit ?? s.creditLimit ?? 250000);
            return {
                ...s,
                contact: meta.contact ?? s.contact ?? s.contactPerson ?? 'Account Rep',
                phone: meta.phone ?? s.phone ?? '+254700000000',
                email: meta.email ?? s.email ?? `orders@${String(s.name || 'vendor').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'vendor'}.co.ke`,
                address: meta.address ?? s.address ?? 'Industrial Area, Nairobi',
                kraPin: meta.kraPin ?? s.kraPin ?? `P051${String(10000 + idx * 137).slice(0, 5)}K`,
                paybill: meta.paybill ?? s.paybill ?? `522${String(522 + idx * 11).slice(0, 3)}`,
                bankAccount: meta.bankAccount ?? s.bankAccount ?? `KCB-1190${String(240 + idx * 19).slice(0, 4)}`,
                terms: meta.terms ?? s.terms ?? defaultTerms[idx % defaultTerms.length],
                leadTimeDays: Number(meta.leadTimeDays ?? s.leadTimeDays ?? (2 + (idx % 4))),
                creditLimit,
                rating: Number(meta.rating ?? s.rating ?? (4.1 + (idx % 9) * 0.1).toFixed(1)),
                category: meta.category ?? s.category ?? 'General Supply',
                status: meta.status ?? s.status ?? 'Active',
                notes: meta.notes ?? s.notes ?? '',
                poCount: myPos.length,
                openPoCount: myPos.filter(p => !['Received', 'Cancelled'].includes(p.status)).length,
                totalSpend,
                billedTotal,
                paidTotal: paidForVendor,
                openPayable,
                creditUtilPct: creditLimit > 0 ? Math.min(100, Math.round((openPayable / creditLimit) * 100)) : 0,
            };
        });
    }, [suppliers, purchaseOrders, vendorPayments, vendorMetaMap]);

    // Enrich POs with persistent metadata & AP payments
    const enrichedOrders = React.useMemo(() => {
        return (Array.isArray(purchaseOrders) ? purchaseOrders : []).map(po => {
            const meta = poMetaMap[po.id] || {};
            const items = Array.isArray(po.items) ? po.items : [];
            const rawSubtotal = items.reduce((s, it) => s + (Number(it.qty || it.quantity || 1) * Number(it.cost || it.unitCost || it.price || 0)), 0);
            const totalCost = Number(po.totalCost ?? po.total ?? rawSubtotal);
            const disc = Number(meta.discount ?? po.discount ?? 0);
            const vatRate = Number(meta.vatRate ?? po.vatRate ?? 16);
            const paidAmt = vendorPayments.filter(vp => String(vp.poId) === String(po.id)).reduce((s, vp) => s + Number(vp.amount || 0), 0);
            const isBillable = po.status === 'Received' || po.status === 'Partially Received';
            const balanceDue = isBillable ? Math.max(0, totalCost - paidAmt) : 0;
            const createdDate = po.date || po.createdAt || new Date().toISOString();
            const termDays = parseInt(String(meta.terms || 'Net 30').replace(/\D/g, ''), 10) || 0;
            const dueDate = meta.dueDate || po.dueDate || new Date(new Date(createdDate).getTime() + termDays * 86400000).toISOString().slice(0, 10);
            const overdueDays = balanceDue > 0 ? Math.max(0, daysBetween(dueDate)) : 0;
            return {
                ...po,
                items,
                totalCost,
                subtotal: rawSubtotal > 0 ? rawSubtotal : totalCost / (1 + vatRate / 100),
                vatRate,
                discount: disc,
                priority: meta.priority || po.priority || 'Normal',
                terms: meta.terms || po.terms || 'Net 30',
                expectedDate: meta.expectedDate || po.expectedDate || new Date(new Date(createdDate).getTime() + 2 * 86400000).toISOString().slice(0, 10),
                dueDate,
                overdueDays,
                notes: meta.notes || po.notes || '',
                paidAmt,
                balanceDue,
                branchId: po.branchId || activeBranchId,
                supplierName: po.supplierName || (enrichedSuppliers.find(s => String(s.id) === String(po.supplierId))?.name) || 'Supplier',
            };
        }).sort((a, b) => new Date(b.date || b.createdAt || 0).getTime() - new Date(a.date || a.createdAt || 0).getTime());
    }, [purchaseOrders, poMetaMap, vendorPayments, enrichedSuppliers, activeBranchId]);

    // Low-stock reorder candidates
    const reorderItems = React.useMemo(() => {
        const list = Array.isArray(products) ? products : [];
        return list.filter(p => {
            const stk = typeof getBranchStock === 'function' ? getBranchStock(p, activeBranchId) : Number(p.stock || 0);
            const thr = Number(p.reorderPoint || p.minStock || 12);
            return stk <= thr;
        }).map((p, idx) => {
            const stk = typeof getBranchStock === 'function' ? getBranchStock(p, activeBranchId) : Number(p.stock || 0);
            const thr = Number(p.reorderPoint || p.minStock || 12);
            const suggestedQty = Math.max(10, thr * 2 - stk);
            const unitCost = Number(p.costPrice || p.cost || Number(p.price || 0) * 0.72);
            const preferredSupplier = enrichedSuppliers.find(s => String(s.name).toLowerCase() === String(p.supplier || '').toLowerCase()) || enrichedSuppliers[idx % Math.max(1, enrichedSuppliers.length)] || null;
            return {
                ...p,
                currentStock: stk,
                reorderPoint: thr,
                suggestedQty,
                unitCost: Math.round(unitCost * 100) / 100,
                estTotal: Math.round(suggestedQty * unitCost * 100) / 100,
                preferredSupplierId: preferredSupplier?.id || '',
                preferredSupplierName: preferredSupplier?.name || p.supplier || 'Unassigned Vendor'
            };
        }).sort((a, b) => a.currentStock - b.currentStock);
    }, [products, activeBranchId, enrichedSuppliers]);

    // KPI aggregations
    const openPOs = enrichedOrders.filter(p => ['Draft', 'Pending', 'Approved', 'In Transit', 'Partially Received'].includes(p.status));
    const openPOValue = openPOs.reduce((s, p) => s + Number(p.totalCost || 0), 0);
    const totalProcuredSpend = enrichedOrders.filter(p => p.status !== 'Cancelled').reduce((s, p) => s + Number(p.totalCost || 0), 0);
    const receivedCount = enrichedOrders.filter(p => p.status === 'Received').length;
    const totalPayablesDue = enrichedOrders.reduce((s, p) => s + p.balanceDue, 0);
    const overduePayablesCount = enrichedOrders.filter(p => p.overdueDays > 0).length;
    const activeVendorsCount = enrichedSuppliers.filter(s => s.status !== 'On Hold').length;
    const estReorderCost = reorderItems.reduce((s, r) => s + r.estTotal, 0);

    // AP Aging Buckets
    const apAging = React.useMemo(() => {
        const buckets = { current: 0, d30: 0, d60: 0, d60plus: 0 };
        enrichedOrders.filter(p => p.balanceDue > 0).forEach(p => {
            if (p.overdueDays <= 0) buckets.current += p.balanceDue;
            else if (p.overdueDays <= 30) buckets.d30 += p.balanceDue;
            else if (p.overdueDays <= 60) buckets.d60 += p.balanceDue;
            else buckets.d60plus += p.balanceDue;
        });
        return buckets;
    }, [enrichedOrders]);

    // Filtered lists
    const filteredOrders = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return enrichedOrders.filter(p => {
            if (poStatusFilter !== 'all' && p.status !== poStatusFilter) return false;
            if (!q) return true;
            return String(p.id || '').toLowerCase().includes(q)
                || String(p.supplierName || '').toLowerCase().includes(q)
                || String(p.notes || '').toLowerCase().includes(q);
        });
    }, [enrichedOrders, poStatusFilter, searchQuery]);

    const filteredSuppliers = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return enrichedSuppliers.filter(s => {
            if (vendorStatusFilter !== 'all' && s.status !== vendorStatusFilter) return false;
            if (!q) return true;
            return String(s.name || '').toLowerCase().includes(q)
                || String(s.contact || '').toLowerCase().includes(q)
                || String(s.phone || '').toLowerCase().includes(q)
                || String(s.kraPin || '').toLowerCase().includes(q)
                || String(s.category || '').toLowerCase().includes(q);
        });
    }, [enrichedSuppliers, vendorStatusFilter, searchQuery]);

    const topSuppliersBySpend = React.useMemo(() => {
        return [...enrichedSuppliers].sort((a, b) => b.totalSpend - a.totalSpend).slice(0, 6);
    }, [enrichedSuppliers]);
    const maxVendorSpend = Math.max(1, ...topSuppliersBySpend.map(s => s.totalSpend));

    const statusBadgeClass = (st) => {
        if (st === 'Received') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        if (st === 'Partially Received') return 'bg-teal-50 text-teal-700 border-teal-200';
        if (st === 'Approved' || st === 'In Transit') return 'bg-sky-50 text-sky-700 border-sky-200';
        if (st === 'Draft' || st === 'Pending') return 'bg-amber-50 text-amber-800 border-amber-200';
        if (st === 'Cancelled') return 'bg-rose-50 text-rose-700 border-rose-200';
        return 'bg-slate-100 text-slate-700 border-slate-200';
    };

    const priorityBadgeClass = (pr) => {
        if (pr === 'Critical') return 'bg-rose-50 text-rose-700 border-rose-200';
        if (pr === 'Urgent') return 'bg-amber-50 text-amber-800 border-amber-200';
        return 'bg-slate-100 text-slate-600 border-slate-200';
    };

    // --- Actions ---
    const openCreateVendor = () => {
        setEditingVendor(null);
        setVendorForm({
            name: '', contact: '', phone: '', email: '', address: 'Industrial Area, Nairobi',
            kraPin: '', paybill: '', bankAccount: '', terms: 'Net 30',
            leadTimeDays: '2', creditLimit: '250000', rating: '4.5',
            category: 'General Supply', status: 'Active', notes: ''
        });
        setShowVendorModal(true);
    };

    const openEditVendor = (v) => {
        setEditingVendor(v);
        setVendorForm({
            name: v.name || '', contact: v.contact || '', phone: v.phone || '',
            email: v.email || '', address: v.address || '', kraPin: v.kraPin || '',
            paybill: v.paybill || '', bankAccount: v.bankAccount || '',
            terms: v.terms || 'Net 30', leadTimeDays: String(v.leadTimeDays ?? 2),
            creditLimit: String(v.creditLimit ?? 250000), rating: String(v.rating ?? 4.5),
            category: v.category || 'General Supply', status: v.status || 'Active',
            notes: v.notes || ''
        });
        setShowVendorModal(true);
    };

    const handleSaveVendor = (e) => {
        e.preventDefault();
        if (!vendorForm.name.trim()) return;
        const id = editingVendor ? editingVendor.id : `SUP-${Date.now().toString().slice(-6)}`;
        const baseRecord = {
            ...(editingVendor || {}),
            id,
            name: vendorForm.name.trim(),
            contact: vendorForm.contact.trim() || 'Account Rep',
            phone: vendorForm.phone.trim() || '+254700000000',
            email: vendorForm.email.trim(),
            category: vendorForm.category.trim() || 'General Supply',
            kraPin: vendorForm.kraPin.trim(),
            terms: vendorForm.terms,
            leadTimeDays: Math.max(0, Number(vendorForm.leadTimeDays || 2)),
            creditLimit: Math.max(0, Number(vendorForm.creditLimit || 0)),
            status: vendorForm.status
        };
        if (setSuppliers) {
            setSuppliers(prev => editingVendor
                ? prev.map(s => String(s.id) === String(id) ? { ...s, ...baseRecord } : s)
                : [baseRecord, ...prev]
            );
        }
        setVendorMetaMap(prev => ({
            ...prev,
            [id]: {
                contact: baseRecord.contact, phone: baseRecord.phone, email: baseRecord.email,
                address: vendorForm.address.trim(), kraPin: baseRecord.kraPin,
                paybill: vendorForm.paybill.trim(), bankAccount: vendorForm.bankAccount.trim(),
                terms: vendorForm.terms, leadTimeDays: baseRecord.leadTimeDays,
                creditLimit: baseRecord.creditLimit, rating: Math.min(5, Math.max(1, Number(vendorForm.rating || 4.5))),
                category: baseRecord.category, status: vendorForm.status, notes: vendorForm.notes.trim()
            }
        }));
        setShowVendorModal(false);
        showToast(editingVendor ? `Updated supplier ${baseRecord.name}` : `Added supplier ${baseRecord.name}`);
    };

    const openNewPo = (preselectVendorId = '') => {
        const defaultSup = preselectVendorId || enrichedSuppliers[0]?.id || '';
        const supObj = enrichedSuppliers.find(s => String(s.id) === String(defaultSup));
        setPoForm({
            supplierId: defaultSup,
            expectedDate: new Date(Date.now() + ((supObj?.leadTimeDays || 2) * 86400000)).toISOString().slice(0, 10),
            priority: 'Normal',
            terms: supObj?.terms || 'Net 30',
            vatRate: '16',
            discount: '0',
            notes: '',
            lines: []
        });
        setPoLineDraft({ productId: products[0]?.id || '', name: products[0]?.name || '', qty: '10', cost: products[0] ? String(Math.round(Number(products[0].costPrice || products[0].price * 0.72))) : '' });
        setShowPoModal(true);
    };

    const addPoLine = () => {
        const qty = Math.max(1, Number(poLineDraft.qty || 1));
        const cost = Math.max(0, Number(poLineDraft.cost || 0));
        const prod = products.find(p => String(p.id) === String(poLineDraft.productId));
        const name = (poLineDraft.name || prod?.name || '').trim();
        if (!name || cost <= 0) return;
        setPoForm(prev => ({
            ...prev,
            lines: [...prev.lines, { id: prod?.id || `ITEM-${Date.now()}`, name, sku: prod?.sku || '', qty, cost, lineTotal: Math.round(qty * cost * 100) / 100 }]
        }));
        setPoLineDraft({ productId: '', name: '', qty: '10', cost: '' });
    };

    const handleCreatePo = (e) => {
        e.preventDefault();
        if (!poForm.supplierId || poForm.lines.length === 0) {
            showToast('Select a supplier and add at least one line item.');
            return;
        }
        const sup = enrichedSuppliers.find(s => String(s.id) === String(poForm.supplierId));
        const subtotal = poForm.lines.reduce((s, l) => s + l.lineTotal, 0);
        const disc = Math.max(0, Number(poForm.discount || 0));
        const net = Math.max(0, subtotal - disc);
        const vatRate = Math.max(0, Number(poForm.vatRate || 0));
        const totalCost = Math.round((net * (1 + vatRate / 100)) * 100) / 100;
        const poId = `PO-${Date.now().toString().slice(-6)}`;
        const newPo = {
            id: poId,
            supplierId: poForm.supplierId,
            supplierName: sup?.name || 'Supplier',
            date: new Date().toISOString(),
            status: 'Pending',
            branchId: activeBranchId,
            items: poForm.lines.map(l => ({ id: l.id, name: l.name, sku: l.sku, qty: l.qty, quantity: l.qty, cost: l.cost, unitCost: l.cost })),
            totalCost
        };
        if (setPurchaseOrders) setPurchaseOrders(prev => [newPo, ...prev]);
        setPoMetaMap(prev => ({
            ...prev,
            [poId]: {
                expectedDate: poForm.expectedDate,
                priority: poForm.priority,
                terms: poForm.terms,
                vatRate,
                discount: disc,
                notes: poForm.notes.trim()
            }
        }));
        setShowPoModal(false);
        setTab('orders');
        showToast(`Created ${poId} for ${newPo.supplierName} (${fmt(totalCost)})`);
    };

    const updatePoStatus = (poId, nextStatus) => {
        if (!setPurchaseOrders) return;
        setPurchaseOrders(prev => prev.map(p => String(p.id) === String(poId) ? { ...p, status: nextStatus } : p));
        showToast(`PO ${poId} updated to ${nextStatus}`);
    };

    const openReceiveModal = (po) => {
        setReceivingPo(po);
        setGrnForm({
            invoiceNo: `INV-${String(po.id).replace(/\D/g, '').slice(-5) || '1001'}`,
            waybillNo: `WB-${Date.now().toString().slice(-5)}`,
            driverName: '',
            vehiclePlate: '',
            receivedBy: 'Store Manager',
            notes: '',
            lines: (po.items || []).map(it => ({
                id: it.id,
                name: it.name,
                orderedQty: Number(it.qty || it.quantity || 1),
                receivedQty: Number(it.qty || it.quantity || 1),
                damagedQty: 0,
                cost: Number(it.cost || it.unitCost || 0)
            }))
        });
    };

    const handleConfirmGrn = (e) => {
        e.preventDefault();
        if (!receivingPo) return;
        const orderedTotal = grnForm.lines.reduce((s, l) => s + l.orderedQty, 0);
        const receivedTotal = grnForm.lines.reduce((s, l) => s + Number(l.receivedQty || 0), 0);
        const damagedTotal = grnForm.lines.reduce((s, l) => s + Number(l.damagedQty || 0), 0);
        const grnValue = grnForm.lines.reduce((s, l) => s + (Number(l.receivedQty || 0) * Number(l.cost || 0)), 0);
        const isPartial = receivedTotal < orderedTotal;
        const grnId = `GRN-${Date.now().toString().slice(-6)}`;

        const log = {
            id: grnId,
            poId: receivingPo.id,
            supplierId: receivingPo.supplierId,
            supplierName: receivingPo.supplierName,
            date: new Date().toISOString(),
            invoiceNo: grnForm.invoiceNo.trim(),
            waybillNo: grnForm.waybillNo.trim(),
            driverName: grnForm.driverName.trim() || 'Courier Driver',
            vehiclePlate: grnForm.vehiclePlate.trim().toUpperCase() || 'KXX 000X',
            receivedBy: grnForm.receivedBy.trim() || 'Store Manager',
            orderedTotal,
            receivedTotal,
            damagedTotal,
            variance: receivedTotal - orderedTotal,
            totalValue: grnValue > 0 ? grnValue : receivingPo.totalCost,
            notes: grnForm.notes.trim(),
            lines: grnForm.lines
        };
        setGrnLogs(prev => [log, ...prev]);

        if (isPartial) {
            if (setPurchaseOrders) {
                setPurchaseOrders(prev => prev.map(p => String(p.id) === String(receivingPo.id) ? { ...p, status: 'Partially Received' } : p));
            }
        } else if (typeof onReceivePO === 'function') {
            onReceivePO(receivingPo.id);
        } else if (setPurchaseOrders) {
            setPurchaseOrders(prev => prev.map(p => String(p.id) === String(receivingPo.id) ? { ...p, status: 'Received' } : p));
        }

        setReceivingPo(null);
        setTab('grn');
        showToast(`Recorded ${grnId} (${isPartial ? 'Partial Delivery' : 'Full Delivery'}) for ${receivingPo.id}`);
    };

    const openPayModal = (po) => {
        setPayingPo(po);
        setPayForm({
            amount: String(po.balanceDue.toFixed(2)),
            method: 'Bank Transfer',
            reference: `PAY-${Date.now().toString().slice(-6)}`,
            date: new Date().toISOString().slice(0, 10),
            notes: ''
        });
    };

    const handleConfirmVendorPayment = (e) => {
        e.preventDefault();
        if (!payingPo) return;
        const amt = Math.min(payingPo.balanceDue, Math.max(0.01, Number(payForm.amount || 0)));
        const rec = {
            id: `VP-${Date.now().toString().slice(-6)}`,
            poId: payingPo.id,
            supplierId: payingPo.supplierId,
            supplierName: payingPo.supplierName,
            amount: amt,
            method: payForm.method,
            reference: payForm.reference.trim() || '-',
            date: payForm.date || new Date().toISOString().slice(0, 10),
            notes: payForm.notes.trim()
        };
        setVendorPayments(prev => [rec, ...prev]);
        setPayingPo(null);
        showToast(`Recorded vendor payment of ${fmt(amt)} to ${payingPo.supplierName}`);
    };

    const handleGenerateBulkPo = () => {
        const chosen = reorderItems.filter(r => selectedReorderIds.includes(r.id));
        if (chosen.length === 0) {
            showToast('Select at least one low-stock item first.');
            return;
        }
        const grouped = {};
        chosen.forEach(item => {
            const key = item.preferredSupplierId || 'UNASSIGNED';
            if (!grouped[key]) grouped[key] = { supplierId: item.preferredSupplierId, supplierName: item.preferredSupplierName, items: [] };
            grouped[key].items.push(item);
        });
        const created = [];
        Object.values(grouped).forEach((grp, idx) => {
            const poId = `PO-${(Date.now() + idx).toString().slice(-6)}`;
            const totalCost = grp.items.reduce((s, it) => s + it.estTotal, 0);
            created.push({
                id: poId,
                supplierId: grp.supplierId || (enrichedSuppliers[0]?.id || 'SUP-01'),
                supplierName: grp.supplierName,
                date: new Date().toISOString(),
                status: 'Draft',
                branchId: activeBranchId,
                items: grp.items.map(it => ({ id: it.id, name: it.name, sku: it.sku || '', qty: it.suggestedQty, quantity: it.suggestedQty, cost: it.unitCost, unitCost: it.unitCost })),
                totalCost: Math.round(totalCost * 100) / 100
            });
        });
        if (setPurchaseOrders) setPurchaseOrders(prev => [...created, ...prev]);
        setSelectedReorderIds([]);
        setTab('orders');
        showToast(`Generated ${created.length} Draft PO${created.length > 1 ? 's' : ''} from ${chosen.length} reorder alerts.`);
    };

    const handleExportCsv = () => {
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = [['PO #', 'Supplier', 'Status', 'Priority', 'Terms', 'Expected Date', 'Items', 'Total (KES)', 'Paid (KES)', 'Balance Due (KES)']];
        enrichedOrders.forEach(p => {
            rows.push([p.id, p.supplierName, p.status, p.priority, p.terms, p.expectedDate, p.items.length, p.totalCost.toFixed(2), p.paidAmt.toFixed(2), p.balanceDue.toFixed(2)]);
        });
        const blob = new Blob([rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `FreshMart-Procurement-POs-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Exported procurement CSV report.');
    };

    const printDocument = (docType, doc) => {
        const area = document.getElementById('print-area');
        if (!area) return;
        const esc = typeof escapeHtmlText === 'function' ? escapeHtmlText : (x) => String(x ?? '');
        const isGrn = docType === 'GRN';
        const stampHtml = typeof buildOfficialStampHtml === 'function'
            ? buildOfficialStampHtml({
                title: 'FRESHMART',
                subtitle: isGrn ? 'GOODS RECEIVED' : (doc.status === 'Cancelled' ? 'CANCELLED' : 'PURCHASE ORDER'),
                line1: 'PROCUREMENT DEPT',
                line2: doc.supplierName || 'CENTRAL STORES',
                phone: '+254792505624',
                date: doc.date || new Date().toISOString()
            })
            : '';
        const rows = (isGrn ? doc.lines : doc.items || []).map(it => isGrn
            ? `<tr><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;">${esc(it.name)}</td><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${it.orderedQty}</td><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${it.receivedQty}</td><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${it.damagedQty || 0}</td><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;font-weight:700;">${fmt(Number(it.receivedQty || 0) * Number(it.cost || 0))}</td></tr>`
            : `<tr><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;">${esc(it.name)}</td><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${it.qty || it.quantity || 1}</td><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${fmt(it.cost || it.unitCost || 0)}</td><td style="padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;font-weight:700;">${fmt((it.qty || it.quantity || 1) * (it.cost || it.unitCost || 0))}</td></tr>`
        ).join('');
        area.innerHTML = `
            <div style="font-family:'Inter',sans-serif;max-width:740px;margin:0 auto;padding:28px;color:#0f172a;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #312e81;padding-bottom:14px;margin-bottom:18px;">
                    <div>
                        <h1 style="margin:0;font-size:22px;font-weight:900;letter-spacing:0.06em;">FRESHMART SUPERMARKET</h1>
                        <p style="margin:4px 0 0;font-size:12px;color:#475569;">Procurement &amp; Supply Chain · Tel: +254792505624</p>
                    </div>
                    <div style="text-align:right;font-family:monospace;">
                        <div style="font-size:11px;font-weight:800;color:#4338ca;text-transform:uppercase;">${isGrn ? 'Goods Received Note' : 'Official Purchase Order'}</div>
                        <div style="font-size:17px;font-weight:900;">${esc(doc.id)}</div>
                        <div style="font-size:11px;color:#475569;">${new Date(doc.date || Date.now()).toLocaleDateString('en-KE')}</div>
                    </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-size:12px;margin-bottom:16px;">
                    <div><strong>Supplier:</strong> ${esc(doc.supplierName)}</div>
                    <div><strong>${isGrn ? 'PO Reference:' : 'Status:'}</strong> ${esc(isGrn ? doc.poId : doc.status)}</div>
                    ${isGrn ? `<div><strong>Invoice #:</strong> ${esc(doc.invoiceNo)}</div><div><strong>Driver / Plate:</strong> ${esc(doc.driverName)} (${esc(doc.vehiclePlate)})</div>` : `<div><strong>Expected Delivery:</strong> ${esc(doc.expectedDate)}</div><div><strong>Terms / Priority:</strong> ${esc(doc.terms)} · ${esc(doc.priority)}</div>`}
                </div>
                <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:18px;">
                    <thead><tr style="background:#312e81;color:#fff;">
                        <th style="padding:8px;text-align:left;">Item Description</th>
                        ${isGrn ? '<th style="padding:8px;text-align:right;">Ordered</th><th style="padding:8px;text-align:right;">Received</th><th style="padding:8px;text-align:right;">Damaged</th><th style="padding:8px;text-align:right;">Value</th>' : '<th style="padding:8px;text-align:right;">Qty</th><th style="padding:8px;text-align:right;">Unit Cost</th><th style="padding:8px;text-align:right;">Line Total</th>'}
                    </tr></thead>
                    <tbody>${rows}</tbody>
                </table>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
                    <div style="font-size:12px;">
                        <div style="font-weight:900;font-size:15px;">Total Value: ${fmt(isGrn ? doc.totalValue : doc.totalCost)}</div>
                        <p style="margin-top:24px;border-top:1px solid #94a3b8;padding-top:4px;font-size:11px;color:#64748b;">Authorized Procurement Officer Signature</p>
                    </div>
                    <div>${stampHtml}</div>
                </div>
                <p style="text-align:center;font-family:monospace;font-size:10px;color:#475569;margin-top:20px;border-top:1px dashed #cbd5e1;padding-top:10px;">***System Developed by clinton weisei***</p>
            </div>
        `;
        window.print();
    };

    const handleExportEmeraldPdf = async () => {
        if (!window.opsSync) { showToast('PDF exporter unavailable.'); return; }
        try {
            const today = new Date().toISOString().slice(0, 10);
            let payload;
            if (tab === 'grn') {
                payload = {
                    title: 'Goods Received Notes (GRN) Log',
                    subtitle: 'Certified Warehouse Receiving & Quality Inspection Summary',
                    filename: `FreshMart-GRN-Log-${today}`,
                    branchName: activeBranchId || 'L1',
                    periodLabel: `${grnLogs.length} GRNs`,
                    stampStatus: 'GRN VERIFIED',
                    kpis: [
                        { label: 'Total GRNs', value: String(grnLogs.length) },
                        { label: 'Received Value', value: fmtShort(grnLogs.reduce((s, g) => s + Number(g.totalValue || 0), 0)) },
                        { label: 'Active Vendors', value: String(activeVendorsCount) },
                        { label: 'Open POs', value: String(openPOs.length) }
                    ],
                    columns: [
                        { label: 'GRN #', key: 'id', width: 90 },
                        { label: 'PO Ref', key: 'po', width: 85 },
                        { label: 'Supplier', key: 'supplier', width: 145 },
                        { label: 'Invoice #', key: 'inv', width: 85 },
                        { label: 'Value', key: 'val', width: 95, align: 'right' }
                    ],
                    rows: grnLogs.slice(0, 80).map(g => ({
                        id: g.id || '-',
                        po: g.poId || '-',
                        supplier: g.supplierName || '-',
                        inv: g.invoiceNo || '-',
                        val: fmt(g.totalValue || 0)
                    }))
                };
            } else if (tab === 'payables') {
                payload = {
                    title: 'Accounts Payable (AP) Aging Report',
                    subtitle: 'Outstanding Supplier Invoices & Due Schedule',
                    filename: `FreshMart-AP-Aging-${today}`,
                    branchName: activeBranchId || 'L1',
                    periodLabel: 'OPEN PAYABLES',
                    stampStatus: 'AP CERTIFIED',
                    kpis: [
                        { label: 'Total AP Due', value: fmtShort(totalPayablesDue) },
                        { label: 'Current', value: fmtShort(apAging.current) },
                        { label: '1-30 Days', value: fmtShort(apAging.d30) },
                        { label: '31-60 Days', value: fmtShort(apAging.d60) },
                        { label: '60+ Days', value: fmtShort(apAging.d60plus) }
                    ],
                    columns: [
                        { label: 'PO #', key: 'id', width: 85 },
                        { label: 'Supplier', key: 'supplier', width: 155 },
                        { label: 'Due Date', key: 'due', width: 80 },
                        { label: 'Status', key: 'status', width: 80 },
                        { label: 'Balance Due', key: 'bal', width: 100, align: 'right' }
                    ],
                    rows: enrichedOrders.filter(p => p.balanceDue > 0).slice(0, 80).map(p => ({
                        id: p.id,
                        supplier: p.supplierName,
                        due: p.dueDate,
                        status: p.overdueDays > 0 ? `${p.overdueDays}d Overdue` : 'Current',
                        bal: fmt(p.balanceDue)
                    }))
                };
            } else if (tab === 'reorder') {
                payload = {
                    title: 'Low-Stock Reorder Alert Schedule',
                    subtitle: 'Recommended Replenishment Quantities & Estimated Cost',
                    filename: `FreshMart-Reorder-Alerts-${today}`,
                    branchName: activeBranchId || 'L1',
                    periodLabel: `${reorderItems.length} SKUs`,
                    stampStatus: 'REORDER REQ',
                    kpis: [
                        { label: 'Low SKUs', value: String(reorderItems.length) },
                        { label: 'Est. Cost', value: fmtShort(estReorderCost) },
                        { label: 'Active Vendors', value: String(activeVendorsCount) },
                        { label: 'Open POs', value: String(openPOs.length) }
                    ],
                    columns: [
                        { label: 'SKU / Item', key: 'name', width: 170 },
                        { label: 'Supplier', key: 'supplier', width: 120 },
                        { label: 'Stock', key: 'stk', width: 55, align: 'right' },
                        { label: 'Order Qty', key: 'qty', width: 65, align: 'right' },
                        { label: 'Est. Total', key: 'tot', width: 90, align: 'right' }
                    ],
                    rows: reorderItems.slice(0, 80).map(r => ({
                        name: r.name,
                        supplier: r.preferredSupplierName,
                        stk: String(r.currentStock),
                        qty: String(r.suggestedQty),
                        tot: fmt(r.estTotal)
                    }))
                };
            } else {
                payload = {
                    title: 'Suppliers & Purchase Orders Summary',
                    subtitle: 'Consolidated Procurement Commitments & Vendor Balances',
                    filename: `FreshMart-Procurement-${today}`,
                    branchName: activeBranchId || 'L1',
                    periodLabel: `${enrichedOrders.length} POs`,
                    stampStatus: 'APPROVED',
                    kpis: [
                        { label: 'Total Procured', value: fmtShort(totalProcuredSpend) },
                        { label: 'Open Value', value: fmtShort(openPOValue) },
                        { label: 'AP Due', value: fmtShort(totalPayablesDue) },
                        { label: 'Received POs', value: String(receivedCount) },
                        { label: 'Vendors', value: String(activeVendorsCount) }
                    ],
                    columns: [
                        { label: 'PO #', key: 'id', width: 85 },
                        { label: 'Supplier', key: 'supplier', width: 150 },
                        { label: 'Status', key: 'status', width: 85 },
                        { label: 'Expected', key: 'exp', width: 80 },
                        { label: 'Total', key: 'total', width: 100, align: 'right' }
                    ],
                    rows: enrichedOrders.slice(0, 80).map(p => ({
                        id: p.id,
                        supplier: p.supplierName,
                        status: p.status,
                        exp: p.expectedDate || '-',
                        total: fmt(p.totalCost)
                    }))
                };
            }
            await window.opsSync.downloadEmeraldReportPdf(payload);
            showToast('Downloaded emerald PDF procurement report with corporate seal.');
        } catch (err) {
            showToast(err?.message || 'PDF export failed.');
        }
    };

    const tabsList = [
        { id: 'overview', label: 'Overview', icon: 'layout-dashboard' },
        { id: 'orders', label: 'Purchase Orders', icon: 'clipboard-list', badge: openPOs.length },
        { id: 'vendors', label: 'Suppliers', icon: 'building-2', badge: enrichedSuppliers.length },
        { id: 'grn', label: 'GRN History', icon: 'package-check', badge: grnLogs.length },
        { id: 'payables', label: 'Payables (AP)', icon: 'wallet', badge: overduePayablesCount > 0 ? overduePayablesCount : undefined },
        { id: 'reorder', label: 'Reorder Alerts', icon: 'triangle-alert', badge: reorderItems.length }
    ];

    return (
        <div className="h-full overflow-y-auto bg-slate-50 custom-scrollbar p-4 sm:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* Header */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0">
                            <div className="icon-truck text-xl"></div>
                        </div>
                        <div className="min-w-0">
                            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">Suppliers &amp; Procurement</h1>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                {activeVendorsCount} active vendors · {openPOs.length} open POs · {grnLogs.length} GRNs logged · {reorderItems.length} reorder alerts
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={handleExportEmeraldPdf} className="px-3 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-file-down text-xs"></div><span>Emerald PDF</span>
                        </button>
                        <button type="button" onClick={handleExportCsv} className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-download text-xs"></div><span>Export CSV</span>
                        </button>
                        <button type="button" onClick={openCreateVendor} className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-building-2 text-xs"></div><span>+ New Vendor</span>
                        </button>
                        <button type="button" onClick={() => openNewPo()} className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-plus text-xs"></div><span>Create PO</span>
                        </button>
                    </div>
                </div>

                {notice && (
                    <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-2">
                        <div className="icon-circle-check text-sm shrink-0"></div><span>{notice}</span>
                    </div>
                )}

                {/* 5 Uniform Solid KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="bg-indigo-800 text-white rounded-2xl p-4 border border-indigo-900">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Total Procured</div>
                        <div className="text-lg sm:text-xl font-black font-checkout-mono tabular-nums mt-1">{fmtShort(totalProcuredSpend)}</div>
                        <div className="text-[11px] text-indigo-200 mt-1">{receivedCount} received POs</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Open Commitments</div>
                        <div className="text-lg sm:text-xl font-black font-checkout-mono tabular-nums text-sky-700 mt-1">{fmtShort(openPOValue)}</div>
                        <div className="text-[11px] text-slate-500 mt-1">{openPOs.length} active orders</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Payables (AP) Due</div>
                        <div className="text-lg sm:text-xl font-black font-checkout-mono tabular-nums text-rose-700 mt-1">{fmtShort(totalPayablesDue)}</div>
                        <div className="text-[11px] text-slate-500 mt-1">{overduePayablesCount} overdue invoice{overduePayablesCount === 1 ? '' : 's'}</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Active Vendors</div>
                        <div className="text-lg sm:text-xl font-black font-checkout-mono tabular-nums text-slate-900 mt-1">{activeVendorsCount} / {enrichedSuppliers.length}</div>
                        <div className="text-[11px] text-slate-500 mt-1">Verified suppliers</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 col-span-2 lg:col-span-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Reorder Alerts</div>
                        <div className="text-lg sm:text-xl font-black font-checkout-mono tabular-nums text-amber-700 mt-1">{reorderItems.length} SKUs</div>
                        <div className="text-[11px] text-slate-500 mt-1">Est. {fmtShort(estReorderCost)}</div>
                    </div>
                </div>

                {/* Tab Bar + Search */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex overflow-x-auto gap-1 bg-slate-200/80 p-1 rounded-xl">
                        {tabsList.map(t => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setTab(t.id)}
                                className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                                    tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <div className={`icon-${t.icon} text-xs`}></div>
                                <span>{t.label}</span>
                                {t.badge !== undefined && t.badge > 0 && (
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-checkout-mono ${t.id === 'payables' || t.id === 'reorder' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                                        {t.badge}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                    {(tab === 'orders' || tab === 'vendors') && (
                        <div className="relative w-full md:w-72">
                            <div className="icon-search text-xs text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></div>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder={tab === 'orders' ? 'Search PO #, vendor...' : 'Search name, KRA PIN, phone...'}
                                className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:border-indigo-600 outline-none"
                            />
                        </div>
                    )}
                </div>

                {/* TAB 1: OVERVIEW */}
                {tab === 'overview' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        {/* Top Suppliers by Spend */}
                        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="text-sm font-extrabold text-slate-900">Top Suppliers by Procurement Spend</h2>
                                    <p className="text-xs text-slate-500">All-time PO commitments across verified vendors</p>
                                </div>
                                <button type="button" onClick={() => setTab('vendors')} className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer">View All</button>
                            </div>
                            <div className="space-y-3">
                                {topSuppliersBySpend.map(s => {
                                    const pct = Math.max(2, Math.round((s.totalSpend / maxVendorSpend) * 100));
                                    return (
                                        <div key={s.id} className="space-y-1">
                                            <div className="flex items-center justify-between text-xs gap-2">
                                                <button type="button" onClick={() => setSelectedVendorDetail(s)} className="font-bold text-slate-800 hover:text-indigo-700 truncate cursor-pointer">
                                                    {s.name}
                                                </button>
                                                <div className="font-checkout-mono text-slate-600 shrink-0 tabular-nums">
                                                    <strong className="text-slate-900">{fmtShort(s.totalSpend)}</strong> · {s.poCount} PO{s.poCount === 1 ? '' : 's'}
                                                </div>
                                            </div>
                                            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                                <div className="h-full bg-indigo-700 rounded-full transition-all" style={{ width: `${pct}%` }}></div>
                                            </div>
                                        </div>
                                    );
                                })}
                                {topSuppliersBySpend.length === 0 && (
                                    <div className="py-8 text-center text-xs text-slate-400">No supplier spend recorded yet.</div>
                                )}
                            </div>
                        </div>

                        {/* Procurement Pipeline */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                            <h2 className="text-sm font-extrabold text-slate-900">PO Pipeline Breakdown</h2>
                            <div className="space-y-2.5 text-xs">
                                {['Draft', 'Pending', 'Approved', 'In Transit', 'Partially Received', 'Received', 'Cancelled'].map(st => {
                                    const group = enrichedOrders.filter(p => p.status === st);
                                    const val = group.reduce((s, p) => s + p.totalCost, 0);
                                    return (
                                        <button
                                            key={st}
                                            type="button"
                                            onClick={() => { setPoStatusFilter(st); setTab('orders'); }}
                                            className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                                        >
                                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusBadgeClass(st)}`}>{st}</span>
                                            <span className="font-checkout-mono tabular-nums text-slate-700">
                                                <strong>{group.length}</strong> · {fmtShort(val)}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Recent Deliveries & Reorder Quick Panel */}
                        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5">
                            <div className="flex items-center justify-between mb-3">
                                <h2 className="text-sm font-extrabold text-slate-900">Open &amp; Upcoming Deliveries</h2>
                                <button type="button" onClick={() => setTab('orders')} className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer">Manage POs</button>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs pos-dense">
                                    <thead>
                                        <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                                            <th className="py-2 pr-3">PO #</th>
                                            <th className="py-2 pr-3">Supplier</th>
                                            <th className="py-2 pr-3">ETA</th>
                                            <th className="py-2 pr-3">Status</th>
                                            <th className="py-2 text-right">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {openPOs.slice(0, 6).map(p => (
                                            <tr key={p.id} className="hover:bg-slate-50">
                                                <td className="py-2.5 pr-3 font-checkout-mono font-bold text-slate-900">{p.id}</td>
                                                <td className="py-2.5 pr-3 font-semibold text-slate-700">{p.supplierName}</td>
                                                <td className="py-2.5 pr-3 font-checkout-mono text-slate-500">{p.expectedDate}</td>
                                                <td className="py-2.5 pr-3"><span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusBadgeClass(p.status)}`}>{p.status}</span></td>
                                                <td className="py-2.5 text-right font-checkout-mono font-bold text-slate-900 tabular-nums">{fmt(p.totalCost)}</td>
                                            </tr>
                                        ))}
                                        {openPOs.length === 0 && (
                                            <tr><td colSpan={5} className="py-8 text-center text-slate-400">All purchase orders are completed.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-col justify-between gap-4">
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Inventory Replenishment</div>
                                <h3 className="text-base font-extrabold mt-1">{reorderItems.length} SKUs Below Reorder Point</h3>
                                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                                    Estimated replenishment budget of <strong className="text-white font-checkout-mono">{fmtShort(estReorderCost)}</strong> based on 2× safety stock levels.
                                </p>
                            </div>
                            <button type="button" onClick={() => setTab('reorder')} className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs rounded-xl cursor-pointer">
                                Review &amp; Bulk-Order Low Stock
                            </button>
                        </div>
                    </div>
                )}

                {/* TAB 2: PURCHASE ORDERS */}
                {tab === 'orders' && (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5">
                                {['all', 'Draft', 'Pending', 'Approved', 'In Transit', 'Partially Received', 'Received', 'Cancelled'].map(st => (
                                    <button
                                        key={st}
                                        type="button"
                                        onClick={() => setPoStatusFilter(st)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                            poStatusFilter === st ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        {st === 'all' ? 'All' : st}
                                    </button>
                                ))}
                            </div>
                            <span className="text-xs text-slate-500 font-checkout-mono">{filteredOrders.length} orders</span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-3 px-4 text-left">PO #</th>
                                        <th className="py-3 px-3 text-left">Supplier</th>
                                        <th className="py-3 px-3 text-left">ETA / Terms</th>
                                        <th className="py-3 px-3 text-left">Priority</th>
                                        <th className="py-3 px-3 text-center">Items</th>
                                        <th className="py-3 px-3 text-right">Total</th>
                                        <th className="py-3 px-3 text-left">Status</th>
                                        <th className="py-3 px-4 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredOrders.map(p => (
                                        <tr key={p.id} className="hover:bg-slate-50">
                                            <td className="py-3 px-4 font-checkout-mono font-bold text-slate-900">
                                                <div>{p.id}</div>
                                                <div className="text-[10px] text-slate-400 font-normal">{new Date(p.date || Date.now()).toLocaleDateString('en-KE')}</div>
                                            </td>
                                            <td className="py-3 px-3 font-semibold text-slate-800">{p.supplierName}</td>
                                            <td className="py-3 px-3 font-checkout-mono text-slate-600">
                                                <div>{p.expectedDate}</div>
                                                <div className="text-[10px] text-slate-400">{p.terms}</div>
                                            </td>
                                            <td className="py-3 px-3"><span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${priorityBadgeClass(p.priority)}`}>{p.priority}</span></td>
                                            <td className="py-3 px-3 text-center font-checkout-mono font-bold text-slate-700">{p.items.length}</td>
                                            <td className="py-3 px-3 text-right font-checkout-mono font-bold text-slate-900 tabular-nums">
                                                <div>{fmt(p.totalCost)}</div>
                                                {p.balanceDue > 0 && <div className="text-[10px] text-rose-600 font-semibold">Due {fmtShort(p.balanceDue)}</div>}
                                            </td>
                                            <td className="py-3 px-3"><span className={`px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${statusBadgeClass(p.status)}`}>{p.status}</span></td>
                                            <td className="py-3 px-4">
                                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                    {(p.status === 'Draft' || p.status === 'Pending') && (
                                                        <button type="button" onClick={() => updatePoStatus(p.id, 'Approved')} className="px-2 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded text-[10px] font-bold cursor-pointer">Approve</button>
                                                    )}
                                                    {p.status === 'Approved' && (
                                                        <button type="button" onClick={() => updatePoStatus(p.id, 'In Transit')} className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-bold cursor-pointer">Dispatch</button>
                                                    )}
                                                    {['Pending', 'Approved', 'In Transit', 'Partially Received'].includes(p.status) && (
                                                        <button type="button" onClick={() => openReceiveModal(p)} className="px-2 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-[10px] font-bold cursor-pointer">Receive GRN</button>
                                                    )}
                                                    <button type="button" onClick={() => printDocument('PO', p)} className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer" title="Print PO">
                                                        <div className="icon-printer text-xs"></div>
                                                    </button>
                                                    {!['Received', 'Cancelled'].includes(p.status) && (
                                                        <button type="button" onClick={() => updatePoStatus(p.id, 'Cancelled')} className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded text-[10px] font-bold cursor-pointer">Cancel</button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredOrders.length === 0 && (
                                        <tr><td colSpan={8} className="py-10 text-center text-slate-400">No purchase orders match this filter.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 3: SUPPLIERS DIRECTORY */}
                {tab === 'vendors' && (
                    <div className="space-y-3">
                        <div className="flex items-center gap-2">
                            {['all', 'Active', 'On Hold'].map(st => (
                                <button key={st} type="button" onClick={() => setVendorStatusFilter(st)} className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${vendorStatusFilter === st ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}>
                                    {st === 'all' ? 'All Vendors' : st}
                                </button>
                            ))}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                            {filteredSuppliers.map(v => (
                                <div key={v.id} className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3">
                                    <div className="space-y-2.5">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <button type="button" onClick={() => setSelectedVendorDetail(v)} className="font-extrabold text-sm text-slate-900 hover:text-indigo-700 text-left truncate block w-full cursor-pointer">
                                                    {v.name}
                                                </button>
                                                <div className="text-[11px] text-slate-500">{v.category} · {v.contact}</div>
                                            </div>
                                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${v.status === 'On Hold' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                                {v.status}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 text-[11px] font-checkout-mono bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                                            <div><span className="text-slate-400">PIN:</span> <strong className="text-slate-800">{v.kraPin}</strong></div>
                                            <div><span className="text-slate-400">Lead:</span> <strong className="text-slate-800">{v.leadTimeDays} days</strong></div>
                                            <div><span className="text-slate-400">Terms:</span> <strong className="text-slate-800">{v.terms}</strong></div>
                                            <div><span className="text-slate-400">Rating:</span> <strong className="text-amber-700">{v.rating}/5</strong></div>
                                            <div className="col-span-2 truncate"><span className="text-slate-400">Paybill/Acct:</span> <strong className="text-slate-800">{v.paybill} · {v.bankAccount}</strong></div>
                                        </div>
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[11px]">
                                                <span className="text-slate-500">Credit Used ({v.creditUtilPct}%)</span>
                                                <span className="font-checkout-mono font-bold text-slate-800 tabular-nums">{fmtShort(v.openPayable)} / {fmtShort(v.creditLimit)}</span>
                                            </div>
                                            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                                <div className={`h-full rounded-full ${v.creditUtilPct > 85 ? 'bg-rose-600' : v.creditUtilPct > 60 ? 'bg-amber-500' : 'bg-emerald-600'}`} style={{ width: `${v.creditUtilPct}%` }}></div>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-100">
                                        <a href={`tel:${v.phone}`} className="py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1">
                                            <div className="icon-phone text-[11px]"></div><span>Call</span>
                                        </a>
                                        <a href={`https://wa.me/${String(v.phone || '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(`Hello ${v.name}, this is FreshMart Supermarket Procurement.`)}`} target="_blank" rel="noopener noreferrer" className="py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1">
                                            <div className="icon-message-circle text-[11px]"></div><span>WA</span>
                                        </a>
                                        <button type="button" onClick={() => openEditVendor(v)} className="py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold cursor-pointer">Edit</button>
                                        <button type="button" onClick={() => openNewPo(v.id)} className="py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-[10px] font-bold cursor-pointer">+ PO</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* TAB 4: GRN HISTORY */}
                {tab === 'grn' && (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                            <div>
                                <h2 className="text-sm font-extrabold text-slate-900">Goods Received Notes (GRN) Log</h2>
                                <p className="text-xs text-slate-500">Physical delivery verifications, vehicle plates, shortages &amp; damages</p>
                            </div>
                            <span className="text-xs font-checkout-mono text-slate-500">{grnLogs.length} GRNs</span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-3 px-4 text-left">GRN # / Date</th>
                                        <th className="py-3 px-3 text-left">PO # / Invoice</th>
                                        <th className="py-3 px-3 text-left">Supplier</th>
                                        <th className="py-3 px-3 text-left">Driver / Plate</th>
                                        <th className="py-3 px-3 text-center">Qty (Rcv / Ord)</th>
                                        <th className="py-3 px-3 text-right">Value</th>
                                        <th className="py-3 px-4 text-right">Slip</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {grnLogs.map(g => (
                                        <tr key={g.id} className="hover:bg-slate-50">
                                            <td className="py-3 px-4 font-checkout-mono">
                                                <div className="font-bold text-slate-900">{g.id}</div>
                                                <div className="text-[10px] text-slate-400">{new Date(g.date).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })}</div>
                                            </td>
                                            <td className="py-3 px-3 font-checkout-mono">
                                                <div className="font-bold text-indigo-700">{g.poId}</div>
                                                <div className="text-[10px] text-slate-500">Inv: {g.invoiceNo || '-'}</div>
                                            </td>
                                            <td className="py-3 px-3 font-semibold text-slate-800">{g.supplierName}</td>
                                            <td className="py-3 px-3 text-slate-600">{g.driverName} · <span className="font-checkout-mono">{g.vehiclePlate}</span></td>
                                            <td className="py-3 px-3 text-center font-checkout-mono">
                                                <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${g.variance < 0 || g.damagedTotal > 0 ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                                    {g.receivedTotal} / {g.orderedTotal}{g.damagedTotal > 0 ? ` (${g.damagedTotal} dmg)` : ''}
                                                </span>
                                            </td>
                                            <td className="py-3 px-3 text-right font-checkout-mono font-bold text-slate-900 tabular-nums">{fmt(g.totalValue)}</td>
                                            <td className="py-3 px-4 text-right">
                                                <button type="button" onClick={() => printDocument('GRN', g)} className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer">
                                                    <div className="icon-printer text-xs"></div><span>Print</span>
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    {grnLogs.length === 0 && (
                                        <tr><td colSpan={7} className="py-10 text-center text-slate-400">No GRNs recorded yet. Click "Receive GRN" on an approved PO to log a delivery.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* TAB 5: PAYABLES (AP) & AGING */}
                {tab === 'payables' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
                                <div className="text-[10px] font-bold uppercase text-emerald-700">Current (Not Due)</div>
                                <div className="text-lg font-black font-checkout-mono text-emerald-900 tabular-nums mt-1">{fmtShort(apAging.current)}</div>
                            </div>
                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
                                <div className="text-[10px] font-bold uppercase text-amber-800">1–30 Days Overdue</div>
                                <div className="text-lg font-black font-checkout-mono text-amber-900 tabular-nums mt-1">{fmtShort(apAging.d30)}</div>
                            </div>
                            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4">
                                <div className="text-[10px] font-bold uppercase text-orange-800">31–60 Days Overdue</div>
                                <div className="text-lg font-black font-checkout-mono text-orange-900 tabular-nums mt-1">{fmtShort(apAging.d60)}</div>
                            </div>
                            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4">
                                <div className="text-[10px] font-bold uppercase text-rose-700">60+ Days Overdue</div>
                                <div className="text-lg font-black font-checkout-mono text-rose-900 tabular-nums mt-1">{fmtShort(apAging.d60plus)}</div>
                            </div>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="p-4 border-b border-slate-200">
                                <h2 className="text-sm font-extrabold text-slate-900">Outstanding Vendor Invoices</h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs pos-dense">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="py-3 px-4 text-left">PO #</th>
                                            <th className="py-3 px-3 text-left">Supplier</th>
                                            <th className="py-3 px-3 text-left">Due Date</th>
                                            <th className="py-3 px-3 text-right">Billed</th>
                                            <th className="py-3 px-3 text-right">Paid</th>
                                            <th className="py-3 px-3 text-right">Balance</th>
                                            <th className="py-3 px-4 text-right">Settle</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {enrichedOrders.filter(p => p.balanceDue > 0).map(p => (
                                            <tr key={p.id} className="hover:bg-slate-50">
                                                <td className="py-3 px-4 font-checkout-mono font-bold text-slate-900">{p.id}</td>
                                                <td className="py-3 px-3 font-semibold text-slate-800">{p.supplierName}</td>
                                                <td className="py-3 px-3 font-checkout-mono">
                                                    <span className={p.overdueDays > 0 ? 'text-rose-700 font-bold' : 'text-slate-600'}>{p.dueDate}</span>
                                                    {p.overdueDays > 0 && <span className="ml-1.5 text-[10px] bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded font-bold">{p.overdueDays}d late</span>}
                                                </td>
                                                <td className="py-3 px-3 text-right font-checkout-mono tabular-nums">{fmt(p.totalCost)}</td>
                                                <td className="py-3 px-3 text-right font-checkout-mono text-emerald-700 tabular-nums">{fmt(p.paidAmt)}</td>
                                                <td className="py-3 px-3 text-right font-checkout-mono font-bold text-rose-700 tabular-nums">{fmt(p.balanceDue)}</td>
                                                <td className="py-3 px-4 text-right">
                                                    <button type="button" onClick={() => openPayModal(p)} className="px-3 py-1 bg-slate-900 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold cursor-pointer">
                                                        Record Payment
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                        {enrichedOrders.filter(p => p.balanceDue > 0).length === 0 && (
                                            <tr><td colSpan={7} className="py-8 text-center text-slate-400">No outstanding accounts payable balances.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {vendorPayments.length > 0 && (
                            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                                <div className="p-4 border-b border-slate-200">
                                    <h3 className="text-sm font-extrabold text-slate-900">Recent Vendor Payments ({vendorPayments.length})</h3>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs pos-dense">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                                            <tr><th className="py-2.5 px-4 text-left">Payment #</th><th className="py-2.5 px-3 text-left">Date</th><th className="py-2.5 px-3 text-left">Supplier</th><th className="py-2.5 px-3 text-left">PO #</th><th className="py-2.5 px-3 text-left">Method / Ref</th><th className="py-2.5 px-4 text-right">Amount</th></tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {vendorPayments.slice(0, 15).map(vp => (
                                                <tr key={vp.id}>
                                                    <td className="py-2.5 px-4 font-checkout-mono font-bold text-slate-800">{vp.id}</td>
                                                    <td className="py-2.5 px-3 font-checkout-mono text-slate-500">{vp.date}</td>
                                                    <td className="py-2.5 px-3 font-semibold text-slate-800">{vp.supplierName}</td>
                                                    <td className="py-2.5 px-3 font-checkout-mono text-indigo-700">{vp.poId}</td>
                                                    <td className="py-2.5 px-3 text-slate-600">{vp.method} · <span className="font-checkout-mono">{vp.reference}</span></td>
                                                    <td className="py-2.5 px-4 text-right font-checkout-mono font-bold text-emerald-700 tabular-nums">{fmt(vp.amount)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 6: REORDER ALERTS */}
                {tab === 'reorder' && (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-sm font-extrabold text-slate-900">Low-Stock Reorder Alerts ({reorderItems.length})</h2>
                                <p className="text-xs text-slate-500">Select items to auto-generate grouped Draft POs by preferred supplier</p>
                            </div>
                            <button type="button" onClick={handleGenerateBulkPo} disabled={selectedReorderIds.length === 0} className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-300 text-white rounded-xl text-xs font-extrabold cursor-pointer">
                                Generate Bulk PO ({selectedReorderIds.length})
                            </button>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-3 px-4 w-10">
                                            <input type="checkbox" checked={reorderItems.length > 0 && selectedReorderIds.length === reorderItems.length} onChange={e => setSelectedReorderIds(e.target.checked ? reorderItems.map(r => r.id) : [])} />
                                        </th>
                                        <th className="py-3 px-3 text-left">Product</th>
                                        <th className="py-3 px-3 text-left">Preferred Supplier</th>
                                        <th className="py-3 px-3 text-right">On Hand</th>
                                        <th className="py-3 px-3 text-right">Suggested Qty</th>
                                        <th className="py-3 px-3 text-right">Unit Cost</th>
                                        <th className="py-3 px-4 text-right">Est. PO Cost</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {reorderItems.map(r => (
                                        <tr key={r.id} className="hover:bg-slate-50">
                                            <td className="py-3 px-4">
                                                <input type="checkbox" checked={selectedReorderIds.includes(r.id)} onChange={e => setSelectedReorderIds(prev => e.target.checked ? [...prev, r.id] : prev.filter(id => id !== r.id))} />
                                            </td>
                                            <td className="py-3 px-3">
                                                <div className="font-bold text-slate-900">{r.name}</div>
                                                <div className="text-[10px] font-checkout-mono text-slate-400">{r.sku || r.barcode || '-'}</div>
                                            </td>
                                            <td className="py-3 px-3 text-slate-700 font-semibold">{r.preferredSupplierName}</td>
                                            <td className="py-3 px-3 text-right font-checkout-mono font-bold text-rose-700 tabular-nums">{r.currentStock} / {r.reorderPoint}</td>
                                            <td className="py-3 px-3 text-right font-checkout-mono font-bold text-slate-900 tabular-nums">{r.suggestedQty}</td>
                                            <td className="py-3 px-3 text-right font-checkout-mono text-slate-600 tabular-nums">{fmt(r.unitCost)}</td>
                                            <td className="py-3 px-4 text-right font-checkout-mono font-bold text-indigo-700 tabular-nums">{fmt(r.estTotal)}</td>
                                        </tr>
                                    ))}
                                    {reorderItems.length === 0 && (
                                        <tr><td colSpan={7} className="py-10 text-center text-slate-400">All inventory items are well stocked above reorder levels.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* VENDOR DETAIL MODAL */}
            {selectedVendorDetail && (() => {
                const vPos = enrichedOrders.filter(p => String(p.supplierId) === String(selectedVendorDetail.id));
                const vPays = vendorPayments.filter(vp => String(vp.supplierId) === String(selectedVendorDetail.id));
                return (
                    <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setSelectedVendorDetail(null); }}>
                        <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
                            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                                <div>
                                    <h3 className="font-extrabold text-base">{selectedVendorDetail.name}</h3>
                                    <p className="text-xs text-slate-300">{selectedVendorDetail.category} · KRA PIN {selectedVendorDetail.kraPin}</p>
                                </div>
                                <button type="button" onClick={() => setSelectedVendorDetail(null)} className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                            </div>
                            <div className="p-5 overflow-y-auto space-y-4 text-xs">
                                <div className="grid grid-cols-3 gap-3">
                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3"><div className="text-[10px] uppercase text-slate-500 font-bold">Total Spend</div><div className="text-sm font-black font-checkout-mono mt-0.5">{fmtShort(selectedVendorDetail.totalSpend)}</div></div>
                                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3"><div className="text-[10px] uppercase text-emerald-700 font-bold">Paid to Date</div><div className="text-sm font-black font-checkout-mono text-emerald-800 mt-0.5">{fmtShort(selectedVendorDetail.paidTotal)}</div></div>
                                    <div className="bg-rose-50 border border-rose-200 rounded-xl p-3"><div className="text-[10px] uppercase text-rose-700 font-bold">Open Balance</div><div className="text-sm font-black font-checkout-mono text-rose-800 mt-0.5">{fmtShort(selectedVendorDetail.openPayable)}</div></div>
                                </div>
                                <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 font-checkout-mono">
                                    <div><span className="text-slate-400">Contact:</span> {selectedVendorDetail.contact}</div>
                                    <div><span className="text-slate-400">Phone:</span> {selectedVendorDetail.phone}</div>
                                    <div><span className="text-slate-400">Email:</span> {selectedVendorDetail.email}</div>
                                    <div><span className="text-slate-400">Address:</span> {selectedVendorDetail.address}</div>
                                    <div><span className="text-slate-400">Paybill:</span> {selectedVendorDetail.paybill}</div>
                                    <div><span className="text-slate-400">Bank:</span> {selectedVendorDetail.bankAccount}</div>
                                </div>
                                <div>
                                    <h4 className="font-extrabold text-slate-900 mb-2">Purchase Order History ({vPos.length})</h4>
                                    <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                                        {vPos.slice(0, 8).map(p => (
                                            <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2">
                                                <div><span className="font-checkout-mono font-bold text-slate-900">{p.id}</span> <span className="text-slate-400">· {new Date(p.date || Date.now()).toLocaleDateString('en-KE')}</span></div>
                                                <div className="flex items-center gap-2">
                                                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusBadgeClass(p.status)}`}>{p.status}</span>
                                                    <span className="font-checkout-mono font-bold">{fmt(p.totalCost)}</span>
                                                </div>
                                            </div>
                                        ))}
                                        {vPos.length === 0 && <div className="p-4 text-center text-slate-400">No purchase orders yet for this supplier.</div>}
                                    </div>
                                </div>
                                {vPays.length > 0 && (
                                    <div>
                                        <h4 className="font-extrabold text-slate-900 mb-2">Payments Recorded ({vPays.length})</h4>
                                        <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                                            {vPays.slice(0, 5).map(vp => (
                                                <div key={vp.id} className="px-3 py-2 flex items-center justify-between">
                                                    <span>{vp.date} · {vp.method} ({vp.reference})</span>
                                                    <strong className="font-checkout-mono text-emerald-700">{fmt(vp.amount)}</strong>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                <div className="flex gap-2 pt-2">
                                    <button type="button" onClick={() => { setSelectedVendorDetail(null); openNewPo(selectedVendorDetail.id); }} className="flex-1 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl font-bold cursor-pointer">Create New PO</button>
                                    <button type="button" onClick={() => { setSelectedVendorDetail(null); openEditVendor(selectedVendorDetail); }} className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold cursor-pointer">Edit Profile</button>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* ADD/EDIT VENDOR MODAL */}
            {showVendorModal && (
                <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowVendorModal(false); }}>
                    <form onSubmit={handleSaveVendor} className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                            <h3 className="font-extrabold text-base">{editingVendor ? 'Edit Supplier Profile' : 'Add New Supplier'}</h3>
                            <button type="button" onClick={() => setShowVendorModal(false)} className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                        </div>
                        <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="sm:col-span-2"><label className="block font-bold text-slate-700 mb-1">Company / Vendor Name</label><input type="text" required value={vendorForm.name} onChange={e => setVendorForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:border-indigo-600 outline-none" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Contact Person</label><input type="text" value={vendorForm.contact} onChange={e => setVendorForm(p => ({ ...p, contact: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Phone</label><input type="text" value={vendorForm.phone} onChange={e => setVendorForm(p => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Email</label><input type="email" value={vendorForm.email} onChange={e => setVendorForm(p => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">KRA PIN</label><input type="text" value={vendorForm.kraPin} onChange={e => setVendorForm(p => ({ ...p, kraPin: e.target.value.toUpperCase() }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Category</label><input type="text" value={vendorForm.category} onChange={e => setVendorForm(p => ({ ...p, category: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Address / Warehouse</label><input type="text" value={vendorForm.address} onChange={e => setVendorForm(p => ({ ...p, address: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">M-Pesa Paybill</label><input type="text" value={vendorForm.paybill} onChange={e => setVendorForm(p => ({ ...p, paybill: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Bank Account</label><input type="text" value={vendorForm.bankAccount} onChange={e => setVendorForm(p => ({ ...p, bankAccount: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Payment Terms</label><select value={vendorForm.terms} onChange={e => setVendorForm(p => ({ ...p, terms: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50"><option>COD</option><option>Net 7</option><option>Net 14</option><option>Net 30</option><option>Net 45</option><option>Net 60</option></select></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Credit Limit (KES)</label><input type="number" min="0" value={vendorForm.creditLimit} onChange={e => setVendorForm(p => ({ ...p, creditLimit: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Lead Time (Days)</label><input type="number" min="0" value={vendorForm.leadTimeDays} onChange={e => setVendorForm(p => ({ ...p, leadTimeDays: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Status</label><select value={vendorForm.status} onChange={e => setVendorForm(p => ({ ...p, status: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50"><option>Active</option><option>On Hold</option></select></div>
                            <div className="sm:col-span-2 pt-2"><button type="submit" className="w-full py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl font-extrabold cursor-pointer">Save Supplier Profile</button></div>
                        </div>
                    </form>
                </div>
            )}

            {/* CREATE PO MODAL */}
            {showPoModal && (
                <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setShowPoModal(false); }}>
                    <form onSubmit={handleCreatePo} className="bg-white rounded-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="bg-indigo-800 text-white px-5 py-4 flex items-center justify-between">
                            <h3 className="font-extrabold text-base">Create Purchase Order</h3>
                            <button type="button" onClick={() => setShowPoModal(false)} className="w-8 h-8 rounded-lg bg-indigo-900 hover:bg-indigo-700 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                        </div>
                        <div className="p-5 overflow-y-auto space-y-4 text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                <div className="sm:col-span-2"><label className="block font-bold text-slate-700 mb-1">Supplier</label><select required value={poForm.supplierId} onChange={e => setPoForm(p => ({ ...p, supplierId: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50">{enrichedSuppliers.map(s => <option key={s.id} value={s.id}>{s.name} ({s.terms})</option>)}</select></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Expected ETA</label><input type="date" value={poForm.expectedDate} onChange={e => setPoForm(p => ({ ...p, expectedDate: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono" /></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Priority</label><select value={poForm.priority} onChange={e => setPoForm(p => ({ ...p, priority: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50"><option>Normal</option><option>Urgent</option><option>Critical</option></select></div>
                            </div>

                            {/* Line Item Builder */}
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                                <div className="font-bold text-slate-800">Add Order Line Items</div>
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                    <select className="sm:col-span-5 px-2.5 py-2 border border-slate-300 rounded-lg bg-white" value={poLineDraft.productId} onChange={e => {
                                        const prod = products.find(pr => String(pr.id) === String(e.target.value));
                                        setPoLineDraft(p => ({ ...p, productId: e.target.value, name: prod?.name || '', cost: prod ? String(Math.round(Number(prod.costPrice || prod.price * 0.72))) : '' }));
                                    }}>
                                        <option value="">— Custom or Select Product —</option>
                                        {products.slice(0, 120).map(pr => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                                    </select>
                                    <input type="text" placeholder="Item name" value={poLineDraft.name} onChange={e => setPoLineDraft(p => ({ ...p, name: e.target.value }))} className="sm:col-span-3 px-2.5 py-2 border border-slate-300 rounded-lg bg-white" />
                                    <input type="number" min="1" placeholder="Qty" value={poLineDraft.qty} onChange={e => setPoLineDraft(p => ({ ...p, qty: e.target.value }))} className="sm:col-span-1 px-2 py-2 border border-slate-300 rounded-lg bg-white font-checkout-mono" />
                                    <input type="number" min="0" step="0.01" placeholder="Cost" value={poLineDraft.cost} onChange={e => setPoLineDraft(p => ({ ...p, cost: e.target.value }))} className="sm:col-span-2 px-2 py-2 border border-slate-300 rounded-lg bg-white font-checkout-mono" />
                                    <button type="button" onClick={addPoLine} className="sm:col-span-1 py-2 bg-slate-900 text-white rounded-lg font-bold cursor-pointer">Add</button>
                                </div>
                                {poForm.lines.length > 0 && (
                                    <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg overflow-hidden">
                                        {poForm.lines.map((l, idx) => (
                                            <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                                                <span className="font-bold text-slate-800 truncate">{l.name}</span>
                                                <div className="flex items-center gap-3 font-checkout-mono shrink-0">
                                                    <span>{l.qty} × {fmt(l.cost)}</span>
                                                    <strong className="text-indigo-700">{fmt(l.lineTotal)}</strong>
                                                    <button type="button" onClick={() => setPoForm(p => ({ ...p, lines: p.lines.filter((_, i) => i !== idx) }))} className="text-rose-600 font-bold cursor-pointer">×</button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div><label className="block font-bold text-slate-700 mb-1">VAT Rate (%)</label><select value={poForm.vatRate} onChange={e => setPoForm(p => ({ ...p, vatRate: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono"><option value="16">16% Standard</option><option value="0">0% Zero / Exempt</option></select></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Trade Discount (KES)</label><input type="number" min="0" value={poForm.discount} onChange={e => setPoForm(p => ({ ...p, discount: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 font-checkout-mono" /></div>
                                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex flex-col justify-center">
                                    <div className="text-[10px] font-bold uppercase text-emerald-700">PO Grand Total</div>
                                    <div className="text-sm font-black font-checkout-mono text-emerald-900 tabular-nums">
                                        {fmt(Math.max(0, poForm.lines.reduce((s, l) => s + l.lineTotal, 0) - Number(poForm.discount || 0)) * (1 + Number(poForm.vatRate || 0) / 100))}
                                    </div>
                                </div>
                            </div>
                            <button type="submit" className="w-full py-3 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl font-extrabold cursor-pointer">Issue Purchase Order</button>
                        </div>
                    </form>
                </div>
            )}

            {/* RECEIVE GRN MODAL */}
            {receivingPo && (
                <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setReceivingPo(null); }}>
                    <form onSubmit={handleConfirmGrn} className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="bg-emerald-800 text-white px-5 py-4 flex items-center justify-between">
                            <div>
                                <h3 className="font-extrabold text-base">Receive Delivery (GRN)</h3>
                                <p className="text-xs text-emerald-100">{receivingPo.id} · {receivingPo.supplierName}</p>
                            </div>
                            <button type="button" onClick={() => setReceivingPo(null)} className="w-8 h-8 rounded-lg bg-emerald-900 hover:bg-emerald-700 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                        </div>
                        <div className="p-5 overflow-y-auto space-y-4 text-xs">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div><label className="block font-bold text-slate-700 mb-1">Supplier Invoice #</label><input type="text" value={grnForm.invoiceNo} onChange={e => setGrnForm(p => ({ ...p, invoiceNo: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-checkout-mono" /></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Waybill #</label><input type="text" value={grnForm.waybillNo} onChange={e => setGrnForm(p => ({ ...p, waybillNo: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-checkout-mono" /></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Driver Name</label><input type="text" value={grnForm.driverName} onChange={e => setGrnForm(p => ({ ...p, driverName: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg" /></div>
                                <div><label className="block font-bold text-slate-700 mb-1">Vehicle Plate</label><input type="text" placeholder="KDA 123B" value={grnForm.vehiclePlate} onChange={e => setGrnForm(p => ({ ...p, vehiclePlate: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-checkout-mono uppercase" /></div>
                            </div>
                            <div className="border border-slate-200 rounded-xl overflow-hidden">
                                <table className="w-full text-xs pos-dense">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                                        <tr><th className="py-2 px-3 text-left">Item</th><th className="py-2 px-2 text-right">Ordered</th><th className="py-2 px-2 text-right">Received</th><th className="py-2 px-3 text-right">Damaged</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {grnForm.lines.map((l, idx) => (
                                            <tr key={idx}>
                                                <td className="py-2 px-3 font-bold text-slate-800">{l.name}</td>
                                                <td className="py-2 px-2 text-right font-checkout-mono">{l.orderedQty}</td>
                                                <td className="py-2 px-2 text-right"><input type="number" min="0" max={l.orderedQty} value={l.receivedQty} onChange={e => setGrnForm(p => ({ ...p, lines: p.lines.map((row, i) => i === idx ? { ...row, receivedQty: Number(e.target.value || 0) } : row) }))} className="w-16 px-2 py-1 border border-slate-300 rounded text-right font-checkout-mono font-bold" /></td>
                                                <td className="py-2 px-3 text-right"><input type="number" min="0" value={l.damagedQty} onChange={e => setGrnForm(p => ({ ...p, lines: p.lines.map((row, i) => i === idx ? { ...row, damagedQty: Number(e.target.value || 0) } : row) }))} className="w-14 px-2 py-1 border border-slate-300 rounded text-right font-checkout-mono" /></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <button type="submit" className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-extrabold cursor-pointer">Confirm GRN &amp; Update Stock</button>
                        </div>
                    </form>
                </div>
            )}

            {/* RECORD VENDOR PAYMENT MODAL */}
            {payingPo && (
                <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setPayingPo(null); }}>
                    <form onSubmit={handleConfirmVendorPayment} className="bg-white rounded-2xl border border-slate-200 w-full max-w-md overflow-hidden">
                        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                            <div>
                                <h3 className="font-extrabold text-base">Record Vendor Payment</h3>
                                <p className="text-xs text-slate-300">{payingPo.supplierName} · Balance {fmt(payingPo.balanceDue)}</p>
                            </div>
                            <button type="button" onClick={() => setPayingPo(null)} className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"><div className="icon-x text-sm"></div></button>
                        </div>
                        <div className="p-5 space-y-3 text-xs">
                            <div><label className="block font-bold text-slate-700 mb-1">Amount (KES)</label><input type="number" step="0.01" min="0.01" max={payingPo.balanceDue} required value={payForm.amount} onChange={e => setPayForm(p => ({ ...p, amount: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono font-bold" /></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Payment Method</label><select value={payForm.method} onChange={e => setPayForm(p => ({ ...p, method: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl"><option>Bank Transfer</option><option>M-Pesa Paybill</option><option>Cheque</option><option>Cash</option></select></div>
                            <div><label className="block font-bold text-slate-700 mb-1">Reference #</label><input type="text" required value={payForm.reference} onChange={e => setPayForm(p => ({ ...p, reference: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-checkout-mono" /></div>
                            <button type="submit" className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-extrabold cursor-pointer">Confirm Vendor Settlement</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
