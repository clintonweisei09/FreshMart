function CartSystem({
    cart = [],
    products = [],
    activeBranchId = 'L1',
    activeBranchName = 'Main Store (CBD)',
    pricingMode = 'retail',
    customers = [],
    selectedCustomer = null,
    onSelectCustomer,
    onViewCustomerProfile,
    onAddCustomer,
    onAddItem,
    onUpdateQuantity,
    onSetQuantity,
    onRemoveItem,
    onToggleUnitMode,
    onHoldCart,
    onOpenParkedModal,
    parkedCount = 0,
    onClearCart,
    discount = { type: 'none', value: '' },
    onChangeDiscount,
    couponCode = '',
    onChangeCouponCode,
    promoRules = null,
    promoSummary: externalPromoSummary = null,
    taxSummary: externalTaxSummary = null,
    onOpenDrawer,
    isDrawerOpen = false,
    onQuickPayment,
    getPaymentButtonStyle,
    formatPrice,
    scrollRef,
    onCloseMobileCart
}) {
    const [quickSearch, setQuickSearch] = React.useState('');
    const [localCoupon, setLocalCoupon] = React.useState(couponCode || '');
    const activeCoupon = onChangeCouponCode ? couponCode : localCoupon;
    const updateCoupon = (val) => {
        if (onChangeCouponCode) onChangeCouponCode(val);
        else setLocalCoupon(val);
    };
    const [showDiscountControls, setShowDiscountControls] = React.useState(
        Boolean(discount && discount.type !== 'none' && Number(discount.value || 0) > 0)
    );
    const [clearConfirmHover, setClearConfirmHover] = React.useState(false);

    React.useEffect(() => {
        if (cart.length === 0 && (!discount || discount.type === 'none')) {
            setShowDiscountControls(false);
            setClearConfirmHover(false);
        }
    }, [cart.length, discount]);

    const fmt = (amt) => (formatPrice ? formatPrice(amt) : (typeof formatCurrency === 'function' ? formatCurrency(amt) : `KES ${Number(amt || 0).toFixed(2)}`));

    // Local fallback calculation guarantees CartSystem is self-contained even if external taxSummary isn't passed
    const grossSubtotal = React.useMemo(
        () => cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0),
        [cart]
    );

    const computedDiscountAmount = React.useMemo(() => {
        const rawVal = Math.max(0, parseFloat(discount?.value) || 0);
        if (!discount || discount.type === 'none' || rawVal <= 0 || grossSubtotal <= 0) return 0;
        if (discount.type === 'percent') {
            const pct = Math.min(100, rawVal);
            return Math.round((grossSubtotal * (pct / 100)) * 100) / 100;
        }
        return Math.min(grossSubtotal, Math.round(rawVal * 100) / 100);
    }, [discount, grossSubtotal]);

    const computedPromo = React.useMemo(() => {
        if (externalPromoSummary) return externalPromoSummary;
        if (typeof window !== 'undefined' && window.promoEngine) {
            return window.promoEngine.evaluateCartPromotions(cart, promoRules || undefined, activeCoupon);
        }
        return { totalPromoDiscount: 0, appliedPromos: [], couponApplied: null, couponError: '' };
    }, [externalPromoSummary, cart, promoRules, activeCoupon]);

    const combinedDiscountAmount = Math.min(
        grossSubtotal,
        Math.round((computedDiscountAmount + Number(computedPromo.totalPromoDiscount || 0)) * 100) / 100
    );

    const summary = React.useMemo(() => {
        if (externalTaxSummary && Number(computedPromo.totalPromoDiscount || 0) === 0) return externalTaxSummary;
        if (typeof calculateCartTaxSummary === 'function') {
            return calculateCartTaxSummary(cart, combinedDiscountAmount);
        }
        const netTotal = Math.max(0, grossSubtotal - combinedDiscountAmount);
        const taxVal = (netTotal * 0.16) / 1.16;
        return {
            grossSubtotal,
            discountApplied: combinedDiscountAmount,
            netSubtotal: Math.round((netTotal - taxVal) * 100) / 100,
            taxAmount: Math.round(taxVal * 100) / 100,
            finalTotal: Math.round(netTotal * 100) / 100,
            byClass: {}
        };
    }, [externalTaxSummary, cart, combinedDiscountAmount, grossSubtotal, computedPromo.totalPromoDiscount]);

    const totalQty = Math.round(cart.reduce((s, i) => s + Number(i.quantity || 0), 0) * 100) / 100;
    const grandTotal = Number(summary.finalTotal || 0);
    const netTaxable = Number(summary.netSubtotal || 0);
    const vatAmount = Number(summary.taxAmount || 0);
    const zeroRatedGross = Number(summary.byClass?.Z?.gross || 0);
    const exemptGross = Number(summary.byClass?.E?.gross || 0);
    const activeDiscountAmount = Number(summary.discountApplied ?? combinedDiscountAmount);

    const quickMatches = React.useMemo(() => {
        const q = quickSearch.trim().toLowerCase();
        if (!q || !Array.isArray(products)) return [];
        return products
            .filter(p =>
                (p.name && p.name.toLowerCase().includes(q)) ||
                (p.sku && String(p.sku).toLowerCase().includes(q)) ||
                (p.barcode && String(p.barcode).toLowerCase().includes(q))
            )
            .slice(0, 6);
    }, [quickSearch, products]);

    const handleQuickAddSubmit = (e) => {
        e.preventDefault();
        if (!quickSearch.trim() || !onAddItem) return;
        const q = quickSearch.trim().toLowerCase();
        const exact = (products || []).find(p =>
            (p.barcode && String(p.barcode).toLowerCase() === q) ||
            (p.sku && String(p.sku).toLowerCase() === q)
        ) || quickMatches[0];

        if (exact) {
            onAddItem(exact);
            setQuickSearch('');
        }
    };

    const handleQuantityChange = (productId, delta) => {
        if (onUpdateQuantity) {
            onUpdateQuantity(productId, delta);
        }
    };

    const handleDirectQuantityInput = (item, rawValue) => {
        const parsed = parseFloat(rawValue);
        if (isNaN(parsed)) return;
        if (parsed <= 0) {
            if (onRemoveItem) {
                onRemoveItem(item.id);
            } else if (onUpdateQuantity) {
                onUpdateQuantity(item.id, -item.quantity);
            }
            return;
        }
        if (onSetQuantity) {
            onSetQuantity(item.id, parsed);
        } else if (onUpdateQuantity) {
            onUpdateQuantity(item.id, parsed - item.quantity);
        }
    };

    const handleDiscountTypeChange = (nextType) => {
        if (!onChangeDiscount) return;
        if (nextType === 'none') {
            onChangeDiscount({ type: 'none', value: '' });
            setShowDiscountControls(false);
        } else {
            setShowDiscountControls(true);
            onChangeDiscount({ type: nextType, value: discount?.value || '' });
        }
    };

    const handleDiscountValueChange = (val) => {
        if (!onChangeDiscount) return;
        const activeType = discount?.type === 'none' ? 'percent' : (discount?.type || 'percent');
        let nextVal = val;
        if (nextVal !== '') {
            const parsed = parseFloat(nextVal);
            if (!Number.isNaN(parsed)) {
                if (parsed < 0) nextVal = '0';
                else if (activeType === 'percent' && parsed > 100) nextVal = '100';
                else if (activeType === 'fixed' && grossSubtotal > 0 && parsed > grossSubtotal) nextVal = String(Math.round(grossSubtotal * 100) / 100);
            }
        }
        onChangeDiscount({
            type: activeType,
            value: nextVal
        });
    };

    const paymentMethodsList = typeof PAYMENT_METHODS !== 'undefined'
        ? PAYMENT_METHODS
        : [
            { id: 'cash', name: 'Cash', icon: 'banknote' },
            { id: 'mpesa', name: 'M-Pesa', icon: 'smartphone' },
            { id: 'card', name: 'Card', icon: 'credit-card' },
            { id: 'bank', name: 'Bank', icon: 'landmark' }
        ];

    const resolveBtnStyle = (id) => {
        if (typeof getPaymentButtonStyle === 'function') return getPaymentButtonStyle(id);
        switch (id) {
            case 'cash': return 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-700';
            case 'mpesa': return 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-800';
            case 'card': return 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-800';
            case 'bank': return 'bg-teal-600 hover:bg-teal-700 text-white border-teal-800';
            default: return 'bg-slate-100 hover:bg-slate-200 text-slate-800';
        }
    };

    return (
        <div className="flex flex-col h-full min-h-0 bg-white" data-name="cart-system" data-file="components/CartSystem.js">
            {/* Mobile Cart Header */}
            {onCloseMobileCart && (
                <div className="md:hidden p-3 bg-slate-900 text-white flex justify-between items-center shrink-0">
                    <h2 className="font-bold flex items-center gap-2 text-sm">
                        <div className="icon-shopping-cart text-emerald-400"></div> Current Order
                    </h2>
                    <button
                        type="button"
                        onClick={onCloseMobileCart}
                        className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                    >
                        <div className="icon-x"></div>
                    </button>
                </div>
            )}

            {/* Scrollable Cart Container */}
            <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col bg-slate-50">
                {typeof CustomerSelect === 'function' && (
                    <CustomerSelect
                        customers={customers}
                        onSelect={onSelectCustomer}
                        selectedCustomer={selectedCustomer}
                        onViewProfile={onViewCustomerProfile}
                        onAddCustomer={onAddCustomer}
                    />
                )}

                {/* Order Toolbar Header */}
                <div className={`px-3.5 py-2.5 bg-slate-900 text-white border-t-2 border-red-600 border-b border-slate-800 flex justify-between items-center shrink-0 transition-colors ${
                    clearConfirmHover ? 'ring-1 ring-inset ring-red-500/60' : ''
                }`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0 shadow-sm ring-1 ring-red-400/40">
                            <div className="icon-shopping-bag text-xs"></div>
                        </div>
                        <div className="min-w-0">
                            <h2 className="font-bold text-xs tracking-wide leading-tight whitespace-nowrap">
                                Current Order · <span className={pricingMode === 'wholesale' ? 'text-indigo-300' : 'text-red-300'}>{pricingMode === 'wholesale' ? 'Wholesale' : 'Retail'}</span>
                            </h2>
                            <p className="text-[11px] text-red-200/90 font-checkout-mono tabular-nums leading-tight">
                                {cart.length > 0 ? `${totalQty} qty · ${cart.length} lines` : 'Ready to scan'}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                        {onHoldCart && (
                            <button
                                type="button"
                                onClick={onHoldCart}
                                disabled={cart.length === 0}
                                className="px-2 py-1 flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:bg-white/10 rounded-lg transition-colors disabled:opacity-35 whitespace-nowrap"
                                title="Hold / Park Current Cart"
                            >
                                <div className="icon-circle-pause text-xs"></div>
                                <span>Hold</span>
                            </button>
                        )}
                        {onOpenParkedModal && (
                            <button
                                type="button"
                                onClick={onOpenParkedModal}
                                className={`px-2 py-1 flex items-center gap-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                    parkedCount > 0
                                        ? 'bg-orange-500 text-white font-bold shadow-sm'
                                        : 'text-slate-300 hover:bg-white/10'
                                }`}
                                title="View Held / Parked Orders"
                            >
                                <span>{parkedCount}</span>
                            </button>
                        )}
                        {onClearCart && (
                            <button
                                type="button"
                                onClick={onClearCart}
                                onMouseEnter={() => { if (cart.length > 0) setClearConfirmHover(true); }}
                                onMouseLeave={() => setClearConfirmHover(false)}
                                disabled={cart.length === 0}
                                className="px-2 py-1 flex items-center gap-1 text-[11px] font-bold bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 hover:border-red-500 rounded-lg transition-all active:scale-95 disabled:opacity-30 disabled:pointer-events-none whitespace-nowrap"
                                title="Clear Cart (Logged in Void Audit)"
                            >
                                <div className="icon-trash-2 text-xs"></div>
                                {cart.length > 0 && <span>Clear</span>}
                            </button>
                        )}
                    </div>
                </div>

                {/* Quick Add by SKU / Barcode / Product Name */}
                {onAddItem && Array.isArray(products) && products.length > 0 && (
                    <div className="px-2.5 pt-2.5 relative shrink-0">
                        <form onSubmit={handleQuickAddSubmit} className="relative">
                            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-red-500/75">
                                <div className="icon-barcode text-xs"></div>
                            </div>
                            <input
                                type="text"
                                value={quickSearch}
                                onChange={(e) => setQuickSearch(e.target.value)}
                                placeholder="Quick add SKU, barcode, or item..."
                                className="w-full pl-8 pr-8 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder-slate-400 focus:border-red-500 focus:ring-2 focus:ring-red-500/15 focus:outline-none transition-all"
                            />
                            {quickSearch && (
                                <button
                                    type="button"
                                    onClick={() => setQuickSearch('')}
                                    aria-label="Clear quick add search"
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-red-400 hover:text-red-600 transition-colors"
                                >
                                    <div className="icon-x text-xs"></div>
                                </button>
                            )}
                        </form>
                        {quickMatches.length > 0 && (
                            <div className="mt-1 bg-white border border-red-200/80 rounded-xl shadow-lg divide-y divide-slate-100 max-h-44 overflow-y-auto z-30 relative">
                                {quickMatches.map((prod) => {
                                    const avail = typeof getBranchStock === 'function' ? getBranchStock(prod, activeBranchId) : (prod.stock || 0);
                                    const isOos = avail <= 0;
                                    const isLow = avail > 0 && avail <= 5;
                                    return (
                                        <button
                                            key={prod.id}
                                            type="button"
                                            disabled={isOos}
                                            onClick={() => {
                                                onAddItem(prod);
                                                setQuickSearch('');
                                            }}
                                            className="w-full px-3 py-2 text-left hover:bg-red-50/60 disabled:opacity-60 flex items-center justify-between gap-2 text-xs transition-colors"
                                        >
                                            <div className="min-w-0">
                                                <div className="font-bold text-slate-900 truncate">{prod.name}</div>
                                                <div className="text-[10px] font-checkout-mono flex items-center gap-1.5">
                                                    <span className="text-slate-500">{prod.sku}</span>
                                                    <span className="text-slate-300">·</span>
                                                    <span className={isOos ? 'text-red-600 font-bold' : isLow ? 'text-orange-600 font-semibold' : 'text-slate-500'}>
                                                        {isOos ? `Out of stock (${activeBranchName.split(' ')[0]})` : `${activeBranchName.split(' ')[0]}: ${avail}`}
                                                    </span>
                                                </div>
                                            </div>
                                            <span className={`font-checkout-mono tabular-nums font-bold shrink-0 ${isOos ? 'text-red-500' : 'text-emerald-700'}`}>
                                                {fmt(prod.price)}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Active Cart Lines */}
                <div className={`p-2.5 space-y-2.5 flex-1 transition-colors ${clearConfirmHover ? 'bg-red-50/40' : ''}`}>
                    {cart.length === 0 ? (
                        <div className="py-12 flex flex-col items-center justify-center text-slate-400 px-6 text-center">
                            <div className="w-16 h-16 rounded-2xl bg-red-50 shadow-sm flex items-center justify-center mb-3 border border-red-200/80">
                                <div className="icon-shopping-basket text-3xl text-red-600/85"></div>
                            </div>
                            <p className="text-xs font-bold text-slate-800">Your cart is empty</p>
                            <p className="text-[11px] text-slate-500 mt-1">Tap any product card, quick-add above, or scan a barcode</p>
                        </div>
                    ) : (
                        cart.map(item => (
                            <CartItem
                                key={item.id}
                                item={item}
                                onUpdateQuantity={handleQuantityChange}
                                onSetQuantity={(qty) => handleDirectQuantityInput(item, qty)}
                                onRemove={() => onRemoveItem ? onRemoveItem(item.id) : handleQuantityChange(item.id, -item.quantity)}
                                onToggleUnitMode={onToggleUnitMode}
                                formatPrice={formatPrice}
                            />
                        ))
                    )}
                </div>

                {/* Real-Time Discount, Tax & Payment Summary Block */}
                <div className="p-3.5 bg-white border-t border-slate-200 shrink-0 space-y-3">
                    {/* Live Cart Discount Controls */}
                    {onChangeDiscount && cart.length > 0 && (
                        <div className={`border rounded-xl p-2 space-y-2 transition-colors ${
                            activeDiscountAmount > 0 ? 'bg-red-50/50 border-red-200' : 'bg-slate-50 border-slate-200/80'
                        }`}>
                            <div className="flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowDiscountControls(prev => !prev)}
                                    className="text-[11px] font-bold text-slate-700 hover:text-red-600 flex items-center gap-1.5 transition-colors"
                                >
                                    <span className={`icon-percent text-xs ${activeDiscountAmount > 0 ? 'text-red-600' : 'text-orange-600'}`}></span>
                                    <span>
                                        {activeDiscountAmount > 0
                                            ? `Cart Discount (${discount.type === 'percent' ? `${discount.value}%` : fmt(activeDiscountAmount)})`
                                            : 'Apply Discount'}
                                    </span>
                                </button>
                                {activeDiscountAmount > 0 ? (
                                    <button
                                        type="button"
                                        onClick={() => handleDiscountTypeChange('none')}
                                        className="text-[10px] font-bold text-red-600 hover:bg-red-100 px-1.5 py-0.5 rounded transition-colors"
                                    >
                                        Clear (-{fmt(activeDiscountAmount)})
                                    </button>
                                ) : (
                                    <span className="text-[10px] font-checkout-mono text-slate-400">
                                        {showDiscountControls ? 'Hide' : 'Add % / KES'}
                                    </span>
                                )}
                            </div>

                            {showDiscountControls && (
                                <div className="flex items-center gap-1.5">
                                    <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => handleDiscountTypeChange('percent')}
                                            className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                                                discount?.type === 'percent' ? 'bg-red-600 text-white' : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                        >
                                            %
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDiscountTypeChange('fixed')}
                                            className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                                                discount?.type === 'fixed' ? 'bg-red-600 text-white' : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                        >
                                            KES
                                        </button>
                                    </div>
                                    <input
                                        type="number"
                                        min="0"
                                        max={discount?.type === 'percent' ? '100' : String(Math.round(grossSubtotal))}
                                        step={discount?.type === 'percent' ? '1' : '5'}
                                        placeholder={discount?.type === 'fixed' ? 'Amount (KES)' : 'Percent (%)'}
                                        value={discount?.value || ''}
                                        onChange={(e) => handleDiscountValueChange(e.target.value)}
                                        className="flex-1 min-w-0 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-checkout-mono font-bold text-slate-900 focus:border-red-500 outline-none"
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {/* Peak-Hour Auto Promos & Coupon Input (F8) */}
                    {cart.length > 0 && (
                        <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl px-2.5 py-1.5 space-y-1">
                            <div className="flex items-center gap-1.5">
                                <span className="icon-ticket text-xs text-emerald-700 shrink-0"></span>
                                <input
                                    id="cart-coupon-input"
                                    type="text"
                                    value={activeCoupon}
                                    onChange={(e) => updateCoupon(e.target.value.toUpperCase())}
                                    placeholder="Coupon code (e.g. FRESH100 · F8)"
                                    className="flex-1 min-w-0 bg-white border border-emerald-200 rounded-lg px-2 py-1 text-[11px] font-checkout-mono font-bold text-slate-900 uppercase outline-none focus:border-emerald-600"
                                />
                                {activeCoupon && (
                                    <button
                                        type="button"
                                        onClick={() => updateCoupon('')}
                                        className="px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 rounded cursor-pointer"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                            {computedPromo.appliedPromos.length > 0 && (
                                <div className="space-y-0.5">
                                    {computedPromo.appliedPromos.map(p => (
                                        <div key={p.id} className="flex justify-between text-[11px] font-bold text-emerald-800">
                                            <span className="truncate">Auto Promo: {p.name}</span>
                                            <span className="font-checkout-mono shrink-0 ml-2">-{fmt(p.amount)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {computedPromo.couponError && (
                                <div className="text-[10px] font-semibold text-rose-700">{computedPromo.couponError}</div>
                            )}
                        </div>
                    )}

                    {/* Real-Time Tax Breakdown */}
                    <div className="space-y-1.5 text-xs font-medium bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                        {activeDiscountAmount > 0 && (
                            <>
                                <div className="flex justify-between text-slate-500">
                                    <span>Gross Subtotal</span>
                                    <span className="font-checkout-mono tabular-nums">{fmt(grossSubtotal)}</span>
                                </div>
                                <div className="flex justify-between text-red-600 font-semibold">
                                    <span>Discount &amp; Promos</span>
                                    <span className="font-checkout-mono tabular-nums">-{fmt(activeDiscountAmount)}</span>
                                </div>
                            </>
                        )}
                        <div className="flex justify-between text-slate-600">
                            <span>Net Taxable</span>
                            <span className="font-checkout-mono tabular-nums font-semibold text-slate-800">{fmt(netTaxable)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                            <span>VAT (Code A 16%)</span>
                            <span className="font-checkout-mono tabular-nums font-semibold text-slate-800">{fmt(vatAmount)}</span>
                        </div>
                        {zeroRatedGross > 0 && (
                            <div className="flex justify-between text-sky-700">
                                <span>Zero Rated (Code Z 0%)</span>
                                <span className="font-checkout-mono tabular-nums font-semibold">{fmt(zeroRatedGross)}</span>
                            </div>
                        )}
                        {exemptGross > 0 && (
                            <div className="flex justify-between text-emerald-700">
                                <span>VAT Exempt (Code E)</span>
                                <span className="font-checkout-mono tabular-nums font-semibold">{fmt(exemptGross)}</span>
                            </div>
                        )}
                        {cart.length > 0 && (
                            <div className="flex justify-between text-emerald-700">
                                <span>Loyalty Points</span>
                                <span className="font-checkout-mono tabular-nums font-bold">+{Math.floor(grandTotal / 100)} pts</span>
                            </div>
                        )}
                    </div>

                    {/* Total Due */}
                    <div className="bg-slate-900 border border-red-900/40 text-white rounded-xl px-3.5 py-2.5 flex justify-between items-center shadow-sm">
                        <span className="font-bold text-red-300 text-xs">Total Due</span>
                        <span className="font-extrabold font-checkout-mono tabular-nums text-xl text-white tracking-tight leading-none">
                            {fmt(grandTotal)}
                        </span>
                    </div>

                    {/* PAYMENT BUTTONS */}
                    <div className="grid grid-cols-3 gap-1.5">
                        <button
                            id="drawer-btn"
                            type="button"
                            onClick={onOpenDrawer}
                            aria-expanded={Boolean(isDrawerOpen)}
                            className={`group col-span-1 h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all duration-200 active:scale-95 border-b-2 shadow-sm ${
                                isDrawerOpen
                                    ? 'bg-emerald-700 text-white border-emerald-900 ring-2 ring-emerald-400/70'
                                    : 'bg-slate-800 hover:bg-slate-900 text-white border-slate-950'
                            }`}
                        >
                            <div
                                className={`icon-archive text-sm transition-transform duration-200 ${
                                    isDrawerOpen ? 'translate-y-0.5 text-emerald-200' : 'group-hover:translate-y-0.5'
                                }`}
                            ></div>
                            <span className="text-[10px] font-semibold">Drawer</span>
                        </button>
                        {paymentMethodsList.map(m => (
                            <button
                                key={m.id}
                                type="button"
                                onClick={() => onQuickPayment && onQuickPayment(m.id)}
                                disabled={cart.length === 0}
                                className={`col-span-1 h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed border-b-2 shadow-sm ${resolveBtnStyle(m.id)}`}
                            >
                                <div className={`icon-${m.icon} text-sm`}></div>
                                <span className="text-[10px] font-bold">{m.name}</span>
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => onQuickPayment && onQuickPayment('split')}
                            disabled={cart.length === 0}
                            className="col-span-1 h-11 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white border-b-2 border-cyan-800 flex flex-col items-center justify-center gap-0.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed shadow-sm"
                        >
                            <div className="icon-split text-sm"></div>
                            <span className="text-[10px] font-bold">Split</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
