function StockTransfer({
    products = [],
    transfers = [],
    onAddTransfer,
    onTransfer,
    onReceiveTransfer,
    activeBranchId = 'L1'
}) {
    const locations = typeof BRANCHES !== 'undefined' ? BRANCHES : [
        { id: 'L1', name: 'Main Store (CBD)', code: 'CBD-01', address: 'Kimathi Street, Nairobi CBD' },
        { id: 'L2', name: 'Warehouse A', code: 'WH-A', address: 'Enterprise Road, Industrial Area' },
        { id: 'L3', name: 'Westlands Branch', code: 'WST-03', address: 'Woodvale Lane, Westlands' }
    ];

    const routePresets = {
        'L1->L2': { route: 'CBD (Kimathi St) → Haile Selassie → Mombasa Rd → Industrial Area (Warehouse A)', distanceKm: 7.4, estMins: 35 },
        'L2->L1': { route: 'Industrial Area → Enterprise Rd → Uhuru Hwy → CBD (Kimathi St)', distanceKm: 7.6, estMins: 38 },
        'L1->L3': { route: 'CBD → Kenyatta Ave → Waiyaki Way → Westlands (Woodvale Lane)', distanceKm: 4.8, estMins: 22 },
        'L3->L1': { route: 'Westlands → Waiyaki Way → University Way → CBD (Kimathi St)', distanceKm: 4.9, estMins: 25 },
        'L2->L3': { route: 'Industrial Area → Mombasa Rd → Nairobi Expressway → Westlands', distanceKm: 11.2, estMins: 30 },
        'L3->L2': { route: 'Westlands → Uhuru Hwy → Lusaka Rd → Industrial Area (Warehouse A)', distanceKm: 11.5, estMins: 34 }
    };

    const getRoutePreset = (fromId, toId) => routePresets[`${fromId}->${toId}`] || { route: `${getBranchName(fromId)} → Direct Dispatch → ${getBranchName(toId)}`, distanceKm: 0, estMins: 30 };

    const getDefaultDateTimeLocal = (offsetMinutes = 0) => {
        const d = new Date(Date.now() + offsetMinutes * 60000);
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const [activeSubTab, setActiveSubTab] = React.useState('dispatch'); // 'dispatch' | 'ledger' | 'fleet' | 'analytics'
    const [fromLocationId, setFromLocationId] = React.useState(activeBranchId || 'L1');
    const [toLocationId, setToLocationId] = React.useState(activeBranchId === 'L2' ? 'L1' : 'L2');

    // Rich Logistics State
    const [driverName, setDriverName] = React.useState('');
    const [driverPhone, setDriverPhone] = React.useState('');
    const [vehiclePlate, setVehiclePlate] = React.useState('');
    const [vehicleType, setVehicleType] = React.useState('Box Van (3T)');
    const [routePath, setRoutePath] = React.useState('');
    const [distanceKm, setDistanceKm] = React.useState('');
    const [departureTime, setDepartureTime] = React.useState(() => getDefaultDateTimeLocal(0));
    const [etaTime, setEtaTime] = React.useState(() => getDefaultDateTimeLocal(35));
    const [sealNumber, setSealNumber] = React.useState('');
    const [transferReason, setTransferReason] = React.useState('restock');
    const [authorizedBy, setAuthorizedBy] = React.useState('');
    const [dispatchNotes, setDispatchNotes] = React.useState('');

    // Items Queue
    const [transferItems, setTransferItems] = React.useState([]);
    const [selectedProduct, setSelectedProduct] = React.useState('');
    const [productSearch, setProductSearch] = React.useState('');
    const [transferQty, setTransferQty] = React.useState(1);

    // Ledger Filters & Modals
    const [notice, setNotice] = React.useState(null);
    const [viewingTransfer, setViewingTransfer] = React.useState(null);
    const [receivingModalTransfer, setReceivingModalTransfer] = React.useState(null);
    const [receiverName, setReceiverName] = React.useState('');
    const [receiverCondition, setReceiverCondition] = React.useState('All items intact & verified');
    const [searchQuery, setSearchQuery] = React.useState('');
    const [statusFilter, setStatusFilter] = React.useState('all');
    const [reasonFilter, setReasonFilter] = React.useState('all');

    const routeChartRef = React.useRef(null);
    const reasonChartRef = React.useRef(null);
    const chartInstancesRef = React.useRef({});

    const getBranchName = (id) => locations.find(l => l.id === id)?.name || id;
    const getStockAt = (prod, branchId) => (
        typeof getBranchStock === 'function' ? getBranchStock(prod, branchId) : Number(prod?.stock || 0)
    );
    const fmtKes = (val) => `KES ${Math.round(Number(val) || 0).toLocaleString('en-KE')}`;
    const safeDateStr = (val) => {
        if (!val) return '—';
        const d = new Date(val);
        return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' });
    };
    const safeTimeStr = (val) => {
        if (!val) return '—';
        const d = new Date(val);
        return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });
    };

    React.useEffect(() => {
        const preset = getRoutePreset(fromLocationId, toLocationId);
        if (!routePath || Object.values(routePresets).some(p => p.route === routePath)) {
            setRoutePath(preset.route);
        }
        setDistanceKm(preset.distanceKm ? String(preset.distanceKm) : '');
        setEtaTime(getDefaultDateTimeLocal(preset.estMins || 35));
    }, [fromLocationId, toLocationId]);

    const normalizeTransferItems = (raw) => {
        if (Array.isArray(raw)) {
            return raw.map((it, idx) => ({
                id: it?.id ?? idx,
                sku: it?.sku || '',
                name: it?.name || it?.desc || (typeof it === 'string' ? it : 'Item'),
                quantity: Number(it?.quantity ?? it?.qty ?? 1) || 1,
                unitValue: Number(it?.unitValue ?? it?.costPrice ?? it?.price ?? 0) || 0
            }));
        }
        if (typeof raw === 'string' && raw.trim()) {
            return raw
                .split(/\r?\n/)
                .map(line => line.trim())
                .filter(Boolean)
                .map((line, idx) => {
                    const qtyMatch = line.match(/^(.*?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*$/i);
                    const body = qtyMatch ? qtyMatch[1].trim() : line;
                    const quantity = qtyMatch ? (Number(qtyMatch[2]) || 1) : 1;
                    const skuMatch = body.match(/^([A-Z0-9-]+)\s*-\s*(.+)$/i);
                    const sku = skuMatch ? skuMatch[1].trim() : '';
                    const name = skuMatch ? skuMatch[2].trim() : body;
                    const matched = (products || []).find(p => (sku && p.sku === sku) || p.name === name);
                    return {
                        id: matched?.id ?? `${idx}-${sku || body.slice(0, 12)}`,
                        sku: sku || matched?.sku || '',
                        name,
                        quantity,
                        unitValue: Number(matched?.costPrice || Math.round(Number(matched?.price || 0) * 0.72)) || 0
                    };
                });
        }
        return [];
    };

    const getTransferEstValue = (trf) => {
        if (Number(trf?.estimatedValue) > 0) return Number(trf.estimatedValue);
        return normalizeTransferItems(trf?.items).reduce((sum, it) => {
            if (it.unitValue > 0) return sum + it.unitValue * it.quantity;
            const matched = (products || []).find(p => String(p.id) === String(it.id) || (it.sku && p.sku === it.sku) || p.name === it.name);
            const uc = matched ? Number(matched.costPrice || Math.round(Number(matched.price || 0) * 0.72)) : 0;
            return sum + uc * it.quantity;
        }, 0);
    };

    const getPlate = (trf) => trf?.vehiclePlate || trf?.numberPlate || trf?.plate || (trf?.transport && !/^(van|truck|pickup|bike|foot)/i.test(trf.transport) ? trf.transport : '') || 'Not recorded';
    const getDriver = (trf) => trf?.driver || trf?.driverName || 'Unassigned';
    const getRouteLabel = (trf) => trf?.route || `${trf?.from || '?'} → ${trf?.to || '?'}`;

    const reasonLabels = {
        restock: 'Branch Restock',
        balancing: 'Stock Balancing',
        damaged: 'Damaged Return',
        expiry: 'Near-Expiry Pull',
        customer: 'Customer Order',
        audit: 'Audit Adjustment'
    };

    const formatReason = (r) => {
        const key = String(r || '').toLowerCase();
        return reasonLabels[key] || (r ? String(r).charAt(0).toUpperCase() + String(r).slice(1) : 'Restock');
    };

    const selectedProdObj = React.useMemo(
        () => (products || []).find(p => String(p.id) === String(selectedProduct)) || null,
        [products, selectedProduct]
    );

    const pickerProducts = React.useMemo(() => {
        const q = productSearch.trim().toLowerCase();
        if (!q) return products || [];
        return (products || []).filter(p =>
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.sku || '').toLowerCase().includes(q) ||
            String(p.barcode || '').toLowerCase().includes(q)
        );
    }, [products, productSearch]);

    const stats = React.useMemo(() => {
        const list = Array.isArray(transfers) ? transfers : [];
        const inTransit = list.filter(t => t && t.status !== 'Completed');
        const completed = list.filter(t => t && t.status === 'Completed');
        const unitsMoved = list.reduce((sum, t) => sum + normalizeTransferItems(t?.items).reduce((is, it) => is + Number(it.quantity || 1), 0), 0);
        const totalValue = list.reduce((sum, t) => sum + getTransferEstValue(t), 0);
        const driverSet = new Set(list.map(t => getDriver(t)).filter(d => d && d !== 'Unassigned'));
        return {
            total: list.length,
            inTransit: inTransit.length,
            completed: completed.length,
            unitsMoved,
            totalValue,
            activeDrivers: driverSet.size
        };
    }, [transfers, products]);

    const filteredTransfers = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const list = Array.isArray(transfers) ? transfers : [];
        return list.filter(t => {
            if (!t) return false;
            if (statusFilter === 'transit' && t.status === 'Completed') return false;
            if (statusFilter === 'completed' && t.status !== 'Completed') return false;
            if (reasonFilter !== 'all' && String(t.reason || '').toLowerCase() !== reasonFilter) return false;
            if (!q) return true;
            const itemText = normalizeTransferItems(t.items).map(i => `${i.sku} ${i.name}`).join(' ');
            return `${t.id || ''} ${t.from || ''} ${t.to || ''} ${getRouteLabel(t)} ${getDriver(t)} ${t.driverPhone || ''} ${getPlate(t)} ${t.vehicleType || ''} ${t.sealNumber || ''} ${t.status || ''} ${t.authorizedBy || ''} ${t.reason || ''} ${t.transport || ''} ${itemText}`.toLowerCase().includes(q);
        });
    }, [transfers, searchQuery, statusFilter, reasonFilter]);

    const fleetStats = React.useMemo(() => {
        const map = {};
        (Array.isArray(transfers) ? transfers : []).forEach(t => {
            if (!t) return;
            const key = `${getDriver(t)}||${getPlate(t)}`;
            if (!map[key]) {
                map[key] = {
                    driver: getDriver(t),
                    phone: t.driverPhone || '—',
                    plate: getPlate(t),
                    vehicleType: t.vehicleType || t.transport || 'Dispatch Vehicle',
                    trips: 0,
                    inTransit: 0,
                    units: 0,
                    value: 0,
                    lastRoute: getRouteLabel(t),
                    lastDate: t.departureTime || t.date
                };
            }
            const entry = map[key];
            entry.trips += 1;
            if (t.status !== 'Completed') entry.inTransit += 1;
            entry.units += normalizeTransferItems(t.items).reduce((s, i) => s + Number(i.quantity || 1), 0);
            entry.value += getTransferEstValue(t);
        });
        return Object.values(map).sort((a, b) => b.trips - a.trips);
    }, [transfers, products]);

    // Analytics Charts
    React.useEffect(() => {
        if (activeSubTab !== 'analytics') return;
        const ChartLib = window.ChartJS || window.Chart;
        if (!ChartLib) return;

        Object.values(chartInstancesRef.current).forEach(ch => { try { ch.destroy(); } catch {} });
        chartInstancesRef.current = {};

        const list = Array.isArray(transfers) ? transfers : [];
        const routeTotals = {};
        const reasonTotals = {};
        list.forEach(t => {
            if (!t) return;
            const rk = `${t.from || '?'} → ${t.to || '?'}`;
            const units = normalizeTransferItems(t.items).reduce((s, i) => s + Number(i.quantity || 1), 0);
            routeTotals[rk] = (routeTotals[rk] || 0) + units;
            const rn = formatReason(t.reason);
            reasonTotals[rn] = (reasonTotals[rn] || 0) + 1;
        });

        if (routeChartRef.current) {
            const labels = Object.keys(routeTotals);
            const vals = Object.values(routeTotals);
            chartInstancesRef.current.route = new ChartLib(routeChartRef.current, {
                type: 'bar',
                data: {
                    labels: labels.length ? labels : ['No Dispatches Yet'],
                    datasets: [{
                        label: 'Units Moved',
                        data: vals.length ? vals : [0],
                        backgroundColor: ['#0284c7', '#0d9488', '#6366f1', '#f59e0b', '#e11d48', '#475569'],
                        borderRadius: 8
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
                }
            });
        }

        if (reasonChartRef.current) {
            const labels = Object.keys(reasonTotals);
            const vals = Object.values(reasonTotals);
            chartInstancesRef.current.reason = new ChartLib(reasonChartRef.current, {
                type: 'doughnut',
                data: {
                    labels: labels.length ? labels : ['None'],
                    datasets: [{
                        data: vals.length ? vals : [1],
                        backgroundColor: ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#64748b']
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
                    cutout: '62%'
                }
            });
        }

        return () => {
            Object.values(chartInstancesRef.current).forEach(ch => { try { ch.destroy(); } catch {} });
        };
    }, [activeSubTab, transfers]);

    const handleSwapRoutes = () => {
        setFromLocationId(toLocationId);
        setToLocationId(fromLocationId);
        setTransferItems([]);
        setNotice({ ok: true, text: 'Origin and destination branches swapped. Item queue cleared for accurate stock validation.' });
    };

    const handleAddItem = () => {
        if (!selectedProdObj) return;
        if (fromLocationId === toLocationId) {
            setNotice({ ok: false, text: 'Origin and destination branches must be different.' });
            return;
        }
        const avail = getStockAt(selectedProdObj, fromLocationId);
        const qty = Math.max(1, parseInt(transferQty, 10) || 1);
        const alreadyQueued = transferItems.find(i => i.id === selectedProdObj.id)?.quantity || 0;
        if (alreadyQueued + qty > avail) {
            setNotice({ ok: false, text: `Only ${avail} units available in ${getBranchName(fromLocationId)}.` });
            return;
        }
        const unitValue = Number(selectedProdObj.costPrice || Math.round(Number(selectedProdObj.price || 0) * 0.72));
        setTransferItems(prev => {
            const existing = prev.find(i => i.id === selectedProdObj.id);
            if (existing) {
                return prev.map(i => i.id === selectedProdObj.id ? { ...i, quantity: i.quantity + qty } : i);
            }
            return [...prev, { id: selectedProdObj.id, name: selectedProdObj.name, sku: selectedProdObj.sku || '', quantity: qty, unitValue, maxAvail: avail }];
        });
        setSelectedProduct('');
        setTransferQty(1);
        setNotice(null);
    };

    const handleUpdateQueuedQty = (id, delta) => {
        setTransferItems(prev => prev.map(it => {
            if (it.id !== id) return it;
            const next = Math.max(1, Math.min(it.maxAvail || 9999, it.quantity + delta));
            return { ...it, quantity: next };
        }));
    };

    const handleDispatch = () => {
        if (transferItems.length === 0) {
            setNotice({ ok: false, text: 'Add at least one product to the transfer manifest before dispatching.' });
            return;
        }
        if (fromLocationId === toLocationId) {
            setNotice({ ok: false, text: 'Origin and destination branches must differ.' });
            return;
        }
        if (!driverName.trim() || !vehiclePlate.trim()) {
            setNotice({ ok: false, text: 'Enter Driver Name and Vehicle Number Plate before dispatching.' });
            return;
        }
        const nowIso = new Date().toISOString();
        const depIso = departureTime ? new Date(departureTime).toISOString() : nowIso;
        const etaIso = etaTime ? new Date(etaTime).toISOString() : new Date(Date.now() + 35 * 60000).toISOString();
        const estValue = transferItems.reduce((s, it) => s + Number(it.unitValue || 0) * Number(it.quantity || 1), 0);
        const manifest = {
            id: `TRF-${Date.now().toString().slice(-6)}`,
            from: getBranchName(fromLocationId),
            fromId: fromLocationId,
            to: getBranchName(toLocationId),
            toId: toLocationId,
            route: routePath.trim() || `${getBranchName(fromLocationId)} → ${getBranchName(toLocationId)}`,
            distanceKm: Number(distanceKm) || 0,
            driver: driverName.trim(),
            driverPhone: driverPhone.trim(),
            vehiclePlate: vehiclePlate.trim().toUpperCase(),
            vehicleType,
            transport: `${vehicleType} · ${vehiclePlate.trim().toUpperCase()}`,
            sealNumber: sealNumber.trim() || `SL-${Math.floor(100000 + Math.random() * 899999)}`,
            reason: transferReason,
            authorizedBy: authorizedBy.trim() || 'Branch Supervisor',
            notes: dispatchNotes.trim(),
            date: nowIso,
            departureTime: depIso,
            etaTime: etaIso,
            estimatedValue: estValue,
            status: 'In Transit',
            items: transferItems.map(({ id, name, sku, quantity, unitValue }) => ({ id, name, sku, quantity, unitValue })),
            itemDetails: transferItems.map(({ id, name, sku, quantity, unitValue }) => ({ id, name, sku, quantity, unitValue }))
        };
        if (typeof onTransfer === 'function') onTransfer(manifest.items, fromLocationId);
        if (typeof onAddTransfer === 'function') onAddTransfer(manifest);
        setTransferItems([]);
        setSealNumber('');
        setDispatchNotes('');
        setDepartureTime(getDefaultDateTimeLocal(0));
        setNotice({ ok: true, text: `Dispatched ${manifest.id} via ${manifest.driver} (${manifest.vehiclePlate}) · ${manifest.from} → ${manifest.to}.` });
        setActiveSubTab('ledger');
    };

    const handleConfirmReceive = () => {
        if (!receivingModalTransfer) return;
        const enriched = {
            ...receivingModalTransfer,
            receivedBy: receiverName.trim() || 'Branch Manager',
            receivedCondition: receiverCondition,
            receivedDate: new Date().toISOString()
        };
        if (typeof onReceiveTransfer === 'function') {
            onReceiveTransfer(enriched);
        }
        setReceivingModalTransfer(null);
        setViewingTransfer(null);
        setReceiverName('');
        setNotice({ ok: true, text: `Confirmed receipt of ${enriched.id} at ${enriched.to} by ${enriched.receivedBy}.` });
    };

    const handleExportCsv = () => {
        const rows = [
            ['Manifest ID', 'Status', 'From', 'To', 'Route', 'Distance (km)', 'Driver', 'Driver Phone', 'Vehicle Plate', 'Vehicle Type', 'Seal #', 'Reason', 'Authorized By', 'Departure Time', 'ETA', 'Received Time', 'Received By', 'Units', 'Est Value (KES)'],
            ...filteredTransfers.map(t => [
                t.id || '',
                t.status || '',
                t.from || '',
                t.to || '',
                getRouteLabel(t),
                t.distanceKm || '',
                getDriver(t),
                t.driverPhone || '',
                getPlate(t),
                t.vehicleType || t.transport || '',
                t.sealNumber || '',
                formatReason(t.reason),
                t.authorizedBy || '',
                safeDateStr(t.departureTime || t.date),
                safeDateStr(t.etaTime),
                safeDateStr(t.receivedDate || t.receivedAt),
                t.receivedBy || '',
                normalizeTransferItems(t.items).reduce((s, i) => s + Number(i.quantity || 1), 0),
                Math.round(getTransferEstValue(t))
            ])
        ];
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `freshmart-transfers-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setNotice({ ok: true, text: `Exported ${filteredTransfers.length} transfer manifest(s) to CSV.` });
    };

    const handlePrintManifest = (trf) => {
        const area = document.getElementById('print-area');
        if (!area || !trf) return;
        const esc = typeof escapeHtmlText === 'function' ? escapeHtmlText : (v) => String(v ?? '');
        const itemsList = normalizeTransferItems(trf.items);
        const totalUnits = itemsList.reduce((s, it) => s + Number(it.quantity || 1), 0);
        const totalVal = getTransferEstValue(trf);
        const stamp = typeof buildOfficialStampHtml === 'function'
            ? buildOfficialStampHtml({ title: 'FRESHMART', subtitle: trf.status === 'Completed' ? 'TRANSFER RECEIVED' : 'IN TRANSIT', line1: `${trf.from} → ${trf.to}`, line2: `PLATE: ${getPlate(trf)}`, phone: 'TEL: +254792505624', date: trf.receivedDate || trf.receivedAt || trf.departureTime || trf.date })
            : '';
        const rows = itemsList.map((it, i) => `
            <tr>
                <td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;font-family:monospace;">${i + 1}</td>
                <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-weight:600;">${esc(it.name)}</td>
                <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${esc(it.sku || '-')}</td>
                <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;font-weight:700;">${esc(it.quantity || 1)}</td>
                <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${it.unitValue ? esc(fmtKes(it.unitValue * it.quantity)) : '—'}</td>
            </tr>
        `).join('');
        area.innerHTML = `
            <div style="font-family:'Plus Jakarta Sans','Inter',sans-serif;max-width:740px;margin:0 auto;padding:28px;color:#0f172a;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f172a;padding-bottom:14px;margin-bottom:18px;">
                    <div>
                        <h1 style="margin:0;font-family:monospace;font-size:26px;letter-spacing:0.12em;">FRESHMART</h1>
                        <p style="margin:3px 0 0;font-size:12px;color:#475569;">Inter-Branch Stock Transfer Waybill &amp; Dispatch Manifest · Tel: +254792505624</p>
                    </div>
                    <div style="text-align:right;font-family:monospace;">
                        <div style="font-size:16px;font-weight:800;">${esc(trf.id)}</div>
                        <div style="font-size:11px;font-weight:700;color:${trf.status === 'Completed' ? '#047857' : '#b45309'};">${esc(trf.status || 'In Transit')}</div>
                        ${trf.sealNumber ? `<div style="font-size:10px;color:#64748b;">Seal: ${esc(trf.sealNumber)}</div>` : ''}
                    </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;font-size:12px;margin-bottom:16px;">
                    <div><strong>Origin:</strong> ${esc(trf.from)}</div>
                    <div><strong>Destination:</strong> ${esc(trf.to)}</div>
                    <div style="grid-column:span 2;"><strong>Route:</strong> ${esc(getRouteLabel(trf))}${trf.distanceKm ? ` (${esc(trf.distanceKm)} km)` : ''}</div>
                    <div><strong>Driver:</strong> ${esc(getDriver(trf))}</div>
                    <div><strong>Driver Phone:</strong> ${esc(trf.driverPhone || '—')}</div>
                    <div><strong>Number Plate:</strong> <span style="font-family:monospace;font-weight:800;">${esc(getPlate(trf))}</span></div>
                    <div><strong>Vehicle / Transport:</strong> ${esc(trf.vehicleType || trf.transport || '—')}</div>
                    <div><strong>Departure Time:</strong> ${esc(safeDateStr(trf.departureTime || trf.date))}</div>
                    <div><strong>Estimated Arrival:</strong> ${esc(safeDateStr(trf.etaTime))}</div>
                    <div><strong>Authorized By:</strong> ${esc(trf.authorizedBy || '—')}</div>
                    <div><strong>Reason:</strong> ${esc(formatReason(trf.reason))}</div>
                    ${trf.receivedDate || trf.receivedAt ? `<div><strong>Received Time:</strong> ${esc(safeDateStr(trf.receivedDate || trf.receivedAt))}</div><div><strong>Received By:</strong> ${esc(trf.receivedBy || '—')}</div>` : ''}
                    ${trf.notes ? `<div style="grid-column:span 2;"><strong>Notes:</strong> ${esc(trf.notes)}</div>` : ''}
                </div>
                <table style="width:100%;border-collapse:collapse;font-size:12px;margin:14px 0;">
                    <thead><tr style="background:#0f172a;color:#fff;"><th style="padding:8px;text-align:left;">#</th><th style="padding:8px;text-align:left;">Product</th><th style="padding:8px;text-align:left;">SKU</th><th style="padding:8px;text-align:right;">Qty</th><th style="padding:8px;text-align:right;">Est. Value</th></tr></thead>
                    <tbody>${rows}</tbody>
                    <tfoot><tr style="background:#f1f5f9;font-weight:800;"><td colspan="3" style="padding:8px;">TOTAL MANIFEST</td><td style="padding:8px;text-align:right;font-family:monospace;">${esc(totalUnits)} units</td><td style="padding:8px;text-align:right;font-family:monospace;">${esc(fmtKes(totalVal))}</td></tr></tfoot>
                </table>
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;margin:28px 0 18px;font-size:11px;color:#475569;">
                    <div style="border-top:1px solid #94a3b8;padding-top:6px;">Dispatched By (Sign &amp; Date)</div>
                    <div style="border-top:1px solid #94a3b8;padding-top:6px;">Driver / Courier Signature</div>
                    <div style="border-top:1px solid #94a3b8;padding-top:6px;">Received By (Branch Sign-off)</div>
                </div>
                ${stamp}
                <p style="text-align:center;font-family:monospace;font-size:11px;font-weight:700;margin-top:18px;border-top:1px dashed #94a3b8;padding-top:10px;">***System Developed by clinton weisei***</p>
            </div>
        `;
        window.print();
    };

    const queuedUnits = transferItems.reduce((s, i) => s + i.quantity, 0);
    const queuedValue = transferItems.reduce((s, i) => s + Number(i.unitValue || 0) * i.quantity, 0);

    return (
        <div className="h-full overflow-y-auto bg-slate-100/90 p-5 sm:p-6 custom-scrollbar dash-enter">
            <div className="max-w-7xl mx-auto space-y-5 pb-10">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-sky-700 text-white flex items-center justify-center shadow-md shrink-0">
                            <div className="icon-truck text-xl"></div>
                        </div>
                        <div>
                            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Inter-Branch Transfers &amp; Fleet Logistics</h2>
                            <p className="text-xs text-slate-500 mt-0.5">Track driver details, vehicle number plates, dispatch routes, departure/ETA timestamps, seals &amp; GRN sign-off</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={handleExportCsv} className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                            <div className="icon-download text-xs text-sky-700"></div>
                            <span>Export CSV</span>
                        </button>
                    </div>
                </div>

                {notice && (
                    <div className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between dash-modal-in ${notice.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                        <span>{notice.text}</span>
                        <button type="button" onClick={() => setNotice(null)} className="text-[11px] font-bold opacity-70 hover:opacity-100 cursor-pointer">Dismiss</button>
                    </div>
                )}

                {/* 6-Card KPI Strip */}
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
                    <div className="bg-sky-800 text-white rounded-2xl p-4 dash-card-rise dash-stagger-1 dash-card-hover">
                        <div className="text-[11px] font-semibold text-sky-200">Total Manifests</div>
                        <div className="text-2xl font-extrabold font-checkout-mono mt-1.5">{stats.total}</div>
                        <div className="text-[10px] text-sky-200/80 mt-1">All recorded runs</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-amber-200 dash-card-rise dash-stagger-2 dash-card-hover">
                        <div className="text-[11px] font-semibold text-amber-700">In Transit</div>
                        <div className="text-2xl font-extrabold font-checkout-mono text-amber-700 mt-1.5">{stats.inTransit}</div>
                        <div className="text-[10px] text-slate-500 mt-1">Awaiting branch GRN</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-emerald-200 dash-card-rise dash-stagger-3 dash-card-hover">
                        <div className="text-[11px] font-semibold text-emerald-700">Completed</div>
                        <div className="text-2xl font-extrabold font-checkout-mono text-emerald-700 mt-1.5">{stats.completed}</div>
                        <div className="text-[10px] text-slate-500 mt-1">Stock received</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-4 dash-card-hover">
                        <div className="text-[11px] font-semibold text-slate-500">Units Moved</div>
                        <div className="text-2xl font-extrabold font-checkout-mono text-sky-700 mt-1.5">{stats.unitsMoved}</div>
                        <div className="text-[10px] text-slate-500 mt-1">Total transferred qty</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-5 dash-card-hover">
                        <div className="text-[11px] font-semibold text-slate-500">Active Drivers</div>
                        <div className="text-2xl font-extrabold font-checkout-mono text-indigo-700 mt-1.5">{stats.activeDrivers}</div>
                        <div className="text-[10px] text-slate-500 mt-1">Assigned couriers</div>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-6 dash-card-hover">
                        <div className="text-[11px] font-semibold text-slate-500">Est. Cargo Value</div>
                        <div className="text-lg font-extrabold font-checkout-mono text-slate-900 mt-2 truncate">{fmtKes(stats.totalValue)}</div>
                        <div className="text-[10px] text-slate-500 mt-1">At cost valuation</div>
                    </div>
                </div>

                {/* Sub-Tab Navigation */}
                <div className="inline-flex flex-wrap bg-slate-200/80 p-1 rounded-xl gap-1">
                    {[
                        { id: 'dispatch', label: 'Dispatch Manifest', icon: 'send' },
                        { id: 'ledger', label: `Transfer Ledger (${stats.total})`, icon: 'clipboard-list' },
                        { id: 'fleet', label: `Drivers & Fleet (${fleetStats.length})`, icon: 'truck' },
                        { id: 'analytics', label: 'Route Analytics', icon: 'chart-bar' }
                    ].map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveSubTab(tab.id)}
                            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                                activeSubTab === tab.id ? 'bg-white text-sky-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <div className={`icon-${tab.icon} text-xs`}></div>
                            <span>{tab.label}</span>
                        </button>
                    ))}
                </div>

                {/* DISPATCH BUILDER */}
                {activeSubTab === 'dispatch' && (
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 dash-enter">
                        {/* Left: Route & Fleet Details */}
                        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                <h3 className="font-extrabold text-sm text-slate-900">1. Route, Driver &amp; Vehicle Details</h3>
                                <span className="text-[11px] font-checkout-mono text-slate-500">All fields printed on Waybill</span>
                            </div>

                            {/* Branch Route Selector */}
                            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end bg-sky-50/70 border border-sky-200 p-4 rounded-xl">
                                <div>
                                    <label className="block text-[11px] font-bold text-sky-900 mb-1">Origin Branch (Source)</label>
                                    <select value={fromLocationId} onChange={e => { setFromLocationId(e.target.value); setTransferItems([]); }} className="w-full px-3 py-2.5 bg-white border border-sky-300 rounded-xl text-xs font-bold text-slate-900">
                                        {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                                    </select>
                                </div>
                                <button type="button" onClick={handleSwapRoutes} title="Swap origin and destination" className="w-10 h-10 rounded-xl bg-white border border-sky-300 hover:bg-sky-600 hover:text-white text-sky-700 flex items-center justify-center transition-colors mx-auto cursor-pointer">
                                    <div className="icon-arrow-left-right text-sm"></div>
                                </button>
                                <div>
                                    <label className="block text-[11px] font-bold text-emerald-900 mb-1">Destination Branch</label>
                                    <select value={toLocationId} onChange={e => setToLocationId(e.target.value)} className="w-full px-3 py-2.5 bg-white border border-emerald-300 rounded-xl text-xs font-bold text-slate-900">
                                        {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                                    </select>
                                </div>
                            </div>

                            {/* Route Corridor & Distance */}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                <div className="sm:col-span-3">
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Route / Corridor Waypoints</label>
                                    <input type="text" value={routePath} onChange={e => setRoutePath(e.target.value)} placeholder="e.g. CBD → Moi Ave → Mombasa Rd → Warehouse A" className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Distance (km)</label>
                                    <input type="number" step="0.1" min="0" value={distanceKm} onChange={e => setDistanceKm(e.target.value)} placeholder="7.4" className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-checkout-mono font-bold" />
                                </div>
                            </div>

                            {/* Driver & Vehicle */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Driver Full Name *</label>
                                    <input type="text" value={driverName} onChange={e => setDriverName(e.target.value)} placeholder="e.g. Samuel Kamau" className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Driver Mobile Number</label>
                                    <input type="tel" value={driverPhone} onChange={e => setDriverPhone(e.target.value)} placeholder="+254712345678" className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Vehicle Number Plate *</label>
                                    <input type="text" value={vehiclePlate} onChange={e => setVehiclePlate(e.target.value.toUpperCase())} placeholder="e.g. KDG 412B" className="w-full px-3 py-2 bg-amber-50/70 border border-amber-300 rounded-xl text-xs font-checkout-mono font-extrabold uppercase tracking-wider text-slate-900" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Vehicle Type / Transport</label>
                                    <select value={vehicleType} onChange={e => setVehicleType(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold">
                                        {['Box Van (3T)', 'Pickup Truck (1T)', 'Isuzu Canter (5T)', 'Refrigerated Van', 'Motorbike Courier', 'Hand Trolley (Internal)'].map(v => (
                                            <option key={v} value={v}>{v}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Times & Authorization */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Departure Date &amp; Time</label>
                                    <input type="datetime-local" value={departureTime} onChange={e => setDepartureTime(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Estimated Arrival (ETA)</label>
                                    <input type="datetime-local" value={etaTime} onChange={e => setEtaTime(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Transfer Reason</label>
                                    <select value={transferReason} onChange={e => setTransferReason(e.target.value)} className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold">
                                        {Object.entries(reasonLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Authorized By</label>
                                    <input type="text" value={authorizedBy} onChange={e => setAuthorizedBy(e.target.value)} placeholder="Supervisor / Manager name" className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Security Seal # (Optional)</label>
                                    <input type="text" value={sealNumber} onChange={e => setSealNumber(e.target.value)} placeholder="Auto-generated if blank" className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Handling / Gate Notes</label>
                                    <input type="text" value={dispatchNotes} onChange={e => setDispatchNotes(e.target.value)} placeholder="Fragile / Cold chain / Gate pass" className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" />
                                </div>
                            </div>
                        </div>

                        {/* Right: Cargo Builder & Queue */}
                        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                <h3 className="font-extrabold text-sm text-slate-900">2. Cargo Items Queue</h3>
                                <span className="text-xs font-checkout-mono font-bold text-sky-700">{queuedUnits} units · {fmtKes(queuedValue)}</span>
                            </div>

                            <div className="space-y-2.5">
                                <input type="text" value={productSearch} onChange={e => setProductSearch(e.target.value)} placeholder="Quick filter products by name or SKU..." className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs" />
                                <select value={selectedProduct} onChange={e => setSelectedProduct(e.target.value)} className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs">
                                    <option value="">Choose product to load...</option>
                                    {pickerProducts.map(p => (
                                        <option key={p.id} value={p.id}>{p.name} ({p.sku || '-'}) — Stock: {getStockAt(p, fromLocationId)}</option>
                                    ))}
                                </select>
                                {selectedProdObj && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-checkout-mono bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                                        <span>{getBranchName(fromLocationId)}: <strong className="text-sky-700">{getStockAt(selectedProdObj, fromLocationId)}</strong></span>
                                        <span className="text-slate-400">→</span>
                                        <span>{getBranchName(toLocationId)}: <strong className="text-emerald-700">{getStockAt(selectedProdObj, toLocationId)}</strong></span>
                                    </div>
                                )}
                                <div className="flex gap-2">
                                    <input type="number" min="1" value={transferQty} onChange={e => setTransferQty(e.target.value)} className="w-28 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-checkout-mono font-bold" />
                                    <button type="button" onClick={handleAddItem} disabled={!selectedProdObj} className="flex-1 py-2 bg-slate-900 hover:bg-sky-700 disabled:opacity-45 text-white rounded-xl text-xs font-bold cursor-pointer">
                                        + Add to Cargo Manifest
                                    </button>
                                </div>
                            </div>

                            {/* Queued Items Scroll Area */}
                            <div className="flex-1 min-h-[200px] max-h-[340px] overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 custom-scrollbar">
                                {transferItems.length === 0 ? (
                                    <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-slate-400 text-xs p-6 text-center">
                                        <div className="icon-package-open text-3xl mb-2 opacity-60"></div>
                                        <p className="font-semibold text-slate-600">Manifest is empty</p>
                                        <p className="text-[11px] mt-1">Select products above to build the cargo list.</p>
                                    </div>
                                ) : transferItems.map(it => (
                                    <div key={it.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                                        <div className="min-w-0 flex-1">
                                            <div className="font-bold text-slate-900 truncate">{it.name}</div>
                                            <div className="text-[10px] font-checkout-mono text-slate-500">{it.sku || '-'} · {fmtKes(it.unitValue)} ea · Max {it.maxAvail}</div>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
                                                <button type="button" onClick={() => handleUpdateQueuedQty(it.id, -1)} className="px-2 py-1 hover:bg-slate-100 font-bold cursor-pointer">-</button>
                                                <span className="px-2 font-checkout-mono font-bold">{it.quantity}</span>
                                                <button type="button" onClick={() => handleUpdateQueuedQty(it.id, 1)} className="px-2 py-1 hover:bg-slate-100 font-bold cursor-pointer">+</button>
                                            </div>
                                            <button type="button" onClick={() => setTransferItems(prev => prev.filter(x => x.id !== it.id))} className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer" title="Remove item">
                                                <div className="icon-trash-2 text-xs"></div>
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Live Summary & Dispatch Button */}
                            <div className="bg-slate-950 text-white rounded-xl p-4 space-y-2 text-xs">
                                <div className="flex justify-between font-checkout-mono"><span className="text-slate-400">Driver / Plate</span><span className="font-bold text-amber-300">{driverName || '—'} · {vehiclePlate || '—'}</span></div>
                                <div className="flex justify-between font-checkout-mono"><span className="text-slate-400">Departure → ETA</span><span>{safeTimeStr(departureTime)} → {safeTimeStr(etaTime)}</span></div>
                                <div className="flex justify-between font-checkout-mono border-t border-slate-800 pt-2"><span className="text-slate-300 font-bold">Total Cargo ({queuedUnits} units)</span><span className="font-extrabold text-emerald-400">{fmtKes(queuedValue)}</span></div>
                                <button type="button" onClick={handleDispatch} className="w-full mt-2 py-2.5 bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-xl text-xs font-extrabold cursor-pointer transition-colors">
                                    Dispatch Manifest &amp; Print Waybill
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* TRANSFER LEDGER */}
                {activeSubTab === 'ledger' && (
                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden dash-enter">
                        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                            <h3 className="font-extrabold text-sm text-slate-900">Complete Transfer Manifest Ledger</h3>
                            <div className="flex flex-wrap gap-2">
                                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search ID, driver, plate, route, item..." className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs w-60" />
                                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700">
                                    <option value="all">All Statuses</option>
                                    <option value="transit">In Transit</option>
                                    <option value="completed">Completed</option>
                                </select>
                                <select value={reasonFilter} onChange={e => setReasonFilter(e.target.value)} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700">
                                    <option value="all">All Reasons</option>
                                    {Object.entries(reasonLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                </select>
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3">Manifest</th>
                                        <th className="px-4 py-3">Route &amp; Reason</th>
                                        <th className="px-4 py-3">Driver &amp; Phone</th>
                                        <th className="px-4 py-3">Plate &amp; Vehicle</th>
                                        <th className="px-4 py-3">Dispatch / ETA</th>
                                        <th className="px-4 py-3 text-right">Cargo</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredTransfers.length === 0 ? (
                                        <tr><td colSpan="8" className="px-4 py-12 text-center text-slate-400">No transfer manifests match your filters.</td></tr>
                                    ) : filteredTransfers.map(trf => {
                                        const isDone = trf.status === 'Completed';
                                        const units = normalizeTransferItems(trf.items).reduce((s, it) => s + Number(it.quantity || 1), 0);
                                        const estVal = getTransferEstValue(trf);
                                        return (
                                            <tr key={trf.id} className="hover:bg-slate-50 transition-colors">
                                                <td className="px-4 py-3 font-checkout-mono">
                                                    <div className="font-bold text-slate-900">{trf.id}</div>
                                                    {trf.authorizedBy && <div className="text-[10px] text-slate-500">Auth: {trf.authorizedBy}</div>}
                                                </td>
                                                <td className="px-4 py-3 max-w-[240px]">
                                                    <div className="font-semibold text-slate-800">{trf.from} → {trf.to}</div>
                                                    <div className="text-[10px] text-slate-500 truncate">{getRouteLabel(trf)} · {formatReason(trf.reason)}</div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-bold text-slate-900">{getDriver(trf)}</div>
                                                    <div className="text-[10px] font-checkout-mono text-slate-500">{trf.driverPhone || 'No phone'}</div>
                                                </td>
                                                <td className="px-4 py-3 font-checkout-mono">
                                                    <div className="font-extrabold text-slate-900">{getPlate(trf)}</div>
                                                    <div className="text-[10px] text-slate-500">{trf.vehicleType || trf.transport || 'Dispatch'}</div>
                                                </td>
                                                <td className="px-4 py-3 font-checkout-mono text-[11px] text-slate-600 whitespace-nowrap">
                                                    <div>Dep: {safeDateStr(trf.departureTime || trf.date)}</div>
                                                    <div className="text-[10px] text-slate-400">{isDone ? `Rec: ${safeDateStr(trf.receivedDate || trf.receivedAt)}` : `ETA: ${safeDateStr(trf.etaTime)}`}</div>
                                                </td>
                                                <td className="px-4 py-3 text-right font-checkout-mono whitespace-nowrap">
                                                    <div className="font-bold text-slate-900">{units} units</div>
                                                    <div className="text-[10px] text-emerald-700">{estVal > 0 ? fmtKes(estVal) : '—'}</div>
                                                </td>
                                                <td className="px-4 py-3 font-bold whitespace-nowrap">
                                                    <span className={isDone ? 'text-emerald-700' : 'text-amber-700'}>{trf.status || 'In Transit'}</span>
                                                </td>
                                                <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                                                    <button type="button" onClick={() => setViewingTransfer(trf)} className="text-sky-700 font-bold hover:underline cursor-pointer">View</button>
                                                    <button type="button" onClick={() => handlePrintManifest(trf)} className="text-slate-600 font-bold hover:text-slate-900 cursor-pointer">Waybill</button>
                                                    {!isDone && (
                                                        <button type="button" onClick={() => { setReceivingModalTransfer(trf); setReceiverName(''); }} className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold cursor-pointer">Receive</button>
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

                {/* FLEET & DRIVERS TAB */}
                {activeSubTab === 'fleet' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 dash-enter">
                        {fleetStats.length === 0 ? (
                            <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-400 text-xs">No driver or vehicle trips recorded yet.</div>
                        ) : fleetStats.map((f, idx) => (
                            <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 dash-card-hover">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="text-sm font-extrabold text-slate-900">{f.driver}</div>
                                        <div className="text-[11px] font-checkout-mono text-slate-500">{f.phone}</div>
                                    </div>
                                    <span className="font-checkout-mono text-xs font-extrabold text-slate-900 bg-amber-100 px-2.5 py-1 rounded-lg">{f.plate}</span>
                                </div>
                                <div className="text-xs text-slate-600">{f.vehicleType}</div>
                                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center font-checkout-mono">
                                    <div><div className="text-[10px] text-slate-400">Trips</div><div className="font-extrabold text-slate-900">{f.trips}</div></div>
                                    <div><div className="text-[10px] text-slate-400">Active</div><div className="font-extrabold text-amber-700">{f.inTransit}</div></div>
                                    <div><div className="text-[10px] text-slate-400">Units</div><div className="font-extrabold text-sky-700">{f.units}</div></div>
                                </div>
                                <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-100 truncate">Last Route: {f.lastRoute}</div>
                                <div className="text-[10px] font-checkout-mono text-slate-400">Cargo Handled: {fmtKes(f.value)} · {safeDateStr(f.lastDate)}</div>
                            </div>
                        ))}
                    </div>
                )}

                {/* ROUTE ANALYTICS TAB */}
                {activeSubTab === 'analytics' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 dash-enter">
                        <div className="bg-white border border-slate-200 rounded-2xl p-5">
                            <h3 className="font-extrabold text-sm text-slate-900 mb-3">Units Transferred by Branch Route</h3>
                            <div className="h-72 relative"><canvas ref={routeChartRef}></canvas></div>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-2xl p-5">
                            <h3 className="font-extrabold text-sm text-slate-900 mb-3">Dispatches by Transfer Reason</h3>
                            <div className="h-72 relative"><canvas ref={reasonChartRef}></canvas></div>
                        </div>
                    </div>
                )}

                {/* VIEW MANIFEST MODAL */}
                {viewingTransfer && (
                    <div className="fixed inset-0 bg-slate-950/65 z-[90] flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto" onClick={e => { if (e.target === e.currentTarget) setViewingTransfer(null); }}>
                        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden my-auto dash-modal-in">
                            <div className="bg-slate-900 px-5 py-4 text-white flex justify-between items-center">
                                <div>
                                    <h3 className="font-extrabold text-base font-checkout-mono">{viewingTransfer.id}</h3>
                                    <p className="text-xs text-sky-100">{viewingTransfer.from} → {viewingTransfer.to} · {viewingTransfer.status || 'In Transit'}</p>
                                </div>
                                <button type="button" onClick={() => setViewingTransfer(null)} className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"><div className="icon-x"></div></button>
                            </div>
                            <div className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto custom-scrollbar">
                                {/* Timeline */}
                                <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-center font-checkout-mono">
                                    <div><div className="text-[10px] text-slate-500">Dispatched</div><div className="font-bold text-slate-900 mt-0.5">{safeDateStr(viewingTransfer.departureTime || viewingTransfer.date)}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Est. Arrival</div><div className="font-bold text-sky-700 mt-0.5">{safeDateStr(viewingTransfer.etaTime)}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Received</div><div className={`font-bold mt-0.5 ${viewingTransfer.status === 'Completed' ? 'text-emerald-700' : 'text-amber-700'}`}>{viewingTransfer.receivedDate || viewingTransfer.receivedAt ? safeDateStr(viewingTransfer.receivedDate || viewingTransfer.receivedAt) : 'Pending GRN'}</div></div>
                                </div>

                                {/* Logistics Details Grid */}
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-sky-50/60 border border-sky-200 rounded-xl p-4">
                                    <div><div className="text-[10px] text-slate-500">Driver</div><div className="font-bold text-slate-900">{getDriver(viewingTransfer)}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Driver Phone</div><div className="font-checkout-mono font-bold text-slate-900">{viewingTransfer.driverPhone || '—'}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Number Plate</div><div className="font-checkout-mono font-extrabold text-slate-900">{getPlate(viewingTransfer)}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Vehicle / Transport</div><div className="font-semibold text-slate-900">{viewingTransfer.vehicleType || viewingTransfer.transport || '—'}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Authorized By</div><div className="font-semibold text-slate-900">{viewingTransfer.authorizedBy || '—'}</div></div>
                                    <div><div className="text-[10px] text-slate-500">Reason</div><div className="font-semibold text-slate-900">{formatReason(viewingTransfer.reason)}</div></div>
                                    <div className="col-span-2 sm:col-span-3"><div className="text-[10px] text-slate-500">Route Corridor</div><div className="font-semibold text-slate-900">{getRouteLabel(viewingTransfer)}{viewingTransfer.distanceKm ? ` · ${viewingTransfer.distanceKm} km` : ''}</div></div>
                                    {viewingTransfer.sealNumber && <div><div className="text-[10px] text-slate-500">Security Seal #</div><div className="font-checkout-mono font-bold text-slate-900">{viewingTransfer.sealNumber}</div></div>}
                                    {viewingTransfer.receivedBy && <div><div className="text-[10px] text-slate-500">Received By</div><div className="font-bold text-emerald-800">{viewingTransfer.receivedBy}</div></div>}
                                    {viewingTransfer.notes && <div className="col-span-2 sm:col-span-3"><div className="text-[10px] text-slate-500">Notes</div><div className="text-slate-700">{viewingTransfer.notes}</div></div>}
                                </div>

                                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto custom-scrollbar">
                                    {normalizeTransferItems(viewingTransfer.items).map((it, idx) => (
                                        <div key={idx} className="p-2.5 flex justify-between gap-2">
                                            <span className="font-semibold">{it.sku ? `${it.sku} · ` : ''}{it.name}</span>
                                            <span className="font-checkout-mono font-bold shrink-0">{it.quantity || 1} units{it.unitValue ? ` · ${fmtKes(it.unitValue * it.quantity)}` : ''}</span>
                                        </div>
                                    ))}
                                </div>

                                {typeof OfficialStamp === 'function' && (
                                    <div className="flex justify-center"><OfficialStamp title="FRESHMART" subtitle={viewingTransfer.status === 'Completed' ? 'TRANSFER RECEIVED' : 'IN TRANSIT'} line1={`${viewingTransfer.from} → ${viewingTransfer.to}`} line2={getPlate(viewingTransfer)} phone="TEL: +254792505624" date={viewingTransfer.receivedDate || viewingTransfer.receivedAt || viewingTransfer.departureTime || viewingTransfer.date} size="sm" tilt="-rotate-3" /></div>
                                )}
                                <p className="text-center font-checkout-mono text-[10px] font-bold text-slate-500">***System Developed by clinton weisei***</p>
                                <div className="flex gap-2">
                                    <button type="button" onClick={() => handlePrintManifest(viewingTransfer)} className="flex-1 py-2.5 bg-slate-900 text-white rounded-xl font-bold cursor-pointer">Print Waybill</button>
                                    {viewingTransfer.status !== 'Completed' && (
                                        <button type="button" onClick={() => setReceivingModalTransfer(viewingTransfer)} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl font-bold cursor-pointer">Confirm Receipt (GRN)</button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* GRN RECEIVE MODAL */}
                {receivingModalTransfer && (
                    <div className="fixed inset-0 bg-slate-950/70 z-[95] flex items-center justify-center p-4 backdrop-blur-xs" onClick={e => { if (e.target === e.currentTarget) setReceivingModalTransfer(null); }}>
                        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden dash-modal-in">
                            <div className="bg-emerald-700 px-5 py-4 text-white flex justify-between items-center">
                                <div><h3 className="font-extrabold text-sm">Confirm Transfer Receipt</h3><p className="text-[11px] text-emerald-100">{receivingModalTransfer.id} → {receivingModalTransfer.to}</p></div>
                                <button type="button" onClick={() => setReceivingModalTransfer(null)} className="cursor-pointer"><div className="icon-x"></div></button>
                            </div>
                            <div className="p-5 space-y-3 text-xs">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Received By (Name) *</label>
                                    <input type="text" value={receiverName} onChange={e => setReceiverName(e.target.value)} placeholder="Branch receiving officer" className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                                </div>
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Cargo Condition Notes</label>
                                    <input type="text" value={receiverCondition} onChange={e => setReceiverCondition(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                                </div>
                                <div className="flex gap-2 pt-2">
                                    <button type="button" onClick={() => setReceivingModalTransfer(null)} className="flex-1 py-2.5 bg-slate-100 text-slate-700 rounded-xl font-bold cursor-pointer">Cancel</button>
                                    <button type="button" onClick={handleConfirmReceive} className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold cursor-pointer">Verify &amp; Stock In</button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div className="text-center font-checkout-mono text-[11px] font-bold text-slate-400 pt-2">
                    FreshMart Logistics · Tel: +254792505624 · ***System Developed by clinton weisei***
                </div>
            </div>
        </div>
    );
}