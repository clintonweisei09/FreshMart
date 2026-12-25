class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">Something went wrong</h1>
            <p className="text-gray-600 mb-4">We're sorry, but something unexpected happened.</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-black text-white rounded-lg"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function App() {
    // Core Data State - Initialized from Storage, enriched with wholesale/UOM/VAT/branch fields, synced with server
    const normalizeCatalogList = React.useCallback((list) => {
        if (!Array.isArray(list) || list.length === 0) return PRODUCTS;
        return list.map(item => (typeof enrichProductFields === 'function' ? enrichProductFields(item) : item));
    }, []);

    const [products, setProducts] = React.useState(() => {
        const stored = getStoredData(STORAGE_KEYS.PRODUCTS, null);
        if (!Array.isArray(stored) || stored.length === 0) return PRODUCTS;
        const existingIds = new Set(stored.map(p => String(p.id)));
        const newCatalogItems = PRODUCTS.filter(p => !existingIds.has(String(p.id)));
        const combined = newCatalogItems.length > 0 ? [...stored, ...newCatalogItems] : stored;
        return combined.map(item => (typeof enrichProductFields === 'function' ? enrichProductFields(item) : item));
    });
    const [customers, setCustomers] = React.useState(() => getStoredData(STORAGE_KEYS.CUSTOMERS, CUSTOMERS));
    const [history, setHistory] = React.useState(() => getStoredData(STORAGE_KEYS.HISTORY, []));
    const [drawerDenominations, setDrawerDenominations] = React.useState(() => {
        const storedDenoms = getStoredData(STORAGE_KEYS.DRAWER_DENOMINATIONS, null);
        if (storedDenoms && typeof storedDenoms === 'object') return storedDenoms;
        const legacyCash = Number(getStoredData(STORAGE_KEYS.CASH_DRAWER, 0)) || 0;
        if (legacyCash > 0 && typeof applyCashDeltaToDenominations === 'function') {
            return applyCashDeltaToDenominations(DEFAULT_DRAWER_DENOMINATIONS, legacyCash);
        }
        return { ...DEFAULT_DRAWER_DENOMINATIONS };
    });
    const [cashDrawerTotal, setCashDrawerTotal] = React.useState(() => {
        const storedDenoms = getStoredData(STORAGE_KEYS.DRAWER_DENOMINATIONS, null);
        if (storedDenoms && typeof storedDenoms === 'object') {
            return calculateDrawerTotalFromDenominations(storedDenoms);
        }
        const legacyCash = Number(getStoredData(STORAGE_KEYS.CASH_DRAWER, 0)) || 0;
        return calculateDrawerTotalFromDenominations(DEFAULT_DRAWER_DENOMINATIONS) + Math.max(0, legacyCash);
    });
    const [bankTotal, setBankTotal] = React.useState(() => getStoredData(STORAGE_KEYS.BANK_TOTAL, 50000));
    const [salesTotals, setSalesTotals] = React.useState(() => getStoredData(STORAGE_KEYS.SALES_TOTALS, {
        grossTotalSales: 0,
        totalRefunds: 0,
        netTotalSales: 0,
        totalSalesCount: 0,
        cashTotal: 0,
        mpesaTotal: 0,
        cardTotal: 0,
        bankTotal: 0,
        creditTotal: 0,
        todayTotalSales: 0,
        todaySalesCount: 0,
        todayDate: new Date().toISOString().slice(0, 10),
        lastSaleId: '',
        lastSaleAmount: 0,
        lastSaleAt: '',
        updatedAt: ''
    }));
    const [transfers, setTransfers] = React.useState(() => getStoredData(STORAGE_KEYS.TRANSFERS, []));
    const [suppliers, setSuppliers] = React.useState(() => getStoredData(STORAGE_KEYS.SUPPLIERS, SUPPLIERS_LIST));
    const [purchaseOrders, setPurchaseOrders] = React.useState(() => getStoredData(STORAGE_KEYS.PURCHASE_ORDERS, []));
    const [expenses, setExpenses] = React.useState(() => getStoredData(STORAGE_KEYS.EXPENSES, typeof DEFAULT_EXPENSES !== 'undefined' ? DEFAULT_EXPENSES : []));
    const [debtors, setDebtors] = React.useState(() => getStoredData(STORAGE_KEYS.DEBTORS, typeof DEFAULT_DEBTORS !== 'undefined' ? DEFAULT_DEBTORS : []));

    // Branch & Wholesale Pricing Mode
    const [activeBranchId, setActiveBranchId] = React.useState(() => getStoredData(STORAGE_KEYS.ACTIVE_BRANCH, 'L1'));
    const [pricingMode, setPricingMode] = React.useState(() => getStoredData(STORAGE_KEYS.PRICING_MODE, 'retail'));

    const branchList = typeof BRANCHES !== 'undefined' ? BRANCHES : [
        { id: 'L1', name: 'Main Store (CBD)', code: 'CBD-01' },
        { id: 'L2', name: 'Warehouse A', code: 'WHS-01' },
        { id: 'L3', name: 'Westlands Branch', code: 'WST-01' }
    ];
    const activeBranch = branchList.find(b => b.id === activeBranchId) || branchList[0];

    // UI State
    const [currentUser, setCurrentUser] = React.useState(null);
    const [activeTab, setActiveTab] = React.useState('pos');
    const [navHistory, setNavHistory] = React.useState([]);
    const [currency, setCurrency] = React.useState('KES');
    const [currentTime, setCurrentTime] = React.useState(new Date());

    // POS State
    const [cart, setCart] = React.useState([]);
    const [cartDiscount, setCartDiscount] = React.useState({ type: 'none', value: '' });
    const [couponCode, setCouponCode] = React.useState('');
    const [promoRules, setPromoRules] = React.useState(() =>
        window.promoEngine ? window.promoEngine.loadPromotionsLocal() : []
    );
    const [zReportAlert, setZReportAlert] = React.useState(null);
    const [selectedCategory, setSelectedCategory] = React.useState('all');
    const [searchQuery, setSearchQuery] = React.useState('');
    const [selectedCustomer, setSelectedCustomer] = React.useState(null);
    const [currentTransaction, setCurrentTransaction] = React.useState(null);
    const [offlineMode, setOfflineMode] = React.useState(false);

    // Modals & Popups
    const [showPayment, setShowPayment] = React.useState(false);
    const [paymentInitialMethod, setPaymentInitialMethod] = React.useState('cash');
    const [successMsg, setSuccessMsg] = React.useState(null);
    const [showDrawerModal, setShowDrawerModal] = React.useState(false);
    const [showScanner, setShowScanner] = React.useState(false);
    const [showEmergency, setShowEmergency] = React.useState(false);
    const [showReceiptPopup, setShowReceiptPopup] = React.useState(false);
    const [lastAutoPrintInfo, setLastAutoPrintInfo] = React.useState(null);
    const [viewingCustomer, setViewingCustomer] = React.useState(null);
    const [showLookup, setShowLookup] = React.useState(false);
    const [lookupInitialScan, setLookupInitialScan] = React.useState(null);
    const [showBarcodeModal, setShowBarcodeModal] = React.useState(false);
    const [barcodeModalIds, setBarcodeModalIds] = React.useState(null);
    const [inspectingProduct, setInspectingProduct] = React.useState(null);
    const [showMobileCart, setShowMobileCart] = React.useState(false);
    const [showMobileMenu, setShowMobileMenu] = React.useState(false);
    const [showLowStockModal, setShowLowStockModal] = React.useState(false);
    const [lowStockThreshold, setLowStockThreshold] = React.useState(() => getStoredData('pos_low_stock_threshold', 20));
    const [parkedCarts, setParkedCarts] = React.useState(() => getStoredData(STORAGE_KEYS.PARKED_CARTS, []));
    const [voidLogs, setVoidLogs] = React.useState(() => getStoredData(STORAGE_KEYS.VOID_LOGS, []));
    const [activeShift, setActiveShift] = React.useState(() => getStoredData(STORAGE_KEYS.ACTIVE_SHIFT, null));
    const [showShortcutsModal, setShowShortcutsModal] = React.useState(false);
    const [accessNotice, setAccessNotice] = React.useState(null);
    const [darkMode, setDarkMode] = React.useState(() => {
        try { return localStorage.getItem('smartshop_theme') === 'dark'; } catch { return false; }
    });
    const searchInputRef = React.useRef(null);

    React.useEffect(() => {
        const rootEl = document.documentElement;
        if (darkMode) rootEl.classList.add('dark');
        else rootEl.classList.remove('dark');
        try { localStorage.setItem('smartshop_theme', darkMode ? 'dark' : 'light'); } catch {}
    }, [darkMode]);
    const [shiftHistory, setShiftHistory] = React.useState(() => getStoredData(STORAGE_KEYS.SHIFT_HISTORY, []));
    const [showParkedModal, setShowParkedModal] = React.useState(false);
    const [refundingTx, setRefundingTx] = React.useState(null);
    const [showShiftModal, setShowShiftModal] = React.useState(false);
    const [weightPromptProduct, setWeightPromptProduct] = React.useState(null);
    const [lastSyncedAt, setLastSyncedAt] = React.useState(null);
    const cartScrollRef = React.useRef(null);
    const hasHydratedServerRef = React.useRef(false);
    const suppressNextSyncRef = React.useRef(false);

    const applyServerStateSnapshot = React.useCallback((res) => {
        const s = res?.state;
        if (!s || typeof s !== 'object' || Object.keys(s).length === 0) return;
        suppressNextSyncRef.current = true;
        if (Array.isArray(s.products) && s.products.length > 0) {
            const existingIds = new Set(s.products.map(p => String(p.id)));
            const missingDefaults = PRODUCTS.filter(p => !existingIds.has(String(p.id)));
            const mergedProducts = missingDefaults.length > 0 ? [...s.products, ...missingDefaults] : s.products;
            setProducts(normalizeCatalogList(mergedProducts));
        }
        if (Array.isArray(s.customers)) setCustomers(s.customers);
        if (Array.isArray(s.history)) setHistory(s.history);
        if (Array.isArray(s.suppliers)) setSuppliers(s.suppliers);
        if (Array.isArray(s.purchaseOrders)) setPurchaseOrders(s.purchaseOrders);
        if (Array.isArray(s.transfers)) setTransfers(s.transfers);
        if (Array.isArray(s.expenses)) setExpenses(s.expenses);
        if (Array.isArray(s.debtors)) setDebtors(s.debtors);
        if (Array.isArray(s.parkedCarts)) setParkedCarts(s.parkedCarts);
        if (Array.isArray(s.voidLogs)) setVoidLogs(s.voidLogs);
        if (Array.isArray(s.shiftHistory)) setShiftHistory(s.shiftHistory);
        if (s.activeShift !== undefined) setActiveShift(s.activeShift);
        if (s.drawerDenominations) setDrawerDenominations(s.drawerDenominations);
        if (typeof s.bankTotal === 'number') setBankTotal(s.bankTotal);
        if (s.salesTotals && typeof s.salesTotals === 'object') setSalesTotals(s.salesTotals);
        if (typeof s.lowStockThreshold === 'number') setLowStockThreshold(s.lowStockThreshold);
        if (s.activeBranchId) setActiveBranchId(s.activeBranchId);
        if (s.pricingMode) setPricingMode(s.pricingMode);
        if (res.updatedAt) setLastSyncedAt(res.updatedAt);
    }, [normalizeCatalogList]);

    // Hydrate from Shared Server SQLite POS Ledger once staff session token is active
    React.useEffect(() => {
        if (!currentUser) return;
        let mounted = true;
        if (typeof fetchServerPosState !== 'function') {
            hasHydratedServerRef.current = true;
            return;
        }
        fetchServerPosState().then((res) => {
            if (!mounted) return;
            applyServerStateSnapshot(res);
            hasHydratedServerRef.current = true;
        });
        return () => { mounted = false; };
    }, [currentUser, applyServerStateSnapshot]);

    // Helper to build synced server payload
    const buildSyncPayload = React.useCallback(() => ({
        products,
        customers,
        history,
        suppliers,
        purchaseOrders,
        transfers,
        expenses,
        debtors,
        parkedCarts,
        voidLogs,
        shiftHistory,
        activeShift,
        drawerDenominations,
        bankTotal,
        lowStockThreshold,
        activeBranchId,
        pricingMode
    }), [
        products, customers, history, suppliers, purchaseOrders, transfers,
        expenses, debtors, parkedCarts, voidLogs, shiftHistory, activeShift,
        drawerDenominations, bankTotal, lowStockThreshold, activeBranchId, pricingMode
    ]);

    // Debounced push to shared server state (with optimistic conflict check)
    React.useEffect(() => {
        if (!currentUser || !hasHydratedServerRef.current || offlineMode || typeof pushServerPosState !== 'function') return;
        if (suppressNextSyncRef.current) {
            suppressNextSyncRef.current = false;
            return;
        }
        const timer = setTimeout(() => {
            pushServerPosState(buildSyncPayload(), currentUser?.name || 'POS-001').then((res) => {
                if (res?.updatedAt) setLastSyncedAt(res.updatedAt);
                if (res?.conflict && typeof fetchServerPosState === 'function') {
                    fetchServerPosState().then((latest) => {
                        if (latest) applyServerStateSnapshot(latest);
                    });
                }
            });
        }, 800);
        return () => clearTimeout(timer);
    }, [buildSyncPayload, offlineMode, currentUser, applyServerStateSnapshot]);

    const handleManualSync = async () => {
        if (typeof pushServerPosState !== 'function') return;
        const res = await pushServerPosState(buildSyncPayload(), currentUser?.name || 'POS-001', { force: true });
        if (res?.updatedAt) {
            setLastSyncedAt(res.updatedAt);
            setSuccessMsg({ title: 'Server Sync Complete', subtext: 'All branches, sales, and inventory records synced.' });
            setTimeout(() => setSuccessMsg(null), 2200);
        }
    };

    React.useEffect(() => {
        setStoredData('pos_low_stock_threshold', lowStockThreshold);
    }, [lowStockThreshold]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.PARKED_CARTS, parkedCarts);
    }, [parkedCarts]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.VOID_LOGS, voidLogs);
    }, [voidLogs]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.ACTIVE_SHIFT, activeShift);
    }, [activeShift]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.SHIFT_HISTORY, shiftHistory);
    }, [shiftHistory]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.EXPENSES, expenses);
    }, [expenses]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.DEBTORS, debtors);
    }, [debtors]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.ACTIVE_BRANCH, activeBranchId);
    }, [activeBranchId]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.PRICING_MODE, pricingMode);
    }, [pricingMode]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.SALES_TOTALS, salesTotals);
    }, [salesTotals]);

    React.useEffect(() => {
        const onSynced = (e) => {
            if (e?.detail?.state) {
                applyServerStateSnapshot(e.detail);
            }
        };
        window.addEventListener('freshmart-state-synced', onSynced);
        return () => window.removeEventListener('freshmart-state-synced', onSynced);
    }, [applyServerStateSnapshot]);

    React.useEffect(() => {
        if (currentUser && !activeShift) {
            setActiveShift({
                id: 'SHF-' + Date.now().toString().slice(-6),
                cashierName: currentUser.name,
                cashierId: currentUser.id,
                openedAt: new Date().toISOString(),
                openingFloat: cashDrawerTotal,
                salesCount: 0,
                cashSalesTotal: 0,
                mpesaSalesTotal: 0,
                cardSalesTotal: 0,
                bankSalesTotal: 0,
                creditSalesTotal: 0,
                grossSalesTotal: 0,
                payInsTotal: 0,
                safeDropsTotal: 0,
                refundsTotal: 0,
                cashRefundsTotal: 0
            });
        }
    }, [currentUser, activeShift]);

    const lowStockItems = products.filter(p => (
        typeof getBranchStock === 'function' ? getBranchStock(p, activeBranchId) : (p.stock || 0)
    ) < lowStockThreshold);
    const hasOutOfStockItems = lowStockItems.some(p => (
        typeof getBranchStock === 'function' ? getBranchStock(p, activeBranchId) : (p.stock || 0)
    ) <= 0);

    const handleUpdateLowStockThreshold = (nextVal) => {
        const clamped = Math.max(1, Math.min(9999, parseInt(nextVal, 10) || 1));
        setLowStockThreshold(clamped);
    };

    const applyBranchStockDelta = React.useCallback((itemsDelta, targetBranchId) => {
        const branchKey = targetBranchId || activeBranchId || 'L1';
        setProducts(prevProducts => prevProducts.map(p => {
            const match = itemsDelta.find(d => d.id === p.id);
            if (!match) return p;
            const currentBranchVal = typeof getBranchStock === 'function'
                ? getBranchStock(p, branchKey)
                : (Number(p.stock) || 0);
            const nextBranchVal = Math.max(0, Math.round((currentBranchVal + Number(match.delta || 0)) * 1000) / 1000);
            const nextBranchStock = {
                L1: typeof getBranchStock === 'function' ? getBranchStock(p, 'L1') : (p.stock || 0),
                L2: typeof getBranchStock === 'function' ? getBranchStock(p, 'L2') : 0,
                L3: typeof getBranchStock === 'function' ? getBranchStock(p, 'L3') : 0,
                ...(p.branchStock || {}),
                [branchKey]: nextBranchVal
            };
            return {
                ...p,
                branchStock: nextBranchStock,
                stock: nextBranchStock[activeBranchId] ?? nextBranchVal
            };
        }));
    }, [activeBranchId]);

    const handleSwitchBranch = (nextBranchId) => {
        setActiveBranchId(nextBranchId);
        setProducts(prev => prev.map(p => ({
            ...p,
            stock: typeof getBranchStock === 'function' ? getBranchStock(p, nextBranchId) : (p.stock || 0)
        })));
        const nextB = branchList.find(b => b.id === nextBranchId);
        if (nextB) {
            setSuccessMsg({ title: 'Branch Switched', subtext: `Register stock & inventory synced to ${nextB.name}.` });
            setTimeout(() => setSuccessMsg(null), 2200);
        }
    };

    const handleRestockProduct = (productId, amount) => {
        applyBranchStockDelta([{ id: productId, delta: amount }], activeBranchId);
        setSuccessMsg({ title: 'Stock Replenished', subtext: `Added +${amount} units to ${activeBranch.name}.` });
        setTimeout(() => setSuccessMsg(null), 2500);
    };

    // Persistence Effects
    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.PRODUCTS, products);
    }, [products]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.HISTORY, history);
    }, [history]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.DRAWER_DENOMINATIONS, drawerDenominations);
        const syncedTotal = calculateDrawerTotalFromDenominations(drawerDenominations);
        setCashDrawerTotal(syncedTotal);
        setStoredData(STORAGE_KEYS.CASH_DRAWER, syncedTotal);
    }, [drawerDenominations]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.BANK_TOTAL, bankTotal);
    }, [bankTotal]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.CUSTOMERS, customers);
    }, [customers]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.TRANSFERS, transfers);
    }, [transfers]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.SUPPLIERS, suppliers);
    }, [suppliers]);

    React.useEffect(() => {
        setStoredData(STORAGE_KEYS.PURCHASE_ORDERS, purchaseOrders);
    }, [purchaseOrders]);

    // Clock effect
    React.useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    // Helper to dynamically recalculate cart line pricing (Retail/Wholesale/Pack)
    const repriceCartLine = React.useCallback((item, nextQty, mode = pricingMode, nextUnitMode = item.unitMode || 'unit') => {
        if (typeof getEffectiveUnitPrice !== 'function') {
            return { ...item, quantity: nextQty, unitMode: nextUnitMode };
        }
        const pricing = getEffectiveUnitPrice(item, nextQty, mode, nextUnitMode);
        return {
            ...item,
            quantity: nextQty,
            unitMode: nextUnitMode,
            price: pricing.unitPrice,
            retailUnitPrice: pricing.retailUnit,
            isWholesaleApplied: pricing.isWholesaleApplied,
            stockUnitsPerQty: pricing.stockUnitsPerQty
        };
    }, [pricingMode]);

    // Reprice existing cart whenever cashier switches Retail <-> Wholesale pricing mode
    const handleSetPricingMode = (nextMode) => {
        setPricingMode(nextMode);
        setCart(prev => prev.map(item => repriceCartLine(item, item.quantity, nextMode, item.unitMode || 'unit')));
    };

    // Add to Cart handler (opens WeightModal for weighed scale items unless weight already parsed)
    const addToCart = React.useCallback((product, forcedWeightKg = null) => {
        if (typeof playBeep === 'function') playBeep();
        const availStock = typeof getBranchStock === 'function'
            ? getBranchStock(product, activeBranchId)
            : (Number(product.stock) || 0);

        if (availStock <= 0) {
            setSuccessMsg({ title: 'Out of Stock', subtext: `${product.name} has 0 stock in ${activeBranch.name}.` });
            setTimeout(() => setSuccessMsg(null), 2000);
            return;
        }

        if (product.isWeighed && forcedWeightKg == null) {
            setWeightPromptProduct(product);
            return;
        }

        if (availStock < lowStockThreshold) {
            setSuccessMsg({ title: 'Low Stock Warning', subtext: `Only ${availStock} units left in ${activeBranch.name}.` });
            setTimeout(() => setSuccessMsg(null), 1800);
        }

        const qtyStep = forcedWeightKg != null ? forcedWeightKg : 1;
        setCart(prev => {
            const existing = prev.find(item => item.id === product.id);
            if (existing) {
                const nextQty = Math.round((existing.quantity + qtyStep) * 1000) / 1000;
                const stockNeed = nextQty * (existing.stockUnitsPerQty || 1);
                if (stockNeed > availStock) {
                    setSuccessMsg({ title: 'Max Branch Stock Reached', subtext: `Only ${availStock} units available in ${activeBranch.name}.` });
                    setTimeout(() => setSuccessMsg(null), 1600);
                    return prev;
                }
                return prev.map(item =>
                    item.id === product.id ? repriceCartLine(item, nextQty, pricingMode, item.unitMode || 'unit') : item
                );
            }
            const pricedItem = repriceCartLine(product, qtyStep, pricingMode, 'unit');
            return [pricedItem, ...prev];
        });

        if (cartScrollRef.current) {
            cartScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, [activeBranchId, activeBranch.name, lowStockThreshold, pricingMode, repriceCartLine]);

    const canGlobalBarcodeScan = Boolean(
        currentUser &&
        activeTab === 'pos' &&
        !showPayment &&
        !showLookup &&
        !showScanner &&
        !showDrawerModal &&
        !showShiftModal &&
        !showParkedModal &&
        !showBarcodeModal &&
        !showLowStockModal &&
        !showReceiptPopup &&
        !showEmergency &&
        !viewingCustomer &&
        !inspectingProduct &&
        !weightPromptProduct &&
        !refundingTx
    );
    const canGlobalBarcodeScanRef = React.useRef(canGlobalBarcodeScan);
    canGlobalBarcodeScanRef.current = canGlobalBarcodeScan;

    // Global Hardware Barcode Scanner Listener (Supports EAN-13 Weighted Scale Barcodes + Standard SKU/Barcode)
    React.useEffect(() => {
        let buffer = '';
        let lastCharTime = 0;

        const handleGlobalKeyDown = (e) => {
            if (!e || typeof e.key !== 'string') return;
            if (!canGlobalBarcodeScanRef.current) {
                buffer = '';
                return;
            }
            const targetTag = e.target?.tagName || '';
            const isInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT' || Boolean(e.target?.isContentEditable);
            if (isInput) return;

            const now = Date.now();
            const timeDelta = now - lastCharTime;
            lastCharTime = now;

            if (timeDelta > 150) {
                buffer = '';
            }

            if (e.key === 'Enter') {
                const scannedCode = buffer.trim();
                if (scannedCode.length >= 2) {
                    // 0. Check Supermarket Info QR / eTIMS Verification QR
                    if (typeof parseSupermarketQrPayload === 'function') {
                        const qrParsed = parseSupermarketQrPayload(scannedCode);
                        if (qrParsed) {
                            e.preventDefault();
                            setLookupInitialScan(scannedCode);
                            setShowLookup(true);
                            if (typeof playBeep === 'function') playBeep();
                            buffer = '';
                            return;
                        }
                    }

                    // 1. Check EAN-13 Weighted Scale Barcode (Prefix 20/21)
                    if (typeof parseWeightedScaleBarcode === 'function') {
                        const scaleMatch = parseWeightedScaleBarcode(scannedCode, products);
                        if (scaleMatch) {
                            e.preventDefault();
                            addToCart(scaleMatch.product, scaleMatch.weightKg);
                            if (typeof playBeep === 'function') playBeep();
                            setSuccessMsg({
                                title: 'Scale Barcode Scanned',
                                subtext: `${scaleMatch.weightKg} Kg ${scaleMatch.product.name} added.`
                            });
                            setTimeout(() => setSuccessMsg(null), 2500);
                            buffer = '';
                            return;
                        }
                    }

                    // 2. Standard Barcode / SKU Lookup
                    const matched = products.find(p =>
                        (p.barcode && String(p.barcode).trim() === scannedCode) ||
                        (p.sku && String(p.sku).trim().toLowerCase() === scannedCode.toLowerCase()) ||
                        String(p.id).trim() === scannedCode
                    );

                    if (matched) {
                        e.preventDefault();
                        addToCart(matched);
                        if (typeof playBeep === 'function') playBeep();
                        setSuccessMsg({
                            title: 'Hardware Barcode Scanned',
                            subtext: `${matched.name} added to cart.`
                        });
                        setTimeout(() => setSuccessMsg(null), 2500);
                        buffer = '';
                        return;
                    } else if (!isInput) {
                        e.preventDefault();
                        setSuccessMsg({
                            title: 'Barcode Not in Catalog',
                            subtext: `Scanned code "${scannedCode}" was not found.`
                        });
                        setTimeout(() => setSuccessMsg(null), 3000);
                        setShowLookup(true);
                        buffer = '';
                        return;
                    }
                }
                buffer = '';
            } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                buffer += e.key;
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [products, addToCart]);

    // Filter products
    const filteredProducts = products.filter(p => {
        const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
        const q = searchQuery.toLowerCase();
        const matchesSearch =
            (p.name && String(p.name).toLowerCase().includes(q)) ||
            (p.sku && String(p.sku).toLowerCase().includes(q)) ||
            (p.barcode && String(p.barcode).toLowerCase().includes(q));
        return matchesCategory && matchesSearch;
    });

    // Unified Per-Item VAT + Real-Time Discount Engine (A 16%, Z 0%, E Exempt)
    const grossCartTotal = React.useMemo(
        () => cart.reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 0), 0),
        [cart]
    );

    const cartDiscountAmount = React.useMemo(() => {
        const raw = Math.max(0, parseFloat(cartDiscount?.value) || 0);
        if (!cartDiscount || cartDiscount.type === 'none' || raw <= 0 || grossCartTotal <= 0) return 0;
        if (cartDiscount.type === 'percent') {
            return Math.round((grossCartTotal * (Math.min(100, raw) / 100)) * 100) / 100;
        }
        return Math.min(grossCartTotal, Math.round(raw * 100) / 100);
    }, [cartDiscount, grossCartTotal]);

    const promoSummary = React.useMemo(() => {
        if (typeof window !== 'undefined' && window.promoEngine) {
            return window.promoEngine.evaluateCartPromotions(cart, promoRules, couponCode);
        }
        return { totalPromoDiscount: 0, appliedPromos: [], couponApplied: null, couponError: '' };
    }, [cart, promoRules, couponCode]);

    const effectiveDiscountAmount = Math.min(
        grossCartTotal,
        Math.round((cartDiscountAmount + Number(promoSummary.totalPromoDiscount || 0)) * 100) / 100
    );

    const taxSummary = React.useMemo(() => (
        typeof calculateCartTaxSummary === 'function'
            ? calculateCartTaxSummary(cart, effectiveDiscountAmount)
            : {
                grossSubtotal: grossCartTotal,
                discountApplied: effectiveDiscountAmount,
                netSubtotal: Math.max(0, grossCartTotal - effectiveDiscountAmount) / 1.16,
                taxAmount: (Math.max(0, grossCartTotal - effectiveDiscountAmount) * 0.16) / 1.16,
                finalTotal: Math.max(0, grossCartTotal - effectiveDiscountAmount),
                byClass: {}
            }
    ), [cart, effectiveDiscountAmount, grossCartTotal]);

    React.useEffect(() => {
        const onPromosUpdated = (e) => {
            if (Array.isArray(e?.detail)) setPromoRules(e.detail);
        };
        window.addEventListener('freshmart-promos-updated', onPromosUpdated);
        return () => window.removeEventListener('freshmart-promos-updated', onPromosUpdated);
    }, []);

    React.useEffect(() => {
        if (!currentUser) return;
        if (window.opsSync) {
            window.opsSync.opsFetchFromServer('promotions').then(data => {
                if (Array.isArray(data) && data.length > 0) {
                    setPromoRules(data);
                    try { localStorage.setItem('freshmart_promotions_v1', JSON.stringify(data)); } catch {}
                }
            }).catch(() => {});
        }
        const checkZAlert = () => {
            const headers = typeof getAuthHeaders === 'function' ? getAuthHeaders({ Accept: 'application/json' }) : {};
            if (!headers.Authorization) return;
            fetch('/api/alerts/zreport-check', { headers })
                .then(r => r.json())
                .then(j => { if (j?.success) setZReportAlert(j); })
                .catch(() => {});
        };
        checkZAlert();
        const iv = setInterval(checkZAlert, 180000);
        return () => clearInterval(iv);
    }, [currentUser]);

    const cartTotal = taxSummary.netSubtotal;
    const taxAmount = taxSummary.taxAmount;
    const grandTotal = taxSummary.finalTotal;

    // Currency Formatter
    const formatPrice = React.useCallback((amount) => {
        if (currency === 'USD') {
            return `$${(amount / 130).toFixed(2)}`;
        }
        return formatCurrency(amount);
    }, [currency]);

    // Inventory Handlers
    const handleAddProduct = (newProduct) => {
        const normalized = typeof enrichProductFields === 'function' ? enrichProductFields(newProduct) : newProduct;
        setProducts(prev => [normalized, ...prev]);
        setSuccessMsg({ title: 'Product Added', subtext: `${normalized.name} added to catalog.` });
        setTimeout(() => setSuccessMsg(null), 2000);
    };

    const handleUpdateProduct = (updatedProduct) => {
        const normalized = typeof enrichProductFields === 'function' ? enrichProductFields(updatedProduct) : updatedProduct;
        setProducts(prev => prev.map(p => p.id === normalized.id ? normalized : p));
        setSuccessMsg({ title: 'Product Updated', subtext: `${normalized.name} details saved.` });
        setTimeout(() => setSuccessMsg(null), 2000);
    };

    const handleDeleteProduct = (productId) => {
        setProducts(prev => prev.filter(p => p.id !== productId));
        setSuccessMsg({ title: 'Product Removed', subtext: 'Item deleted from inventory.' });
        setTimeout(() => setSuccessMsg(null), 2000);
    };

    const handleAddCustomer = (newCustomer) => {
        setCustomers(prev => [newCustomer, ...prev]);
        setSuccessMsg({ title: 'Customer Registered', subtext: `${newCustomer.name} (${newCustomer.accountType}) saved.` });
        setTimeout(() => setSuccessMsg(null), 2200);
    };

    const updateQuantity = (productId, delta) => {
        setCart(prev => prev.map(item => {
            if (item.id === productId) {
                const product = products.find(p => p.id === productId) || item;
                const availStock = typeof getBranchStock === 'function' ? getBranchStock(product, activeBranchId) : (product.stock || 0);
                const newQty = Math.round((item.quantity + delta) * 1000) / 1000;
                if (newQty <= 0) return null;
                if (newQty * (item.stockUnitsPerQty || 1) > availStock) return item;
                return repriceCartLine(item, newQty, pricingMode, item.unitMode || 'unit');
            }
            return item;
        }).filter(Boolean));
    };

    const setItemQuantity = (productId, exactQty) => {
        const cleanQty = Math.round(Number(exactQty || 0) * 1000) / 1000;
        if (cleanQty <= 0) {
            setCart(prev => prev.filter(item => item.id !== productId));
            return;
        }
        setCart(prev => prev.map(item => {
            if (item.id !== productId) return item;
            const product = products.find(p => p.id === productId) || item;
            const availStock = typeof getBranchStock === 'function' ? getBranchStock(product, activeBranchId) : (product.stock || 0);
            const maxAllowed = Math.floor((availStock / Math.max(1, item.stockUnitsPerQty || 1)) * 1000) / 1000;
            const cappedQty = Math.min(cleanQty, maxAllowed);
            if (cappedQty <= 0) return item;
            return repriceCartLine(item, cappedQty, pricingMode, item.unitMode || 'unit');
        }));
    };

    const removeFromCart = (productId) => {
        setCart(prev => prev.filter(item => item.id !== productId));
    };

    const handleToggleUnitMode = (productId) => {
        setCart(prev => prev.map(item => {
            if (item.id !== productId) return item;
            const product = products.find(p => p.id === productId) || item;
            const availStock = typeof getBranchStock === 'function' ? getBranchStock(product, activeBranchId) : (product.stock || 0);
            const nextUnitMode = item.unitMode === 'pack' ? 'unit' : 'pack';
            const nextMult = nextUnitMode === 'pack' ? Math.max(1, Number(item.packSize || 1)) : 1;
            if (item.quantity * nextMult > availStock) {
                setSuccessMsg({ title: 'Insufficient Pack Stock', subtext: `Need ${item.quantity * nextMult} units in ${activeBranch.name} (${availStock} available).` });
                setTimeout(() => setSuccessMsg(null), 2200);
                return item;
            }
            return repriceCartLine(item, item.quantity, pricingMode, nextUnitMode);
        }));
    };

    const deductInventory = (soldItems, branchIdOverride = activeBranchId) => {
        const deltas = (soldItems || []).map(i => ({
            id: i.id,
            delta: -(Number(i.quantity || 1) * Number(i.stockUnitsPerQty || 1))
        }));
        applyBranchStockDelta(deltas, branchIdOverride);
    };

    const handlePayment = async (paymentDetails) => {
        const soldItems = [...cart];
        const txId = generateTransactionId();
        const txDateIso = paymentDetails.paidAt || new Date().toISOString();
        const txDateObj = new Date(txDateIso);
        const resolvedPayerName = paymentDetails.payerName || (selectedCustomer ? selectedCustomer.name : 'Walk-in Customer');
        const resolvedPhone = paymentDetails.phoneNumber || (selectedCustomer ? selectedCustomer.phone : 'Counter / Walk-in');
        const totalDiscountApplied = Number(paymentDetails.discount || 0) + Number(paymentDetails.pointsValue || 0);
        const finalTaxSummary = typeof calculateCartTaxSummary === 'function'
            ? calculateCartTaxSummary(soldItems, totalDiscountApplied)
            : taxSummary;

        let pointsEarned = 0;
        let visitBonusEarned = 0;
        let loyaltyCalcMeta = null;
        const pointsRedeemed = Number(paymentDetails.pointsRedeemed || 0);
        let customerPointsAfter = selectedCustomer ? Number(selectedCustomer.points || 0) : 0;
        let customerTierAfter = selectedCustomer ? (selectedCustomer.tier || 'Bronze') : null;
        const isCreditSale = paymentDetails.method === 'Credit Account';

        if (selectedCustomer) {
            const activeRules = typeof getLoyaltyRules === 'function' ? getLoyaltyRules() : null;
            const priorCustomerTxs = (Array.isArray(history) ? history : []).filter(
                t => t && t.customerId === selectedCustomer.id && t.status !== 'refunded' && t.status !== 'voided'
            );
            const priorSpend = priorCustomerTxs.reduce((sum, t) => sum + Math.max(0, Number(t.total || 0)), 0);
            const nextTxCount = priorCustomerTxs.length + 1;
            const currentPoints = Math.max(0, Number(selectedCustomer.points || 0) - pointsRedeemed);

            if (typeof calculatePointsForSale === 'function') {
                loyaltyCalcMeta = calculatePointsForSale(paymentDetails.finalTotal, selectedCustomer, priorSpend, activeRules);
                if (activeRules && activeRules.visitBonusEvery > 0 && activeRules.visitBonusPoints > 0 && nextTxCount % activeRules.visitBonusEvery === 0) {
                    visitBonusEarned = activeRules.visitBonusPoints;
                }
                pointsEarned = loyaltyCalcMeta.totalEarned + visitBonusEarned;
            } else {
                pointsEarned = Math.floor(Math.max(0, Number(paymentDetails.finalTotal || 0)) / 100);
            }

            customerPointsAfter = Math.max(0, currentPoints + pointsEarned);
            if (typeof resolveCustomerTier === 'function') {
                customerTierAfter = resolveCustomerTier(
                    customerPointsAfter,
                    priorSpend + Math.max(0, Number(paymentDetails.finalTotal || 0)),
                    activeRules
                );
            }
        }

        let cashDelta = 0;
        let bankDelta = 0;
        let shiftDeltas = { salesCount: 1, grossSalesTotal: Number(paymentDetails.finalTotal || 0) };
        let debtorRecord = null;

        if (isCreditSale) {
            debtorRecord = {
                id: Date.now(),
                customerId: selectedCustomer?.id || null,
                refTxId: txId,
                name: resolvedPayerName,
                phone: resolvedPhone,
                amount: Number(paymentDetails.finalTotal || 0),
                due: paymentDetails.creditDueDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
                status: 'active',
                note: paymentDetails.creditInvoiceNote || ''
            };
            shiftDeltas.creditSalesTotal = Number(paymentDetails.finalTotal || 0);
        } else if (paymentDetails.splitBreakdown) {
            const cashLeg = Number(paymentDetails.splitBreakdown.cash || 0);
            const mpesaLeg = Number(paymentDetails.splitBreakdown.mpesa || 0);
            const cardLeg = Number(paymentDetails.splitBreakdown.card || 0);
            const bankLeg = Number(paymentDetails.splitBreakdown.bank || 0);
            cashDelta = cashLeg;
            bankDelta = mpesaLeg + cardLeg + bankLeg;
            shiftDeltas.cashSalesTotal = cashLeg;
            shiftDeltas.mpesaSalesTotal = mpesaLeg;
            shiftDeltas.cardSalesTotal = cardLeg;
            shiftDeltas.bankSalesTotal = bankLeg;
        } else if (paymentDetails.method === 'Cash') {
            cashDelta = Number(paymentDetails.finalTotal || 0);
            shiftDeltas.cashSalesTotal = cashDelta;
        } else {
            const methodLower = String(paymentDetails.method || '').toLowerCase();
            const isMpesa = methodLower.includes('mpesa') || methodLower.includes('m-pesa');
            const isBank = methodLower.includes('bank');
            bankDelta = Number(paymentDetails.finalTotal || 0);
            shiftDeltas.mpesaSalesTotal = isMpesa ? bankDelta : 0;
            shiftDeltas.bankSalesTotal = isBank ? bankDelta : 0;
            shiftDeltas.cardSalesTotal = (!isMpesa && !isBank) ? bankDelta : 0;
        }

        const fiscalSerial = generateFiscalSerial();
        const fiscalHash = generateFiscalHash(`${txId}${paymentDetails.finalTotal}${txDateIso}`);
        const resolvedCashierName = currentUser ? currentUser.name : 'Cashier on Duty';
        const etimsMeta = typeof generateEtimsMeta === 'function'
            ? generateEtimsMeta(txId, paymentDetails.finalTotal, activeBranch.code || 'CBD-01', {
                branchId: activeBranch.id,
                branchName: activeBranch.name,
                branchCode: activeBranch.code || 'CBD-01',
                items: soldItems,
                netSubtotal: finalTaxSummary.netSubtotal,
                taxAmount: finalTaxSummary.taxAmount,
                discount: paymentDetails.discount || 0,
                cashier: resolvedCashierName,
                customerName: resolvedPayerName,
                phoneNumber: resolvedPhone,
                paymentMethod: paymentDetails.method || 'Cash',
                mpesaReceipt: paymentDetails.mpesaReceipt,
                date: txDateIso,
                fiscalSerial,
                status: isCreditSale ? 'credit' : 'paid'
            })
            : null;

        const {
            keepModalOpen: _keepModalOpen,
            triggerThermalJob: _triggerThermalJob,
            method: _rawMethod,
            ...cleanPaymentDetails
        } = paymentDetails;

        let transaction = {
            id: txId,
            date: txDateIso,
            items: soldItems,
            total: paymentDetails.finalTotal,
            subtotal: finalTaxSummary.netSubtotal,
            netSubtotal: finalTaxSummary.netSubtotal,
            taxAmount: finalTaxSummary.taxAmount,
            taxSummary: finalTaxSummary,
            taxRate: 0.16,
            discount: paymentDetails.discount || 0,
            pointsRedeemed,
            pointsValue: paymentDetails.pointsValue || 0,
            cashier: resolvedCashierName,
            cashierId: currentUser ? currentUser.id : 'SYS',
            terminalId: 'POS-001',
            branchId: activeBranch.id,
            branchName: activeBranch.name,
            branchCode: activeBranch.code || 'CBD-01',
            pricingMode,
            customerId: selectedCustomer?.id || null,
            customerName: resolvedPayerName,
            customerTaxPin: selectedCustomer?.taxPin || '',
            currency,
            loyaltyPointsEarned: pointsEarned,
            loyaltyVisitBonus: visitBonusEarned,
            loyaltyMultiplier: loyaltyCalcMeta?.multiplier || 1,
            customerPointsAfter,
            customerTierAfter,
            paymentMethod: paymentDetails.method || 'Cash',
            status: isCreditSale ? 'credit' : 'paid',
            fiscalSerial,
            fiscalHash,
            etims: etimsMeta,
            ...cleanPaymentDetails,
            payerName: resolvedPayerName,
            phoneNumber: resolvedPhone
        };

        let serverCommitted = false;
        if (!offlineMode && typeof commitServerPosTx === 'function') {
            const txRes = await commitServerPosTx('sale', {
                transaction,
                branchId: activeBranchId,
                cashDelta,
                bankDelta,
                isCreditSale,
                customerId: selectedCustomer?.id || null,
                customerPointsAfter,
                customerTierAfter: selectedCustomer ? customerTierAfter : undefined,
                lastVisitAfter: selectedCustomer ? txDateIso : undefined,
                debtorRecord,
                shiftDeltas,
                updatedBy: resolvedCashierName
            });
            if (txRes && txRes.status === 409) {
                setShowPayment(false);
                setSuccessMsg({
                    title: 'Sale Blocked — Stock Conflict',
                    subtext: txRes.error || 'Another till already sold available branch stock.'
                });
                if (typeof fetchServerPosState === 'function') {
                    fetchServerPosState().then((latest) => {
                        if (latest) applyServerStateSnapshot(latest);
                    });
                }
                setTimeout(() => setSuccessMsg(null), 4000);
                return;
            }
            if (txRes && txRes.success && txRes.state) {
                serverCommitted = true;
                if (txRes.transaction) transaction = txRes.transaction;
                applyServerStateSnapshot(txRes);
            }
        }

        if (!serverCommitted) {
            deductInventory(soldItems, activeBranchId);
            if (selectedCustomer) {
                setCustomers(prev => prev.map(c =>
                    c.id === selectedCustomer.id
                        ? {
                            ...c,
                            points: customerPointsAfter,
                            tier: customerTierAfter || c.tier || 'Bronze',
                            lastVisit: txDateIso,
                            creditBalance: isCreditSale
                                ? Math.round(((Number(c.creditBalance) || 0) + Number(paymentDetails.finalTotal || 0)) * 100) / 100
                                : (Number(c.creditBalance) || 0)
                        }
                        : c
                ));
            }
            if (isCreditSale && debtorRecord) {
                setDebtors(prev => [debtorRecord, ...prev]);
            }
            if (cashDelta > 0) {
                setDrawerDenominations(prev => applyCashDeltaToDenominations(prev, cashDelta));
            }
            if (bankDelta > 0) {
                setBankTotal(prev => prev + bankDelta);
            }
            setActiveShift(prev => prev ? {
                ...prev,
                salesCount: (prev.salesCount || 0) + 1,
                cashSalesTotal: (prev.cashSalesTotal || 0) + (shiftDeltas.cashSalesTotal || 0),
                mpesaSalesTotal: (prev.mpesaSalesTotal || 0) + (shiftDeltas.mpesaSalesTotal || 0),
                cardSalesTotal: (prev.cardSalesTotal || 0) + (shiftDeltas.cardSalesTotal || 0),
                bankSalesTotal: (prev.bankSalesTotal || 0) + (shiftDeltas.bankSalesTotal || 0),
                creditSalesTotal: (prev.creditSalesTotal || 0) + (shiftDeltas.creditSalesTotal || 0),
                grossSalesTotal: (prev.grossSalesTotal || 0) + Number(paymentDetails.finalTotal || 0)
            } : prev);
            setHistory(prev => [transaction, ...prev]);
            const saleAmt = Math.max(0, Number(paymentDetails.finalTotal || 0));
            const todayKey = new Date(txDateIso).toISOString().slice(0, 10);
            const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
            setSalesTotals(prev => {
                const cur = prev && typeof prev === 'object' ? prev : {};
                const sameDay = cur.todayDate === todayKey;
                return {
                    ...cur,
                    grossTotalSales: r2((Number(cur.grossTotalSales) || 0) + saleAmt),
                    totalRefunds: r2(Number(cur.totalRefunds) || 0),
                    netTotalSales: r2((Number(cur.netTotalSales) || 0) + saleAmt),
                    totalSalesCount: (Number(cur.totalSalesCount) || 0) + 1,
                    cashTotal: r2((Number(cur.cashTotal) || 0) + (shiftDeltas.cashSalesTotal || 0)),
                    mpesaTotal: r2((Number(cur.mpesaTotal) || 0) + (shiftDeltas.mpesaSalesTotal || 0)),
                    cardTotal: r2((Number(cur.cardTotal) || 0) + (shiftDeltas.cardSalesTotal || 0)),
                    bankTotal: r2((Number(cur.bankTotal) || 0) + (shiftDeltas.bankSalesTotal || 0)),
                    creditTotal: r2((Number(cur.creditTotal) || 0) + (shiftDeltas.creditSalesTotal || 0)),
                    todayTotalSales: r2((sameDay ? (Number(cur.todayTotalSales) || 0) : 0) + saleAmt),
                    todaySalesCount: (sameDay ? (Number(cur.todaySalesCount) || 0) : 0) + 1,
                    todayDate: todayKey,
                    lastSaleId: txId,
                    lastSaleAmount: r2(saleAmt),
                    lastSaleAt: txDateIso,
                    updatedAt: new Date().toISOString()
                };
            });
            if (window.opsSync && typeof window.opsSync.enqueueOfflineOp === 'function') {
                window.opsSync.enqueueOfflineOp({
                    type: 'sale_tx',
                    payload: {
                        transaction,
                        branchId: activeBranchId,
                        cashDelta,
                        bankDelta,
                        isCreditSale,
                        customerId: selectedCustomer?.id || null,
                        customerPointsAfter,
                        customerTierAfter: selectedCustomer ? customerTierAfter : undefined,
                        lastVisitAfter: selectedCustomer ? txDateIso : undefined,
                        debtorRecord,
                        shiftDeltas,
                        updatedBy: resolvedCashierName
                    }
                });
            }
        }

        setCurrentTransaction(transaction);
        setCart([]);
        setCartDiscount({ type: 'none', value: '' });
        setCouponCode('');
        setSelectedCustomer(null);

        if (paymentDetails.keepModalOpen) {
            if (paymentDetails.triggerThermalJob && typeof triggerThermalPrintJob === 'function') {
                setLastAutoPrintInfo({ txId: transaction.id, status: 'dispatching', detail: 'Sending receipt to thermal printer...' });
                triggerThermalPrintJob(transaction).then((printRes) => {
                    setLastAutoPrintInfo({
                        txId: transaction.id,
                        status: printRes?.ok ? 'dispatched' : 'failed',
                        mode: printRes?.mode || 'browser-thermal',
                        detail: printRes?.detail || 'Thermal receipt print job triggered.'
                    });
                });
            } else {
                setLastAutoPrintInfo(null);
            }
            return;
        }

        setShowPayment(false);

        const formattedTime = txDateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' · ' + txDateObj.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
        const receiptShareUrl = transaction.digitalReceiptUrl || (transaction.digitalReceiptToken ? `${window.location.origin}/r/${encodeURIComponent(transaction.id)}?t=${encodeURIComponent(transaction.digitalReceiptToken)}` : '');
        const receiptShareMsg = typeof buildReceiptShareMessage === 'function'
            ? buildReceiptShareMessage(transaction, receiptShareUrl)
            : `FreshMart Receipt ${transaction.id}: KES ${Number(transaction.total || 0).toFixed(2)}. Tel: +254792505624`;
        const popupDetails = {
            payerName: resolvedPayerName,
            amountFormatted: formatPrice(transaction.total),
            phoneNumber: resolvedPhone,
            timeFormatted: formattedTime,
            receiptId: transaction.id,
            paymentMethod: transaction.paymentMethod || 'Paid',
            whatsappHref: typeof buildWhatsAppLink === 'function' ? buildWhatsAppLink(resolvedPhone, receiptShareMsg) : '',
            smsHref: typeof buildSmsLink === 'function' ? buildSmsLink(resolvedPhone, receiptShareMsg) : ''
        };

        if (paymentDetails.triggerThermalJob && typeof triggerThermalPrintJob === 'function') {
            setLastAutoPrintInfo({ txId: transaction.id, status: 'dispatching', detail: 'Sending receipt to thermal printer...' });
            setSuccessMsg({
                title: 'Payment Successful · Receipt Ready',
                subtext: `${transaction.paymentMethod} · Ref ${transaction.mpesaReceipt || transaction.id}`,
                details: popupDetails,
                durationMs: 25000
            });

            triggerThermalPrintJob(transaction).then((printRes) => {
                setLastAutoPrintInfo({
                    txId: transaction.id,
                    status: printRes?.ok ? 'dispatched' : 'failed',
                    mode: printRes?.mode || 'browser-thermal',
                    detail: printRes?.detail || 'Thermal receipt print job triggered.'
                });
            });
        } else {
            setLastAutoPrintInfo(null);
            setSuccessMsg({
                title: offlineMode ? 'Saved Locally · Receipt Ready' : 'Payment Successful · Receipt Ready',
                subtext: `${transaction.paymentMethod} · Ref ${transaction.mpesaReceipt || transaction.id}`,
                details: popupDetails,
                durationMs: 25000
            });
        }
    };

    const handleReceivePO = async (updatedPO, targetBranchId, logExpense) => {
        const resolvedBranch = targetBranchId || activeBranchId;
        if (!offlineMode && typeof commitServerPosTx === 'function') {
            const txRes = await commitServerPosTx('po-receive', {
                po: updatedPO,
                targetBranchId: resolvedBranch,
                logExpense: Boolean(logExpense)
            });
            if (txRes && txRes.status === 409) {
                setSuccessMsg({ title: 'GRN Conflict', subtext: txRes.error || 'Purchase order already received.' });
                setTimeout(() => setSuccessMsg(null), 3000);
                return;
            }
            if (txRes && txRes.success && txRes.state) {
                applyServerStateSnapshot(txRes);
                setSuccessMsg({ title: 'GRN Stock Received', subtext: `${updatedPO.id} inventory committed to branch ledger.` });
                setTimeout(() => setSuccessMsg(null), 2600);
                return;
            }
        }

        const deltas = (updatedPO?.items || []).map(it => ({
            id: it.id,
            delta: Number(it.qty || 0)
        }));
        if (deltas.length > 0) {
            applyBranchStockDelta(deltas, resolvedBranch);
        }
        if (logExpense && Number(updatedPO?.total || 0) > 0) {
            const supplierName = typeof updatedPO.supplier === 'object' ? updatedPO.supplier.name : updatedPO.supplier;
            setExpenses(prev => [{
                id: Date.now(),
                desc: `PO Receipt ${updatedPO.id} (${supplierName || 'Supplier'})`,
                category: 'Inventory',
                amount: Number(updatedPO.total || 0),
                date: new Date().toISOString().split('T')[0]
            }, ...prev]);
        }
        setSuccessMsg({ title: 'GRN Stock Received', subtext: `${updatedPO.id} inventory credited to branch stock.` });
        setTimeout(() => setSuccessMsg(null), 2600);
    };

    const handleReceiveTransfer = async (transfer) => {
        if (!transfer || transfer.status === 'Completed') return;
        if (!offlineMode && typeof commitServerPosTx === 'function') {
            const txRes = await commitServerPosTx('transfer-receive', { transfer });
            if (txRes && txRes.success && txRes.state) {
                applyServerStateSnapshot(txRes);
                setSuccessMsg({ title: 'Transfer Completed', subtext: `${transfer.id} received into ${transfer.to}.` });
                setTimeout(() => setSuccessMsg(null), 2400);
                return;
            }
        }

        setTransfers(prev => prev.map(t =>
            t.id === transfer.id ? { ...t, status: 'Completed', receivedAt: new Date().toISOString() } : t
        ));
        if (Array.isArray(transfer.itemDetails) && transfer.itemDetails.length > 0) {
            const deltas = transfer.itemDetails.map(it => ({
                id: it.id,
                delta: Number(it.quantity || 0)
            }));
            applyBranchStockDelta(deltas, transfer.toId || 'L2');
        }
        setSuccessMsg({ title: 'Transfer Completed', subtext: `${transfer.id} received into ${transfer.to}.` });
        setTimeout(() => setSuccessMsg(null), 2400);
    };

    const handleCollectDebtorPayment = async ({ debtor, amount, method }) => {
        const paid = Number(amount || 0);
        if (paid <= 0) return;

        if (!offlineMode && typeof commitServerPosTx === 'function' && debtor?.id) {
            const txRes = await commitServerPosTx('debtor-payment', {
                debtorId: debtor.id,
                amount: paid,
                method,
                customerId: debtor?.customerId || null,
                customerPhone: debtor?.phone || ''
            });
            if (txRes && txRes.success && txRes.state) {
                applyServerStateSnapshot(txRes);
                setSuccessMsg({ title: 'Debtor Payment Recorded', subtext: `${formatPrice(paid)} posted via ${method} for ${debtor?.name}.` });
                setTimeout(() => setSuccessMsg(null), 2500);
                return;
            }
        }

        if (method === 'Cash') {
            setDrawerDenominations(prev => applyCashDeltaToDenominations(prev, paid));
        } else {
            setBankTotal(prev => prev + paid);
        }
        if (debtor?.customerId || debtor?.phone) {
            setCustomers(prev => prev.map(c =>
                (c.id === debtor.customerId || c.phone === debtor.phone)
                    ? { ...c, creditBalance: Math.max(0, Math.round(((Number(c.creditBalance) || 0) - paid) * 100) / 100) }
                    : c
            ));
        }
        setSuccessMsg({ title: 'Debtor Payment Recorded', subtext: `${formatPrice(paid)} posted via ${method} for ${debtor?.name}.` });
        setTimeout(() => setSuccessMsg(null), 2500);
    };

    const handleRefund = (tx) => {
        setRefundingTx(tx);
    };

    const handleAuthorizePartialRefund = async ({
        transactionId,
        returnedItems,
        refundAmount,
        refundMethod,
        reason,
        exchangeToCart,
        supervisorPin,
        approvedBy,
        cashier
    }) => {
        let finalApprover = approvedBy;
        if (!offlineMode && typeof commitServerPosTx === 'function') {
            const txRes = await commitServerPosTx('refund', {
                transactionId,
                returnedItems,
                refundAmount,
                refundMethod,
                reason,
                exchangeToCart,
                supervisorPin,
                cashier
            });
            if (txRes && txRes.success && txRes.state) {
                finalApprover = txRes.approvedBy || approvedBy;
                applyServerStateSnapshot(txRes);
                setRefundingTx(null);
                const itemsSummary = returnedItems.map(r => `${r.qty}x ${r.name}`).join(', ');
                if (exchangeToCart) {
                    navigateToTab('pos');
                    setSuccessMsg({
                        title: 'Exchange Return Logged',
                        subtext: `${itemsSummary} returned by ${finalApprover}. Ring up replacement items now.`
                    });
                } else {
                    setSuccessMsg({
                        title: 'Refund Authorized',
                        subtext: `${formatPrice(refundAmount)} refunded via ${refundMethod} · Approved by ${finalApprover}`
                    });
                }
                setTimeout(() => setSuccessMsg(null), 3200);
                return;
            }
            if (txRes && txRes.status && txRes.status >= 400) {
                setSuccessMsg({
                    title: 'Refund Authorization Rejected',
                    subtext: txRes.error || 'Server rejected supervisor refund.'
                });
                setTimeout(() => setSuccessMsg(null), 3200);
                return;
            }
        }

        // Offline fallback
        const targetTx = history.find(h => h.id === transactionId);
        const targetBranch = targetTx?.branchId || activeBranchId;
        const deltas = returnedItems.map(r => {
            const origItem = (Array.isArray(targetTx?.items) ? targetTx.items : []).find(i => i.id === r.id);
            const mult = Number(origItem?.stockUnitsPerQty || 1);
            return { id: r.id, delta: Number(r.qty || 0) * mult };
        });
        applyBranchStockDelta(deltas, targetBranch);

        setHistory(prev => prev.map(t => {
            if (t.id !== transactionId) return t;
            const updatedItems = (Array.isArray(t.items) ? t.items : []).map(item => {
                const ret = returnedItems.find(r => r.id === item.id);
                if (!ret) return item;
                return { ...item, returnedQty: (item.returnedQty || 0) + ret.qty };
            });
            const allReturned = updatedItems.length > 0 && updatedItems.every(i => (i.returnedQty || 0) >= (i.quantity || 1));
            return {
                ...t,
                items: updatedItems,
                refundedAmount: (t.refundedAmount || 0) + refundAmount,
                status: allReturned ? 'refunded' : 'partial_refund'
            };
        }));

        const isCashRefund = refundMethod === 'Cash';
        if (isCashRefund) {
            setDrawerDenominations(prev => applyCashDeltaToDenominations(prev, -refundAmount));
        } else if (refundMethod !== 'Store Exchange') {
            setBankTotal(prev => Math.max(0, prev - refundAmount));
        }

        setActiveShift(prev => prev ? {
            ...prev,
            refundsTotal: (prev.refundsTotal || 0) + refundAmount,
            cashRefundsTotal: (prev.cashRefundsTotal || 0) + (isCashRefund ? refundAmount : 0)
        } : prev);

        setSalesTotals(prev => {
            const cur = prev && typeof prev === 'object' ? prev : {};
            const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
            const nextRefunds = r2((Number(cur.totalRefunds) || 0) + Math.max(0, Number(refundAmount || 0)));
            const gross = Number(cur.grossTotalSales) || 0;
            const todayKey = new Date().toISOString().slice(0, 10);
            const txDay = targetTx?.date ? new Date(targetTx.date).toISOString().slice(0, 10) : todayKey;
            const sameDay = cur.todayDate === todayKey && txDay === todayKey;
            return {
                ...cur,
                totalRefunds: nextRefunds,
                netTotalSales: r2(Math.max(0, gross - nextRefunds)),
                todayTotalSales: sameDay ? r2(Math.max(0, (Number(cur.todayTotalSales) || 0) - Math.max(0, Number(refundAmount || 0)))) : cur.todayTotalSales,
                updatedAt: new Date().toISOString()
            };
        });

        const itemsSummary = returnedItems.map(r => `${r.qty}x ${r.name}`).join(', ');
        setVoidLogs(prev => [{
            id: 'AUD-' + Date.now().toString().slice(-6),
            timestamp: new Date().toISOString(),
            type: exchangeToCart ? 'Item Exchange' : 'Partial / Item Refund',
            refId: transactionId,
            reason: `${reason} (${refundMethod})`,
            itemsSummary,
            amount: refundAmount,
            cashier,
            approvedBy: finalApprover
        }, ...prev]);

        setRefundingTx(null);

        if (exchangeToCart) {
            navigateToTab('pos');
            setSuccessMsg({
                title: 'Exchange Return Logged',
                subtext: `${itemsSummary} returned by ${finalApprover}. Ring up replacement items now.`
            });
        } else {
            setSuccessMsg({
                title: 'Refund Authorized',
                subtext: `${formatPrice(refundAmount)} refunded via ${refundMethod} · Approved by ${finalApprover}`
            });
        }
        setTimeout(() => setSuccessMsg(null), 3200);
    };

    const handleHoldCart = () => {
        if (cart.length === 0) return;
        const heldOrder = {
            id: 'HOLD-' + (parkedCarts.length + 1).toString().padStart(2, '0') + '-' + Date.now().toString().slice(-3),
            items: [...cart],
            discount: cartDiscount,
            customer: selectedCustomer,
            total: grandTotal,
            parkedAt: new Date().toISOString(),
            cashier: currentUser ? currentUser.name : 'Cashier'
        };
        setParkedCarts(prev => [heldOrder, ...prev]);
        setCart([]);
        setCartDiscount({ type: 'none', value: '' });
        setSelectedCustomer(null);
        setSuccessMsg({
            title: 'Order Parked',
            subtext: `${heldOrder.id} held cleanly. Register ready for next customer.`
        });
        setTimeout(() => setSuccessMsg(null), 2200);
    };

    const handleResumeParkedCart = (order) => {
        if (!order) return;
        let nextParked = parkedCarts.filter(p => p.id !== order.id);
        if (cart.length > 0) {
            const autoHeld = {
                id: 'HOLD-' + Date.now().toString().slice(-4),
                items: [...cart],
                discount: cartDiscount,
                customer: selectedCustomer,
                total: grandTotal,
                parkedAt: new Date().toISOString(),
                cashier: currentUser ? currentUser.name : 'Cashier',
                note: 'Auto-held on switch'
            };
            nextParked = [autoHeld, ...nextParked];
        }
        setParkedCarts(nextParked);
        setCart(order.items || []);
        setCartDiscount(order.discount || { type: 'none', value: '' });
        setSelectedCustomer(order.customer || null);
        setShowParkedModal(false);
        setSuccessMsg({ title: 'Order Resumed', subtext: `${order.id} restored to active register.` });
        setTimeout(() => setSuccessMsg(null), 2000);
    };

    const handleDiscardParkedCart = (order) => {
        if (!order) return;
        setParkedCarts(prev => prev.filter(p => p.id !== order.id));
        setVoidLogs(prev => [{
            id: 'AUD-' + Date.now().toString().slice(-6),
            timestamp: new Date().toISOString(),
            type: 'Parked Order Voided',
            refId: order.id,
            reason: 'Held basket discarded at register',
            itemsSummary: (order.items || []).map(i => `${i.quantity}x ${i.name}`).join(', '),
            amount: order.total || 0,
            cashier: currentUser ? currentUser.name : 'Cashier',
            approvedBy: currentUser ? currentUser.name : 'Cashier'
        }, ...prev]);
    };

    const handleClearCart = () => {
        if (cart.length === 0) return;
        setVoidLogs(prev => [{
            id: 'AUD-' + Date.now().toString().slice(-6),
            timestamp: new Date().toISOString(),
            type: 'Cart Cleared',
            refId: 'CART-VOID',
            reason: 'Active basket cleared prior to checkout',
            itemsSummary: cart.map(i => `${i.quantity}x ${i.name}`).join(', '),
            amount: grandTotal,
            cashier: currentUser ? currentUser.name : 'Cashier',
            approvedBy: currentUser ? currentUser.name : 'Cashier'
        }, ...prev]);
        setCart([]);
        setCartDiscount({ type: 'none', value: '' });
    };

    const handleDrawerCashMovement = ({ type, amount, note }) => {
        setActiveShift(prev => prev ? {
            ...prev,
            payInsTotal: (prev.payInsTotal || 0) + (type === 'payin' ? amount : 0),
            safeDropsTotal: (prev.safeDropsTotal || 0) + (type === 'safedrop' ? amount : 0)
        } : prev);
        if (!offlineMode && typeof commitServerPosTx === 'function') {
            commitServerPosTx('drawer-movement', { type, amount, note: note || '' }).then((txRes) => {
                if (txRes && txRes.success && txRes.state) {
                    applyServerStateSnapshot(txRes);
                }
            });
        }
    };

    const handleCloseShift = ({ countedCash, blindCounts, handoverTo, notes }) => {
        const shift = activeShift || {
            id: 'SHF-' + Date.now().toString().slice(-6),
            cashierName: currentUser?.name || 'Admin',
            openedAt: new Date().toISOString(),
            openingFloat: cashDrawerTotal,
            salesCount: 0,
            cashSalesTotal: 0,
            mpesaSalesTotal: 0,
            cardSalesTotal: 0,
            bankSalesTotal: 0,
            creditSalesTotal: 0,
            grossSalesTotal: 0,
            payInsTotal: 0,
            safeDropsTotal: 0,
            refundsTotal: 0,
            cashRefundsTotal: 0
        };
        const expectedCash = Math.max(
            0,
            (shift.openingFloat || 0) +
            (shift.cashSalesTotal || 0) +
            (shift.payInsTotal || 0) -
            (shift.safeDropsTotal || 0) -
            (shift.cashRefundsTotal || 0)
        );
        const variance = Math.round((countedCash - expectedCash) * 100) / 100;
        const closedReport = {
            ...shift,
            closedAt: new Date().toISOString(),
            expectedCash,
            countedCash,
            variance,
            blindCounts,
            handoverTo,
            notes
        };
        setShiftHistory(prev => [closedReport, ...prev]);
        setActiveShift(null);

        if (!offlineMode && typeof commitServerPosTx === 'function') {
            commitServerPosTx('shift-close', {
                countedCash,
                blindCounts,
                handoverTo,
                notes,
                cashierName: currentUser?.name || 'Admin',
                cashDrawerTotalFallback: cashDrawerTotal
            }).then((txRes) => {
                if (txRes && txRes.success && txRes.state) {
                    applyServerStateSnapshot(txRes);
                }
            });
        }

        return closedReport;
    };

    const handleStartNewShift = (nextOpeningFloat) => {
        setActiveShift({
            id: 'SHF-' + Date.now().toString().slice(-6),
            cashierName: currentUser ? currentUser.name : 'Admin',
            cashierId: currentUser ? currentUser.id : 'SYS',
            openedAt: new Date().toISOString(),
            openingFloat: typeof nextOpeningFloat === 'number' ? nextOpeningFloat : cashDrawerTotal,
            salesCount: 0,
            cashSalesTotal: 0,
            mpesaSalesTotal: 0,
            cardSalesTotal: 0,
            bankSalesTotal: 0,
            creditSalesTotal: 0,
            grossSalesTotal: 0,
            payInsTotal: 0,
            safeDropsTotal: 0,
            refundsTotal: 0,
            cashRefundsTotal: 0
        });
        setShowShiftModal(false);
        setSuccessMsg({ title: 'New Shift Opened', subtext: 'Cashier drawer balance initialized for new shift.' });
        setTimeout(() => setSuccessMsg(null), 2200);
    };

    const handleQuickPayment = (method) => {
        if(cart.length === 0) return;
        setPaymentInitialMethod(method || 'cash');
        setShowPayment(true);
    };

    const handleDrawer = () => {
        if (!currentUser) return;
        setShowDrawerModal(true);
    };
    
    const handleViewTransaction = (tx) => {
        setCurrentTransaction(tx);
        setShowReceiptPopup(true); 
    };

    const openDashboardBarcodePrinter = (selectedIds = null) => {
        setBarcodeModalIds(Array.isArray(selectedIds) && selectedIds.length > 0 ? selectedIds : null);
        setShowBarcodeModal(true);
    };

    const handleTestQrScanFromGenerator = (qrPayload) => {
        setShowBarcodeModal(false);
        setLookupInitialScan(qrPayload);
        setShowLookup(true);
    };

    const navigateToTab = React.useCallback((nextTab) => {
        if (!nextTab || nextTab === activeTab) return;
        if (currentUser && typeof canAccessTab === 'function' && !canAccessTab(currentUser, nextTab)) {
            const req = typeof getRequiredRoleLabel === 'function' ? getRequiredRoleLabel(nextTab) : 'Manager or Admin';
            setAccessNotice(`Access locked: "${nextTab}" requires ${req} permissions. Signed in as ${currentUser.name} (${currentUser.role || 'Cashier'}).`);
            return;
        }
        setAccessNotice(null);
        setNavHistory(prev => [...prev.slice(-11), activeTab]);
        setActiveTab(nextTab);
    }, [activeTab, currentUser]);

    // POS Register & Global Keyboard Shortcuts
    React.useEffect(() => {
        if (!currentUser) return;
        const onKeyDown = (e) => {
            const tag = String(e.target?.tagName || '').toLowerCase();
            const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;

            if (e.key === 'Escape') {
                setShowShortcutsModal(false);
                setAccessNotice(null);
                return;
            }
            if (e.key === '?' && !isTyping) {
                e.preventDefault();
                setShowShortcutsModal(v => !v);
                return;
            }
            if (e.key === 'F2') {
                e.preventDefault();
                if (activeTab !== 'pos') setActiveTab('pos');
                setTimeout(() => { searchInputRef.current?.focus(); }, 60);
                return;
            }
            if (e.key === 'F4') {
                e.preventDefault();
                if (activeTab === 'pos' && cart.length > 0) {
                    setPaymentInitialMethod('mpesa');
                    setShowPayment(true);
                }
                return;
            }
            if (e.key === 'F6') {
                e.preventDefault();
                if (activeTab === 'pos') {
                    handleSetPricingMode(pricingMode === 'retail' ? 'wholesale' : 'retail');
                }
                return;
            }
            if (e.key === 'F7') {
                e.preventDefault();
                if (activeTab === 'pos' && cart.length > 0 && typeof handleHoldCart === 'function') {
                    handleHoldCart();
                }
                return;
            }
            if (e.key === 'F8') {
                e.preventDefault();
                setShowParkedModal(true);
                return;
            }
            if (e.key === 'F8') {
                e.preventDefault();
                const el = document.getElementById('cart-coupon-input');
                if (el) el.focus();
                return;
            }
            if (e.key === 'F9') {
                e.preventDefault();
                setShowDrawerModal(true);
                return;
            }
            if (e.key === 'F10') {
                e.preventDefault();
                setShowScanner(true);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [currentUser, activeTab, cart.length, pricingMode]);

    const canGoBack = activeTab !== 'pos' || navHistory.length > 0 || selectedCategory !== 'all' || searchQuery.trim() !== '';

    const handleGoBack = () => {
        if (navHistory.length > 0) {
            const prevTab = navHistory[navHistory.length - 1];
            setNavHistory(prev => prev.slice(0, -1));
            setActiveTab(prevTab);
            return;
        }
        if (activeTab !== 'pos') {
            setActiveTab('pos');
            return;
        }
        if (searchQuery.trim() !== '' || selectedCategory !== 'all') {
            setSearchQuery('');
            setSelectedCategory('all');
        }
    };

    const handleLoginSuccess = (user, token) => {
        if (typeof setApiAuthToken === 'function' && token) {
            setApiAuthToken(token);
        }
        hasHydratedServerRef.current = false;
        setCurrentUser(user);
    };

    const handleLogout = async () => {
        if (typeof apiRequest === 'function' && typeof getApiAuthToken === 'function' && getApiAuthToken()) {
            await apiRequest('/api/auth/logout', { method: 'POST' });
        }
        if (typeof setApiAuthToken === 'function') {
            setApiAuthToken('');
        }
        hasHydratedServerRef.current = false;
        setCurrentUser(null);
        setCart([]);
        setNavHistory([]);
        setActiveTab('pos');
    };

    const goToHistory = () => {
        navigateToTab('history');
    };

    if (!currentUser) {
        return <LoginScreen onLogin={handleLoginSuccess} />;
    }

    const tabs = [
        {id: 'pos', icon: 'layout-grid', label: 'Register'},
        {id: 'customers', icon: 'users', label: 'Customers'},
        {id: 'inventory', icon: 'package', label: 'Inventory'},
        {id: 'accounting', icon: 'calculator', label: 'Accounting'},
        {id: 'suppliers', icon: 'truck', label: 'Suppliers'},
        {id: 'transfers', icon: 'arrow-left-right', label: 'Transfers'},
        {id: 'barcode', icon: 'scan-line', label: 'Barcodes'},
        {id: 'history', icon: 'history', label: 'History'},
        {id: 'staff', icon: 'clock', label: 'Staff'},
        {id: 'reports', icon: 'chart-bar', label: 'Reports'},
        {id: 'settings', icon: 'settings', label: 'Settings'},
    ];

    // Cohesive Slate / Emerald / Indigo / Teal payment button styling
    const getPaymentButtonStyle = (type) => {
        switch(type) {
            case 'cash': return 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-700';
            case 'mpesa': return 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-800';
            case 'card': return 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-800';
            case 'bank': return 'bg-teal-600 hover:bg-teal-700 text-white border-teal-800';
            default: return 'bg-slate-100 hover:bg-slate-200 text-slate-800';
        }
    };

    return (
      <div className="font-checkout flex flex-col h-screen overflow-hidden bg-slate-100 text-slate-900" data-name="app" data-file="app.js">
        
        {successMsg && (
            <SuccessPopup 
                message={successMsg.title} 
                subtext={successMsg.subtext}
                details={successMsg.details}
                durationMs={successMsg.durationMs || ((typeof getPosSettings === 'function' ? Number(getPosSettings().receiptPopupSeconds) || 25 : 25) * 1000)}
                onViewReceipt={successMsg.details ? () => setShowReceiptPopup(true) : null}
                onClose={() => setSuccessMsg(null)} 
            />
        )}

        {showDrawerModal && (
            <DrawerModal 
                denominations={drawerDenominations}
                totalCash={cashDrawerTotal}
                transactionCount={history.filter(h => ((h.paymentMethod || h.method) === 'Cash' || h.splitBreakdown?.cash > 0) && h.status !== 'refunded').length}
                cashierName={currentUser ? currentUser.name : 'Admin'}
                onUpdateDenominations={(nextDenoms) => setDrawerDenominations(nextDenoms)}
                onResetFloat={() => setDrawerDenominations({ ...DEFAULT_DRAWER_DENOMINATIONS })}
                onCashMovement={handleDrawerCashMovement}
                onClose={() => setShowDrawerModal(false)}
            />
        )}

        {showParkedModal && (
            <ParkedCartsModal
                parkedCarts={parkedCarts}
                hasActiveCart={cart.length > 0}
                onResume={handleResumeParkedCart}
                onDiscard={handleDiscardParkedCart}
                onClose={() => setShowParkedModal(false)}
                formatPrice={formatPrice}
            />
        )}

        {refundingTx && (
            <PartialRefundModal
                transaction={refundingTx}
                currentUser={currentUser}
                onConfirmRefund={handleAuthorizePartialRefund}
                onClose={() => setRefundingTx(null)}
                formatPrice={formatPrice}
            />
        )}

        {showShiftModal && (
            <ShiftModal
                activeShift={activeShift}
                shiftHistory={shiftHistory}
                currentUser={currentUser}
                cashDrawerTotal={cashDrawerTotal}
                onCloseShift={handleCloseShift}
                onStartNewShift={handleStartNewShift}
                onClose={() => setShowShiftModal(false)}
                formatPrice={formatPrice}
            />
        )}
        
        {showScanner && (
            <ItemLookup 
                isOpen={showScanner}
                onClose={() => { setShowScanner(false); setLookupInitialScan(null); }}
                onAddProduct={addToCart}
                products={products}
                activeBranchId={activeBranchId}
                activeBranch={activeBranch}
                initialScanPayload={lookupInitialScan}
                latestReceipt={currentTransaction || history[0] || null}
            />
        )}
        {showEmergency && <EmergencyPopup onClose={() => setShowEmergency(false)} />}
        
        {showLookup && (
            <ItemLookup 
                isOpen={showLookup}
                onClose={() => { setShowLookup(false); setLookupInitialScan(null); }}
                onAddProduct={addToCart}
                products={products}
                activeBranchId={activeBranchId}
                activeBranch={activeBranch}
                initialScanPayload={lookupInitialScan}
                latestReceipt={currentTransaction || history[0] || null}
            />
        )}

        {showBarcodeModal && (
            <BarcodeGenerator
                isModal={true}
                products={products}
                activeBranchId={activeBranchId}
                activeBranch={activeBranch}
                lowStockThreshold={lowStockThreshold}
                initialSelectedIds={barcodeModalIds}
                onAddProduct={handleAddProduct}
                onTestQrScan={handleTestQrScanFromGenerator}
                onClose={() => setShowBarcodeModal(false)}
            />
        )}

        {inspectingProduct && typeof ProductSpecModal === 'function' && (
            <ProductSpecModal
                product={inspectingProduct}
                activeBranchId={activeBranchId}
                activeBranch={activeBranch}
                pricingMode={pricingMode}
                onAdd={addToCart}
                onPrintLabel={(ids) => {
                    setInspectingProduct(null);
                    openDashboardBarcodePrinter(ids);
                }}
                onTestQrScan={(qrPayload) => {
                    setInspectingProduct(null);
                    handleTestQrScanFromGenerator(qrPayload);
                }}
                onClose={() => setInspectingProduct(null)}
                formatPrice={formatPrice}
            />
        )}

        {weightPromptProduct && (
            <WeightModal
                product={weightPromptProduct}
                activeBranchId={activeBranchId}
                pricingMode={pricingMode}
                onConfirmWeight={(prod, kg) => {
                    setWeightPromptProduct(null);
                    addToCart(prod, kg);
                }}
                onClose={() => setWeightPromptProduct(null)}
                formatPrice={formatPrice}
            />
        )}

        {showReceiptPopup && (
            <ReceiptPopup 
                transaction={currentTransaction} 
                autoPrintInfo={lastAutoPrintInfo && currentTransaction && lastAutoPrintInfo.txId === currentTransaction.id ? lastAutoPrintInfo : null}
                onClose={() => setShowReceiptPopup(false)} 
            />
        )}

        {viewingCustomer && (
            <CustomerProfile 
                customer={viewingCustomer}
                history={history}
                onClose={() => setViewingCustomer(null)} 
            />
        )}

        {/* HEADER / NAVBAR — Two-Tier Midnight Slate & Emerald (all categories visible without scrolling) */}
        <header className="bg-slate-950 text-white border-b border-slate-800/90 shadow-lg z-30 shrink-0 relative">
          <div className="h-14 flex items-center justify-between px-3 md:px-5 gap-2">
            {/* Left Brand & Controls */}
            <div className="flex items-center gap-2 md:gap-2.5 relative z-10 shrink-0">
                <button 
                    type="button"
                    onClick={() => setShowMobileMenu(true)}
                    aria-label="Open navigation menu"
                    className="md:hidden relative p-2 bg-white/10 rounded-lg hover:bg-white/20 transition-colors"
                >
                    <div className="icon-menu text-xl"></div>
                    {lowStockItems.length > 0 && (
                        <span className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold font-checkout-mono flex items-center justify-center ${hasOutOfStockItems ? 'bg-rose-500 text-white' : 'bg-amber-400 text-slate-950'}`}>
                            {lowStockItems.length > 99 ? '99+' : lowStockItems.length}
                        </span>
                    )}
                </button>
                <button
                    type="button"
                    onClick={handleGoBack}
                    disabled={!canGoBack}
                    aria-label="Go Back"
                    title={canGoBack ? (activeTab !== 'pos' ? 'Back to previous screen' : 'Reset filter to All Items') : 'Register Home'}
                    className={`px-2.5 py-2 rounded-xl border flex items-center gap-1.5 text-xs font-bold transition-colors shrink-0 ${
                        canGoBack
                            ? 'bg-white/15 hover:bg-emerald-500 hover:text-slate-950 border-white/20 text-white cursor-pointer'
                            : 'bg-white/5 border-white/10 text-slate-500 cursor-default'
                    }`}
                >
                    <span className="icon-arrow-left text-base"></span>
                    <span className="hidden lg:inline">Back</span>
                </button>
                <button
                    type="button"
                    onClick={() => setShowMobileCart(true)}
                    className="relative w-9 h-9 bg-emerald-500 hover:bg-emerald-400 rounded-xl flex items-center justify-center text-slate-950 transition-colors shadow-sm md:cursor-default"
                    title="FreshMart POS"
                >
                    <div className="icon-shopping-cart text-lg"></div>
                    {cart.length > 0 && (
                        <span className="md:hidden absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-white text-slate-900 rounded-full flex items-center justify-center text-[10px] font-bold font-checkout-mono shadow-sm">
                            {cart.length}
                        </span>
                    )}
                </button>
                <div className="hidden sm:block">
                    <h1 className="font-extrabold text-base leading-tight tracking-tight text-white whitespace-nowrap">
                        FreshMart <span className="text-emerald-400 font-semibold">POS</span>
                    </h1>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span className="hidden md:inline whitespace-nowrap">{activeBranch.name}</span>
                        <span className="hidden md:inline" aria-hidden="true">·</span>
                        <span className={`font-semibold ${offlineMode ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {offlineMode ? 'Offline' : 'Synced'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Right Utility Controls */}
            <div className="flex items-center gap-1.5 md:gap-2 relative z-10 shrink-0">
                <button
                    type="button"
                    onClick={() => setShowShiftModal(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-emerald-500 hover:text-slate-950 text-slate-100 border border-white/10 font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    title="Shift Open / Blind Cash Count / Z-Report"
                >
                    <div className="icon-clipboard-check text-sm"></div>
                    <span className="hidden lg:inline">Shift Z-Report</span>
                </button>

                <button
                    type="button"
                    onClick={() => setShowLowStockModal(true)}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        lowStockItems.length > 0 
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950' 
                            : 'bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10'
                    }`}
                    title={`Low stock alerts (threshold < ${lowStockThreshold} units)`}
                >
                    <div className="icon-triangle-alert text-sm"></div>
                    <span className="font-checkout-mono font-bold">{lowStockItems.length}</span>
                    <span className="hidden xl:inline">Alerts</span>
                </button>

                {typeof PwaSyncControls === 'function' && <PwaSyncControls />}

                <button 
                    type="button"
                    onClick={() => setOfflineMode(!offlineMode)}
                    className={`p-2 rounded-lg transition-colors border ${offlineMode ? 'bg-rose-600 border-rose-500 text-white' : 'bg-white/10 border-white/10 text-slate-200 hover:bg-white/15'}`}
                    title="Toggle Offline Mode"
                >
                    <div className={`icon-${offlineMode ? 'wifi-off' : 'wifi'} text-sm`}></div>
                </button>

                <button 
                    type="button"
                    onClick={() => setCurrency(prev => prev === 'KES' ? 'USD' : 'KES')}
                    className="px-2.5 py-1.5 bg-white/10 hover:bg-white/15 rounded-lg border border-white/10 text-xs font-checkout-mono font-bold text-white hidden sm:block"
                    title="Switch Currency"
                >
                    {currency}
                </button>

                <button
                    type="button"
                    onClick={() => setDarkMode(d => !d)}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10 text-amber-300 transition-colors cursor-pointer"
                    title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    aria-label="Toggle Light/Dark Mode"
                >
                    <div className={`icon-${darkMode ? 'sun' : 'moon'} text-sm`}></div>
                </button>

                <button
                    type="button"
                    onClick={() => setShowShortcutsModal(true)}
                    className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10 text-slate-100 text-xs font-checkout-mono font-bold hidden sm:inline-flex items-center cursor-pointer"
                    title="POS Keyboard Shortcuts (?)"
                    aria-label="Keyboard Shortcuts"
                >
                    ?
                </button>

                <div className="hidden sm:flex items-center gap-1.5 border-r border-white/15 pr-2">
                    <button type="button" onClick={() => setShowScanner(true)} className="p-2 rounded-lg hover:bg-white/10 text-slate-200 hover:text-white transition-colors" title="Barcode Scanner (F10)">
                        <div className="icon-scan-barcode text-lg"></div>
                    </button>
                    <button type="button" onClick={() => setShowEmergency(true)} className="p-2 rounded-lg hover:bg-rose-500/20 text-rose-300 hover:text-white transition-colors" title="Store Emergency Contacts">
                        <div className="icon-phone-call text-lg"></div>
                    </button>
                </div>

                <div className="text-right hidden lg:block px-1">
                    <p className="text-sm font-checkout-mono font-bold leading-none text-white">{currentTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                    <p className="text-[10px] text-slate-400 font-checkout-mono mt-0.5">{currentTime.toLocaleDateString()}</p>
                </div>
                
                <button
                    type="button"
                    onClick={handleLogout}
                    title={`Switch Cashier / Sign Out (${currentUser.name} · ${currentUser.role || 'Cashier'})`}
                    className="flex items-center gap-2 bg-white/10 hover:bg-white/15 py-1.5 px-2.5 rounded-xl border border-white/10 transition-colors cursor-pointer"
                >
                    <div className="hidden sm:flex flex-col items-end">
                        <span className="text-[10px] text-emerald-400 font-semibold leading-none mb-0.5 capitalize">{currentUser.role || 'Cashier'}</span>
                        <span className="text-xs font-bold text-white leading-none">{currentUser.name.split(' ')[0]}</span>
                    </div>
                    {(() => {
                        const dutyGender = typeof resolveStaffGender === 'function' ? resolveStaffGender(currentUser) : (currentUser?.gender === 'female' ? 'female' : 'male');
                        const isFem = dutyGender === 'female';
                        return (
                            <div
                                aria-label={isFem ? 'Female cashier on duty' : 'Male cashier on duty'}
                                className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                                    isFem
                                        ? 'bg-rose-500/25 border-rose-400/45 text-rose-200'
                                        : 'bg-sky-500/25 border-sky-400/45 text-sky-200'
                                }`}
                            >
                                {isFem ? (
                                    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M7.5 11.5c0-3.5 2-6 4.5-6s4.5 2.5 4.5 6c0 1.4.4 2.5 1 3.3" />
                                        <path d="M6.5 14.8c.6-.8 1-1.9 1-3.3" />
                                        <circle cx="12" cy="9.5" r="3" fill="currentColor" fillOpacity="0.22" />
                                        <path d="M6 20c.8-3.1 3.1-4.8 6-4.8s5.2 1.7 6 4.8" />
                                    </svg>
                                ) : (
                                    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M8.8 7.5c.7-1.6 1.9-2.3 3.2-2.3 1.4 0 2.6.8 3.2 2.3" />
                                        <circle cx="12" cy="9.2" r="3.1" fill="currentColor" fillOpacity="0.22" />
                                        <path d="M5 20.2c.8-3.3 3.4-5.2 7-5.2s6.2 1.9 7 5.2" />
                                        <path d="M10 15.2l2 2.1 2-2.1" />
                                    </svg>
                                )}
                            </div>
                        );
                    })()}
                </button>
            </div>
          </div>

          {/* Dedicated Full-Width Workspace Navigation Strip — all 11 tabs clearly visible with no scrolling */}
          <nav
              aria-label="Workspace Navigation"
              className="hidden md:flex flex-wrap items-center justify-between gap-1 bg-slate-900 border-t border-slate-800 px-3 md:px-5 py-1.5"
          >
              {tabs.map(tab => {
                  const isActive = activeTab === tab.id;
                  const isLocked = typeof canAccessTab === 'function' ? !canAccessTab(currentUser, tab.id) : false;
                  const isInventoryWithAlert = tab.id === 'inventory' && lowStockItems.length > 0;
                  const reqRole = typeof getRequiredRoleLabel === 'function' ? getRequiredRoleLabel(tab.id) : '';
                  return (
                      <button
                          key={tab.id}
                          type="button"
                          onClick={() => navigateToTab(tab.id)}
                          title={isLocked ? `${tab.label} (Locked · Requires ${reqRole})` : isInventoryWithAlert ? `${lowStockItems.length} item(s) below ${lowStockThreshold}-unit threshold` : tab.label}
                          className={`relative flex-1 min-w-fit justify-center px-2.5 lg:px-3 py-1.5 rounded-lg flex items-center ${isInventoryWithAlert ? 'gap-2' : 'gap-1.5'} text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border ${
                              isActive
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                              : isLocked
                                  ? 'bg-transparent border-transparent text-slate-500 hover:bg-white/5 hover:text-slate-300 opacity-75'
                                  : 'bg-transparent border-transparent text-slate-200 hover:bg-slate-800 hover:text-white'
                          }`}
                      >
                          <span className="relative inline-flex items-center justify-center shrink-0">
                              <span className={`icon-${tab.icon} text-sm ${isActive ? 'text-slate-950' : 'text-emerald-400'}`}></span>
                              {isInventoryWithAlert && (
                                  <span
                                      aria-label={`${lowStockItems.length} low stock items`}
                                      className={`absolute -top-2 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-extrabold font-checkout-mono flex items-center justify-center leading-none shadow-sm ring-2 ${
                                          isActive ? 'ring-emerald-500' : 'ring-slate-900'
                                      } ${
                                          hasOutOfStockItems
                                              ? 'bg-rose-500 text-white'
                                              : 'bg-amber-400 text-slate-950'
                                      }`}
                                  >
                                      {lowStockItems.length > 99 ? '99+' : lowStockItems.length}
                                  </span>
                              )}
                          </span>
                          <span>{tab.label}</span>
                          {isLocked && <span className="icon-lock text-[10px] text-amber-400/90 shrink-0"></span>}
                      </button>
                  );
              })}
          </nav>
        </header>

        {/* Scheduled Daily Z-Report Due Alert Banner */}
        {zReportAlert?.dueNow && (
            <div className="bg-amber-400 text-slate-950 border-b border-amber-500 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 z-20">
                <div className="flex items-center gap-2 font-bold">
                    <span className="icon-bell-ring text-sm"></span>
                    <span>Daily Z-Report due (scheduled {zReportAlert.closeTime}) · Today: {zReportAlert.ordersToday} orders · KES {Number(zReportAlert.revenueToday || 0).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => setShowShiftModal(true)} className="px-2.5 py-1 bg-slate-950 text-white rounded-lg font-bold text-[11px] cursor-pointer">Open Z-Report</button>
                    <button type="button" onClick={() => {
                        setZReportAlert(prev => prev ? { ...prev, dueNow: false } : null);
                        if (window.opsSync) {
                            const existing = window.opsSync.opsLoadLocal('freshmart_zreport_alerts_v1', { enabled: true, closeTime: zReportAlert.closeTime, activeDays: [0,1,2,3,4,5,6] });
                            window.opsSync.opsSave('zreport_alerts', 'freshmart_zreport_alerts_v1', { ...existing, lastAcknowledgedDate: zReportAlert.todayDate });
                        }
                    }} className="px-2 py-1 bg-amber-300 hover:bg-amber-200 text-slate-950 rounded-lg font-bold text-[11px] cursor-pointer">Dismiss Today</button>
                </div>
            </div>
        )}

        <div className="flex-1 flex min-h-0 overflow-hidden relative">
            
            {/* Mobile Menu Drawer */}
            {showMobileMenu && (
                <div className="absolute inset-0 z-50 flex md:hidden">
                    <div className="w-64 bg-slate-950 text-white shadow-2xl flex flex-col border-r border-slate-800">
                        <div className="p-4 border-b border-slate-800 flex justify-between items-center">
                            <h2 className="font-bold text-base">Navigation</h2>
                            <button type="button" onClick={() => setShowMobileMenu(false)} className="p-2 hover:bg-slate-800 rounded-lg"><div className="icon-x text-lg"></div></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2 space-y-1">
                            {tabs.map(tab => {
                                const isLocked = typeof canAccessTab === 'function' ? !canAccessTab(currentUser, tab.id) : false;
                                const isInventoryWithAlert = tab.id === 'inventory' && lowStockItems.length > 0;
                                return (
                                    <button 
                                        key={tab.id}
                                        type="button"
                                        onClick={() => { navigateToTab(tab.id); setShowMobileMenu(false); }}
                                        className={`w-full text-left px-4 py-3 rounded-lg flex items-center justify-between gap-3 transition-colors ${
                                            activeTab === tab.id ? 'bg-emerald-500 text-slate-950 font-bold' : isLocked ? 'text-slate-500 hover:bg-slate-900' : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <span className="relative inline-flex items-center justify-center">
                                                <span className={`icon-${tab.icon}`}></span>
                                                {isInventoryWithAlert && (
                                                    <span className={`absolute -top-2 -right-2 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-extrabold font-checkout-mono flex items-center justify-center ${hasOutOfStockItems ? 'bg-rose-500 text-white' : 'bg-amber-400 text-slate-950'}`}>
                                                        {lowStockItems.length > 99 ? '99+' : lowStockItems.length}
                                                    </span>
                                                )}
                                            </span>
                                            <span className="text-sm">{tab.label}</span>
                                        </div>
                                        {isLocked ? (
                                            <span className="icon-lock text-xs text-amber-400"></span>
                                        ) : isInventoryWithAlert && (
                                            <span className="text-[11px] font-checkout-mono font-bold px-2 py-0.5 rounded bg-amber-400/20 text-amber-300">
                                                {lowStockItems.length} low
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <div className="flex-1 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowMobileMenu(false)}></div>
                </div>
            )}

            {activeTab === 'pos' && (
                <div className={`${showMobileCart ? 'fixed inset-0 z-50 w-full' : 'hidden md:flex w-[var(--sidebar-width)]'} flex-col bg-white border-r border-slate-200 relative min-h-0 shrink-0`}>
                    <CartSystem
                        cart={cart}
                        products={products}
                        activeBranchId={activeBranchId}
                        activeBranchName={activeBranch.name}
                        pricingMode={pricingMode}
                        customers={customers}
                        selectedCustomer={selectedCustomer}
                        onSelectCustomer={setSelectedCustomer}
                        onViewCustomerProfile={setViewingCustomer}
                        onAddCustomer={handleAddCustomer}
                        onAddItem={addToCart}
                        onUpdateQuantity={updateQuantity}
                        onSetQuantity={setItemQuantity}
                        onRemoveItem={removeFromCart}
                        onToggleUnitMode={handleToggleUnitMode}
                        onHoldCart={handleHoldCart}
                        onOpenParkedModal={() => setShowParkedModal(true)}
                        parkedCount={parkedCarts.length}
                        onClearCart={handleClearCart}
                        discount={cartDiscount}
                        onChangeDiscount={setCartDiscount}
                        couponCode={couponCode}
                        onChangeCouponCode={setCouponCode}
                        promoRules={promoRules}
                        promoSummary={promoSummary}
                        taxSummary={taxSummary}
                        onOpenDrawer={handleDrawer}
                        isDrawerOpen={showDrawerModal}
                        onQuickPayment={handleQuickPayment}
                        getPaymentButtonStyle={getPaymentButtonStyle}
                        formatPrice={formatPrice}
                        scrollRef={cartScrollRef}
                        onCloseMobileCart={() => setShowMobileCart(false)}
                    />
                </div>
            )}

            <div className="flex-1 flex flex-col bg-slate-100 min-w-0 min-h-0 overflow-hidden">
                {activeTab !== 'pos' && (
                    <div className="bg-white border-b border-slate-200 px-4 sm:px-5 py-2 flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-2.5">
                            <button
                                type="button"
                                onClick={handleGoBack}
                                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
                            >
                                <span className="icon-arrow-left text-sm"></span>
                                <span>Back</span>
                            </button>
                            <span className="text-slate-300" aria-hidden="true">/</span>
                            <span className="text-xs font-bold text-slate-700 capitalize">
                                {(tabs.find(t => t.id === activeTab) || {}).label || activeTab}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigateToTab('pos')}
                            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                        >
                            <span>POS Register</span>
                            <span className="icon-layout-grid text-xs"></span>
                        </button>
                    </div>
                )}
                {activeTab === 'pos' && (
                    <>
                        {/* Compact POS Search, Branch Switcher, Wholesale Toggle & Category Filter Toolbar */}
                        <div className="bg-white border-b border-slate-200 px-3 py-2 shrink-0 z-10 space-y-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap lg:flex-nowrap">
                                <div className="relative flex-1 min-w-[140px]">
                                    <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400">
                                        <div className="icon-search text-xs"></div>
                                    </div>
                                    <input 
                                        ref={searchInputRef}
                                        type="text" 
                                        placeholder="Search name / SKU (F2)" 
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 rounded-lg outline-none transition-colors text-xs"
                                    />
                                </div>

                                {/* Branch Selector */}
                                <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 shrink-0">
                                    <span className="icon-map-pin text-xs text-emerald-700 shrink-0"></span>
                                    <select
                                        aria-label="Active Branch"
                                        value={activeBranchId}
                                        onChange={(e) => handleSwitchBranch(e.target.value)}
                                        className="bg-transparent text-[11px] font-bold text-slate-800 outline-none cursor-pointer max-w-[130px]"
                                    >
                                        {branchList.map(b => (
                                            <option key={b.id} value={b.id}>{b.name}</option>
                                        ))}
                                    </select>
                                </div>

                                {/* Retail / Wholesale Mode Toggle */}
                                <div className="inline-flex bg-slate-100 border border-slate-200 p-0.5 rounded-lg shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => handleSetPricingMode('retail')}
                                        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                            pricingMode === 'retail' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Retail
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleSetPricingMode('wholesale')}
                                        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                            pricingMode === 'wholesale' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        W/sale
                                    </button>
                                </div>

                                <button 
                                    type="button"
                                    onClick={() => { setLookupInitialScan(null); setShowLookup(true); }}
                                    className="px-2.5 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                    title="Camera & Hardware Barcode / QR Scanner [F2]"
                                >
                                    <div className="icon-scan-line text-sm text-emerald-700"></div>
                                    <span className="hidden xl:inline font-semibold text-[11px]">Scan</span>
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => { setLookupInitialScan(null); setShowLookup(true); }}
                                    className="px-2 py-1.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-200/70 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                    title="Item SKU Lookup"
                                >
                                    <div className="icon-scan-search text-sm"></div>
                                    <span className="hidden 2xl:inline font-semibold text-[11px]">Lookup</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => openDashboardBarcodePrinter(cart.length > 0 ? cart.map(c => c.id) : null)}
                                    className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white border border-slate-900 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                                    title="Select items and print custom barcode + Supermarket QR labels"
                                >
                                    <div className="icon-qr-code text-sm text-emerald-400"></div>
                                    <span className="hidden xl:inline font-semibold text-[11px]">Labels</span>
                                </button>
                            </div>
                            
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex gap-1.5 overflow-x-auto no-scrollbar flex-1">
                                    {CATEGORIES.map(cat => {
                                        const active = selectedCategory === cat.id;
                                        return (
                                            <button
                                                key={cat.id}
                                                type="button"
                                                onClick={() => setSelectedCategory(cat.id)}
                                                className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors border shrink-0 whitespace-nowrap cursor-pointer ${
                                                    active 
                                                    ? 'bg-slate-900 text-white border-slate-900' 
                                                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                                                }`}
                                            >
                                                <div className={`icon-${cat.icon} text-xs ${active ? 'text-emerald-400' : 'text-slate-500'}`}></div>
                                                <span className="text-[11px] font-semibold">{cat.name}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <span className="hidden sm:inline-block text-[10.5px] font-checkout-mono font-bold text-slate-500 whitespace-nowrap shrink-0">
                                    {filteredProducts.length} items
                                </span>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 bg-slate-100/90 custom-scrollbar">
                            <div className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2.5">
                                {filteredProducts.map(product => (
                                    <ProductCard
                                        key={product.id}
                                        product={product}
                                        onAdd={addToCart}
                                        onInspect={setInspectingProduct}
                                        formatPrice={formatPrice}
                                        lowStockThreshold={lowStockThreshold}
                                        activeBranchId={activeBranchId}
                                        pricingMode={pricingMode}
                                    />
                                ))}
                            </div>
                        </div>
                    </>
                )}
                
                {activeTab === 'customers' && typeof CustomersDashboard === 'function' && (
                    <CustomersDashboard
                        customers={customers}
                        setCustomers={setCustomers}
                        history={history}
                        debtors={debtors}
                        setDebtors={setDebtors}
                        onCollectDebtorPayment={handleCollectDebtorPayment}
                        currentUser={currentUser}
                        formatPrice={formatPrice}
                    />
                )}
                {activeTab === 'inventory' && (
                    <div className="p-5 sm:p-6 overflow-y-auto h-full bg-slate-100/90 custom-scrollbar">
                        <InventoryView 
                            products={products} 
                            onUpdateProduct={handleUpdateProduct} 
                            onAddProduct={handleAddProduct}
                            onDeleteProduct={handleDeleteProduct}
                            threshold={lowStockThreshold}
                            onUpdateThreshold={handleUpdateLowStockThreshold}
                            onRestockProduct={handleRestockProduct}
                            activeBranchId={activeBranchId}
                            onPrintLabels={openDashboardBarcodePrinter}
                        />
                    </div>
                )}
                {activeTab === 'accounting' && (
                    <AccountingView
                        bankTotal={bankTotal}
                        cashTotal={cashDrawerTotal}
                        history={history}
                        salesTotals={salesTotals}
                        expenses={expenses}
                        setExpenses={setExpenses}
                        debtors={debtors}
                        setDebtors={setDebtors}
                        onCollectDebtorPayment={handleCollectDebtorPayment}
                    />
                )}
                {activeTab === 'suppliers' && (
                    <SuppliersView
                        suppliers={suppliers}
                        setSuppliers={setSuppliers}
                        purchaseOrders={purchaseOrders}
                        setPurchaseOrders={setPurchaseOrders}
                        products={products}
                        activeBranchId={activeBranchId}
                        onReceivePO={handleReceivePO}
                    />
                )}
                {activeTab === 'transfers' && (
                    <StockTransfer
                        products={products}
                        transfers={transfers}
                        onAddTransfer={(t) => setTransfers(prev => [t, ...prev])}
                        onTransfer={(items, fromBranchId) => deductInventory(items, fromBranchId)}
                        onReceiveTransfer={handleReceiveTransfer}
                        activeBranchId={activeBranchId}
                    />
                )}
                {activeTab === 'barcode' && (
                    <BarcodeGenerator
                        products={products}
                        activeBranchId={activeBranchId}
                        activeBranch={activeBranch}
                        lowStockThreshold={lowStockThreshold}
                        onAddProduct={handleAddProduct}
                        onTestQrScan={handleTestQrScanFromGenerator}
                    />
                )}
                {activeTab === 'settings' && (
                    <SettingsDashboard
                        currentUser={currentUser}
                        lowStockThreshold={lowStockThreshold}
                        onUpdateLowStockThreshold={handleUpdateLowStockThreshold}
                        activeBranchId={activeBranchId}
                        activeBranchName={activeBranch.name}
                        onSwitchBranch={handleSwitchBranch}
                        products={products}
                        customers={customers}
                        history={history}
                        suppliers={suppliers}
                        purchaseOrders={purchaseOrders}
                        transfers={transfers}
                        expenses={expenses}
                        debtors={debtors}
                        voidLogs={voidLogs}
                        shiftHistory={shiftHistory}
                        pricingMode={pricingMode}
                        onSetPricingMode={handleSetPricingMode}
                        darkMode={darkMode}
                        onToggleDarkMode={() => setDarkMode(d => !d)}
                        offlineMode={offlineMode}
                        onToggleOfflineMode={() => setOfflineMode(v => !v)}
                        lastSyncedAt={lastSyncedAt}
                        onManualSync={handleManualSync}
                        onOpenShortcuts={() => setShowShortcutsModal(true)}
                    />
                )}
                {activeTab === 'staff' && typeof StaffWorkforceView === 'function' && (
                    <StaffWorkforceView
                        currentUser={currentUser}
                        history={history}
                        activeBranchName={activeBranch.name}
                        formatPrice={formatPrice}
                    />
                )}
                {activeTab === 'reports' && (
                    <ReportDashboard
                        history={history}
                        salesTotals={salesTotals}
                        products={products}
                        lowStockThreshold={lowStockThreshold}
                        activeBranchId={activeBranchId}
                        activeBranchName={activeBranch.name}
                    />
                )}
                {activeTab === 'history' && (
                    <div className="p-5 sm:p-6 overflow-y-auto h-full bg-slate-100/90 custom-scrollbar">
                        <TransactionHistory
                            history={history}
                            salesTotals={salesTotals}
                            voidLogs={voidLogs}
                            onView={handleViewTransaction}
                            onRefund={handleRefund}
                            activeBranchName={activeBranch.name}
                            formatPrice={formatPrice}
                            onBackToPos={() => navigateToTab('pos')}
                        />
                    </div>
                )}
            </div>

            {/* Right Sidebar - Receipt */}
            {activeTab === 'pos' && (
                <div className="w-[var(--receipt-width)] hidden lg:block shrink-0 border-l border-slate-200 bg-slate-100 transition-all duration-300 z-20">
                    <ReceiptPanel 
                        cart={cart} 
                        total={grandTotal}
                        taxSummary={taxSummary}
                        discount={cartDiscountAmount}
                        branchName={activeBranch.name}
                        lastTransaction={currentTransaction} 
                        customer={selectedCustomer}
                        cashier={currentUser}
                        onSaleClick={() => { setLookupInitialScan(null); setShowLookup(true); }}
                        onPaymentClick={() => { setPaymentInitialMethod('mpesa'); setShowPayment(true); }}
                        onViewReceipts={goToHistory}
                        formatPrice={formatPrice}
                    />
                </div>
            )}

        </div>

        {showPayment && (
            <PaymentModal 
                total={taxSummary.grossSubtotal ?? grossCartTotal}
                subtotal={cartTotal}
                taxAmount={taxAmount}
                taxSummary={taxSummary}
                branchName={activeBranch.name}
                cartItems={cart}
                cashierName={currentUser ? currentUser.name : 'Cashier'}
                customer={selectedCustomer}
                initialMethod={paymentInitialMethod}
                initialDiscountType={cartDiscount.type}
                initialDiscountValue={cartDiscount.value}
                completedTransaction={currentTransaction}
                onConfirm={handlePayment}
                onCancel={() => setShowPayment(false)}
                onViewReceipt={() => {
                    setShowPayment(false);
                    setShowReceiptPopup(true);
                }}
                formatPrice={formatPrice}
            />
        )}

        {/* Low Stock Alert Center Modal */}
        <LowStockModal
            isOpen={showLowStockModal}
            onClose={() => setShowLowStockModal(false)}
            products={products}
            threshold={lowStockThreshold}
            activeBranchId={activeBranchId}
            onUpdateThreshold={handleUpdateLowStockThreshold}
            onRestockProduct={handleRestockProduct}
            onNavigateTab={(tab) => {
                navigateToTab(tab);
                setShowLowStockModal(false);
            }}
            onPrintLabels={(ids) => openDashboardBarcodePrinter(ids)}
            formatPrice={formatPrice}
        />

        {accessNotice && (
            <div className="fixed top-20 right-4 z-[120] max-w-md bg-amber-950 text-amber-50 border border-amber-500/60 rounded-2xl shadow-2xl px-4 py-3 text-xs flex items-start gap-3 dash-modal-in">
                <div className="icon-lock text-amber-400 text-base shrink-0 mt-0.5"></div>
                <div className="flex-1 leading-relaxed">{accessNotice}</div>
                <button type="button" onClick={() => setAccessNotice(null)} className="text-amber-300 hover:text-white font-bold cursor-pointer">Close</button>
            </div>
        )}
        {showShortcutsModal && (
            <div className="fixed inset-0 bg-slate-950/65 z-[120] flex items-center justify-center p-4 backdrop-blur-xs" onClick={e => { if (e.target === e.currentTarget) setShowShortcutsModal(false); }}>
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden dash-modal-in">
                    <div className="bg-slate-900 px-5 py-4 text-white flex justify-between items-center">
                        <h3 className="font-extrabold text-sm">POS Keyboard Shortcuts</h3>
                        <button type="button" onClick={() => setShowShortcutsModal(false)} className="cursor-pointer"><div className="icon-x"></div></button>
                    </div>
                    <div className="p-5 space-y-2 text-xs">
                        {[
                            ['F2', 'Focus Register product search'],
                            ['F4', 'Open Payment screen (when cart has items)'],
                            ['F6', 'Toggle Retail / Wholesale pricing'],
                            ['F7', 'Park / Hold current cart'],
                            ['F8', 'Open Parked Carts queue'],
                            ['F9', 'Open Cash Drawer'],
                            ['F10', 'Open Barcode / QR Scanner'],
                            ['?', 'Show / hide this shortcuts guide'],
                            ['Esc', 'Dismiss notice or shortcuts guide']
                        ].map(([k, desc]) => (
                            <div key={k} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                                <span className="text-slate-700 font-medium">{desc}</span>
                                <kbd className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-checkout-mono font-bold text-slate-900">{k}</kbd>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        )}
        <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 px-4 py-1 flex flex-wrap items-center justify-between gap-2 text-[10px] font-checkout-mono shrink-0 z-30">
            <span>FreshMart Supermarket &amp; Wholesale · Tel: +254792505624</span>
            <span className="font-bold text-white tracking-wide">***System Developed by clinton weisei***</span>
        </footer>
      </div>
    );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
if (typeof window !== 'undefined') window.__SMARTSHOP_BOOTED = true;