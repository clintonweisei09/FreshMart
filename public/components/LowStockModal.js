function LowStockModal({ 
    isOpen, 
    onClose, 
    products, 
    threshold = 20, 
    activeBranchId = 'L1',
    onUpdateThreshold, 
    onRestockProduct, 
    onNavigateTab,
    onPrintLabels,
    formatPrice 
}) {
    const [searchTerm, setSearchTerm] = React.useState('');
    const [selectedCategory, setSelectedCategory] = React.useState('all');
    const [restockAmount, setRestockAmount] = React.useState(25);
    const [justRestocked, setJustRestocked] = React.useState(null);
    const [brokenImgs, setBrokenImgs] = React.useState({});

    if (!isOpen) return null;

    const getStockVal = (p) => (
        typeof getBranchStock === 'function' ? getBranchStock(p, activeBranchId) : (p.stock || 0)
    );

    // Filter low stock products for active branch
    const lowStockItems = products.filter(p => {
        const isLow = getStockVal(p) < threshold;
        const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
        const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              (p.sku && p.sku.toLowerCase().includes(searchTerm.toLowerCase()));
        return isLow && matchesCategory && matchesSearch;
    });

    const criticalCount = products.filter(p => { const s = getStockVal(p); return s <= 5 && s > 0; }).length;
    const outOfStockCount = products.filter(p => getStockVal(p) <= 0).length;
    const warningCount = products.filter(p => { const s = getStockVal(p); return s > 5 && s < threshold; }).length;

    const handleQuickRestock = (productId, amount) => {
        if (onRestockProduct) {
            onRestockProduct(productId, amount);
            setJustRestocked(productId);
            setTimeout(() => setJustRestocked(null), 2000);
        }
    };

    const handlePrintReport = () => {
        window.print();
    };

    return (
        <div className="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-3 sm:p-6 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200">
                
                {/* Header */}
                <div className="bg-slate-900 text-white p-4 sm:p-5 flex justify-between items-center shrink-0 border-b border-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-400/15 flex items-center justify-center border border-amber-400/30 text-amber-300">
                            <div className="icon-triangle-alert text-xl"></div>
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-lg font-bold tracking-tight">Low Stock Monitor</h2>
                                <span className="text-xs text-amber-300 font-checkout-mono font-semibold">
                                    · {lowStockItems.length} flagged
                                </span>
                            </div>
                            <p className="text-xs text-slate-400">Items with stock levels below your {threshold}-unit alert threshold</p>
                        </div>
                    </div>
                    <button 
                        onClick={onClose} 
                        className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-white"
                        title="Close Modal"
                    >
                        <div className="icon-x text-lg"></div>
                    </button>
                </div>

                {/* Metrics & Custom Threshold Controls */}
                <div className="bg-slate-50 p-4 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
                    <div className="bg-white p-3 rounded-xl border border-rose-200 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center text-lg shrink-0">
                            <div className="icon-circle-x"></div>
                        </div>
                        <div>
                            <span className="text-[11px] font-semibold text-slate-500 block">Out of Stock</span>
                            <span className="text-xl font-extrabold text-rose-600 leading-tight font-checkout-mono">{outOfStockCount}</span>
                        </div>
                    </div>

                    <div className="bg-white p-3 rounded-xl border border-orange-200 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center text-lg shrink-0">
                            <div className="icon-flame"></div>
                        </div>
                        <div>
                            <span className="text-[11px] font-semibold text-slate-500 block">Critical (≤ 5)</span>
                            <span className="text-xl font-extrabold text-orange-600 leading-tight font-checkout-mono">{criticalCount}</span>
                        </div>
                    </div>

                    <div className="bg-white p-3 rounded-xl border border-amber-200 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center text-lg shrink-0">
                            <div className="icon-circle-alert"></div>
                        </div>
                        <div>
                            <span className="text-[11px] font-semibold text-slate-500 block">Warning</span>
                            <span className="text-xl font-extrabold text-amber-600 leading-tight font-checkout-mono">{warningCount}</span>
                        </div>
                    </div>

                    <div className="bg-white p-2.5 rounded-xl border border-slate-200 flex flex-col justify-between gap-1.5">
                        <div className="flex items-center justify-between">
                            <label htmlFor="modal-threshold-input" className="text-[11px] font-semibold text-slate-600">
                                Threshold
                            </label>
                            <input
                                id="modal-threshold-input"
                                type="number"
                                min="1"
                                max="9999"
                                value={threshold}
                                onChange={(e) => {
                                    const parsed = parseInt(e.target.value, 10);
                                    if (!isNaN(parsed) && parsed >= 1 && onUpdateThreshold) {
                                        onUpdateThreshold(parsed);
                                    }
                                }}
                                className="w-16 px-2 py-0.5 bg-slate-50 border border-slate-300 rounded text-xs font-checkout-mono font-bold text-slate-900 text-center focus:outline-none focus:border-emerald-600"
                            />
                        </div>
                        <div className="flex gap-1">
                            {[10, 20, 30, 50].map(val => (
                                <button
                                    key={val}
                                    type="button"
                                    onClick={() => onUpdateThreshold && onUpdateThreshold(val)}
                                    className={`flex-1 py-0.5 rounded text-[10px] font-checkout-mono font-semibold transition-colors ${
                                        Number(threshold) === val
                                            ? 'bg-slate-900 text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                >
                                    {val}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Filters & Search */}
                <div className="p-3 bg-white border-b border-slate-200 flex flex-wrap gap-2 items-center justify-between shrink-0">
                    <div className="relative flex-1 min-w-[200px]">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 icon-search text-slate-400 text-sm"></div>
                        <input
                            type="text"
                            placeholder="Filter low stock items by name or SKU..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:bg-white transition-all"
                        />
                    </div>

                    <div className="flex items-center gap-2">
                        {onPrintLabels && lowStockItems.length > 0 && (
                            <button
                                type="button"
                                onClick={() => {
                                    onClose();
                                    onPrintLabels(lowStockItems.slice(0, 15).map(i => i.id));
                                }}
                                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors"
                                title="Print Shelf Labels for Low Stock Items"
                            >
                                <div className="icon-qr-code text-xs text-emerald-400"></div> Print Labels
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handlePrintReport}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors"
                            title="Print Low Stock Report"
                        >
                            <div className="icon-printer text-sm"></div> Print Report
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                if (onNavigateTab) onNavigateTab('suppliers');
                            }}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                        >
                            <div className="icon-truck text-sm"></div> Open Suppliers
                        </button>
                    </div>
                </div>

                {/* Low Stock List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 custom-scrollbar bg-slate-100/60">
                    {lowStockItems.length === 0 ? (
                        <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300">
                            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3 text-2xl">
                                <div className="icon-circle-check"></div>
                            </div>
                            <h3 className="font-extrabold text-slate-800 text-base">All Inventory Healthy</h3>
                            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                                No items are currently below the {threshold}-unit minimum threshold for the selected filters.
                            </p>
                        </div>
                    ) : (
                        lowStockItems.map(item => {
                            const stock = getStockVal(item);
                            const isOut = stock <= 0;
                            const isCrit = stock <= 5 && !isOut;
                            const stockPct = Math.min(Math.round((stock / threshold) * 100), 100);

                            return (
                                <div 
                                    key={item.id}
                                    className={`bg-white rounded-xl p-3 sm:p-4 border transition-all duration-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm hover:shadow-md ${
                                        isOut 
                                            ? 'border-red-300 bg-red-50/30' 
                                            : isCrit 
                                            ? 'border-orange-300 bg-orange-50/30' 
                                            : 'border-amber-200 hover:border-amber-300'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border overflow-hidden shadow-sm ${
                                            isOut ? 'bg-red-100 border-red-200 text-red-600' : isCrit ? 'bg-orange-100 border-orange-200 text-orange-600' : 'bg-amber-100 border-amber-200 text-amber-700'
                                        }`}>
                                            {(() => {
                                                const art = (item.image && !String(item.image).includes('unsplash.com') && !String(item.image).startsWith('data:image/svg+xml'))
                                                    ? item.image
                                                    : '';
                                                return art && !brokenImgs[item.id] ? (
                                                    <img
                                                        src={art}
                                                        alt={item.name}
                                                        onError={() => setBrokenImgs(prev => ({ ...prev, [item.id]: true }))}
                                                        className="w-full h-full object-cover"
                                                    />
                                                ) : (
                                                    <div className={`icon-${item.icon || 'package'} text-2xl`}></div>
                                                );
                                            })()}
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <h4 className="font-extrabold text-sm text-slate-900 truncate">{item.name}</h4>
                                                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 ${
                                                    isOut 
                                                        ? 'bg-red-600 text-white animate-pulse' 
                                                        : isCrit 
                                                        ? 'bg-orange-500 text-white' 
                                                        : 'bg-amber-100 text-amber-800 border border-amber-200'
                                                }`}>
                                                    {isOut ? 'OUT OF STOCK' : isCrit ? 'CRITICAL' : 'LOW STOCK'}
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1 font-mono">
                                                <span>SKU: <strong className="text-slate-700">{item.sku || 'N/A'}</strong></span>
                                                <span>•</span>
                                                <span className="capitalize">Cat: <strong className="text-slate-700">{item.category}</strong></span>
                                                <span>•</span>
                                                <span>Price: <strong className="text-slate-800">{formatPrice ? formatPrice(item.price) : `KES ${item.price}`}</strong></span>
                                            </div>

                                            {/* Progress Bar */}
                                            <div className="mt-2 w-full max-w-xs">
                                                <div className="flex justify-between text-[10px] font-bold mb-0.5 text-slate-600 font-mono">
                                                    <span>In Stock: {stock} units</span>
                                                    <span>Target: {threshold}</span>
                                                </div>
                                                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                                    <div 
                                                        className={`h-full transition-all duration-300 ${
                                                            isOut ? 'bg-red-600 w-1' : isCrit ? 'bg-orange-500' : 'bg-amber-500'
                                                        }`}
                                                        style={{ width: `${Math.max(stockPct, 4)}%` }}
                                                    ></div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action buttons */}
                                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                                        <button
                                            onClick={() => handleQuickRestock(item.id, 20)}
                                            className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 rounded-lg text-xs font-bold flex items-center gap-1 transition-all active:scale-95 shadow-sm"
                                            title="Add 20 units immediately to current stock"
                                        >
                                            <div className="icon-plus text-xs"></div> +20 Stock
                                        </button>
                                        <button
                                            onClick={() => handleQuickRestock(item.id, 50)}
                                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-800 rounded-lg text-xs font-bold flex items-center gap-1 transition-all active:scale-95 shadow-sm"
                                            title="Add 50 units immediately to current stock"
                                        >
                                            <div className="icon-plus text-xs"></div> +50 Stock
                                        </button>
                                        <button
                                            onClick={() => {
                                                onClose();
                                                if (onNavigateTab) onNavigateTab('transfers');
                                            }}
                                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs transition-colors"
                                            title="Initiate Stock Transfer"
                                        >
                                            <div className="icon-arrow-left-right text-sm"></div>
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="p-3 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
                    <span className="flex items-center gap-1.5 font-medium">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
                        Automated monitoring alerts when stock falls below {threshold} items
                    </span>
                    <button 
                        onClick={onClose}
                        className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg transition-colors"
                    >
                        Done
                    </button>
                </div>

            </div>
        </div>
    );
}
