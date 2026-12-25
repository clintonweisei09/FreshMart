function InventoryView({
    products = [],
    onUpdateProduct,
    onAddProduct,
    onDeleteProduct,
    threshold = 20,
    onUpdateThreshold,
    onRestockProduct,
    activeBranchId = 'L1',
    onPrintLabels
}) {
    const [activeSubTab, setActiveSubTab] = React.useState('catalog'); // 'catalog' | 'branches' | 'analytics'
    const [showModal, setShowModal] = React.useState(false);
    const [editingProduct, setEditingProduct] = React.useState(null);
    const [searchTerm, setSearchTerm] = React.useState('');
    const [filterStatus, setFilterStatus] = React.useState('all');
    const [categoryFilter, setCategoryFilter] = React.useState('all');
    const [taxFilter, setTaxFilter] = React.useState('all');
    const [sortBy, setSortBy] = React.useState('name'); // 'name' | 'stock-asc' | 'stock-desc' | 'price-desc' | 'margin-desc' | 'expiry-asc'
    const [pendingDeleteId, setPendingDeleteId] = React.useState(null);
    const [selectedLabelIds, setSelectedLabelIds] = React.useState([]);
    const [notice, setNotice] = React.useState(null);
    const [batches, setBatches] = React.useState(() => (window.opsSync ? window.opsSync.opsLoadLocal('freshmart_batches_v1', []) : []));
    const [stocktakes, setStocktakes] = React.useState(() => (window.opsSync ? window.opsSync.opsLoadLocal('freshmart_stocktakes_v1', []) : []));
    const [wastageLogs, setWastageLogs] = React.useState(() => (window.opsSync ? window.opsSync.opsLoadLocal('freshmart_wastage_v1', []) : []));
    const [batchForm, setBatchForm] = React.useState({ productId: '', batchNo: '', qty: '20', expiry: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10), cost: '' });
    const [wasteForm, setWasteForm] = React.useState({ productId: '', qty: '1', reason: 'Expired', notes: '' });
    const [countDrafts, setCountDrafts] = React.useState({});

    React.useEffect(() => {
        if (!window.opsSync) return;
        Promise.all([
            window.opsSync.opsFetchFromServer('inventory_batches'),
            window.opsSync.opsFetchFromServer('stocktakes'),
            window.opsSync.opsFetchFromServer('wastage_logs')
        ]).then(([b, s, w]) => {
            if (Array.isArray(b)) setBatches(b);
            if (Array.isArray(s)) setStocktakes(s);
            if (Array.isArray(w)) setWastageLogs(w);
        }).catch(() => {});
    }, []);

    const saveBatches = (next) => {
        setBatches(next);
        if (window.opsSync) window.opsSync.opsSave('inventory_batches', 'freshmart_batches_v1', next);
    };
    const saveStocktakes = (next) => {
        setStocktakes(next);
        if (window.opsSync) window.opsSync.opsSave('stocktakes', 'freshmart_stocktakes_v1', next);
    };
    const saveWastage = (next) => {
        setWastageLogs(next);
        if (window.opsSync) window.opsSync.opsSave('wastage_logs', 'freshmart_wastage_v1', next);
    };

    const handleExportEmeraldPdf = async () => {
        if (!window.opsSync) return;
        try {
            const rows = filtered.slice(0, 80).map(p => ({
                sku: p.sku || p.barcode || '-',
                name: p.name,
                cat: p.category || '-',
                qty: String(getStockForBranch(p)),
                cost: fmtKes(p.costPrice || Math.round(Number(p.price || 0) * 0.72)),
                retail: fmtKes(p.price),
                exp: p.expiry ? String(p.expiry).slice(0, 10) : '-'
            }));
            await window.opsSync.downloadEmeraldReportPdf({
                title: 'Inventory Valuation & Stock Report',
                subtitle: `Branch Stock Audit (${activeBranch.name})`,
                filename: `FreshMart-Inventory-${activeBranchId}-${new Date().toISOString().slice(0, 10)}`,
                branchName: activeBranch.name,
                periodLabel: new Date().toISOString().slice(0, 10),
                stampStatus: 'STOCK VERIFIED',
                kpis: [
                    { label: 'Total SKUs', value: String(stats.totalSkus) },
                    { label: 'Branch Units', value: stats.branchUnits.toLocaleString('en-KE') },
                    { label: 'Cost Value', value: fmtKes(stats.costVal) },
                    { label: 'Retail Value', value: fmtKes(stats.retailVal) },
                    { label: 'Low / Expiring', value: `${stats.lowCount} / ${stats.expiringCount}` }
                ],
                columns: [
                    { label: 'SKU', key: 'sku', width: 70 },
                    { label: 'Product Name', key: 'name', width: 170 },
                    { label: 'Category', key: 'cat', width: 75 },
                    { label: 'Qty', key: 'qty', width: 42, align: 'right' },
                    { label: 'Unit Cost', key: 'cost', width: 62, align: 'right' },
                    { label: 'Retail', key: 'retail', width: 62, align: 'right' },
                    { label: 'Expiry', key: 'exp', width: 50, align: 'center' }
                ],
                rows,
                summaryLines: [
                    { label: 'Potential Gross Profit', value: fmtKes(stats.potentialProfit), highlight: true },
                    { label: 'Average Retail Margin', value: `${stats.avgMargin}%` },
                    { label: 'Recorded Wastage Events', value: String(wastageLogs.length) }
                ]
            });
            setNotice('Downloaded emerald-green Inventory PDF report with corporate seal.');
        } catch (err) {
            setNotice(err?.message || 'PDF export unavailable.');
        }
    };

    const handleAddBatch = (e) => {
        e.preventDefault();
        const prod = (products || []).find(p => String(p.id) === String(batchForm.productId)) || products[0];
        if (!prod) return;
        const rec = {
            id: `BCH-${Date.now().toString().slice(-6)}`,
            productId: prod.id,
            productName: prod.name,
            batchNo: batchForm.batchNo.trim() || `LOT-${Date.now().toString().slice(-5)}`,
            branchId: activeBranchId,
            qty: Math.max(1, Number(batchForm.qty || 1)),
            expiry: batchForm.expiry,
            unitCost: Number(batchForm.cost || prod.costPrice || Number(prod.price || 0) * 0.72),
            addedAt: new Date().toISOString()
        };
        saveBatches([rec, ...batches]);
        setBatchForm(p => ({ ...p, batchNo: '', qty: '20' }));
        setNotice(`Logged FEFO batch ${rec.batchNo} for ${prod.name}.`);
    };

    const handleCommitStocktake = () => {
        const entries = Object.entries(countDrafts).filter(([, v]) => v !== '' && v !== undefined);
        if (entries.length === 0) { setNotice('Enter at least one counted quantity first.'); return; }
        let netVarianceUnits = 0;
        let netVarianceCost = 0;
        const lines = [];
        entries.forEach(([pid, rawVal]) => {
            const prod = (products || []).find(p => String(p.id) === String(pid));
            if (!prod) return;
            const sysQty = getStockForBranch(prod);
            const counted = Math.max(0, Number(rawVal));
            const diff = counted - sysQty;
            const uc = Number(prod.costPrice || Number(prod.price || 0) * 0.72);
            netVarianceUnits += diff;
            netVarianceCost += diff * uc;
            lines.push({ productId: prod.id, name: prod.name, sysQty, counted, diff, varianceValue: Math.round(diff * uc) });
            if (diff !== 0 && typeof onUpdateProduct === 'function') {
                const nextBranchStock = { ...(prod.branchStock || {}), [activeBranchId]: counted };
                onUpdateProduct({ ...prod, stock: activeBranchId === 'L1' ? counted : prod.stock, branchStock: nextBranchStock });
            }
        });
        const rec = {
            id: `STK-${Date.now().toString().slice(-6)}`,
            branchId: activeBranchId,
            branchName: activeBranch.name,
            date: new Date().toISOString(),
            countedSkus: lines.length,
            netVarianceUnits,
            netVarianceCost: Math.round(netVarianceCost),
            lines
        };
        saveStocktakes([rec, ...stocktakes]);
        setCountDrafts({});
        setNotice(`Saved stocktake ${rec.id} (${lines.length} SKUs adjusted, variance ${netVarianceUnits >= 0 ? '+' : ''}${netVarianceUnits} units).`);
    };

    const handleRecordWastage = (e) => {
        e.preventDefault();
        const prod = (products || []).find(p => String(p.id) === String(wasteForm.productId)) || products[0];
        if (!prod) return;
        const qty = Math.max(1, Number(wasteForm.qty || 1));
        const uc = Number(prod.costPrice || Number(prod.price || 0) * 0.72);
        const rec = {
            id: `WST-${Date.now().toString().slice(-6)}`,
            date: new Date().toISOString(),
            branchId: activeBranchId,
            productId: prod.id,
            productName: prod.name,
            qty,
            reason: wasteForm.reason,
            costLoss: Math.round(qty * uc),
            notes: wasteForm.notes.trim()
        };
        saveWastage([rec, ...wastageLogs]);
        if (typeof onUpdateProduct === 'function') {
            const cur = getStockForBranch(prod);
            const nextQty = Math.max(0, cur - qty);
            const nextBranchStock = { ...(prod.branchStock || {}), [activeBranchId]: nextQty };
            onUpdateProduct({ ...prod, stock: activeBranchId === 'L1' ? nextQty : prod.stock, branchStock: nextBranchStock });
        }
        setWasteForm({ productId: '', qty: '1', reason: 'Expired', notes: '' });
        setNotice(`Wrote off ${qty} × ${prod.name} (${rec.reason}, loss ${fmtKes(rec.costLoss)}).`);
    };

    const catChartRef = React.useRef(null);
    const healthChartRef = React.useRef(null);
    const chartRefs = React.useRef({});

    const branchList = typeof BRANCHES !== 'undefined' ? BRANCHES : [
        { id: 'L1', name: 'Main Store (CBD)' },
        { id: 'L2', name: 'Warehouse A' },
        { id: 'L3', name: 'Westlands Branch' }
    ];
    const activeBranch = branchList.find(b => b.id === activeBranchId) || branchList[0];

    const numericThreshold = Math.max(1, Number(threshold) || 20);
    const getStockForBranch = (p, bid = activeBranchId) => (
        typeof getBranchStock === 'function' ? getBranchStock(p, bid) : Number(p?.stock || 0)
    );
    const getNetworkStock = (p) => {
        if (p?.branchStock && typeof p.branchStock === 'object') {
            return branchList.reduce((sum, b) => sum + (Number(p.branchStock[b.id]) || 0), 0);
        }
        return Number(p?.stock || 0);
    };
    const getDaysToExpiry = (expVal) => {
        if (!expVal) return 9999;
        const ts = new Date(expVal).getTime();
        if (Number.isNaN(ts)) return 9999;
        return Math.ceil((ts - Date.now()) / (1000 * 60 * 60 * 24));
    };
    const fmtKes = (val) => `KES ${Math.round(Number(val) || 0).toLocaleString('en-KE')}`;

    const stats = React.useMemo(() => {
        const list = Array.isArray(products) ? products : [];
        let branchUnits = 0;
        let costVal = 0;
        let retailVal = 0;
        let outCount = 0;
        let lowCount = 0;
        let expiringCount = 0;
        let healthyCount = 0;

        list.forEach(p => {
            const st = getStockForBranch(p);
            const retail = Number(p.price || 0);
            const cost = Number(p.costPrice || Math.round(retail * 0.72));
            branchUnits += st;
            costVal += st * cost;
            retailVal += st * retail;
            if (st <= 0) outCount += 1;
            else if (st < numericThreshold) lowCount += 1;
            else healthyCount += 1;
            if (getDaysToExpiry(p.expiry) <= 14) expiringCount += 1;
        });

        const potentialProfit = Math.max(0, retailVal - costVal);
        const avgMargin = retailVal > 0 ? Math.round((potentialProfit / retailVal) * 1000) / 10 : 0;

        return {
            totalSkus: list.length,
            branchUnits,
            costVal,
            retailVal,
            potentialProfit,
            avgMargin,
            outCount,
            lowCount: lowCount + outCount,
            healthyCount,
            expiringCount
        };
    }, [products, activeBranchId, numericThreshold]);

    const categoryNames = React.useMemo(() => {
        const s = new Set((products || []).map(p => p.category).filter(Boolean));
        return Array.from(s).sort();
    }, [products]);

    const filtered = React.useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        const rows = (products || []).filter(p => {
            if (!p) return false;
            const matchesSearch = !q ||
                String(p.name || '').toLowerCase().includes(q) ||
                String(p.category || '').toLowerCase().includes(q) ||
                String(p.sku || '').toLowerCase().includes(q) ||
                String(p.barcode || '').toLowerCase().includes(q);
            if (!matchesSearch) return false;
            if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
            if (taxFilter !== 'all' && (p.taxClass || 'A') !== taxFilter) return false;
            const st = getStockForBranch(p);
            if (filterStatus === 'low') return st < numericThreshold;
            if (filterStatus === 'out') return st <= 0;
            if (filterStatus === 'expiring') return getDaysToExpiry(p.expiry) <= 14;
            return true;
        });
        return rows.slice().sort((a, b) => {
            const stA = getStockForBranch(a);
            const stB = getStockForBranch(b);
            const mA = a.price > 0 ? (a.price - (a.costPrice || a.price * 0.72)) / a.price : 0;
            const mB = b.price > 0 ? (b.price - (b.costPrice || b.price * 0.72)) / b.price : 0;
            if (sortBy === 'stock-asc') return stA - stB;
            if (sortBy === 'stock-desc') return stB - stA;
            if (sortBy === 'price-desc') return Number(b.price || 0) - Number(a.price || 0);
            if (sortBy === 'margin-desc') return mB - mA;
            if (sortBy === 'expiry-asc') return getDaysToExpiry(a.expiry) - getDaysToExpiry(b.expiry);
            return String(a.name || '').localeCompare(String(b.name || ''));
        });
    }, [products, searchTerm, filterStatus, categoryFilter, taxFilter, sortBy, activeBranchId, numericThreshold]);

    // Analytics Charts
    React.useEffect(() => {
        if (activeSubTab !== 'analytics') return;
        const ChartLib = window.ChartJS || window.Chart;
        if (!ChartLib) return;

        Object.values(chartRefs.current).forEach(c => { try { c.destroy(); } catch {} });
        chartRefs.current = {};

        const catVal = {};
        (products || []).forEach(p => {
            const cat = p.category || 'other';
            const st = getStockForBranch(p);
            catVal[cat] = (catVal[cat] || 0) + st * Number(p.price || 0);
        });
        const sortedCats = Object.entries(catVal).sort((a, b) => b[1] - a[1]);

        if (catChartRef.current) {
            chartRefs.current.cat = new ChartLib(catChartRef.current, {
                type: 'bar',
                data: {
                    labels: sortedCats.map(([c]) => c.charAt(0).toUpperCase() + c.slice(1)),
                    datasets: [{
                        label: 'Retail Stock Value (KES)',
                        data: sortedCats.map(([, v]) => Math.round(v)),
                        backgroundColor: ['#059669', '#0284c7', '#6366f1', '#d97706', '#e11d48', '#0d9488', '#8b5cf6', '#64748b', '#f97316'],
                        borderRadius: 8
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { beginAtZero: true } }
                }
            });
        }

        if (healthChartRef.current) {
            chartRefs.current.health = new ChartLib(healthChartRef.current, {
                type: 'doughnut',
                data: {
                    labels: ['Healthy Stock', 'Low Stock', 'Out of Stock'],
                    datasets: [{
                        data: [stats.healthyCount, Math.max(0, stats.lowCount - stats.outCount), stats.outCount],
                        backgroundColor: ['#10b981', '#f59e0b', '#e11d48']
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
                    cutout: '64%'
                }
            });
        }

        return () => {
            Object.values(chartRefs.current).forEach(c => { try { c.destroy(); } catch {} });
        };
    }, [activeSubTab, products, activeBranchId, numericThreshold, stats.healthyCount, stats.lowCount, stats.outCount]);

    const toggleSelectLabel = (id) => {
        setSelectedLabelIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    const allFilteredSelected = filtered.length > 0 && filtered.every(p => selectedLabelIds.includes(p.id));
    const toggleSelectAllFiltered = () => {
        if (allFilteredSelected) {
            setSelectedLabelIds(prev => prev.filter(id => !filtered.some(p => p.id === id)));
        } else {
            const ids = filtered.slice(0, 40).map(p => p.id);
            setSelectedLabelIds(prev => Array.from(new Set([...prev, ...ids])));
        }
    };

    const handleBulkRestock = () => {
        if (!onRestockProduct || selectedLabelIds.length === 0) return;
        selectedLabelIds.forEach(id => onRestockProduct(id, 20));
        setNotice(`Restocked +20 units across ${selectedLabelIds.length} selected SKU(s) in ${activeBranch.name}.`);
        setSelectedLabelIds([]);
    };

    const handleExportCsv = () => {
        const rows = [
            ['SKU', 'Barcode', 'Product Name', 'Category', 'UOM', 'VAT Class', 'Cost (KES)', 'Retail (KES)', 'Wholesale (KES)', 'CBD (L1)', 'Warehouse A (L2)', 'Westlands (L3)', 'Network Total', 'Expiry'],
            ...filtered.map(p => [
                p.sku || '',
                p.barcode || '',
                p.name || '',
                p.category || '',
                p.uom || 'Pcs',
                p.taxClass || 'A',
                Number(p.costPrice || Math.round(Number(p.price || 0) * 0.72)).toFixed(2),
                Number(p.price || 0).toFixed(2),
                Number(p.wholesalePrice || Math.round(Number(p.price || 0) * 0.85)).toFixed(2),
                getStockForBranch(p, 'L1'),
                getStockForBranch(p, 'L2'),
                getStockForBranch(p, 'L3'),
                getNetworkStock(p),
                p.expiry || ''
            ])
        ];
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `freshmart-inventory-${activeBranchId}-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setNotice(`Exported ${filtered.length} product(s) to CSV.`);
    };

    const handleEdit = (p) => {
        setEditingProduct({
            ...p,
            branchStock: {
                L1: getStockForBranch(p, 'L1'),
                L2: getStockForBranch(p, 'L2'),
                L3: getStockForBranch(p, 'L3'),
                ...(p.branchStock || {})
            }
        });
        setShowModal(true);
    };

    const handleAddNew = () => {
        const newId = Date.now();
        setEditingProduct({
            id: newId,
            sku: `NEW-${Math.floor(Math.random() * 1000)}`,
            name: '',
            category: 'pantry',
            price: '',
            costPrice: '',
            wholesalePrice: '',
            wholesaleMinQty: 6,
            uom: 'Pcs',
            packSize: 1,
            taxClass: 'A',
            isWeighed: false,
            stock: 50,
            branchStock: { L1: 50, L2: 30, L3: 20 },
            expiry: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
            icon: 'package',
        });
        setShowModal(true);
    };

    const handleSave = (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const cat = formData.get('category');
        const id = editingProduct.id;

        let sku = String(formData.get('sku') || '').trim();
        if (!sku || sku.startsWith('NEW-')) {
            const prefix = String(cat || 'GEN').substring(0, 3).toUpperCase();
            sku = `${prefix}-${String(id).slice(-4)}`;
        }

        const retailPrice = Math.max(0, parseFloat(formData.get('price')) || 0);
        const costRaw = parseFloat(formData.get('costPrice'));
        const wholesaleRaw = parseFloat(formData.get('wholesalePrice'));
        const b1 = Math.max(0, parseInt(formData.get('branch_L1'), 10) || 0);
        const b2 = Math.max(0, parseInt(formData.get('branch_L2'), 10) || 0);
        const b3 = Math.max(0, parseInt(formData.get('branch_L3'), 10) || 0);
        const branchStock = { L1: b1, L2: b2, L3: b3 };
        const activeStock = branchStock[activeBranchId] ?? b1;

        const productData = {
            ...editingProduct,
            sku,
            name: String(formData.get('name') || '').trim(),
            category: cat,
            price: retailPrice,
            costPrice: !isNaN(costRaw) && costRaw >= 0 ? costRaw : Math.round(retailPrice * 0.72),
            wholesalePrice: !isNaN(wholesaleRaw) && wholesaleRaw >= 0 ? wholesaleRaw : Math.round(retailPrice * 0.85),
            wholesaleMinQty: Math.max(2, parseInt(formData.get('wholesaleMinQty'), 10) || 6),
            uom: formData.get('uom') || 'Pcs',
            packSize: Math.max(1, parseInt(formData.get('packSize'), 10) || 1),
            taxClass: formData.get('taxClass') || 'A',
            isWeighed: formData.get('isWeighed') === 'on' || (formData.get('uom') === 'Kg'),
            branchStock,
            stock: activeStock,
            expiry: formData.get('expiry'),
            icon: editingProduct.icon || 'package',
        };

        if (products.find(p => p.id === productData.id)) {
            onUpdateProduct(productData);
        } else {
            onAddProduct(productData);
        }
        setShowModal(false);
        setEditingProduct(null);
    };

    return (
        <div className="space-y-5 max-w-[1600px] mx-auto pb-10 dash-enter" data-name="inventory-view" data-file="components/InventoryView.js">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shadow-md shrink-0">
                        <div className="icon-package text-xl"></div>
                    </div>
                    <div>
                        <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Inventory &amp; Stock Control</h2>
                        <p className="text-xs text-slate-500 mt-0.5">Active Branch: <strong className="text-emerald-700">{activeBranch.name}</strong> · Valuation, multi-branch stock matrix, expiry alerts &amp; margin analysis</p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={handleExportEmeraldPdf} className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                        <span className="icon-file-down text-xs"></span>
                        <span>Emerald PDF</span>
                    </button>
                    <button type="button" onClick={handleExportCsv} className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                        <span className="icon-download text-xs text-emerald-700"></span>
                        <span>Export CSV</span>
                    </button>
                    {onPrintLabels && (
                        <button
                            type="button"
                            onClick={() => onPrintLabels(selectedLabelIds.length > 0 ? selectedLabelIds : filtered.slice(0, 8).map(p => p.id))}
                            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                            <span className="icon-qr-code text-xs text-emerald-400"></span>
                            <span>Print Labels{selectedLabelIds.length > 0 ? ` (${selectedLabelIds.length})` : ''}</span>
                        </button>
                    )}
                    <button type="button" onClick={handleAddNew} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-sm cursor-pointer whitespace-nowrap">
                        + Add Product
                    </button>
                </div>
            </div>

            {notice && (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between dash-modal-in">
                    <span>{notice}</span>
                    <button type="button" onClick={() => setNotice(null)} className="font-bold opacity-70 hover:opacity-100 cursor-pointer">Dismiss</button>
                </div>
            )}

            {/* 6-Card KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
                <div className="bg-emerald-800 text-white rounded-2xl p-4 dash-card-rise dash-stagger-1 dash-card-hover">
                    <div className="text-[11px] font-semibold text-emerald-200">Total SKUs</div>
                    <div className="text-2xl font-extrabold font-checkout-mono mt-1.5">{stats.totalSkus}</div>
                    <div className="text-[10px] text-emerald-200/80 mt-1">{categoryNames.length} categories</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-2 dash-card-hover">
                    <div className="text-[11px] font-semibold text-slate-500">Branch Units</div>
                    <div className="text-2xl font-extrabold font-checkout-mono text-slate-900 mt-1.5">{stats.branchUnits.toLocaleString('en-KE')}</div>
                    <div className="text-[10px] text-slate-400 mt-1">In {activeBranch.name}</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-3 dash-card-hover">
                    <div className="text-[11px] font-semibold text-slate-500">Cost Valuation</div>
                    <div className="text-lg font-extrabold font-checkout-mono text-slate-900 mt-2 truncate">{fmtKes(stats.costVal)}</div>
                    <div className="text-[10px] text-slate-400 mt-1">Purchase stock value</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-indigo-200 dash-card-rise dash-stagger-4 dash-card-hover">
                    <div className="text-[11px] font-semibold text-indigo-700">Retail Valuation</div>
                    <div className="text-lg font-extrabold font-checkout-mono text-indigo-800 mt-2 truncate">{fmtKes(stats.retailVal)}</div>
                    <div className="text-[10px] text-emerald-700 mt-1">Avg Margin {stats.avgMargin}%</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-amber-200 dash-card-rise dash-stagger-5 dash-card-hover">
                    <div className="text-[11px] font-semibold text-amber-700">Low / Out Stock</div>
                    <div className="text-2xl font-extrabold font-checkout-mono text-amber-700 mt-1.5">{stats.lowCount}</div>
                    <div className="text-[10px] text-rose-600 mt-1">{stats.outCount} out of stock</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-rose-200 dash-card-rise dash-stagger-6 dash-card-hover">
                    <div className="text-[11px] font-semibold text-rose-700">Expiring ≤14d</div>
                    <div className="text-2xl font-extrabold font-checkout-mono text-rose-700 mt-1.5">{stats.expiringCount}</div>
                    <div className="text-[10px] text-slate-400 mt-1">Review shelf rotation</div>
                </div>
            </div>

            {/* Sub-Tabs */}
            <div className="inline-flex flex-wrap bg-slate-200/80 p-1 rounded-xl gap-1">
                {[
                    { id: 'catalog', label: `Catalog (${filtered.length})`, icon: 'list' },
                    { id: 'batches', label: `Batches & Expiry (${batches.length})`, icon: 'calendar-clock' },
                    { id: 'stocktake', label: 'Stocktake', icon: 'clipboard-check' },
                    { id: 'wastage', label: `Wastage (${wastageLogs.length})`, icon: 'trash-2' },
                    { id: 'branches', label: 'Branches', icon: 'store' },
                    { id: 'analytics', label: 'Analytics', icon: 'chart-bar' }
                ].map(tab => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveSubTab(tab.id)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                            activeSubTab === tab.id ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <span className={`icon-${tab.icon} text-xs`}></span>
                        <span>{tab.label}</span>
                    </button>
                ))}
            </div>

            {activeSubTab === 'catalog' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden dash-enter">
                    {/* Filter Toolbar */}
                    <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex bg-slate-200/70 p-1 rounded-lg gap-1">
                                {[
                                    { id: 'all', label: `All (${products.length})` },
                                    { id: 'low', label: `Low (${stats.lowCount})` },
                                    { id: 'out', label: `Out (${stats.outCount})` },
                                    { id: 'expiring', label: `Expiring (${stats.expiringCount})` }
                                ].map(f => (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setFilterStatus(f.id)}
                                        className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                                            filterStatus === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                            <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold capitalize">
                                <option value="all">All Categories</option>
                                {categoryNames.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <select value={taxFilter} onChange={e => setTaxFilter(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold">
                                <option value="all">All VAT</option>
                                <option value="A">Code A (16%)</option>
                                <option value="Z">Code Z (0%)</option>
                                <option value="E">Code E (Exempt)</option>
                            </select>
                            <select value={sortBy} onChange={e => setSortBy(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold">
                                <option value="name">Sort: Name</option>
                                <option value="stock-asc">Stock: Low → High</option>
                                <option value="stock-desc">Stock: High → Low</option>
                                <option value="price-desc">Price: High → Low</option>
                                <option value="margin-desc">Margin: High → Low</option>
                                <option value="expiry-asc">Expiry: Soonest</option>
                            </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {onUpdateThreshold && (
                                <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1">
                                    <label htmlFor="inv-threshold-input" className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">Alert &lt;</label>
                                    <input
                                        id="inv-threshold-input"
                                        type="number"
                                        min="1"
                                        max="9999"
                                        value={numericThreshold}
                                        onChange={(e) => {
                                            const parsed = parseInt(e.target.value, 10);
                                            if (!isNaN(parsed) && parsed >= 1) onUpdateThreshold(parsed);
                                        }}
                                        className="w-14 px-1.5 py-0.5 bg-slate-50 border border-slate-300 rounded text-xs font-checkout-mono font-bold text-center"
                                    />
                                </div>
                            )}
                            <input
                                type="text"
                                placeholder="Search SKU, barcode, name..."
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs w-52 bg-white focus:outline-none focus:border-emerald-600"
                            />
                            {selectedLabelIds.length > 0 && onRestockProduct && (
                                <button type="button" onClick={handleBulkRestock} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap">
                                    Bulk Restock +20 ({selectedLabelIds.length})
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Scrollable Table */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs pos-dense">
                            <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                                <tr>
                                    <th className="px-3 py-3 w-8 text-center">
                                        <input type="checkbox" checked={allFilteredSelected} onChange={toggleSelectAllFiltered} className="w-3.5 h-3.5 accent-emerald-600 rounded" />
                                    </th>
                                    <th className="px-3 py-3 font-semibold">SKU</th>
                                    <th className="px-3 py-3 font-semibold">Product</th>
                                    <th className="px-3 py-3 font-semibold text-right">Cost</th>
                                    <th className="px-3 py-3 font-semibold text-right">Retail</th>
                                    <th className="px-3 py-3 font-semibold text-right">Wholesale</th>
                                    <th className="px-3 py-3 font-semibold text-right">Margin</th>
                                    <th className="px-3 py-3 font-semibold text-center">VAT</th>
                                    <th className="px-3 py-3 font-semibold text-right">Branch Stock</th>
                                    <th className="px-3 py-3 font-semibold text-center">Status</th>
                                    <th className="px-3 py-3 font-semibold text-center">Expiry</th>
                                    <th className="px-3 py-3 font-semibold text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filtered.length === 0 ? (
                                    <tr><td colSpan="12" className="px-4 py-12 text-center text-slate-400">No inventory items match your filters.</td></tr>
                                ) : filtered.map((p) => {
                                    const daysToExpiry = getDaysToExpiry(p.expiry);
                                    const isExpiring = daysToExpiry <= 14;
                                    const parsedExp = p.expiry ? new Date(p.expiry) : null;
                                    const expiryDisplay = parsedExp && !isNaN(parsedExp.getTime()) ? parsedExp.toLocaleDateString('en-KE') : '—';
                                    const stockVal = getStockForBranch(p);
                                    const networkTotal = getNetworkStock(p);
                                    const isOut = stockVal <= 0;
                                    const isLowStock = stockVal < numericThreshold;
                                    const retail = Number(p.price || 0);
                                    const cost = Number(p.costPrice || Math.round(retail * 0.72));
                                    const wholesale = Number(p.wholesalePrice || Math.round(retail * 0.85));
                                    const marginPct = retail > 0 ? Math.round(((retail - cost) / retail) * 100) : 0;

                                    return (
                                        <tr key={p.id} className={`transition-colors ${isOut ? 'bg-rose-50/60 hover:bg-rose-50' : isLowStock ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'}`}>
                                            <td className="px-3 py-2.5 text-center">
                                                <input type="checkbox" checked={selectedLabelIds.includes(p.id)} onChange={() => toggleSelectLabel(p.id)} className="w-3.5 h-3.5 accent-emerald-600 rounded" />
                                            </td>
                                            <td className="px-3 py-2.5 text-slate-600 font-checkout-mono font-semibold whitespace-nowrap">{p.sku || '-'}</td>
                                            <td className="px-3 py-2.5">
                                                <div className="font-bold text-slate-900">{p.name}</div>
                                                <div className="text-[10px] text-slate-500 capitalize">
                                                    {p.category} · {p.uom || 'Pcs'}{p.packSize > 1 ? ` (Box x${p.packSize})` : ''}{p.isWeighed ? ' · Scale' : ''}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-checkout-mono text-slate-600">{cost.toFixed(2)}</td>
                                            <td className="px-3 py-2.5 text-right font-checkout-mono font-bold text-slate-900">{retail.toFixed(2)}</td>
                                            <td className="px-3 py-2.5 text-right font-checkout-mono text-indigo-700">
                                                <div className="font-bold">{wholesale.toFixed(2)}</div>
                                                <div className="text-[10px] text-slate-400">min {p.wholesaleMinQty || 6}</div>
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-checkout-mono font-bold text-emerald-700">{marginPct}%</td>
                                            <td className="px-3 py-2.5 text-center font-checkout-mono font-bold text-slate-700">{p.taxClass || 'A'}</td>
                                            <td className={`px-3 py-2.5 text-right font-checkout-mono ${isOut ? 'text-rose-600' : isLowStock ? 'text-amber-700' : 'text-emerald-700'}`}>
                                                <div className="font-extrabold">{stockVal}</div>
                                                <div className="text-[10px] text-slate-400 font-normal">Net: {networkTotal}</div>
                                            </td>
                                            <td className="px-3 py-2.5 text-center font-bold whitespace-nowrap">
                                                {isOut ? <span className="text-rose-600">Out of Stock</span> : isLowStock ? <span className="text-amber-700">Low Stock</span> : <span className="text-emerald-700">In Stock</span>}
                                            </td>
                                            <td className={`px-3 py-2.5 text-center font-checkout-mono whitespace-nowrap ${isExpiring ? 'text-rose-600 font-bold' : 'text-slate-500'}`}>{expiryDisplay}</td>
                                            <td className="px-3 py-2.5 text-center">
                                                <div className="flex justify-center items-center gap-1">
                                                    {pendingDeleteId === p.id ? (
                                                        <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-md">
                                                            <button type="button" onClick={() => { onDeleteProduct(p.id); setPendingDeleteId(null); }} className="text-[11px] font-bold text-rose-700 hover:underline px-1 cursor-pointer">Delete</button>
                                                            <button type="button" onClick={() => setPendingDeleteId(null)} className="text-[11px] font-semibold text-slate-600 hover:underline px-1 cursor-pointer">No</button>
                                                        </div>
                                                    ) : (
                                                        <>
                                                            {isLowStock && onRestockProduct && (
                                                                <button type="button" onClick={() => onRestockProduct(p.id, 20)} className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[10px] font-bold font-checkout-mono cursor-pointer" title="Quick restock +20">+20</button>
                                                            )}
                                                            {onPrintLabels && (
                                                                <button type="button" onClick={() => onPrintLabels([p.id])} className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer" title="Print label"><div className="icon-qr-code text-xs"></div></button>
                                                            )}
                                                            <button type="button" onClick={() => handleEdit(p)} className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer" title="Edit product"><div className="icon-pencil text-xs"></div></button>
                                                            <button type="button" onClick={() => setPendingDeleteId(p.id)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer" title="Delete product"><div className="icon-trash text-xs"></div></button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-between text-[11px] font-checkout-mono text-slate-500">
                        <span>Showing {filtered.length} of {products.length} SKUs in {activeBranch.name}</span>
                        <span>Est. Gross Profit on Hand: <strong className="text-emerald-700">{fmtKes(stats.potentialProfit)}</strong></span>
                    </div>
                </div>
            )}

            {/* MULTI-BRANCH COMPARISON MATRIX */}
            {activeSubTab === 'branches' && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden dash-enter">
                    <div className="p-4 bg-slate-50 border-b border-slate-200">
                        <h3 className="font-extrabold text-sm text-slate-900">Multi-Branch Stock Comparison Matrix</h3>
                        <p className="text-[11px] text-slate-500">Compare stock distribution across Main Store (CBD), Warehouse A, and Westlands Branch to identify transfer opportunities</p>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs pos-dense">
                            <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                    <th className="px-4 py-3">SKU</th>
                                    <th className="px-4 py-3">Product</th>
                                    <th className="px-4 py-3 text-right">Main Store (CBD)</th>
                                    <th className="px-4 py-3 text-right">Warehouse A</th>
                                    <th className="px-4 py-3 text-right">Westlands</th>
                                    <th className="px-4 py-3 text-right">Network Total</th>
                                    <th className="px-4 py-3">Balance Health</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filtered.map(p => {
                                    const s1 = getStockForBranch(p, 'L1');
                                    const s2 = getStockForBranch(p, 'L2');
                                    const s3 = getStockForBranch(p, 'L3');
                                    const net = s1 + s2 + s3;
                                    const needsTransfer = Math.min(s1, s2, s3) < numericThreshold && Math.max(s1, s2, s3) >= numericThreshold * 2;
                                    return (
                                        <tr key={p.id} className="hover:bg-slate-50">
                                            <td className="px-4 py-2.5 font-checkout-mono text-slate-500">{p.sku || '-'}</td>
                                            <td className="px-4 py-2.5 font-bold text-slate-900">{p.name}</td>
                                            <td className={`px-4 py-2.5 text-right font-checkout-mono font-bold ${s1 < numericThreshold ? 'text-rose-600' : 'text-slate-800'}`}>{s1}</td>
                                            <td className={`px-4 py-2.5 text-right font-checkout-mono font-bold ${s2 < numericThreshold ? 'text-rose-600' : 'text-slate-800'}`}>{s2}</td>
                                            <td className={`px-4 py-2.5 text-right font-checkout-mono font-bold ${s3 < numericThreshold ? 'text-rose-600' : 'text-slate-800'}`}>{s3}</td>
                                            <td className="px-4 py-2.5 text-right font-checkout-mono font-extrabold text-indigo-800">{net}</td>
                                            <td className="px-4 py-2.5 font-semibold whitespace-nowrap">
                                                {needsTransfer ? <span className="text-amber-700">Transfer Recommended</span> : net <= numericThreshold ? <span className="text-rose-600">Reorder All</span> : <span className="text-emerald-700">Balanced</span>}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* STOCK ANALYTICS CHARTS */}
            {activeSubTab === 'analytics' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 dash-enter">
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                        <h3 className="font-extrabold text-sm text-slate-900 mb-3">Retail Inventory Valuation by Category ({activeBranch.name})</h3>
                        <div className="h-80 relative"><canvas ref={catChartRef}></canvas></div>
                    </div>
                    <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                        <h3 className="font-extrabold text-sm text-slate-900 mb-3">Branch Stock Health Breakdown</h3>
                        <div className="h-80 relative"><canvas ref={healthChartRef}></canvas></div>
                    </div>
                </div>
            )}

            {/* Edit / Add Modal */}
            {/* BATCHES & EXPIRY (FEFO) TAB */}
            {activeSubTab === 'batches' && (
                <div className="space-y-4">
                    <form onSubmit={handleAddBatch} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs items-end">
                        <div className="sm:col-span-2"><label className="block font-bold text-slate-600 mb-1">Product</label><select value={batchForm.productId} onChange={e => setBatchForm(p => ({ ...p, productId: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-slate-50">{(products || []).slice(0, 120).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                        <div><label className="block font-bold text-slate-600 mb-1">Lot / Batch #</label><input type="text" placeholder="LOT-001" value={batchForm.batchNo} onChange={e => setBatchForm(p => ({ ...p, batchNo: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-checkout-mono" /></div>
                        <div><label className="block font-bold text-slate-600 mb-1">Qty</label><input type="number" min="1" value={batchForm.qty} onChange={e => setBatchForm(p => ({ ...p, qty: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-checkout-mono" /></div>
                        <div><label className="block font-bold text-slate-600 mb-1">Expiry Date</label><input type="date" required value={batchForm.expiry} onChange={e => setBatchForm(p => ({ ...p, expiry: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-checkout-mono" /></div>
                        <button type="submit" className="py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-extrabold cursor-pointer">+ Log Batch</button>
                    </form>
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500"><tr><th className="px-4">Batch #</th><th className="px-3">Product</th><th className="px-3 text-right">Qty</th><th className="px-3">Expiry (FEFO)</th><th className="px-3">Status</th><th className="px-4 text-right">Remove</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {[...batches].sort((a, b) => new Date(a.expiry) - new Date(b.expiry)).map(b => {
                                        const days = getDaysToExpiry(b.expiry);
                                        return (
                                            <tr key={b.id}>
                                                <td className="px-4 font-checkout-mono font-bold text-slate-900">{b.batchNo}</td>
                                                <td className="px-3 font-semibold text-slate-800">{b.productName}</td>
                                                <td className="px-3 text-right font-checkout-mono font-bold">{b.qty}</td>
                                                <td className="px-3 font-checkout-mono">{b.expiry}</td>
                                                <td className="px-3"><span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${days <= 0 ? 'bg-rose-50 text-rose-700 border-rose-200' : days <= 14 ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>{days <= 0 ? 'EXPIRED' : `${days}d left`}</span></td>
                                                <td className="px-4 text-right"><button type="button" onClick={() => saveBatches(batches.filter(x => x.id !== b.id))} className="text-rose-600 font-bold cursor-pointer">Del</button></td>
                                            </tr>
                                        );
                                    })}
                                    {batches.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-slate-400">No batches logged yet. Use the form above for FEFO expiry tracking.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* PHYSICAL STOCKTAKE TAB */}
            {activeSubTab === 'stocktake' && (
                <div className="space-y-4">
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div><h3 className="text-sm font-extrabold text-slate-900">Cycle Count Sheet · {activeBranch.name}</h3><p className="text-xs text-slate-500">Enter physical shelf counts; variances sync directly to branch stock and SQLite history.</p></div>
                            <button type="button" onClick={handleCommitStocktake} className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-extrabold cursor-pointer">Commit Stocktake</button>
                        </div>
                        <div className="overflow-x-auto max-h-96 overflow-y-auto">
                            <table className="w-full text-left text-xs pos-dense">
                                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 sticky top-0"><tr><th className="px-4">SKU</th><th className="px-3">Product</th><th className="px-3 text-right">System</th><th className="px-3 text-right">Physical Count</th><th className="px-4 text-right">Variance</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filtered.slice(0, 60).map(p => {
                                        const sys = getStockForBranch(p);
                                        const raw = countDrafts[p.id];
                                        const diff = raw !== undefined && raw !== '' ? Number(raw) - sys : null;
                                        return (
                                            <tr key={p.id}>
                                                <td className="px-4 font-checkout-mono text-slate-500">{p.sku || '-'}</td>
                                                <td className="px-3 font-semibold text-slate-800">{p.name}</td>
                                                <td className="px-3 text-right font-checkout-mono font-bold">{sys}</td>
                                                <td className="px-3 text-right"><input type="number" min="0" placeholder={String(sys)} value={raw ?? ''} onChange={e => setCountDrafts(prev => ({ ...prev, [p.id]: e.target.value }))} className="w-20 px-2 py-1 border border-slate-300 rounded text-right font-checkout-mono font-bold" /></td>
                                                <td className={`px-4 text-right font-checkout-mono font-bold ${diff === null ? 'text-slate-300' : diff === 0 ? 'text-emerald-700' : diff > 0 ? 'text-sky-700' : 'text-rose-700'}`}>{diff === null ? '—' : (diff > 0 ? `+${diff}` : diff)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                    {stocktakes.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
                            <h4 className="font-extrabold text-slate-900">Recent Stocktake Audits ({stocktakes.length})</h4>
                            {stocktakes.slice(0, 6).map(s => (
                                <div key={s.id} className="flex justify-between py-1.5 border-b border-slate-100 font-checkout-mono">
                                    <span><strong>{s.id}</strong> · {s.branchName} · {s.countedSkus} SKUs</span>
                                    <span className={s.netVarianceUnits < 0 ? 'text-rose-700 font-bold' : 'text-emerald-700 font-bold'}>{s.netVarianceUnits >= 0 ? '+' : ''}{s.netVarianceUnits} units ({fmtKes(s.netVarianceCost)})</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* WASTAGE / SHRINKAGE TAB */}
            {activeSubTab === 'wastage' && (
                <div className="space-y-4">
                    <form onSubmit={handleRecordWastage} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs items-end">
                        <div className="sm:col-span-2"><label className="block font-bold text-slate-600 mb-1">Product</label><select value={wasteForm.productId} onChange={e => setWasteForm(p => ({ ...p, productId: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-slate-50">{(products || []).slice(0, 120).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                        <div><label className="block font-bold text-slate-600 mb-1">Qty Lost</label><input type="number" min="1" value={wasteForm.qty} onChange={e => setWasteForm(p => ({ ...p, qty: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-checkout-mono" /></div>
                        <div><label className="block font-bold text-slate-600 mb-1">Reason</label><select value={wasteForm.reason} onChange={e => setWasteForm(p => ({ ...p, reason: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-slate-50"><option>Expired</option><option>Damaged</option><option>Spoilage</option><option>Shrinkage / Theft</option><option>Sample / Promo</option></select></div>
                        <div><label className="block font-bold text-slate-600 mb-1">Notes</label><input type="text" placeholder="Optional" value={wasteForm.notes} onChange={e => setWasteForm(p => ({ ...p, notes: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg" /></div>
                        <button type="submit" className="py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-extrabold cursor-pointer">Write Off</button>
                    </form>
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <table className="w-full text-left text-xs pos-dense">
                            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500"><tr><th className="px-4">ID / Date</th><th className="px-3">Product</th><th className="px-3">Reason</th><th className="px-3 text-right">Qty</th><th className="px-4 text-right">Cost Loss</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {wastageLogs.map(w => (
                                    <tr key={w.id}>
                                        <td className="px-4 font-checkout-mono"><strong>{w.id}</strong> · {String(w.date).slice(0, 10)}</td>
                                        <td className="px-3 font-semibold text-slate-800">{w.productName}</td>
                                        <td className="px-3"><span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">{w.reason}</span></td>
                                        <td className="px-3 text-right font-checkout-mono font-bold">{w.qty}</td>
                                        <td className="px-4 text-right font-checkout-mono font-bold text-rose-700">{fmtKes(w.costLoss)}</td>
                                    </tr>
                                ))}
                                {wastageLogs.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-slate-400">No shrinkage or wastage write-offs recorded.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {showModal && editingProduct && (
                <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white border border-slate-200 shadow-2xl w-full max-w-2xl p-6 rounded-2xl max-h-[92vh] overflow-y-auto dash-modal-in">
                        <h3 className="font-bold text-lg text-slate-900 mb-4 border-b border-slate-200 pb-3">
                            {products.find(p => p.id === editingProduct.id) ? 'Edit Inventory Item & Multi-Branch Stock' : 'New Inventory Item'}
                        </h3>
                        <form id="db-form" onSubmit={handleSave} className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                            <div className="col-span-2 sm:col-span-3">
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Product Name</label>
                                <input name="name" defaultValue={editingProduct.name} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-emerald-600" required />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">SKU (Auto if empty)</label>
                                <input name="sku" defaultValue={editingProduct.sku} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm bg-slate-50 font-checkout-mono" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                                <select name="category" defaultValue={editingProduct.category} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm capitalize bg-white">
                                    {['fruits', 'dairy', 'bakery', 'meat', 'beverages', 'snacks', 'pantry', 'household', 'personal'].map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">VAT Tax Class</label>
                                <select name="taxClass" defaultValue={editingProduct.taxClass || 'A'} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm bg-white">
                                    <option value="A">Code A (16% Standard VAT)</option>
                                    <option value="Z">Code Z (0% Zero-Rated)</option>
                                    <option value="E">Code E (Exempt)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Cost Price (KES)</label>
                                <input name="costPrice" type="number" step="0.01" defaultValue={editingProduct.costPrice} placeholder="Auto 72%" className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm font-checkout-mono" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Retail Price (KES)</label>
                                <input name="price" type="number" step="0.01" defaultValue={editingProduct.price} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm font-checkout-mono" required />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Wholesale Price (KES)</label>
                                <input name="wholesalePrice" type="number" step="0.01" defaultValue={editingProduct.wholesalePrice} placeholder="Auto 85%" className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm font-checkout-mono" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Wholesale Min Qty</label>
                                <input name="wholesaleMinQty" type="number" min="2" defaultValue={editingProduct.wholesaleMinQty || 6} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm font-checkout-mono" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Unit of Measure</label>
                                <select name="uom" defaultValue={editingProduct.uom || 'Pcs'} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm bg-white">
                                    {['Pcs', 'Kg', 'Ltr', 'Box', 'Bale', 'Tray'].map(u => <option key={u} value={u}>{u}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Pack / Carton Size</label>
                                <input name="packSize" type="number" min="1" defaultValue={editingProduct.packSize || 1} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm font-checkout-mono" />
                            </div>

                            <div className="col-span-2 sm:col-span-3 grid grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Main Store (CBD)</label>
                                    <input name="branch_L1" type="number" min="0" defaultValue={editingProduct.branchStock?.L1 ?? editingProduct.stock ?? 0} className="w-full border border-slate-300 px-2.5 py-1.5 rounded-lg text-sm font-checkout-mono bg-white" required />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Warehouse A</label>
                                    <input name="branch_L2" type="number" min="0" defaultValue={editingProduct.branchStock?.L2 ?? 0} className="w-full border border-slate-300 px-2.5 py-1.5 rounded-lg text-sm font-checkout-mono bg-white" required />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Westlands Branch</label>
                                    <input name="branch_L3" type="number" min="0" defaultValue={editingProduct.branchStock?.L3 ?? 0} className="w-full border border-slate-300 px-2.5 py-1.5 rounded-lg text-sm font-checkout-mono bg-white" required />
                                </div>
                            </div>

                            <div className="col-span-2">
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Expiry Date</label>
                                <input name="expiry" type="date" defaultValue={editingProduct.expiry} className="w-full border border-slate-300 px-3 py-2 rounded-lg text-sm font-checkout-mono" />
                            </div>
                            <label className="flex items-center gap-2 pt-5 cursor-pointer text-xs font-semibold text-slate-700">
                                <input name="isWeighed" type="checkbox" defaultChecked={Boolean(editingProduct.isWeighed)} className="w-4 h-4 accent-emerald-600" />
                                <span>Weighed Scale Item</span>
                            </label>
                        </form>
                        <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-100">
                            <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">Cancel</button>
                            <button type="submit" form="db-form" className="px-5 py-2 text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg cursor-pointer">Save Record</button>
                        </div>
                    </div>
                </div>
            )}

            <div className="text-center font-checkout-mono text-[11px] font-bold text-slate-400 pt-1">
                FreshMart Inventory Control · Tel: +254792505624 · ***System Developed by clinton weisei***
            </div>
        </div>
    );
}