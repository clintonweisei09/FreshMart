function BarcodeGenerator({
    products = [],
    onAddProduct,
    activeBranchId = 'L1',
    activeBranch = null,
    lowStockThreshold = 20,
    initialSelectedIds = null,
    isModal = false,
    onClose = null,
    onTestQrScan = null
}) {
    const branchList = typeof BRANCHES !== 'undefined' ? BRANCHES : [
        { id: 'L1', name: 'Main Store (CBD)', code: 'CBD-01', address: 'Kimathi Street, Nairobi CBD', phone: '+254792505624' }
    ];
    const resolvedBranch = activeBranch || branchList.find(b => b.id === activeBranchId) || branchList[0];
    const storeMeta = typeof STORE_DETAILS !== 'undefined' ? STORE_DETAILS : {
        brand: 'FreshMart Supermarket & Wholesale',
        shortName: 'FreshMart',
        poBox: 'P.O. Box 100200-00100, Nairobi',
        phone: '+254792505624',
        email: 'info@freshmart.co.ke',
        kraPin: 'P051234567Z',
        vatNo: '0123456K',
        tillNo: '1878889',
        hours: 'Mon-Sun 07:00 - 22:00',
        website: 'freshmart.co.ke'
    };

    const [mode, setMode] = React.useState('catalog'); // 'catalog' | 'custom' | 'store-qr'
    const [searchQuery, setSearchQuery] = React.useState('');
    const [categoryFilter, setCategoryFilter] = React.useState('all');
    const [sortBy, setSortBy] = React.useState('name'); // 'name' | 'price-asc' | 'price-desc' | 'stock-asc' | 'sku'
    const [showSelectedOnly, setShowSelectedOnly] = React.useState(false);

    // Selection map: { [productId]: copyCount }
    const [selectedMap, setSelectedMap] = React.useState(() => {
        if (Array.isArray(initialSelectedIds) && initialSelectedIds.length > 0) {
            const init = {};
            initialSelectedIds.forEach(id => { init[String(id)] = 1; });
            return init;
        }
        if (Array.isArray(products) && products.length > 0) {
            return { [String(products[0].id)]: 1 };
        }
        return {};
    });

    React.useEffect(() => {
        if (Array.isArray(initialSelectedIds) && initialSelectedIds.length > 0) {
            const next = {};
            initialSelectedIds.forEach(id => { next[String(id)] = 1; });
            setSelectedMap(next);
            setMode('catalog');
        }
    }, [initialSelectedIds]);

    // Custom Label State
    const [customText, setCustomText] = React.useState('616400009901');
    const [customName, setCustomName] = React.useState('FreshMart House Special');
    const [customPrice, setCustomPrice] = React.useState('250');
    const [customWholesalePrice, setCustomWholesalePrice] = React.useState('210');
    const [customWholesaleMinQty, setCustomWholesaleMinQty] = React.useState('6');
    const [customUom, setCustomUom] = React.useState('Pcs');
    const [customTaxClass, setCustomTaxClass] = React.useState('A');
    const [customBatch, setCustomBatch] = React.useState('LOT-2026-A1');
    const [customPromoTag, setCustomPromoTag] = React.useState('');
    const [customExpiry, setCustomExpiry] = React.useState(() => new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0]);
    const [customCopies, setCustomCopies] = React.useState(1);
    const [showAddToCatalog, setShowAddToCatalog] = React.useState(false);
    const [customCategory, setCustomCategory] = React.useState('pantry');
    const [customStock, setCustomStock] = React.useState(100);

    // Label Customization Options
    const [showBarcode1D, setShowBarcode1D] = React.useState(true);
    const [showQrCode, setShowQrCode] = React.useState(true);
    const [showStoreHeader, setShowStoreHeader] = React.useState(true);
    const [showTaxAndExpiry, setShowTaxAndExpiry] = React.useState(true);
    const [priceDisplay, setPriceDisplay] = React.useState('both'); // 'retail' | 'wholesale' | 'both'
    const [labelSize, setLabelSize] = React.useState('standard'); // 'compact' | 'standard'
    const [storePlacardTagline, setStorePlacardTagline] = React.useState('Scan for Store Contacts, Till Number & Opening Hours');

    const [feedback, setFeedback] = React.useState(null);
    const [showQrInspector, setShowQrInspector] = React.useState(false);
    const [printHistory, setPrintHistory] = React.useState(() => {
        try {
            const raw = localStorage.getItem('smartshop_barcode_print_history');
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    const getProductStock = (p) => (
        typeof getBranchStock === 'function' ? getBranchStock(p, activeBranchId) : Number(p.stock || 0)
    );

    const filteredCatalog = React.useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const filtered = (products || []).filter((p) => {
            const stockVal = getProductStock(p);
            const matchesCat = categoryFilter === 'all'
                ? true
                : categoryFilter === 'low'
                    ? stockVal < (Number(lowStockThreshold) || 20)
                    : categoryFilter === 'expiring'
                        ? (p.expiry && !Number.isNaN(new Date(p.expiry).getTime()) && Math.ceil((new Date(p.expiry).getTime() - Date.now()) / 86400000) <= 14)
                        : categoryFilter === 'missing-ean'
                            ? !p.barcode
                            : p.category === categoryFilter;
            const matchesSel = !showSelectedOnly || (selectedMap[String(p.id)] || 0) > 0;
            const matchesSearch = !q ||
                String(p.name || '').toLowerCase().includes(q) ||
                String(p.sku || '').toLowerCase().includes(q) ||
                String(p.barcode || '').toLowerCase().includes(q);
            return matchesCat && matchesSel && matchesSearch;
        });
        return filtered.slice().sort((a, b) => {
            if (sortBy === 'price-asc') return Number(a.price || 0) - Number(b.price || 0);
            if (sortBy === 'price-desc') return Number(b.price || 0) - Number(a.price || 0);
            if (sortBy === 'stock-asc') return getProductStock(a) - getProductStock(b);
            if (sortBy === 'sku') return String(a.sku || '').localeCompare(String(b.sku || ''));
            return String(a.name || '').localeCompare(String(b.name || ''));
        });
    }, [products, searchQuery, categoryFilter, activeBranchId, lowStockThreshold, sortBy, showSelectedOnly, selectedMap]);

    const missingBarcodeCount = React.useMemo(() => (products || []).filter(p => !p.barcode).length, [products]);
    const lowStockCount = React.useMemo(() => (products || []).filter(p => getProductStock(p) < (Number(lowStockThreshold) || 20)).length, [products, activeBranchId, lowStockThreshold]);

    const selectedEntries = React.useMemo(() => {
        return (products || [])
            .filter(p => (selectedMap[String(p.id)] || 0) > 0)
            .map(p => ({ product: p, copies: Math.max(1, Math.min(50, selectedMap[String(p.id)] || 1)) }));
    }, [products, selectedMap]);

    const totalLabelsCount = React.useMemo(() => {
        if (mode === 'custom') return Math.max(1, Math.min(50, Number(customCopies) || 1));
        if (mode === 'store-qr') return 1;
        return selectedEntries.reduce((sum, e) => sum + e.copies, 0);
    }, [mode, customCopies, selectedEntries]);

    const toggleProductSelection = (productId) => {
        const key = String(productId);
        setSelectedMap((prev) => {
            const next = { ...prev };
            if (next[key]) {
                delete next[key];
            } else {
                next[key] = 1;
            }
            return next;
        });
    };

    const setProductCopies = (productId, delta) => {
        const key = String(productId);
        setSelectedMap((prev) => {
            const current = prev[key] || 1;
            const updated = Math.max(1, Math.min(50, current + delta));
            return { ...prev, [key]: updated };
        });
    };

    const handleSelectLowStock = () => {
        const low = (products || []).filter(p => getProductStock(p) < (Number(lowStockThreshold) || 20));
        if (low.length === 0) {
            setFeedback({ type: 'info', text: 'All catalog items are currently above the low-stock threshold.' });
            return;
        }
        const next = {};
        low.slice(0, 20).forEach(p => { next[String(p.id)] = 1; });
        setSelectedMap(next);
        setMode('catalog');
    };

    const handleSelectFiltered = () => {
        if (filteredCatalog.length === 0) return;
        const next = { ...selectedMap };
        filteredCatalog.slice(0, 16).forEach(p => {
            if (!next[String(p.id)]) next[String(p.id)] = 1;
        });
        setSelectedMap(next);
    };

    const handleClearSelection = () => {
        setSelectedMap({});
    };

    // Build flat list of label specs to preview & print
    const activeLabels = React.useMemo(() => {
        if (mode === 'store-qr') {
            const qrPayload = typeof buildSupermarketQrPayload === 'function'
                ? buildSupermarketQrPayload({ product: null, branch: resolvedBranch, includeItem: false })
                : `${storeMeta.brand}\n${resolvedBranch.name}\nTill: ${storeMeta.tillNo}`;
            return [{
                key: 'store-placard',
                isStorePlacard: true,
                qrPayload,
                product: null
            }];
        }

        if (mode === 'custom') {
            const customProd = {
                id: 'CUSTOM',
                name: customName || 'Custom Item',
                price: parseFloat(customPrice) || 0,
                wholesalePrice: parseFloat(customWholesalePrice) || Math.round((parseFloat(customPrice) || 0) * 0.85),
                wholesaleMinQty: Math.max(2, parseInt(customWholesaleMinQty, 10) || 6),
                sku: customText || 'CUSTOM-001',
                barcode: customText || '616400009901',
                uom: customUom || 'Pcs',
                taxClass: customTaxClass || 'A',
                batch: customBatch || '',
                promoTag: customPromoTag || '',
                expiry: customExpiry || new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0]
            };
            const qrPayload = typeof buildSupermarketQrPayload === 'function'
                ? buildSupermarketQrPayload({ product: customProd, branch: resolvedBranch, includeItem: true })
                : `${storeMeta.brand}\nItem: ${customProd.name}\nBarcode: ${customProd.barcode}`;
            const count = Math.max(1, Math.min(50, parseInt(customCopies, 10) || 1));
            return Array.from({ length: count }, (_, idx) => ({
                key: `custom-${idx}`,
                isStorePlacard: false,
                qrPayload,
                product: customProd
            }));
        }

        const list = [];
        selectedEntries.forEach(({ product, copies }) => {
            const qrPayload = typeof buildSupermarketQrPayload === 'function'
                ? buildSupermarketQrPayload({ product, branch: resolvedBranch, includeItem: true })
                : `${storeMeta.brand}\nItem: ${product.name}\nBarcode: ${product.barcode || product.sku}`;
            for (let i = 0; i < copies; i++) {
                list.push({
                    key: `${product.id}-${i}`,
                    isStorePlacard: false,
                    qrPayload,
                    product
                });
            }
        });
        return list;
    }, [mode, resolvedBranch, storeMeta, customName, customPrice, customWholesalePrice, customWholesaleMinQty, customUom, customTaxClass, customBatch, customPromoTag, customExpiry, customText, customCopies, selectedEntries]);

    const sampleQrPayload = activeLabels[0]?.qrPayload || (typeof buildSupermarketQrPayload === 'function'
        ? buildSupermarketQrPayload({ product: selectedEntries[0]?.product || null, branch: resolvedBranch, includeItem: mode !== 'store-qr' })
        : '');

    const handlePrint = () => {
        if (activeLabels.length === 0) {
            setFeedback({ type: 'warn', text: 'Select at least one item before printing labels.' });
            return;
        }

        const safeEscape = typeof escapeHtmlText === 'function'
            ? escapeHtmlText
            : (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        const buildLabelHtml = (entry) => {
            if (entry.isStorePlacard) {
                const qrHtml = typeof buildQrSvgString === 'function' ? buildQrSvgString(entry.qrPayload, 184) : '';
                return `
                    <div class="store-placard">
                        <div class="sp-brand">${safeEscape(storeMeta.brand)}</div>
                        <div class="sp-branch">${safeEscape(resolvedBranch.name)} (${safeEscape(resolvedBranch.code || 'CBD-01')})</div>
                        <div class="sp-qr">${qrHtml}</div>
                        <div class="sp-caption">${safeEscape(storePlacardTagline || 'SCAN FOR STORE INFO & CONTACTS')}</div>
                        <div class="sp-meta">
                            <div><strong>Till:</strong> ${safeEscape(storeMeta.tillNo)} &nbsp;|&nbsp; <strong>PIN:</strong> ${safeEscape(storeMeta.kraPin)}</div>
                            <div><strong>Tel:</strong> ${safeEscape(resolvedBranch.phone || storeMeta.phone)}</div>
                            <div>${safeEscape(resolvedBranch.address || storeMeta.poBox)}</div>
                            <div>Open ${safeEscape(storeMeta.hours)}</div>
                            <div style="margin-top:6px;font-weight:800;color:#0f172a;">***System Developed by clinton weisei***</div>
                        </div>
                    </div>
                `;
            }

            const p = entry.product;
            const barcodeVal = String(p.barcode || p.sku || p.id || '');
            const retailPrice = Number(p.price || 0).toFixed(2);
            const wholesalePrice = Number(p.wholesalePrice || Math.round(Number(p.price || 0) * 0.85)).toFixed(2);
            const qrSvg = showQrCode && typeof buildQrSvgString === 'function'
                ? buildQrSvgString(entry.qrPayload, labelSize === 'compact' ? 88 : 96)
                : '';

            let priceHtml = `<div class="lbl-price">KES ${safeEscape(retailPrice)}</div>`;
            if (priceDisplay === 'wholesale') {
                priceHtml = `<div class="lbl-price">W/SALE KES ${safeEscape(wholesalePrice)} <span class="lbl-min">(${p.wholesaleMinQty || 6}+)</span></div>`;
            } else if (priceDisplay === 'both') {
                priceHtml = `
                    <div class="lbl-price">KES ${safeEscape(retailPrice)}</div>
                    <div class="lbl-ws">Wholesale (${p.wholesaleMinQty || 6}+): KES ${safeEscape(wholesalePrice)}</div>
                `;
            }

            return `
                <div class="shelf-label ${labelSize === 'compact' ? 'compact' : ''}">
                    ${showStoreHeader ? `
                        <div class="lbl-store">
                            <span>${safeEscape(storeMeta.shortName || 'FRESHMART')}</span>
                            <span>${safeEscape(resolvedBranch.code || 'CBD-01')}</span>
                        </div>
                    ` : ''}
                    <div class="lbl-body">
                        <div class="lbl-info">
                            <div class="lbl-name">${safeEscape(p.name)}</div>
                            <div class="lbl-sku">SKU: ${safeEscape(p.sku || '-')} · ${safeEscape(p.uom || 'Pcs')}</div>
                            ${priceHtml}
                            ${showTaxAndExpiry ? `
                                <div class="lbl-meta">Tax ${safeEscape(p.taxClass || 'A')}${p.expiry ? ` · Exp ${safeEscape(p.expiry)}` : ''}</div>
                            ` : ''}
                        </div>
                        ${showQrCode ? `<div class="lbl-qr">${qrSvg}</div>` : ''}
                    </div>
                    ${showBarcode1D ? `
                        <div class="lbl-1d">
                            <div class="font-barcode">*${safeEscape(barcodeVal)}*</div>
                            <div class="lbl-code">${safeEscape(barcodeVal)}</div>
                        </div>
                    ` : ''}
                </div>
            `;
        };

        const cardsHtml = activeLabels.map(buildLabelHtml).join('');
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow?.document;
        if (!doc) return;

        doc.open();
        doc.write(`
            <!DOCTYPE html>
            <html>
                <head>
                    <title>FreshMart Barcode &amp; QR Labels</title>
                    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700;800&family=JetBrains+Mono:wght@600;700&family=Libre+Barcode+39&display=swap" rel="stylesheet">
                    <style>
                        @page { size: A4; margin: 10mm; }
                        * { box-sizing: border-box; }
                        body {
                            margin: 0;
                            padding: 12px;
                            font-family: 'Inter', system-ui, sans-serif;
                            color: #0f172a;
                            background: #ffffff;
                        }
                        .sheet-grid {
                            display: flex;
                            flex-wrap: wrap;
                            gap: 10px;
                            align-items: flex-start;
                        }
                        .shelf-label {
                            width: 78mm;
                            border: 1.2px dashed #94a3b8;
                            border-radius: 6px;
                            padding: 7px 9px;
                            page-break-inside: avoid;
                            break-inside: avoid;
                            background: #fff;
                        }
                        .shelf-label.compact {
                            width: 64mm;
                            padding: 5px 7px;
                        }
                        .lbl-store {
                            display: flex;
                            justify-content: space-between;
                            font-size: 8.5px;
                            font-weight: 800;
                            letter-spacing: 0.06em;
                            text-transform: uppercase;
                            color: #065f46;
                            border-bottom: 1px solid #e2e8f0;
                            padding-bottom: 3px;
                            margin-bottom: 5px;
                        }
                        .lbl-body {
                            display: flex;
                            justify-content: space-between;
                            align-items: flex-start;
                            gap: 8px;
                        }
                        .lbl-info {
                            flex: 1;
                            min-width: 0;
                        }
                        .lbl-name {
                            font-size: 12px;
                            font-weight: 800;
                            line-height: 1.2;
                            color: #0f172a;
                            margin-bottom: 2px;
                        }
                        .lbl-sku {
                            font-family: 'JetBrains Mono', monospace;
                            font-size: 8.5px;
                            color: #475569;
                            margin-bottom: 4px;
                        }
                        .lbl-price {
                            font-family: 'JetBrains Mono', monospace;
                            font-size: 15px;
                            font-weight: 800;
                            color: #0f172a;
                            line-height: 1.1;
                        }
                        .lbl-min {
                            font-size: 9px;
                            font-weight: 600;
                            color: #475569;
                        }
                        .lbl-ws {
                            font-family: 'JetBrains Mono', monospace;
                            font-size: 9px;
                            font-weight: 700;
                            color: #3730a3;
                            margin-top: 2px;
                        }
                        .lbl-meta {
                            font-family: 'JetBrains Mono', monospace;
                            font-size: 8px;
                            color: #64748b;
                            margin-top: 3px;
                        }
                        .lbl-qr {
                            flex-shrink: 0;
                        }
                        .lbl-1d {
                            text-align: center;
                            border-top: 1px solid #f1f5f9;
                            margin-top: 5px;
                            padding-top: 3px;
                        }
                        .font-barcode {
                            font-family: 'Libre Barcode 39', cursive;
                            font-size: 40px;
                            line-height: 0.85;
                            color: #0f172a;
                            white-space: nowrap;
                            overflow: hidden;
                        }
                        .lbl-code {
                            font-family: 'JetBrains Mono', monospace;
                            font-size: 9px;
                            letter-spacing: 0.16em;
                            color: #334155;
                        }
                        .store-placard {
                            width: 95mm;
                            border: 2px solid #0f172a;
                            border-radius: 10px;
                            padding: 16px;
                            text-align: center;
                            margin: 8px auto;
                        }
                        .sp-brand {
                            font-size: 15px;
                            font-weight: 800;
                            color: #065f46;
                            text-transform: uppercase;
                        }
                        .sp-branch {
                            font-size: 11px;
                            font-weight: 700;
                            color: #334155;
                            margin: 2px 0 10px;
                        }
                        .sp-qr {
                            display: flex;
                            justify-content: center;
                            margin: 8px 0;
                        }
                        .sp-caption {
                            font-size: 10px;
                            font-weight: 800;
                            letter-spacing: 0.08em;
                            color: #0f172a;
                            margin: 6px 0;
                        }
                        .sp-meta {
                            font-family: 'JetBrains Mono', monospace;
                            font-size: 9px;
                            color: #475569;
                            line-height: 1.45;
                        }
                    </style>
                </head>
                <body>
                    <div class="sheet-grid">${cardsHtml}</div>
                </body>
            </html>
        `);
        doc.close();

        // Save batch record to print history
        try {
            const entry = {
                id: `LBL-${Date.now().toString().slice(-6)}`,
                timestamp: new Date().toISOString(),
                mode,
                labelSize,
                totalLabels: activeLabels.length,
                branch: resolvedBranch.name,
                map: mode === 'catalog' ? { ...selectedMap } : null,
                summary: mode === 'store-qr'
                    ? `Store Info QR Placard (${resolvedBranch.name})`
                    : mode === 'custom'
                        ? `Custom: ${customName}`
                        : selectedEntries.slice(0, 3).map(e => `${e.product.name} (${e.copies})`).join(', ') + (selectedEntries.length > 3 ? ` +${selectedEntries.length - 3} more` : '')
            };
            const nextHist = [entry, ...printHistory].slice(0, 12);
            setPrintHistory(nextHist);
            localStorage.setItem('smartshop_barcode_print_history', JSON.stringify(nextHist));
        } catch {}

        setFeedback({
            type: 'success',
            text: `Prepared ${activeLabels.length} custom label${activeLabels.length === 1 ? '' : 's'} with scannable Supermarket QR for printing.`
        });

        setTimeout(() => {
            try {
                iframe.contentWindow?.focus();
                iframe.contentWindow?.print();
            } finally {
                setTimeout(() => iframe.remove(), 1200);
            }
        }, 350);
    };

    const handleExportQueueCsv = () => {
        const rows = [
            ['SKU', 'Barcode', 'Product Name', 'Category', 'UOM', 'Retail (KES)', 'Wholesale (KES)', 'VAT Class', 'Expiry', 'Copies'],
            ...selectedEntries.map(({ product: p, copies }) => [
                p.sku || '',
                p.barcode || p.sku || p.id,
                p.name || '',
                p.category || '',
                p.uom || 'Pcs',
                Number(p.price || 0).toFixed(2),
                Number(p.wholesalePrice || Math.round(Number(p.price || 0) * 0.85)).toFixed(2),
                p.taxClass || 'A',
                p.expiry || '',
                copies
            ])
        ];
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `freshmart-label-queue-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setFeedback({ type: 'success', text: `Exported ${selectedEntries.length} selected SKU(s) to CSV.` });
    };

    const handleAddToCatalog = () => {
        if (!onAddProduct) return;
        const unitPrice = parseFloat(customPrice) || 100;
        const wholesaleVal = parseFloat(customWholesalePrice) || Math.round(unitPrice * 0.85);
        const initialQty = parseInt(customStock, 10) || 100;
        const base = {
            id: Date.now(),
            name: customName.trim() || 'Custom Label Product',
            price: unitPrice,
            wholesalePrice: wholesaleVal,
            category: customCategory,
            stock: initialQty,
            branchStock: {
                L1: activeBranchId === 'L1' ? initialQty : Math.floor(initialQty * 0.6),
                L2: activeBranchId === 'L2' ? initialQty : Math.floor(initialQty * 0.5),
                L3: activeBranchId === 'L3' ? initialQty : Math.floor(initialQty * 0.3)
            },
            expiry: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
            icon: 'package',
            barcode: customText.trim() || `6164${String(Date.now()).slice(-8)}`
        };
        const created = typeof enrichProductFields === 'function' ? enrichProductFields(base) : base;
        onAddProduct(created);
        setSelectedMap(prev => ({ ...prev, [String(created.id)]: 1 }));
        setFeedback({ type: 'success', text: `"${created.name}" added to catalog with barcode ${created.barcode}` });
        setShowAddToCatalog(false);
    };

    const content = (
        <div
            className={`${isModal ? 'bg-white w-full max-w-7xl max-h-[92vh] rounded-2xl shadow-2xl border border-slate-200 overflow-y-auto' : 'h-full overflow-y-auto bg-slate-100/90'} custom-scrollbar dash-enter`}
            data-name="barcode-generator"
            data-file="components/BarcodeGenerator.js"
        >
            {/* Header Bar */}
            <div className="bg-slate-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 sticky top-0 z-20">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 shadow-md">
                        <div className="icon-qr-code text-xl"></div>
                    </div>
                    <div>
                        <h2 className="text-lg font-extrabold tracking-tight flex flex-wrap items-center gap-2">
                            <span>Barcode &amp; Supermarket QR Label Studio</span>
                            <span className="text-[11px] font-checkout-mono font-semibold text-emerald-300 bg-white/10 px-2 py-0.5 rounded">
                                {resolvedBranch.name}
                            </span>
                        </h2>
                        <p className="text-xs text-slate-300">
                            Design shelf tags, wholesale carton barcodes, custom promo labels, and Store Info QR placards
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex bg-white/10 p-1 rounded-xl border border-white/10">
                        <button
                            type="button"
                            onClick={() => setMode('catalog')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                mode === 'catalog' ? 'bg-emerald-400 text-slate-950 font-bold' : 'text-slate-200 hover:text-white'
                            }`}
                        >
                            Catalog Items ({selectedEntries.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setMode('custom')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                mode === 'custom' ? 'bg-emerald-400 text-slate-950 font-bold' : 'text-slate-200 hover:text-white'
                            }`}
                        >
                            Custom Designer
                        </button>
                        <button
                            type="button"
                            onClick={() => setMode('store-qr')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                mode === 'store-qr' ? 'bg-emerald-400 text-slate-950 font-bold' : 'text-slate-200 hover:text-white'
                            }`}
                        >
                            Store Info QR
                        </button>
                    </div>

                    {isModal && onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close Barcode Label Studio"
                            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                        >
                            <div className="icon-x text-base"></div>
                        </button>
                    )}
                </div>
            </div>

            <div className="p-5 space-y-5 max-w-[1600px] mx-auto pb-12">
            {/* Live Studio 5-Card KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 text-xs">
                <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-1 dash-card-hover">
                    <div className="text-[11px] font-semibold text-slate-500">Catalog SKUs</div>
                    <div className="font-checkout-mono text-2xl font-extrabold text-indigo-700 mt-1">{products.length}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Active products</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-emerald-200 dash-card-rise dash-stagger-2 dash-card-hover">
                    <div className="text-[11px] font-semibold text-emerald-700">Selected Items</div>
                    <div className="font-checkout-mono text-2xl font-extrabold text-emerald-800 mt-1">{selectedEntries.length}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Unique SKUs in queue</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-amber-200 dash-card-rise dash-stagger-3 dash-card-hover">
                    <div className="text-[11px] font-semibold text-amber-700">Labels Queued</div>
                    <div className="font-checkout-mono text-2xl font-extrabold text-amber-700 mt-1">{totalLabelsCount}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Ready to print ({labelSize === 'compact' ? '58mm' : '72mm'})</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-rose-200 dash-card-rise dash-stagger-4 dash-card-hover">
                    <div className="text-[11px] font-semibold text-rose-700">Low Stock SKUs</div>
                    <div className="font-checkout-mono text-2xl font-extrabold text-rose-700 mt-1">{lowStockCount}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Below {lowStockThreshold} units</div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-slate-200 dash-card-rise dash-stagger-5 dash-card-hover">
                    <div className="text-[11px] font-semibold text-slate-500">Missing EANs</div>
                    <div className="font-checkout-mono text-2xl font-extrabold text-slate-900 mt-1">{missingBarcodeCount}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Using SKU fallback</div>
                </div>
            </div>

            {feedback && (
                <div className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border dash-modal-in ${
                    feedback.type === 'warn'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}>
                    <div className="flex items-center gap-2">
                        <div className={`icon-${feedback.type === 'warn' ? 'triangle-alert' : 'circle-check'} text-sm`}></div>
                        <span>{feedback.text}</span>
                    </div>
                    <button type="button" onClick={() => setFeedback(null)} className="px-2 py-0.5 hover:bg-black/5 rounded cursor-pointer">
                        Dismiss
                    </button>
                </div>
            )}

            {/* Main Workspace (Generous Height + Scrollable Panes) */}
            <div className="flex flex-col lg:flex-row rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                {/* Left Pane: Selection / Configuration */}
                <div className="w-full lg:w-[46%] xl:w-[44%] flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 bg-white min-h-[540px] max-h-[680px]">
                    {mode === 'catalog' && (
                        <>
                            <div className="p-3.5 border-b border-slate-200 space-y-2.5 bg-slate-50/70 shrink-0">
                                <div className="flex flex-wrap gap-2">
                                    <div className="relative flex-1 min-w-[180px]">
                                        <span className="icon-search text-xs text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></span>
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={e => setSearchQuery(e.target.value)}
                                            placeholder="Filter items by name, SKU, barcode..."
                                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                                        />
                                    </div>
                                    <select
                                        value={categoryFilter}
                                        onChange={e => setCategoryFilter(e.target.value)}
                                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 capitalize"
                                    >
                                        <option value="all">All Categories</option>
                                        <option value="low">Low Stock (&lt; {lowStockThreshold})</option>
                                        <option value="expiring">Expiring (≤14 days)</option>
                                        <option value="missing-ean">Missing Barcode/EAN</option>
                                        {(typeof CATEGORIES !== 'undefined' ? CATEGORIES : []).filter(c => c.id !== 'all').map(c => (
                                            <option key={c.id} value={c.id}>{c.name}</option>
                                        ))}
                                    </select>
                                    <select
                                        value={sortBy}
                                        onChange={e => setSortBy(e.target.value)}
                                        className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
                                    >
                                        <option value="name">Sort: Name</option>
                                        <option value="sku">Sort: SKU</option>
                                        <option value="price-asc">Price: Low→High</option>
                                        <option value="price-desc">Price: High→Low</option>
                                        <option value="stock-asc">Stock: Low→High</option>
                                    </select>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setShowSelectedOnly(v => !v)}
                                            className={`px-2.5 py-1 rounded-md font-semibold whitespace-nowrap cursor-pointer ${showSelectedOnly ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-300 text-slate-700'}`}
                                        >
                                            Selected Only
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSelectFiltered}
                                            className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-semibold whitespace-nowrap"
                                        >
                                            Select Filtered
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSelectLowStock}
                                            className="px-2.5 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold whitespace-nowrap"
                                        >
                                            Select Low Stock
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleClearSelection}
                                            className="px-2.5 py-1 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold whitespace-nowrap"
                                        >
                                            Clear ({selectedEntries.length})
                                        </button>
                                    </div>
                                    <span className="font-checkout-mono text-slate-500">
                                        {filteredCatalog.length} items · {totalLabelsCount} labels queued
                                    </span>
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                                {filteredCatalog.length === 0 ? (
                                    <div className="py-12 text-center text-xs text-slate-400">
                                        No catalog items match your search filter.
                                    </div>
                                ) : (
                                    filteredCatalog.map((p) => {
                                        const qty = selectedMap[String(p.id)] || 0;
                                        const isSelected = qty > 0;
                                        const stockVal = getProductStock(p);
                                        return (
                                            <div
                                                key={p.id}
                                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                                                    isSelected
                                                        ? 'bg-emerald-50/70 border-emerald-400'
                                                        : 'bg-white border-slate-200 hover:border-slate-300'
                                                }`}
                                            >
                                                <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => toggleProductSelection(p.id)}
                                                        className="w-4 h-4 accent-emerald-600 rounded shrink-0"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="font-bold text-xs text-slate-900 truncate">{p.name}</div>
                                                        <div className="text-[11px] text-slate-500 font-checkout-mono truncate">
                                                            {p.sku} · {p.barcode || p.id} · Stock: {stockVal}
                                                        </div>
                                                    </div>
                                                </label>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="font-checkout-mono text-xs font-bold text-slate-900">
                                                        KES {Number(p.price || 0).toFixed(0)}
                                                    </span>
                                                    {isSelected && (
                                                        <div className="flex items-center bg-white border border-emerald-300 rounded-lg overflow-hidden">
                                                            <button
                                                                type="button"
                                                                onClick={() => setProductCopies(p.id, -1)}
                                                                className="px-2 py-0.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                                                                title="Decrease label copies"
                                                            >
                                                                -
                                                            </button>
                                                            <span className="px-2 text-xs font-checkout-mono font-bold text-emerald-800">{qty}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setProductCopies(p.id, 1)}
                                                                className="px-2 py-0.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                                                                title="Increase label copies"
                                                            >
                                                                +
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </>
                    )}

                    {mode === 'custom' && (
                        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="font-bold text-sm text-slate-900">Custom Label Designer</h3>
                                <div className="flex flex-wrap gap-1.5">
                                    {[
                                        { label: 'Shelf Promo', tag: 'SPECIAL OFFER', price: '199', ws: '170', uom: 'Pcs' },
                                        { label: 'Clearance', tag: 'CLEARANCE', price: '99', ws: '80', uom: 'Pcs' },
                                        { label: 'Wholesale Box', tag: 'BULK PACK', price: '1450', ws: '1280', uom: 'Box' },
                                        { label: 'Fresh Scale', tag: 'WEIGHED', price: '240', ws: '210', uom: 'Kg' }
                                    ].map(pr => (
                                        <button
                                            key={pr.label}
                                            type="button"
                                            onClick={() => { setCustomPromoTag(pr.tag); setCustomPrice(pr.price); setCustomWholesalePrice(pr.ws); setCustomUom(pr.uom); }}
                                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-900 text-[10px] font-bold cursor-pointer"
                                        >
                                            {pr.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div className="sm:col-span-2">
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Product Name</label>
                                    <input
                                        type="text"
                                        value={customName}
                                        onChange={e => setCustomName(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Promo / Label Tag</label>
                                    <input type="text" value={customPromoTag} onChange={e => setCustomPromoTag(e.target.value)} placeholder="e.g. SPECIAL OFFER" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Batch / Lot #</label>
                                    <input type="text" value={customBatch} onChange={e => setCustomBatch(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Retail Price (KES)</label>
                                    <input
                                        type="number"
                                        value={customPrice}
                                        onChange={e => setCustomPrice(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-checkout-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Wholesale Price (KES)</label>
                                    <input
                                        type="number"
                                        value={customWholesalePrice}
                                        onChange={e => setCustomWholesalePrice(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-checkout-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Wholesale Min Qty</label>
                                    <input type="number" min="2" value={customWholesaleMinQty} onChange={e => setCustomWholesaleMinQty(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Unit of Measure</label>
                                    <select value={customUom} onChange={e => setCustomUom(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white">
                                        {['Pcs', 'Kg', 'Ltr', 'Box', 'Bale', 'Tray', 'Pack'].map(u => <option key={u} value={u}>{u}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">VAT Tax Class</label>
                                    <select value={customTaxClass} onChange={e => setCustomTaxClass(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white">
                                        <option value="A">Code A (16% VAT)</option>
                                        <option value="Z">Code Z (0% Zero-Rated)</option>
                                        <option value="E">Code E (Exempt)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Expiry Date</label>
                                    <input type="date" value={customExpiry} onChange={e => setCustomExpiry(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-checkout-mono" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Barcode / SKU</label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={customText}
                                            onChange={e => setCustomText(e.target.value)}
                                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-checkout-mono"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setCustomText(`6164${Math.floor(10000000 + Math.random() * 89999999)}`)}
                                            className="px-3 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer"
                                            title="Generate Random EAN Barcode"
                                        >
                                            <div className="icon-shuffle text-sm"></div>
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 mb-1">Label Copies</label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="50"
                                        value={customCopies}
                                        onChange={e => setCustomCopies(Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)))}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-checkout-mono"
                                    />
                                </div>
                            </div>

                            {onAddProduct && (
                                <div className="pt-4 border-t border-slate-200">
                                    <button
                                        type="button"
                                        onClick={() => setShowAddToCatalog(!showAddToCatalog)}
                                        className="text-xs font-bold text-emerald-700 flex items-center gap-1.5"
                                    >
                                        <span className={`icon-${showAddToCatalog ? 'chevron-down' : 'chevron-right'}`}></span>
                                        <span>Save custom product into inventory catalog?</span>
                                    </button>
                                    {showAddToCatalog && (
                                        <div className="mt-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                                                    <select
                                                        value={customCategory}
                                                        onChange={e => setCustomCategory(e.target.value)}
                                                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white capitalize"
                                                    >
                                                        {(typeof CATEGORIES !== 'undefined' ? CATEGORIES : []).filter(c => c.id !== 'all').map(c => (
                                                            <option key={c.id} value={c.id}>{c.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Stock</label>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={customStock}
                                                        onChange={e => setCustomStock(e.target.value)}
                                                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-checkout-mono bg-white"
                                                    />
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleAddToCatalog}
                                                className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors"
                                            >
                                                Add to Catalog &amp; Queue Label
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {mode === 'store-qr' && (
                        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
                            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                                <div className="flex items-center gap-2 font-bold text-sm text-emerald-900">
                                    <span className="icon-store text-base"></span>
                                    <span>Supermarket Customer Info QR Code</span>
                                </div>
                                <p className="text-xs text-emerald-800 leading-relaxed">
                                    Print this QR placard for checkout counters, wholesale desks, or aisle signage. Any smartphone camera or QR scanner displays full FreshMart branch contacts, Lipa na M-Pesa Till <strong>{storeMeta.tillNo}</strong>, KRA PIN, and store hours.
                                </p>
                            </div>

                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs font-checkout-mono text-slate-700">
                                <div><strong className="text-slate-900">Store:</strong> {storeMeta.brand}</div>
                                <div><strong className="text-slate-900">Branch:</strong> {resolvedBranch.name} ({resolvedBranch.code || 'CBD-01'})</div>
                                <div><strong className="text-slate-900">Location:</strong> {resolvedBranch.address || storeMeta.poBox}</div>
                                <div><strong className="text-slate-900">Tel:</strong> {resolvedBranch.phone || storeMeta.phone}</div>
                                <div><strong className="text-slate-900">Email:</strong> {storeMeta.email}</div>
                                <div><strong className="text-slate-900">M-Pesa Till:</strong> {storeMeta.tillNo}</div>
                                <div><strong className="text-slate-900">KRA PIN / VAT:</strong> {storeMeta.kraPin} / {storeMeta.vatNo}</div>
                                <div><strong className="text-slate-900">Hours:</strong> {storeMeta.hours}</div>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">Placard Call-to-Action Text</label>
                                <input type="text" value={storePlacardTagline} onChange={e => setStorePlacardTagline(e.target.value)} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs" />
                            </div>
                        </div>
                    )}

                    {/* Label Format Controls Footer */}
                    {mode !== 'store-qr' && (
                        <div className="p-3.5 bg-slate-50 border-t border-slate-200 space-y-2.5 shrink-0">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-700 font-medium">
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                    <input type="checkbox" checked={showQrCode} onChange={e => setShowQrCode(e.target.checked)} className="accent-emerald-600" />
                                    <span>Supermarket QR</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                    <input type="checkbox" checked={showBarcode1D} onChange={e => setShowBarcode1D(e.target.checked)} className="accent-emerald-600" />
                                    <span>1D Barcode</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                    <input type="checkbox" checked={showStoreHeader} onChange={e => setShowStoreHeader(e.target.checked)} className="accent-emerald-600" />
                                    <span>Store Header</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                    <input type="checkbox" checked={showTaxAndExpiry} onChange={e => setShowTaxAndExpiry(e.target.checked)} className="accent-emerald-600" />
                                    <span>VAT &amp; Expiry</span>
                                </label>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <select
                                    value={priceDisplay}
                                    onChange={e => setPriceDisplay(e.target.value)}
                                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-700"
                                >
                                    <option value="retail">Retail Price Only</option>
                                    <option value="wholesale">Wholesale Tier Only</option>
                                    <option value="both">Retail + Wholesale</option>
                                </select>
                                <select
                                    value={labelSize}
                                    onChange={e => setLabelSize(e.target.value)}
                                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-700"
                                >
                                    <option value="standard">Standard Shelf (72mm)</option>
                                    <option value="compact">Compact Tag (58mm)</option>
                                </select>
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Pane: Live Multi-Label Preview + QR Scan Inspector */}
                <div className="flex-1 flex flex-col min-h-[540px] max-h-[680px] overflow-hidden bg-slate-100/90">
                    <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2">
                            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                                Print Sheet Preview ({activeLabels.length} {activeLabels.length === 1 ? 'label' : 'labels'})
                            </h3>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowQrInspector(v => !v)}
                                disabled={!sampleQrPayload}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-45"
                            >
                                <div className="icon-scan-qr-code text-xs text-emerald-700"></div>
                                <span>{showQrInspector ? 'Hide QR Data' : 'Inspect Scanned QR'}</span>
                            </button>
                            {sampleQrPayload && (
                                <button
                                    type="button"
                                    onClick={() => typeof downloadQrAsPng === 'function' && downloadQrAsPng(sampleQrPayload, `freshmart-${mode}-qr.png`)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                                    title="Download high-resolution PNG of current QR code"
                                >
                                    <div className="icon-download text-xs text-slate-700"></div>
                                    <span>Save QR PNG</span>
                                </button>
                            )}
                            {onTestQrScan && sampleQrPayload && (
                                <button
                                    type="button"
                                    onClick={() => onTestQrScan(sampleQrPayload)}
                                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                                >
                                    <div className="icon-scan-line text-xs text-emerald-400"></div>
                                    <span>Test in Scanner</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handlePrint}
                                disabled={activeLabels.length === 0}
                                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-45"
                            >
                                <div className="icon-printer text-sm"></div>
                                <span>Print Labels ({activeLabels.length})</span>
                            </button>
                        </div>
                    </div>

                    {showQrInspector && sampleQrPayload && (
                        <div className="mx-5 mt-4 p-3.5 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 text-xs shrink-0">
                            <div className="flex items-center justify-between mb-2">
                                <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                                    <span className="icon-qr-code text-sm"></span>
                                    Decoded Supermarket Information When QR Is Scanned
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (navigator.clipboard && navigator.clipboard.writeText) {
                                                navigator.clipboard.writeText(sampleQrPayload).catch(() => {});
                                            } else {
                                                const ta = document.createElement('textarea');
                                                ta.value = sampleQrPayload;
                                                document.body.appendChild(ta);
                                                ta.select();
                                                try { document.execCommand('copy'); } catch {}
                                                ta.remove();
                                            }
                                            setFeedback({ type: 'success', text: 'QR payload copied to clipboard.' });
                                        }}
                                        className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-[11px] font-bold cursor-pointer"
                                    >
                                        Copy Payload
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowQrInspector(false)}
                                        className="text-slate-400 hover:text-white text-[11px] cursor-pointer"
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                            <pre className="font-checkout-mono text-[11px] leading-relaxed whitespace-pre-wrap text-slate-200 bg-slate-950/70 p-2.5 rounded-lg border border-slate-800 max-h-40 overflow-y-auto">
                                {sampleQrPayload}
                            </pre>
                        </div>
                    )}

                    <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                        {activeLabels.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center py-12">
                                <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mb-3 text-slate-300">
                                    <div className="icon-tags text-3xl"></div>
                                </div>
                                <p className="text-sm font-bold text-slate-700">No Labels Selected</p>
                                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                                    Tick products on the left to build a custom barcode &amp; supermarket QR print sheet.
                                </p>
                            </div>
                        ) : (
                            <div className="flex flex-wrap gap-4 justify-center lg:justify-start">
                                {activeLabels.slice(0, 24).map((entry) => {
                                    if (entry.isStorePlacard) {
                                        return (
                                            <div key={entry.key} className="bg-white border-2 border-slate-900 rounded-2xl p-6 w-full max-w-sm text-center shadow-sm">
                                                <div className="text-sm font-extrabold uppercase tracking-wide text-emerald-700">
                                                    {storeMeta.brand}
                                                </div>
                                                <div className="text-xs font-bold text-slate-700 mt-0.5 mb-4">
                                                    {resolvedBranch.name} ({resolvedBranch.code || 'CBD-01'})
                                                </div>
                                                <div className="flex justify-center my-3">
                                                    {typeof QrMatrixSvg === 'function' ? (
                                                        <QrMatrixSvg value={entry.qrPayload} size={184} />
                                                    ) : null}
                                                </div>
                                                <div className="text-[11px] font-extrabold tracking-wide uppercase text-slate-900 mt-3">
                                                    {storePlacardTagline || 'Scan QR For Store Details & Till'}
                                                </div>
                                                <div className="mt-2 pt-2 border-t border-slate-200 text-[11px] font-checkout-mono text-slate-600 space-y-0.5">
                                                    <div>Till: <strong>{storeMeta.tillNo}</strong> · PIN: <strong>{storeMeta.kraPin}</strong></div>
                                                    <div>Tel: {resolvedBranch.phone || storeMeta.phone}</div>
                                                    <div>{resolvedBranch.address || storeMeta.poBox}</div>
                                                    <div>{storeMeta.hours}</div>
                                                    <div className="pt-1 font-bold text-slate-800">***System Developed by clinton weisei***</div>
                                                </div>
                                            </div>
                                        );
                                    }

                                    const p = entry.product;
                                    const barcodeVal = String(p.barcode || p.sku || p.id || '');
                                    const retailPrice = Number(p.price || 0).toFixed(2);
                                    const wholesalePrice = Number(p.wholesalePrice || Math.round(Number(p.price || 0) * 0.85)).toFixed(2);

                                    return (
                                        <div
                                            key={entry.key}
                                            className={`bg-white border border-dashed border-slate-300 rounded-xl p-3.5 shadow-sm ${
                                                labelSize === 'compact' ? 'w-64' : 'w-80'
                                            }`}
                                        >
                                            {showStoreHeader && (
                                                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 border-b border-slate-100 pb-1 mb-2">
                                                    <span>{storeMeta.shortName || 'FreshMart'}</span>
                                                    <span className="font-checkout-mono">{resolvedBranch.code || 'CBD-01'}</span>
                                                </div>
                                            )}

                                            <div className="flex items-start justify-between gap-2.5">
                                                <div className="min-w-0 flex-1">
                                                    {p.promoTag && (
                                                        <div className="text-[10px] font-extrabold text-amber-800 uppercase tracking-wider mt-0.5">{p.promoTag}</div>
                                                    )}
                                                    <h4 className="font-extrabold text-xs text-slate-900 leading-snug">
                                                        {p.name}
                                                    </h4>
                                                    <p className="text-[10px] font-checkout-mono text-slate-500 mt-0.5">
                                                        {p.sku || '-'} · {p.uom || 'Pcs'}{p.batch ? ` · ${p.batch}` : ''}
                                                    </p>

                                                    {priceDisplay === 'wholesale' ? (
                                                        <p className="font-checkout-mono text-sm font-extrabold text-indigo-800 mt-1">
                                                            W/S KES {wholesalePrice}
                                                            <span className="text-[10px] font-normal text-slate-500 ml-1">({p.wholesaleMinQty || 6}+)</span>
                                                        </p>
                                                    ) : (
                                                        <>
                                                            <p className="font-checkout-mono text-base font-extrabold text-slate-900 mt-1">
                                                                KES {retailPrice}
                                                            </p>
                                                            {priceDisplay === 'both' && (
                                                                <p className="font-checkout-mono text-[10px] font-bold text-indigo-700">
                                                                    W/sale ({p.wholesaleMinQty || 6}+): KES {wholesalePrice}
                                                                </p>
                                                            )}
                                                        </>
                                                    )}

                                                    {showTaxAndExpiry && (
                                                        <p className="text-[10px] font-checkout-mono text-slate-400 mt-1">
                                                            VAT {p.taxClass || 'A'}{p.expiry ? ` · Exp ${p.expiry}` : ''}
                                                        </p>
                                                    )}
                                                </div>

                                                {showQrCode && typeof QrMatrixSvg === 'function' && (
                                                    <QrMatrixSvg
                                                        value={entry.qrPayload}
                                                        size={labelSize === 'compact' ? 88 : 96}
                                                    />
                                                )}
                                            </div>

                                            {showBarcode1D && (
                                                <div className="mt-2 pt-1.5 border-t border-slate-100 text-center">
                                                    <div className="font-barcode text-4xl text-slate-900 leading-none overflow-hidden">
                                                        *{barcodeVal}*
                                                    </div>
                                                    <p className="text-[10px] font-checkout-mono text-slate-500 tracking-[0.16em] mt-0.5">
                                                        {barcodeVal}
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                        {activeLabels.length > 24 && (
                            <p className="mt-4 text-xs text-slate-500 font-checkout-mono text-center">
                                Showing first 24 labels in preview · All {activeLabels.length} labels will be sent to printer.
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Queued Label Batch Summary Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="font-extrabold text-sm text-slate-900">Queued Print Sheet Summary ({selectedEntries.length} SKUs · {totalLabelsCount} Labels)</h3>
                        <p className="text-[11px] text-slate-500">Review copy counts, barcodes, VAT classes, and pricing before printing</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={handleExportQueueCsv} disabled={selectedEntries.length === 0} className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-45 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <div className="icon-download text-xs text-emerald-700"></div>
                            <span>Export Queue CSV</span>
                        </button>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-2.5">SKU / Barcode</th>
                                <th className="px-4 py-2.5">Product</th>
                                <th className="px-4 py-2.5 text-right">Retail</th>
                                <th className="px-4 py-2.5 text-right">Wholesale</th>
                                <th className="px-4 py-2.5 text-center">VAT</th>
                                <th className="px-4 py-2.5">Expiry</th>
                                <th className="px-4 py-2.5 text-center">Copies</th>
                                <th className="px-4 py-2.5 text-right">Remove</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {selectedEntries.length === 0 ? (
                                <tr><td colSpan="8" className="px-4 py-8 text-center text-slate-400">No catalog items queued. Select items above or switch to Custom Designer.</td></tr>
                            ) : selectedEntries.map(({ product: p, copies }) => (
                                <tr key={p.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-2.5 font-checkout-mono text-slate-700">
                                        <div className="font-bold text-slate-900">{p.sku || '-'}</div>
                                        <div className="text-[10px] text-slate-500">{p.barcode || p.sku || p.id}</div>
                                    </td>
                                    <td className="px-4 py-2.5 font-semibold text-slate-900">{p.name}</td>
                                    <td className="px-4 py-2.5 text-right font-checkout-mono font-bold">KES {Number(p.price || 0).toFixed(0)}</td>
                                    <td className="px-4 py-2.5 text-right font-checkout-mono text-indigo-700">KES {Number(p.wholesalePrice || Math.round(Number(p.price || 0) * 0.85)).toFixed(0)}</td>
                                    <td className="px-4 py-2.5 text-center font-checkout-mono font-bold">{p.taxClass || 'A'}</td>
                                    <td className="px-4 py-2.5 font-checkout-mono text-slate-500">{p.expiry || '—'}</td>
                                    <td className="px-4 py-2.5 text-center">
                                        <div className="inline-flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden">
                                            <button type="button" onClick={() => setProductCopies(p.id, -1)} className="px-2 py-0.5 font-bold hover:bg-slate-100 cursor-pointer">-</button>
                                            <span className="px-2 font-checkout-mono font-bold">{copies}</span>
                                            <button type="button" onClick={() => setProductCopies(p.id, 1)} className="px-2 py-0.5 font-bold hover:bg-slate-100 cursor-pointer">+</button>
                                        </div>
                                    </td>
                                    <td className="px-4 py-2.5 text-right">
                                        <button type="button" onClick={() => toggleProductSelection(p.id)} className="text-rose-600 font-bold hover:underline cursor-pointer">Remove</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Bottom Grid: Recent Print Batches + Printer Specifications */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                    <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="font-extrabold text-sm text-slate-900">Recent Print Batch History</h3>
                        {printHistory.length > 0 && (
                            <button type="button" onClick={() => { setPrintHistory([]); try { localStorage.removeItem('smartshop_barcode_print_history'); } catch {} }} className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer">Clear History</button>
                        )}
                    </div>
                    <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto custom-scrollbar">
                        {printHistory.length === 0 ? (
                            <div className="p-8 text-center text-xs text-slate-400">Printed label batches will appear here for quick 1-click reprinting.</div>
                        ) : printHistory.map(b => (
                            <div key={b.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50">
                                <div className="min-w-0">
                                    <div className="font-bold text-slate-900 truncate">{b.id} · {b.summary}</div>
                                    <div className="text-[10px] font-checkout-mono text-slate-500">{b.totalLabels} labels · {b.labelSize === 'compact' ? '58mm' : '72mm'} · {b.branch} · {new Date(b.timestamp).toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' })}</div>
                                </div>
                                {b.map && (
                                    <button type="button" onClick={() => { setSelectedMap(b.map); setMode('catalog'); setFeedback({ type: 'success', text: `Reloaded batch ${b.id} into queue.` }); }} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg font-bold whitespace-nowrap cursor-pointer">
                                        Reload
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
                <div className="lg:col-span-5 bg-slate-950 text-slate-100 rounded-2xl p-5 space-y-3 text-xs shadow-sm">
                    <h3 className="font-extrabold text-sm text-emerald-400">Label Format &amp; Printer Guide</h3>
                    <div className="space-y-2 text-slate-300 leading-relaxed">
                        <div><strong className="text-white">Standard Shelf (72mm):</strong> Ideal for supermarket gondola strips with retail, wholesale tier, Code-39 barcode, and Supermarket QR.</div>
                        <div><strong className="text-white">Compact Tag (58mm):</strong> Best for small packaged goods, cosmetics, bakery bags, and hanging price tags.</div>
                        <div><strong className="text-white">Store Info QR Placard:</strong> Prints Lipa na M-Pesa Till <strong>{storeMeta.tillNo}</strong>, KRA PIN <strong>{storeMeta.kraPin}</strong>, and branch support line <strong>{resolvedBranch.phone || storeMeta.phone}</strong>.</div>
                    </div>
                    <div className="pt-3 border-t border-slate-800 font-checkout-mono text-[10px] font-bold text-slate-400 flex flex-wrap justify-between gap-2">
                        <span>Tel: +254792505624</span>
                        <span className="text-white">***System Developed by clinton weisei***</span>
                    </div>
                </div>
            </div>
            </div>
        </div>
    );

    if (isModal) {
        return (
            <div
                className="fixed inset-0 bg-slate-950/75 z-[75] flex items-center justify-center p-3 sm:p-5 backdrop-blur-xs"
                onClick={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}
            >
                {content}
            </div>
        );
    }

    return content;
}