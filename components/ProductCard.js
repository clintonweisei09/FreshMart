function ProductCard({
    product,
    onAdd,
    onInspect,
    formatPrice,
    lowStockThreshold = 20,
    activeBranchId = 'L1',
    pricingMode = 'retail'
}) {
    const maxStock = Math.max(100, Number(lowStockThreshold) * 2 || 100);
    const stock = typeof getBranchStock === 'function'
        ? getBranchStock(product, activeBranchId)
        : (Number(product.stock) || 0);
    const stockPercent = Math.min((stock / maxStock) * 100, 100);

    const lowStockLimit = Number(lowStockThreshold) || product.lowStockThreshold || 20;
    const isOutOfStock = stock <= 0;
    const isLowStock = stock > 0 && stock < lowStockLimit;

    const rawImg = typeof product?.image === 'string' && !product.image.includes('unsplash.com') && !product.image.startsWith('data:image/svg+xml')
        ? product.image
        : '';
    const [imgBroken, setImgBroken] = React.useState(false);
    React.useEffect(() => { setImgBroken(false); }, [rawImg]);

    const parsedExp = product?.expiry ? new Date(product.expiry) : null;
    const expTime = parsedExp && !isNaN(parsedExp.getTime()) ? parsedExp.getTime() : NaN;
    const daysToExpiry = !isNaN(expTime) ? Math.ceil((expTime - Date.now()) / (1000 * 60 * 60 * 24)) : 9999;
    const isExpiring = daysToExpiry <= 7;

    const isWholesaleMode = pricingMode === 'wholesale';
    const retailPrice = Number(product.price || 0);
    const wholesalePrice = Number(product.wholesalePrice || Math.round(retailPrice * 0.85));
    const displayPrice = isWholesaleMode ? wholesalePrice : retailPrice;
    const fmt = (val) => (formatPrice ? formatPrice(val) : `KES ${Number(val || 0).toFixed(2)}`);

    const getAccent = () => {
        switch (product.category) {
            case 'fruits': return { iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200/80', fill: 'bg-emerald-500', ring: 'hover:border-emerald-400' };
            case 'dairy': return { iconBg: 'bg-sky-50 text-sky-600 border-sky-200/80', fill: 'bg-sky-500', ring: 'hover:border-sky-400' };
            case 'bakery': return { iconBg: 'bg-amber-50 text-amber-600 border-amber-200/80', fill: 'bg-amber-500', ring: 'hover:border-amber-400' };
            case 'meat': return { iconBg: 'bg-rose-50 text-rose-600 border-rose-200/80', fill: 'bg-rose-500', ring: 'hover:border-rose-400' };
            case 'beverages': return { iconBg: 'bg-indigo-50 text-indigo-600 border-indigo-200/80', fill: 'bg-indigo-500', ring: 'hover:border-indigo-400' };
            case 'snacks': return { iconBg: 'bg-orange-50 text-orange-600 border-orange-200/80', fill: 'bg-orange-500', ring: 'hover:border-orange-400' };
            case 'pantry': return { iconBg: 'bg-teal-50 text-teal-600 border-teal-200/80', fill: 'bg-teal-500', ring: 'hover:border-teal-400' };
            case 'household': return { iconBg: 'bg-cyan-50 text-cyan-600 border-cyan-200/80', fill: 'bg-cyan-500', ring: 'hover:border-cyan-400' };
            case 'personal': return { iconBg: 'bg-violet-50 text-violet-600 border-violet-200/80', fill: 'bg-violet-500', ring: 'hover:border-violet-400' };
            default: return { iconBg: 'bg-slate-100 text-slate-600 border-slate-200', fill: 'bg-slate-500', ring: 'hover:border-slate-400' };
        }
    };

    const accent = getAccent();

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={() => onAdd(product)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onAdd(product);
                }
            }}
            aria-label={`Add ${product.name} to cart (${fmt(displayPrice)})`}
            className={`text-left w-full group relative flex flex-col justify-between min-h-[112px] p-2.5 rounded-xl bg-white border transition-all duration-150 shadow-xs hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer select-none overflow-hidden ${
                isOutOfStock
                    ? 'border-rose-200 bg-rose-50/30 opacity-85'
                    : isLowStock
                    ? 'border-amber-300/90 hover:border-amber-400'
                    : isWholesaleMode
                    ? 'border-indigo-200/90 hover:border-indigo-400'
                    : `border-slate-200/90 ${accent.ring}`
            }`}
            data-name="product-card"
            data-file="components/ProductCard.js"
        >
            {/* Top: Compact Icon Badge & Expiry / QR Trigger */}
            <div className="flex items-start justify-between gap-1.5 mb-1.5">
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 overflow-hidden ${accent.iconBg}`}>
                    {rawImg && !imgBroken ? (
                        <img
                            src={rawImg}
                            alt={product.name}
                            onError={() => setImgBroken(true)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                    ) : (
                        <div className={`icon-${product.icon || 'package'} text-base`}></div>
                    )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                    {isExpiring && (
                        <span className="text-[8.5px] font-bold uppercase px-1 py-0.5 rounded bg-rose-100 text-rose-700 leading-none">
                            Exp
                        </span>
                    )}
                    {onInspect && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onInspect(product);
                            }}
                            title="View Product Details & QR Code"
                            className="w-6 h-6 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 flex items-center justify-center transition-colors opacity-75 group-hover:opacity-100"
                        >
                            <span className="icon-qr-code text-xs"></span>
                        </button>
                    )}
                </div>
            </div>

            {/* Middle: Crisp Clamped Name & Single-Line SKU Meta */}
            <div className="flex-1 min-w-0 mb-1.5">
                <h3 className="font-bold text-[12px] leading-tight text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-2" title={product.name}>
                    {product.name}
                </h3>
                <div className="mt-0.5 flex items-center gap-1 text-[9.5px] text-slate-500 font-checkout-mono min-w-0">
                    <span className="truncate">{product.sku}</span>
                    {product.isWeighed && (
                        <span className="text-amber-700 font-bold shrink-0">· Kg</span>
                    )}
                </div>
            </div>

            {/* Bottom: Non-Wrapping Price + Stock Gauge */}
            <div className="space-y-1 pt-1 border-t border-slate-100">
                <div className="flex items-baseline justify-between gap-1 min-w-0">
                    <span className={`font-extrabold font-checkout-mono text-[11.5px] leading-none whitespace-nowrap truncate ${isWholesaleMode ? 'text-indigo-700' : 'text-slate-900'}`}>
                        {fmt(displayPrice)}
                    </span>
                    <span className={`text-[9.5px] font-checkout-mono font-bold whitespace-nowrap shrink-0 leading-none ${
                        isOutOfStock ? 'text-rose-600' : isLowStock ? 'text-amber-700' : 'text-slate-500'
                    }`}>
                        {isOutOfStock ? 'Out' : `${stock} left`}
                    </span>
                </div>

                <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                    <div
                        className={`h-full rounded-full transition-all ${
                            isOutOfStock ? 'bg-rose-500' : isLowStock ? 'bg-amber-500' : accent.fill
                        }`}
                        style={{ width: `${Math.max(isOutOfStock ? 6 : stockPercent, 6)}%` }}
                    ></div>
                </div>
            </div>
        </div>
    );
}

function ProductSpecModal({
    product,
    activeBranchId = 'L1',
    activeBranch = null,
    onAdd,
    onPrintLabel,
    onTestQrScan,
    onClose,
    formatPrice
}) {
    if (!product) return null;

    const branches = typeof BRANCHES !== 'undefined' ? BRANCHES : [
        { id: 'L1', name: 'Main Store (CBD)', code: 'CBD-01' },
        { id: 'L2', name: 'Warehouse A', code: 'WHS-01' },
        { id: 'L3', name: 'Westlands Branch', code: 'WST-01' }
    ];
    const resolvedBranch = activeBranch || branches.find(b => b.id === activeBranchId) || branches[0];
    const fmt = (val) => (formatPrice ? formatPrice(val) : (typeof formatCurrency === 'function' ? formatCurrency(val) : `KES ${Number(val || 0).toFixed(2)}`));

    const realImg = (product.image && !String(product.image).includes('unsplash.com') && !String(product.image).startsWith('data:image/svg+xml'))
        ? product.image
        : '';

    const qrPayload = typeof buildSupermarketQrPayload === 'function'
        ? buildSupermarketQrPayload({ product, branch: resolvedBranch, includeItem: true })
        : `${product.name}\nSKU: ${product.sku}\nBarcode: ${product.barcode || product.id}`;

    const retail = Number(product.price || 0);
    const wholesale = Number(product.wholesalePrice || Math.round(retail * 0.85));
    const cost = Number(product.costPrice || Math.round(retail * 0.72));
    const marginPct = retail > 0 ? Math.round(((retail - cost) / retail) * 100) : 0;
    const barcodeVal = String(product.barcode || product.sku || product.id || '');
    const networkTotal = branches.reduce((s, b) => s + (typeof getBranchStock === 'function' ? getBranchStock(product, b.id) : (product.stock || 0)), 0);

    return (
        <div
            className="fixed inset-0 bg-slate-950/75 z-[75] flex items-center justify-center p-3 sm:p-5 backdrop-blur-xs"
            onClick={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}
        >
            <div className="bg-white rounded-2xl w-full max-w-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
                {/* Modal Header */}
                <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0 overflow-hidden">
                            {realImg ? (
                                <img src={realImg} alt={product.name} className="w-full h-full object-cover" />
                            ) : (
                                <div className={`icon-${product.icon || 'package'} text-xl`}></div>
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="text-[11px] font-checkout-mono text-emerald-300 uppercase tracking-wider">
                                Product Details &amp; QR · {product.sku}
                            </div>
                            <h3 className="font-extrabold text-base sm:text-lg truncate">{product.name}</h3>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close product specifications"
                        className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center transition-colors shrink-0"
                    >
                        <div className="icon-x text-base"></div>
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 bg-slate-50 space-y-4 custom-scrollbar">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        {/* Left Column: Complete Metadata & Pricing */}
                        <div className="md:col-span-7 space-y-4">
                            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                                <div className="text-xs font-bold text-slate-800">Digital Specifications</div>
                                <p className="text-xs text-slate-600 leading-relaxed">{product.description}</p>
                                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs font-checkout-mono">
                                    <div><span className="text-slate-400">SKU:</span> <strong className="text-slate-900">{product.sku}</strong></div>
                                    <div><span className="text-slate-400">Barcode:</span> <strong className="text-slate-900">{barcodeVal}</strong></div>
                                    <div><span className="text-slate-400">Category:</span> <strong className="text-slate-900 capitalize">{product.category}</strong></div>
                                    <div><span className="text-slate-400">Unit / UOM:</span> <strong className="text-slate-900">{product.uom || 'Pcs'}{product.packSize > 1 ? ` (Box x${product.packSize})` : ''}</strong></div>
                                    <div><span className="text-slate-400">VAT Class:</span> <strong className="text-emerald-700">{product.taxClass || 'A'} ({product.taxClass === 'E' ? 'Exempt' : product.taxClass === 'Z' ? '0%' : '16%'})</strong></div>
                                    <div><span className="text-slate-400">Expiry:</span> <strong className="text-slate-900">{product.expiry || 'N/A'}</strong></div>
                                </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-3 gap-3 text-center font-checkout-mono">
                                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                                    <div className="text-[10px] text-slate-500 uppercase">Retail Price</div>
                                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">{fmt(retail)}</div>
                                </div>
                                <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-200">
                                    <div className="text-[10px] text-indigo-600 uppercase">W/sale ({product.wholesaleMinQty || 6}+)</div>
                                    <div className="text-sm font-extrabold text-indigo-800 mt-0.5">{fmt(wholesale)}</div>
                                </div>
                                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                                    <div className="text-[10px] text-emerald-700 uppercase">Margin ({marginPct}%)</div>
                                    <div className="text-sm font-extrabold text-emerald-800 mt-0.5">{fmt(retail - cost)}</div>
                                </div>
                            </div>

                            <div className="bg-white border border-slate-200 rounded-xl p-4">
                                <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-2.5">
                                    <span>Multi-Branch Network Stock</span>
                                    <span className="font-checkout-mono text-emerald-700">Total: {networkTotal} units</span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 text-xs font-checkout-mono">
                                    {branches.map(b => {
                                        const qty = typeof getBranchStock === 'function' ? getBranchStock(product, b.id) : (product.stock || 0);
                                        const isCur = b.id === activeBranchId;
                                        return (
                                            <div key={b.id} className={`p-2.5 rounded-lg border ${isCur ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'}`}>
                                                <div className="text-[10px] font-bold text-slate-500 truncate">{b.name}</div>
                                                <div className={`text-base font-extrabold mt-0.5 ${qty <= 0 ? 'text-rose-600' : 'text-slate-900'}`}>{qty}</div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Right Column: Scannable Digital QR & 1D Barcode */}
                        <div className="md:col-span-5 bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center justify-between text-center space-y-3">
                            <div>
                                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                                    Scannable Product &amp; Store QR
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Scan with phone camera or POS Scanner to load item &amp; store details
                                </p>
                            </div>

                            {typeof QrMatrixSvg === 'function' && (
                                <div className="p-2.5 bg-white border border-slate-200 rounded-xl shadow-sm">
                                    <QrMatrixSvg value={qrPayload} size={156} />
                                </div>
                            )}

                            <div className="w-full pt-2 border-t border-slate-100">
                                <div className="font-barcode text-4xl text-slate-900 leading-none overflow-hidden">*{barcodeVal}*</div>
                                <div className="font-checkout-mono text-[11px] text-slate-500 tracking-[0.18em] mt-0.5">{barcodeVal}</div>
                            </div>

                            <div className="w-full grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => typeof downloadQrAsPng === 'function' && downloadQrAsPng(qrPayload, `${product.sku || 'item'}-qr.png`)}
                                    className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                                >
                                    <span className="icon-download text-xs"></span>
                                    <span>Save QR PNG</span>
                                </button>
                                {onTestQrScan && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onClose();
                                            onTestQrScan(qrPayload);
                                        }}
                                        className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                                    >
                                        <span className="icon-scan-line text-xs"></span>
                                        <span>Scan Now</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                    {onPrintLabel && (
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onPrintLabel([product.id]);
                            }}
                            className="px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5"
                        >
                            <span className="icon-printer text-sm"></span>
                            <span>Print Shelf Label</span>
                        </button>
                    )}

                    <div className="flex items-center gap-2 ml-auto">
                        {!product.isWeighed && Number(product.packSize || 1) > 1 && (
                            <button
                                type="button"
                                onClick={() => {
                                    onAdd(product, product.packSize);
                                    onClose();
                                }}
                                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
                            >
                                + Add Wholesale Box ({product.packSize})
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                onAdd(product);
                                onClose();
                            }}
                            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5"
                        >
                            <span className="icon-shopping-cart text-xs"></span>
                            <span>Add to Cart ({fmt(retail)})</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}