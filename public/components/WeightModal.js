function WeightModal({ product, activeBranchId = 'L1', pricingMode = 'retail', onConfirmWeight, onClose, formatPrice }) {
    const [weightStr, setWeightStr] = React.useState('1.00');
    const [error, setError] = React.useState('');

    if (!product) return null;

    const availableStock = typeof getBranchStock === 'function'
        ? getBranchStock(product, activeBranchId)
        : (product.stock || 0);
    const weightVal = parseFloat(weightStr) || 0;
    const pricing = typeof getEffectiveUnitPrice === 'function'
        ? getEffectiveUnitPrice(product, weightVal || 1, pricingMode, 'unit')
        : { unitPrice: product.price, isWholesaleApplied: false };
    const lineTotal = Math.round(weightVal * pricing.unitPrice * 100) / 100;
    const fmt = (v) => (formatPrice ? formatPrice(v) : formatCurrency(v));

    const handleSubmit = (e) => {
        if (e) e.preventDefault();
        if (weightVal <= 0) {
            setError('Enter a valid weight greater than 0 Kg.');
            return;
        }
        if (weightVal > availableStock) {
            setError(`Insufficient branch stock (Available: ${availableStock} ${product.uom || 'Kg'}).`);
            return;
        }
        onConfirmWeight(product, Math.round(weightVal * 1000) / 1000);
    };

    const appendDigit = (d) => {
        setError('');
        setWeightStr((prev) => {
            if (d === '.' && prev.includes('.')) return prev;
            if (prev === '0' && d !== '.') return d;
            return (prev + d).slice(0, 7);
        });
    };

    return (
        <div className="fixed inset-0 bg-slate-950/65 z-[65] flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
                <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center">
                            <div className="icon-scale text-lg"></div>
                        </div>
                        <div>
                            <h3 className="font-bold text-sm leading-tight">{product.name}</h3>
                            <p className="text-[11px] text-emerald-300 font-checkout-mono">
                                Scale Entry · {fmt(pricing.unitPrice)} / {product.uom || 'Kg'}
                                {pricing.isWholesaleApplied ? ' (Wholesale)' : ''}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
                    >
                        <div className="icon-x text-base"></div>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 space-y-4">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
                        <div>
                            <div className="text-[11px] font-semibold text-slate-500">Measured Weight ({product.uom || 'Kg'})</div>
                            <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={weightStr}
                                onChange={(e) => { setError(''); setWeightStr(e.target.value); }}
                                className="w-36 text-3xl font-extrabold font-checkout-mono text-slate-900 bg-transparent outline-none mt-0.5"
                                autoFocus
                            />
                        </div>
                        <div className="text-right">
                            <div className="text-[11px] font-semibold text-slate-500">Line Total</div>
                            <div className="text-xl font-extrabold font-checkout-mono text-emerald-700">
                                {fmt(lineTotal)}
                            </div>
                            <div className="text-[11px] text-slate-400 font-checkout-mono">Stock: {availableStock}</div>
                        </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                        {[0.25, 0.5, 1, 1.5, 2, 2.5, 3, 5].map((preset) => (
                            <button
                                key={preset}
                                type="button"
                                onClick={() => { setError(''); setWeightStr(String(preset)); }}
                                className="py-2 rounded-lg border border-slate-200 bg-white hover:border-emerald-600 hover:bg-emerald-50 text-xs font-bold font-checkout-mono text-slate-800 transition-colors"
                            >
                                {preset} Kg
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                        {['1','2','3','4','5','6','7','8','9','.','0'].map((k) => (
                            <button
                                key={k}
                                type="button"
                                onClick={() => appendDigit(k)}
                                className="py-2.5 bg-slate-100 hover:bg-slate-200 rounded-lg font-checkout-mono font-bold text-slate-900 text-sm"
                            >
                                {k}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => { setError(''); setWeightStr(''); }}
                            className="py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg font-bold text-xs"
                        >
                            Clear
                        </button>
                    </div>

                    {error && (
                        <p className="text-rose-600 text-xs font-semibold flex items-center gap-1.5">
                            <span className="icon-circle-alert"></span>
                            <span>{error}</span>
                        </p>
                    )}

                    <div className="flex gap-2.5 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                            <div className="icon-plus text-sm"></div>
                            <span>Add {weightVal || 0} {product.uom || 'Kg'} to Cart</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
