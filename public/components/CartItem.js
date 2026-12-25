function CartItem({ item, onUpdateQuantity, onSetQuantity, onRemove, onToggleUnitMode, formatPrice }) {
    const getCategoryTheme = (cat) => {
        switch (cat) {
            case 'fruits': return { name: 'Produce', dot: 'bg-emerald-500', thumb: 'bg-emerald-50 border-emerald-200/80 text-emerald-700', cardHover: 'hover:border-emerald-300', label: 'text-emerald-700' };
            case 'dairy': return { name: 'Dairy', dot: 'bg-sky-500', thumb: 'bg-sky-50 border-sky-200/80 text-sky-700', cardHover: 'hover:border-sky-300', label: 'text-sky-700' };
            case 'bakery': return { name: 'Bakery', dot: 'bg-amber-500', thumb: 'bg-amber-50 border-amber-200/80 text-amber-700', cardHover: 'hover:border-amber-300', label: 'text-amber-700' };
            case 'meat': return { name: 'Meat', dot: 'bg-rose-500', thumb: 'bg-rose-50 border-rose-200/80 text-rose-700', cardHover: 'hover:border-rose-300', label: 'text-rose-700' };
            case 'beverages': return { name: 'Beverages', dot: 'bg-indigo-500', thumb: 'bg-indigo-50 border-indigo-200/80 text-indigo-700', cardHover: 'hover:border-indigo-300', label: 'text-indigo-700' };
            case 'snacks': return { name: 'Snacks', dot: 'bg-orange-500', thumb: 'bg-orange-50 border-orange-200/80 text-orange-700', cardHover: 'hover:border-orange-300', label: 'text-orange-700' };
            case 'pantry': return { name: 'Pantry', dot: 'bg-teal-500', thumb: 'bg-teal-50 border-teal-200/80 text-teal-700', cardHover: 'hover:border-teal-300', label: 'text-teal-700' };
            case 'household': return { name: 'Household', dot: 'bg-cyan-500', thumb: 'bg-cyan-50 border-cyan-200/80 text-cyan-700', cardHover: 'hover:border-cyan-300', label: 'text-cyan-700' };
            case 'personal': return { name: 'Personal', dot: 'bg-violet-500', thumb: 'bg-violet-50 border-violet-200/80 text-violet-700', cardHover: 'hover:border-violet-300', label: 'text-violet-700' };
            default: return { name: 'Item', dot: 'bg-emerald-500', thumb: 'bg-slate-100 border-slate-200 text-slate-600', cardHover: 'hover:border-emerald-300', label: 'text-slate-600' };
        }
    };

    const theme = getCategoryTheme(item.category);
    const step = item.isWeighed ? 0.5 : 1;
    const earnedPts = Math.floor((item.price * item.quantity) / 100);
    const unitPriceFormatted = formatPrice ? formatPrice(item.price) : formatCurrency(item.price);
    const lineTotalFormatted = formatPrice ? formatPrice(item.price * item.quantity) : formatCurrency(item.price * item.quantity);
    const hasPackOption = !item.isWeighed && Number(item.packSize || 1) > 1;
    const isPack = item.unitMode === 'pack' && hasPackOption;
    const taxCode = item.taxClass || 'A';

    const rawCartImg = typeof item.image === 'string' && !item.image.includes('unsplash.com') && !item.image.startsWith('data:image/svg+xml')
        ? item.image
        : '';
    const [imgBroken, setImgBroken] = React.useState(false);
    const [qtyDraft, setQtyDraft] = React.useState(null);
    const [isRemoveHovered, setIsRemoveHovered] = React.useState(false);
    const [isRemoving, setIsRemoving] = React.useState(false);
    const removeTimerRef = React.useRef(null);

    React.useEffect(() => {
        setImgBroken(false);
    }, [rawCartImg]);

    React.useEffect(() => {
        return () => {
            if (removeTimerRef.current) clearTimeout(removeTimerRef.current);
        };
    }, []);

    const triggerAnimatedRemove = () => {
        if (isRemoving) return;
        setIsRemoving(true);
        removeTimerRef.current = setTimeout(() => {
            if (onRemove) onRemove(item.id);
            else if (onUpdateQuantity) onUpdateQuantity(item.id, -item.quantity);
        }, 150);
    };

    const commitQtyDraft = () => {
        if (qtyDraft === null) return;
        const parsed = parseFloat(qtyDraft);
        setQtyDraft(null);
        if (isNaN(parsed)) return;
        if (parsed <= 0) {
            triggerAnimatedRemove();
            return;
        }
        if (onSetQuantity) {
            onSetQuantity(parsed);
        } else if (onUpdateQuantity) {
            onUpdateQuantity(item.id, parsed - item.quantity);
        }
    };

    const isAtLastStep = item.quantity <= step;
    const redHighlight = isRemoving || isRemoveHovered;

    return (
        <div
            className={`group flex flex-col p-3 rounded-xl border transition-all duration-200 shadow-sm ${
                isRemoving ? 'animate-cart-item-out' : 'animate-cart-item'
            } ${
                redHighlight
                    ? 'border-red-300 bg-red-50/50 ring-1 ring-red-200/70'
                    : `border-slate-200 bg-white ${theme.cardHover}`
            }`}
        >
            <div className="flex items-start justify-between gap-2.5 mb-2">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center overflow-hidden shrink-0 border ${
                    redHighlight ? 'bg-red-50 border-red-200 text-red-600' : theme.thumb
                }`}>
                    {rawCartImg && !imgBroken ? (
                        <img
                            src={rawCartImg}
                            alt={item.name}
                            onError={() => setImgBroken(true)}
                            className="w-full h-full object-cover"
                        />
                    ) : (
                        <div className={`icon-${item.icon || 'package'} text-base`}></div>
                    )}
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${redHighlight ? 'bg-red-500' : theme.dot}`} aria-hidden="true"></span>
                        <h4 className={`font-bold text-[13px] leading-snug break-words ${redHighlight ? 'text-red-900' : 'text-slate-900'}`}>{item.name}</h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] mt-0.5">
                        <span className={`font-semibold ${theme.label}`}>{theme.name}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500 font-checkout-mono">{item.sku || 'SKU'}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-600 font-checkout-mono tabular-nums">{unitPriceFormatted}/{isPack ? `Pk(${item.packSize})` : (item.uom || 'ea')}</span>
                        <span className={`text-[10px] font-checkout-mono font-bold ${taxCode === 'A' ? 'text-slate-400' : 'text-emerald-700'}`}>
                            [{taxCode}]
                        </span>
                    </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <span className={`font-checkout-mono tabular-nums font-extrabold text-sm leading-tight transition-colors ${
                        redHighlight ? 'text-red-600 line-through' : 'text-emerald-700'
                    }`}>
                        {lineTotalFormatted}
                    </span>
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            triggerAnimatedRemove();
                        }}
                        onMouseEnter={() => setIsRemoveHovered(true)}
                        onMouseLeave={() => setIsRemoveHovered(false)}
                        onFocus={() => setIsRemoveHovered(true)}
                        onBlur={() => setIsRemoveHovered(false)}
                        aria-label={`Remove ${item.name} from cart`}
                        title="Remove item from cart"
                        className={`transition-all duration-150 px-1.5 py-0.5 rounded-md border flex items-center gap-1 text-[10px] font-bold active:scale-95 ${
                            redHighlight
                                ? 'bg-red-600 text-white border-red-600 shadow-sm'
                                : 'bg-red-50/80 text-red-600 border-red-200/80 hover:bg-red-600 hover:text-white hover:border-red-600'
                        }`}
                    >
                        <div className="icon-trash-2 text-[11px]"></div>
                    </button>
                </div>
            </div>

            {/* Wholesale Tier / Unit vs Carton Switcher */}
            {(item.isWholesaleApplied || hasPackOption) && (
                <div className="flex items-center justify-between gap-2 pb-2 text-[10px] font-checkout-mono">
                    {item.isWholesaleApplied ? (
                        <span className="text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded font-bold">
                            Wholesale Tier Applied
                        </span>
                    ) : (
                        <span className="text-slate-400">
                            {item.wholesaleMinQty || 6}+ for W/sale
                        </span>
                    )}
                    {hasPackOption && onToggleUnitMode && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onToggleUnitMode(item.id); }}
                            className={`px-2 py-0.5 rounded border font-bold transition-colors ${
                                isPack
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                            title="Toggle Single Unit vs Wholesale Carton / Pack"
                        >
                            {isPack ? `Pack x${item.packSize}` : 'Single Unit'}
                        </button>
                    )}
                </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[11px] font-semibold text-emerald-700 font-checkout-mono tabular-nums flex items-center gap-1">
                    <span className="icon-award text-xs text-amber-500"></span>
                    <span>+{earnedPts} pts</span>
                </span>

                <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200/90">
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            if (isAtLastStep) {
                                triggerAnimatedRemove();
                            } else if (onUpdateQuantity) {
                                onUpdateQuantity(item.id, -step);
                            }
                        }}
                        onMouseEnter={() => { if (isAtLastStep) setIsRemoveHovered(true); }}
                        onMouseLeave={() => setIsRemoveHovered(false)}
                        aria-label={isAtLastStep ? `Remove ${item.name}` : `Decrease ${item.name} quantity`}
                        title={isAtLastStep ? 'Remove item' : 'Decrease quantity'}
                        className={`w-7 h-7 rounded-md border flex items-center justify-center transition-all active:scale-95 ${
                            isAtLastStep
                                ? 'bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border-red-200 hover:border-red-600'
                                : 'bg-white hover:bg-red-50 text-red-600 border-slate-200/80 hover:border-red-200'
                        }`}
                    >
                        <div className={isAtLastStep ? 'icon-trash-2 text-xs' : 'icon-minus text-xs'}></div>
                    </button>
                    <input
                        type="number"
                        step={item.isWeighed ? '0.05' : '1'}
                        min="0"
                        aria-label={`Quantity for ${item.name}`}
                        value={qtyDraft !== null ? qtyDraft : (item.isWeighed ? Number(item.quantity).toFixed(2).replace(/\.00$/, '') : item.quantity)}
                        onClick={(e) => e.stopPropagation()}
                        onFocus={() => setQtyDraft(String(item.quantity))}
                        onChange={(e) => setQtyDraft(e.target.value)}
                        onBlur={commitQtyDraft}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                commitQtyDraft();
                                e.currentTarget.blur();
                            } else if (e.key === 'Escape') {
                                setQtyDraft(null);
                                e.currentTarget.blur();
                            }
                        }}
                        className="w-11 px-1 text-center font-extrabold text-xs text-slate-900 font-checkout-mono tabular-nums bg-transparent focus:bg-white focus:outline-none rounded [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); if (onUpdateQuantity) onUpdateQuantity(item.id, step); }}
                        aria-label={`Increase ${item.name} quantity`}
                        className="w-7 h-7 rounded-md bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white flex items-center justify-center transition-all shadow-sm"
                    >
                        <div className="icon-plus text-xs"></div>
                    </button>
                </div>
            </div>
        </div>
    );
}