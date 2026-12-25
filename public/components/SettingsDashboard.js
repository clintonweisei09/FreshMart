function SettingsDashboard({
    currentUser,
    lowStockThreshold = 20,
    onUpdateLowStockThreshold,
    activeBranchId = 'L1',
    activeBranchName = 'Main Store (CBD)',
    onSwitchBranch,
    products = [],
    customers = [],
    history = [],
    suppliers = [],
    purchaseOrders = [],
    transfers = [],
    expenses = [],
    debtors = [],
    voidLogs = [],
    shiftHistory = [],
    pricingMode = 'retail',
    onSetPricingMode,
    darkMode = false,
    onToggleDarkMode,
    offlineMode = false,
    onToggleOfflineMode,
    lastSyncedAt,
    onManualSync,
    onOpenShortcuts
}) {
    const [activeSection, setActiveSection] = React.useState('business');
    const [settingsQuery, setSettingsQuery] = React.useState('');
    const [savedToast, setSavedToast] = React.useState(null);
    const [dirtyCount, setDirtyCount] = React.useState(0);
    const [confirmResetKey, setConfirmResetKey] = React.useState(false);

    // Unified POS settings persisted to localStorage
    const [posSettings, setPosSettings] = React.useState(() => {
        if (typeof getPosSettings === 'function') return getPosSettings();
        return {};
    });

    // Hardware toggle state
    const [hardware, setHardware] = React.useState(() => {
        try {
            const raw = localStorage.getItem('smartshop_hardware_flags');
            if (raw) return JSON.parse(raw);
        } catch {}
        return { printer: true, scanner: true, drawer: true, scale: false, customerDisplay: false };
    });

    // M-Pesa persisted settings + live Daraja probe
    const [mpesaStoreNum, setMpesaStoreNum] = React.useState(() => {
        try { return localStorage.getItem('pos_mpesa_store_num') || '1404688'; } catch { return '1404688'; }
    });
    const [mpesaTillNum, setMpesaTillNum] = React.useState(() => {
        try { return localStorage.getItem('pos_mpesa_till_num') || '1878889'; } catch { return '1878889'; }
    });
    const [mpesaStatus, setMpesaStatus] = React.useState(null);
    const [mpesaChecking, setMpesaChecking] = React.useState(false);

    // Loyalty rules synced with CustomersDashboard (smartshop_loyalty_rules)
    const [loyaltyRules, setLoyaltyRules] = React.useState(() => {
        if (typeof getLoyaltyRules === 'function') return getLoyaltyRules();
        try {
            const raw = localStorage.getItem('smartshop_loyalty_rules');
            if (raw) return { spendPerPoint: 100, earnPerKes: 100, kesPerPointRedeem: 1, redeemValueKes: 1, minRedeemPoints: 20, maxRedeemPercent: 50, silverMin: 200, goldMin: 600, vipMin: 1500, welcomePoints: 25, ...JSON.parse(raw) };
        } catch {}
        return { spendPerPoint: 100, earnPerKes: 100, kesPerPointRedeem: 1, redeemValueKes: 1, minRedeemPoints: 20, maxRedeemPercent: 50, silverMin: 200, goldMin: 600, vipMin: 1500, welcomePoints: 25 };
    });

    // Staff Roster & PIN Management State
    const [staffRoster, setStaffRoster] = React.useState([]);
    const [staffLoading, setStaffLoading] = React.useState(false);
    const [staffFeedback, setStaffFeedback] = React.useState(null);
    const [resetTargetId, setResetTargetId] = React.useState('');
    const [resetNewPin, setResetNewPin] = React.useState('');
    const [resetAdminPin, setResetAdminPin] = React.useState('');
    const [newStaffName, setNewStaffName] = React.useState('');
    const [newStaffRole, setNewStaffRole] = React.useState('cashier');
    const [newStaffGender, setNewStaffGender] = React.useState('female');
    const [newStaffPin, setNewStaffPin] = React.useState('8989');

    // Till Hardware Validation & Serial State
    const [printerStatus, setPrinterStatus] = React.useState(() =>
        typeof getThermalPrinterStatus === 'function' ? getThermalPrinterStatus() : { serialSupported: false, serialConnected: false }
    );
    const [hardwareTestNotice, setHardwareTestNotice] = React.useState(null);
    const [scannerLoopbackInput, setScannerLoopbackInput] = React.useState('');
    const [scannerLoopbackResult, setScannerLoopbackResult] = React.useState(null);

    // KRA eTIMS VSCU / OSCU Live Status & Configuration State
    const [etimsStatus, setEtimsStatus] = React.useState(null);
    const [etimsForm, setEtimsForm] = React.useState({ vscuUrl: '', tin: 'P051234567Z', bhfId: '00' });
    const [etimsBusy, setEtimsBusy] = React.useState(false);
    const [etimsNotice, setEtimsNotice] = React.useState(null);
    const [etimsLastTestResult, setEtimsLastTestResult] = React.useState(null);

    // Import settings ref
    const importInputRef = React.useRef(null);

    const isSupervisor = ['admin', 'manager', 'developer'].includes(currentUser?.role) || currentUser?.id === 'CSH06';
    const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'developer' || currentUser?.id === 'CSH06';

    const showToast = React.useCallback((text, ok = true) => {
        setSavedToast({ text, ok, ts: Date.now() });
    }, []);

    React.useEffect(() => {
        if (!savedToast) return;
        const t = setTimeout(() => setSavedToast(null), 3200);
        return () => clearTimeout(t);
    }, [savedToast]);

    const updateSetting = React.useCallback((key, value) => {
        setPosSettings(prev => {
            const next = { ...prev, [key]: value };
            return next;
        });
        setDirtyCount(c => c + 1);
        if (key === 'autoPrintReceipt' && typeof setThermalAutoPrintEnabled === 'function') {
            setThermalAutoPrintEnabled(Boolean(value));
        }
        if (key === 'defaultPricingMode' && onSetPricingMode) {
            onSetPricingMode(value);
        }
    }, [onSetPricingMode]);

    const handleSaveAllSettings = React.useCallback(() => {
        if (typeof savePosSettings === 'function') {
            savePosSettings(posSettings);
        } else {
            try { localStorage.setItem('smartshop_pos_settings', JSON.stringify(posSettings)); } catch {}
        }
        try {
            localStorage.setItem('pos_mpesa_store_num', mpesaStoreNum);
            localStorage.setItem('pos_mpesa_till_num', mpesaTillNum);
            if (typeof saveLoyaltyRulesConfig === 'function') {
                const savedRules = saveLoyaltyRulesConfig(loyaltyRules);
                setLoyaltyRules(savedRules);
            } else {
                localStorage.setItem('smartshop_loyalty_rules', JSON.stringify(loyaltyRules));
            }
            localStorage.setItem('smartshop_hardware_flags', JSON.stringify(hardware));
        } catch {}
        setDirtyCount(0);
        showToast('All POS settings saved and applied.', true);
    }, [posSettings, mpesaStoreNum, mpesaTillNum, loyaltyRules, hardware, showToast]);

    const toggleHardware = (key) => {
        setHardware(prev => {
            const next = { ...prev, [key]: !prev[key] };
            try { localStorage.setItem('smartshop_hardware_flags', JSON.stringify(next)); } catch {}
            return next;
        });
        showToast(`${key.charAt(0).toUpperCase() + key.slice(1)} preference updated.`, true);
    };

    const loadStaffRoster = React.useCallback(async () => {
        if (typeof apiRequest !== 'function') return;
        setStaffLoading(true);
        const res = await apiRequest('/api/auth/staff', { method: 'GET', timeoutMs: 4000 });
        setStaffLoading(false);
        if (res.ok && Array.isArray(res.data?.staff)) {
            setStaffRoster(res.data.staff);
        }
    }, []);

    const loadEtimsStatus = React.useCallback(async () => {
        if (typeof apiRequest !== 'function') return;
        const res = await apiRequest('/api/etims/status', { method: 'GET', timeoutMs: 4000 });
        if (res.ok && res.data?.success) {
            setEtimsStatus(res.data);
            setEtimsForm({
                vscuUrl: res.data.vscuUrl || '',
                tin: res.data.tin || 'P051234567Z',
                bhfId: res.data.bhfId || '00'
            });
        }
    }, []);

    const loadMpesaStatus = React.useCallback(async () => {
        if (typeof apiRequest !== 'function') return;
        setMpesaChecking(true);
        const res = await apiRequest('/api/mpesa/status', { method: 'GET', timeoutMs: 5000 });
        setMpesaChecking(false);
        if (res.ok) {
            setMpesaStatus(res.data);
        } else {
            setMpesaStatus({ configured: false, mode: 'unreachable' });
        }
    }, []);

    React.useEffect(() => {
        if (activeSection === 'users') {
            loadStaffRoster();
        } else if (activeSection === 'hardware' || activeSection === 'business' || activeSection === 'tax') {
            loadEtimsStatus();
            if (typeof getThermalPrinterStatus === 'function') {
                setPrinterStatus(getThermalPrinterStatus());
            }
        } else if (activeSection === 'payments') {
            loadMpesaStatus();
        }
    }, [activeSection, loadStaffRoster, loadEtimsStatus, loadMpesaStatus]);

    // Hardware actions
    const handleConnectPrinter = async () => {
        if (typeof connectSerialThermalPrinter !== 'function') return;
        const res = await connectSerialThermalPrinter();
        if (typeof getThermalPrinterStatus === 'function') setPrinterStatus(getThermalPrinterStatus());
        setHardwareTestNotice({
            ok: res.ok,
            text: res.ok ? 'USB/Serial 80mm thermal printer paired cleanly.' : (res.error || 'Printer pairing cancelled.')
        });
    };

    const handleRunSelfTestPrint = async () => {
        if (typeof runThermalPrintSelfTest !== 'function') return;
        const res = await runThermalPrintSelfTest(currentUser?.name || 'Admin', activeBranchName);
        setHardwareTestNotice({ ok: Boolean(res?.ok), text: res?.detail || 'Thermal self-test dispatched.' });
    };

    const handleRunDrawerKick = async () => {
        if (typeof triggerCashDrawerKickPulse !== 'function') return;
        const res = await triggerCashDrawerKickPulse();
        setHardwareTestNotice({ ok: Boolean(res?.ok), text: res?.detail || 'Cash drawer RJ11 kick pulse dispatched.' });
    };

    const handleTestScannerLoopback = (e) => {
        e.preventDefault();
        const code = scannerLoopbackInput.trim();
        if (!code) return;

        if (typeof parseSupermarketQrPayload === 'function') {
            const qr = parseSupermarketQrPayload(code);
            if (qr) {
                setScannerLoopbackResult({
                    matched: true,
                    kind: 'Supermarket / eTIMS QR Payload',
                    detail: qr.receiptId ? `Receipt ${qr.receiptId} · Total ${qr.totalPaid || '--'}` : (qr.itemName || qr.storeName || 'Valid QR payload'),
                    code
                });
                if (typeof playBeep === 'function') playBeep();
                setScannerLoopbackInput('');
                return;
            }
        }

        if (typeof parseWeightedScaleBarcode === 'function') {
            const scale = parseWeightedScaleBarcode(code, products);
            if (scale) {
                setScannerLoopbackResult({
                    matched: true,
                    kind: 'EAN-13 Weighted Scale Barcode',
                    detail: `${scale.product.name} · ${scale.weightKg} Kg`,
                    code
                });
                if (typeof playBeep === 'function') playBeep();
                setScannerLoopbackInput('');
                return;
            }
        }

        const matched = products.find(p =>
            (p.barcode && String(p.barcode).trim() === code) ||
            (p.sku && String(p.sku).trim().toLowerCase() === code.toLowerCase()) ||
            String(p.id).trim() === code
        );
        if (matched) {
            setScannerLoopbackResult({
                matched: true,
                kind: 'Catalog SKU / Barcode',
                detail: `${matched.name} (${matched.sku || matched.barcode}) · KES ${Number(matched.price || 0).toLocaleString()}`,
                code
            });
            if (typeof playBeep === 'function') playBeep();
        } else {
            setScannerLoopbackResult({
                matched: false,
                kind: 'HID Input Received (Unmapped Code)',
                detail: `Scanner transmitted ${code.length} chars "${code}" with Enter terminator.`,
                code
            });
        }
        setScannerLoopbackInput('');
    };

    // eTIMS handlers
    const handleSaveEtimsConfig = async (e) => {
        e.preventDefault();
        if (typeof apiRequest !== 'function') return;
        setEtimsBusy(true);
        setEtimsNotice(null);
        const res = await apiRequest('/api/etims/config', {
            method: 'POST',
            body: {
                vscuUrl: etimsForm.vscuUrl.trim(),
                tin: etimsForm.tin.trim(),
                bhfId: etimsForm.bhfId.trim()
            }
        });
        setEtimsBusy(false);
        if (res.ok && res.data?.success) {
            setEtimsStatus(res.data);
            updateSetting('kraPin', etimsForm.tin.trim());
            setEtimsNotice({ ok: true, text: `KRA eTIMS configuration saved (${res.data.mode}).` });
        } else {
            setEtimsNotice({ ok: false, text: res.data?.error || 'Could not save eTIMS configuration.' });
        }
    };

    const handleRunEtimsTestSign = async () => {
        if (typeof apiRequest !== 'function') return;
        setEtimsBusy(true);
        setEtimsNotice(null);
        const res = await apiRequest('/api/etims/sign', {
            method: 'POST',
            body: {
                txId: `TEST-${Date.now().toString().slice(-6)}`,
                branchCode: activeBranchId,
                total: 1160,
                taxAmount: 160,
                netSubtotal: 1000,
                paymentMethod: 'M-Pesa',
                cashierName: currentUser?.name || 'Admin',
                customerName: 'eTIMS Diagnostic Check',
                items: [{ id: 'TEST-01', sku: 'TEST-01', name: 'eTIMS Signing Probe', quantity: 1, price: 1160, taxClass: 'A' }]
            }
        });
        setEtimsBusy(false);
        if (res.ok && res.data?.etims) {
            setEtimsLastTestResult(res.data.etims);
            setEtimsNotice({ ok: true, text: `Signed CUIN ${res.data.etims.cuin} (${res.data.etims.mode}).` });
            loadEtimsStatus();
        } else {
            setEtimsNotice({ ok: false, text: res.data?.error || 'eTIMS signing test failed.' });
        }
    };

    // Staff handlers
    const handleResetStaffPin = async (e) => {
        e.preventDefault();
        if (!resetTargetId || !resetNewPin.trim()) return;
        setStaffFeedback(null);
        const res = await apiRequest('/api/auth/reset-pin', {
            method: 'POST',
            body: {
                userId: resetTargetId,
                newPin: resetNewPin.trim(),
                adminPin: resetAdminPin.trim() || undefined
            }
        });
        if (res.ok && res.data?.success) {
            setStaffFeedback({ ok: true, text: `Updated PIN for ${res.data.user?.name || resetTargetId}.` });
            setResetTargetId('');
            setResetNewPin('');
            setResetAdminPin('');
            loadStaffRoster();
        } else {
            setStaffFeedback({ ok: false, text: res.data?.error || 'Failed to update staff PIN.' });
        }
    };

    const handleCreateStaff = async (e) => {
        e.preventDefault();
        if (!newStaffName.trim() || newStaffPin.trim().length < (Number(posSettings.minPinLength) || 4)) {
            setStaffFeedback({ ok: false, text: `Enter staff name and at least a ${Number(posSettings.minPinLength) || 4}-character PIN.` });
            return;
        }
        setStaffFeedback(null);
        const res = await apiRequest('/api/auth/staff', {
            method: 'POST',
            body: {
                name: newStaffName.trim(),
                role: newStaffRole,
                gender: newStaffGender,
                pin: newStaffPin.trim()
            }
        });
        if (res.ok && res.data?.success) {
            setStaffFeedback({ ok: true, text: `Added ${res.data.user?.name} (${res.data.user?.role}).` });
            setNewStaffName('');
            setNewStaffPin('8989');
            if (Array.isArray(res.data.staff)) setStaffRoster(res.data.staff);
        } else {
            setStaffFeedback({ ok: false, text: res.data?.error || 'Could not add staff user.' });
        }
    };

    const handleSetAllCashierPins8989 = async () => {
        if (typeof apiRequest !== 'function') return;
        setStaffFeedback(null);
        const res = await apiRequest('/api/auth/set-cashier-pins', { method: 'POST', body: { pin: '8989', scope: 'all' } });
        if (res.ok && res.data?.success) {
            setStaffFeedback({ ok: true, text: `All ${res.data.updatedCount} staff accounts (cashiers, managers, admins) updated to PIN 8989.` });
            if (Array.isArray(res.data.staff)) setStaffRoster(res.data.staff);
        } else {
            setStaffFeedback({ ok: false, text: res.data?.error || 'Could not update staff PINs.' });
        }
    };

    const handleRegisterMyFingerprint = async () => {
        if (typeof registerMobileFingerprint !== 'function' || !currentUser?.id) return;
        setStaffFeedback(null);
        const token = typeof getApiAuthToken === 'function' ? getApiAuthToken() : '';
        const res = await registerMobileFingerprint(currentUser.id, token);
        if (res.ok) {
            setStaffFeedback({ ok: true, text: `${res.deviceLabel || 'Device fingerprint'} registered for ${currentUser.name}! You can now log in using your phone fingerprint.` });
            if (Array.isArray(res.staff)) setStaffRoster(res.staff);
        } else {
            setStaffFeedback({ ok: false, text: res.error || 'Could not register device fingerprint.' });
        }
    };

    // Backup & Import handlers
    const triggerDownload = (filename, content, mimeType) => {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleExportFullBackup = () => {
        const payload = {
            exportedAt: new Date().toISOString(),
            app: 'FreshMart POS',
            developer: '***System Developed by clinton weisei***',
            support: '+254792505624',
            branch: { id: activeBranchId, name: activeBranchName },
            settings: posSettings,
            loyaltyRules,
            mpesa: { storeNumber: mpesaStoreNum, tillNumber: mpesaTillNum },
            hardware,
            counts: {
                products: products.length,
                customers: customers.length,
                history: history.length,
                suppliers: suppliers.length,
                purchaseOrders: purchaseOrders.length,
                transfers: transfers.length,
                expenses: expenses.length,
                debtors: debtors.length,
                voidLogs: voidLogs.length,
                shiftHistory: shiftHistory.length
            },
            data: { products, customers, history, suppliers, purchaseOrders, transfers, expenses, debtors, voidLogs, shiftHistory }
        };
        const stamp = new Date().toISOString().slice(0, 10);
        triggerDownload(`freshmart-pos-backup-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
        showToast('Full POS backup downloaded.', true);
    };

    const handleExportSettingsOnly = () => {
        const payload = {
            exportedAt: new Date().toISOString(),
            type: 'freshmart-pos-settings',
            settings: posSettings,
            loyaltyRules,
            mpesa: { storeNumber: mpesaStoreNum, tillNumber: mpesaTillNum },
            hardware,
            lowStockThreshold,
            darkMode
        };
        triggerDownload(`freshmart-settings-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
        showToast('Settings configuration exported.', true);
    };

    const handleExportAuditCsv = () => {
        const rows = [
            ['Category', 'Metric', 'Value'],
            ['Store', 'Business Name', posSettings.businessName || 'FreshMart Supermarket & Wholesale'],
            ['Store', 'KRA PIN', posSettings.kraPin || 'P051234567Z'],
            ['Store', 'Phone', posSettings.phone || '+254792505624'],
            ['Branch', 'Active Branch', `${activeBranchName} (${activeBranchId})`],
            ['Catalog', 'Total SKUs', products.length],
            ['CRM', 'Customers', customers.length],
            ['Sales', 'Transactions', history.length],
            ['Procurement', 'Suppliers', suppliers.length],
            ['Procurement', 'Purchase Orders', purchaseOrders.length],
            ['Logistics', 'Stock Transfers', transfers.length],
            ['Finance', 'Expenses', expenses.length],
            ['Finance', 'Debtors', debtors.length],
            ['Security', 'Void Logs', voidLogs.length],
            ['Shifts', 'Closed Shifts', shiftHistory.length],
            ['M-Pesa', 'Store / Till', `${mpesaStoreNum} / ${mpesaTillNum}`],
            ['Tax', 'Default VAT %', posSettings.defaultVatRate ?? 16],
            ['Alerts', 'Low Stock Threshold', lowStockThreshold]
        ];
        const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        triggerDownload(`freshmart-audit-snapshot-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8;');
        showToast('Audit snapshot CSV downloaded.', true);
    };

    const handleImportSettingsFile = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result || '{}'));
                if (parsed.settings && typeof parsed.settings === 'object') {
                    const merged = { ...(typeof DEFAULT_POS_SETTINGS !== 'undefined' ? DEFAULT_POS_SETTINGS : {}), ...parsed.settings };
                    setPosSettings(merged);
                    if (typeof savePosSettings === 'function') savePosSettings(merged);
                }
                if (parsed.loyaltyRules && typeof parsed.loyaltyRules === 'object') {
                    if (typeof saveLoyaltyRulesConfig === 'function') {
                        setLoyaltyRules(saveLoyaltyRulesConfig(parsed.loyaltyRules));
                    } else {
                        setLoyaltyRules(parsed.loyaltyRules);
                        try { localStorage.setItem('smartshop_loyalty_rules', JSON.stringify(parsed.loyaltyRules)); } catch {}
                    }
                }
                if (parsed.mpesa?.storeNumber) {
                    setMpesaStoreNum(String(parsed.mpesa.storeNumber));
                    try { localStorage.setItem('pos_mpesa_store_num', String(parsed.mpesa.storeNumber)); } catch {}
                }
                if (parsed.mpesa?.tillNumber) {
                    setMpesaTillNum(String(parsed.mpesa.tillNumber));
                    try { localStorage.setItem('pos_mpesa_till_num', String(parsed.mpesa.tillNumber)); } catch {}
                }
                if (parsed.hardware && typeof parsed.hardware === 'object') {
                    setHardware(parsed.hardware);
                    try { localStorage.setItem('smartshop_hardware_flags', JSON.stringify(parsed.hardware)); } catch {}
                }
                if (typeof parsed.lowStockThreshold === 'number' && onUpdateLowStockThreshold) {
                    onUpdateLowStockThreshold(parsed.lowStockThreshold);
                }
                setDirtyCount(0);
                showToast(`Imported settings from ${file.name}.`, true);
            } catch {
                showToast('Invalid JSON settings file.', false);
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    const handleResetDefaults = () => {
        const defaults = typeof DEFAULT_POS_SETTINGS !== 'undefined' ? { ...DEFAULT_POS_SETTINGS } : {};
        setPosSettings(defaults);
        if (typeof savePosSettings === 'function') savePosSettings(defaults);
        const defLoyalty = typeof DEFAULT_LOYALTY_RULES !== 'undefined'
            ? { ...DEFAULT_LOYALTY_RULES }
            : { spendPerPoint: 100, earnPerKes: 100, kesPerPointRedeem: 1, redeemValueKes: 1, minRedeemPoints: 20, maxRedeemPercent: 50, silverMin: 200, goldMin: 600, vipMin: 1500, welcomePoints: 25 };
        if (typeof saveLoyaltyRulesConfig === 'function') {
            setLoyaltyRules(saveLoyaltyRulesConfig(defLoyalty));
        } else {
            setLoyaltyRules(defLoyalty);
            try { localStorage.setItem('smartshop_loyalty_rules', JSON.stringify(defLoyalty)); } catch {}
        }
        if (onUpdateLowStockThreshold) onUpdateLowStockThreshold(20);
        setConfirmResetKey(false);
        setDirtyCount(0);
        showToast('POS preferences restored to defaults.', true);
    };

    // Grouped Navigation Metadata
    const navGroups = [
        {
            label: 'Store & Checkout',
            items: [
                { id: 'business', icon: 'building', label: 'Business Profile', keywords: 'name kra pin vat phone email address hours store identity' },
                { id: 'locations', icon: 'map-pin', label: 'Branches & Terminals', keywords: 'branch cbd westlands warehouse terminal pricing retail wholesale' },
                { id: 'register', icon: 'monitor', label: 'POS Register & Rules', keywords: 'checkout discount negative stock shortcut beep lock rounding cash' }
            ]
        },
        {
            label: 'Receipts, Tax & Money',
            items: [
                { id: 'receipts', icon: 'receipt', label: 'Receipts & Printing', keywords: 'thermal 80mm 58mm qr footer header warranty auto print popup' },
                { id: 'tax', icon: 'percent', label: 'Tax, VAT & Currency', keywords: 'vat kes kra tax inclusive exclusive etims prefix invoice sequence' },
                { id: 'payments', icon: 'smartphone', label: 'Payments & M-Pesa', keywords: 'mpesa daraja till store paybill stk cash card bank credit split' }
            ]
        },
        {
            label: 'Customers & Security',
            items: [
                { id: 'loyalty', icon: 'award', label: 'Loyalty & Messaging', keywords: 'points tier bronze silver gold whatsapp sms template reminder' },
                { id: 'users', icon: 'shield', label: 'Staff, Roles & Security', keywords: 'admin manager cashier pin rbac roster gender reset permissions' },
                { id: 'notifications', icon: 'bell', label: 'Alerts & Reminders', keywords: 'low stock expiry debtor z-report variance alert chime' }
            ]
        },
        {
            label: 'Hardware & System',
            items: [
                { id: 'promotions', icon: 'ticket', label: 'Promotions & Coupons', keywords: 'promo bundle bogo coupon happy hour discount auto rule' },
                { id: 'hardware', icon: 'printer', label: 'Hardware & eTIMS', keywords: 'printer scanner drawer usb serial escpos vscu oscu cuin scu loopback' },
                { id: 'audit', icon: 'shield-alert', label: 'Security Audit Log', keywords: 'audit log login failed pin void backup restore security events' },
                { id: 'zreport-alerts', icon: 'bell-ring', label: 'Daily Z-Report Alerts', keywords: 'zreport closeout schedule reminder alert daily summary' },
                { id: 'appearance', icon: 'sun', label: 'Appearance & Locale', keywords: 'dark light mode theme density language date format sound' },
                { id: 'sqlite-backup', icon: 'hard-drive', label: 'SQLite Backup & Restore', keywords: 'sqlite backup restore snapshot checksum rollback escpos' },
                { id: 'backup', icon: 'database', label: 'Sync, Backup & About', keywords: 'export import json csv sqlite sync offline reset about support' }
            ]
        }
    ];

    const allSections = navGroups.flatMap(g => g.items);
    const filteredNavGroups = React.useMemo(() => {
        const q = settingsQuery.trim().toLowerCase();
        if (!q) return navGroups;
        return navGroups
            .map(g => ({
                ...g,
                items: g.items.filter(it =>
                    it.label.toLowerCase().includes(q) ||
                    it.keywords.toLowerCase().includes(q) ||
                    it.id.toLowerCase().includes(q)
                )
            }))
            .filter(g => g.items.length > 0);
    }, [settingsQuery]);

    const currentSectionMeta = allSections.find(s => s.id === activeSection) || allSections[0];

    const branchList = typeof BRANCHES !== 'undefined' ? BRANCHES : [
        { id: 'L1', name: 'Main Store (CBD)', code: 'CBD-01', type: 'Storefront', address: 'Kimathi Street, Nairobi CBD', phone: '+254792505624' },
        { id: 'L2', name: 'Warehouse A', code: 'WHS-01', type: 'Warehouse', address: 'Enterprise Rd, Industrial Area', phone: '+254792505624' },
        { id: 'L3', name: 'Westlands Branch', code: 'WST-01', type: 'Wholesale & Retail', address: 'Ring Rd Westlands, Nairobi', phone: '+254792505624' }
    ];

    const [businesses] = React.useState([
        { id: 1, name: 'FreshMart Retail & Supermarket', type: 'Retail Supermarket', license: 'KRA-ETIMS-001', status: 'Active' },
        { id: 2, name: 'FreshMart Wholesale Distribution', type: 'Wholesale B2B', license: 'KRA-ETIMS-002', status: 'Active' }
    ]);

    // Reusable UI Helpers
    const ToggleRow = ({ title, description, checked, onChange, disabled = false }) => (
        <div className="flex items-center justify-between gap-4 py-3.5 border-b border-slate-100 last:border-b-0">
            <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900">{title}</div>
                {description && <div className="text-xs text-slate-500 mt-0.5">{description}</div>}
            </div>
            <button
                type="button"
                disabled={disabled}
                onClick={onChange}
                aria-pressed={Boolean(checked)}
                className={`relative w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${checked ? 'bg-emerald-600' : 'bg-slate-300'}`}
            >
                <span className={`block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}></span>
            </button>
        </div>
    );

    const Field = ({ label, hint, children, className = '' }) => (
        <div className={className}>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">{label}</label>
            {children}
            {hint && <p className="text-[11px] text-slate-500 mt-1">{hint}</p>}
        </div>
    );

    const inputCls = "w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15 outline-none transition-colors disabled:opacity-60";

    const SectionHeader = ({ title, subtitle, action }) => (
        <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
                <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">{title}</h3>
                {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            {action}
        </div>
    );

    // 1. BUSINESS PROFILE
    const renderBusiness = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="Business Profile & Store Identity"
                subtitle="Legal registration, contact details, and branding displayed on receipts, QR codes, and invoices."
            />

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Legal Business Name" hint="Printed at the top of formal invoices & scanned QR receipts">
                        <input type="text" className={inputCls} value={posSettings.businessName || ''} onChange={e => updateSetting('businessName', e.target.value)} />
                    </Field>
                    <Field label="Short Trading Name" hint="Used in compact headers and SMS reminders">
                        <input type="text" className={inputCls} value={posSettings.shortName || ''} onChange={e => updateSetting('shortName', e.target.value)} />
                    </Field>
                    <Field label="KRA PIN / Tax ID" hint="Verified tax registration number">
                        <input type="text" className={`${inputCls} font-checkout-mono uppercase`} value={posSettings.kraPin || ''} onChange={e => updateSetting('kraPin', e.target.value.toUpperCase())} />
                    </Field>
                    <Field label="VAT Registration No." hint="Optional VAT certificate number">
                        <input type="text" className={`${inputCls} font-checkout-mono uppercase`} value={posSettings.vatNo || ''} onChange={e => updateSetting('vatNo', e.target.value.toUpperCase())} />
                    </Field>
                    <Field label="Store Support Phone" hint="Shown on shop stamp, receipts, and QR support panel">
                        <input type="tel" className={`${inputCls} font-checkout-mono`} value={posSettings.phone || ''} onChange={e => updateSetting('phone', e.target.value)} />
                    </Field>
                    <Field label="Business Email">
                        <input type="email" className={inputCls} value={posSettings.email || ''} onChange={e => updateSetting('email', e.target.value)} />
                    </Field>
                    <Field label="Physical / Postal Address" className="md:col-span-2">
                        <input type="text" className={inputCls} value={posSettings.poBox || ''} onChange={e => updateSetting('poBox', e.target.value)} />
                    </Field>
                    <Field label="Website Domain">
                        <input type="text" className={inputCls} value={posSettings.website || ''} onChange={e => updateSetting('website', e.target.value)} />
                    </Field>
                    <Field label="Opening Hours">
                        <input type="text" className={inputCls} value={posSettings.openingHours || ''} onChange={e => updateSetting('openingHours', e.target.value)} />
                    </Field>
                </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h4 className="text-sm font-bold text-slate-900">Registered Business Entities</h4>
                <div className="divide-y divide-slate-100">
                    {businesses.map(biz => (
                        <div key={biz.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <div className="font-bold text-sm text-slate-900">{biz.name}</div>
                                <div className="text-xs text-slate-500 font-checkout-mono">{biz.type} · {biz.license}</div>
                            </div>
                            <span className="text-xs font-bold text-emerald-700">{biz.status}</span>
                        </div>
                    ))}
                </div>
            </div>

            {etimsStatus && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="font-bold text-slate-900 text-sm">Active KRA eTIMS Node</div>
                        <div className="text-xs text-slate-500 font-checkout-mono tabular-nums mt-0.5">
                            TIN {etimsStatus.tin} · Branch {etimsStatus.bhfId} · {etimsStatus.submissionsCount || 0} fiscal receipts signed
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setActiveSection('hardware')}
                        className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                        Open eTIMS Controls
                    </button>
                </div>
            )}
        </div>
    );

    // 2. BRANCHES & TERMINALS
    const renderLocations = () => {
        const getBranchSkuStock = (branchId) => {
            return products.reduce((sum, p) => {
                const branchMap = p.branchStock || p.stockByBranch;
                if (branchMap && typeof branchMap === 'object' && branchId in branchMap) {
                    return sum + (Number(branchMap[branchId]) || 0);
                }
                return sum + (branchId === activeBranchId ? (Number(p.stock) || 0) : 0);
            }, 0);
        };

        return (
            <div className="space-y-6 max-w-5xl">
                <SectionHeader
                    title="Branches, Terminals & Store Mode"
                    subtitle="Switch this till's active store location, review branch inventory totals, and assign terminal identifiers."
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {branchList.map(b => {
                        const isCurrent = b.id === activeBranchId;
                        const units = getBranchSkuStock(b.id);
                        return (
                            <div
                                key={b.id}
                                className={`bg-white rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                                    isCurrent ? 'border-emerald-500 bg-emerald-50/30' : 'border-slate-200'
                                }`}
                            >
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-checkout-mono font-bold text-slate-500">{b.code} · {b.type}</span>
                                        {isCurrent && <span className="text-xs font-bold text-emerald-700">Active</span>}
                                    </div>
                                    <h4 className="text-base font-extrabold text-slate-900">{b.name}</h4>
                                    <p className="text-xs text-slate-500">{b.address || 'Nairobi, Kenya'}</p>
                                    <p className="text-xs font-checkout-mono text-slate-500">{b.phone || '+254792505624'}</p>
                                </div>
                                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                                    <div className="text-xs font-checkout-mono tabular-nums text-slate-600">
                                        <strong className="text-slate-900">{units.toLocaleString()}</strong> units tracked
                                    </div>
                                    {!isCurrent && onSwitchBranch && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                onSwitchBranch(b.id);
                                                showToast(`Switched register to ${b.name}.`, true);
                                            }}
                                            className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                                        >
                                            Switch Here
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Terminal Display Name" hint="Printed on shift close reports and receipt headers">
                        <input type="text" className={inputCls} value={posSettings.terminalName || ''} onChange={e => updateSetting('terminalName', e.target.value)} />
                    </Field>
                    <Field label="POS Terminal ID" hint="Unique register identifier for KRA eTIMS & QR receipts">
                        <input type="text" className={`${inputCls} font-checkout-mono uppercase`} value={posSettings.terminalId || ''} onChange={e => updateSetting('terminalId', e.target.value.toUpperCase())} />
                    </Field>
                    <Field label="Default Register Pricing Mode" hint="Currently active register mode: live synced">
                        <div className="flex gap-2">
                            {['retail', 'wholesale'].map(mode => (
                                <button
                                    key={mode}
                                    type="button"
                                    onClick={() => updateSetting('defaultPricingMode', mode)}
                                    className={`flex-1 px-4 py-2 rounded-xl text-xs font-bold capitalize border transition-colors cursor-pointer ${
                                        (posSettings.defaultPricingMode || pricingMode) === mode
                                            ? 'bg-slate-900 text-white border-slate-900'
                                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                                    }`}
                                >
                                    {mode}
                                </button>
                            ))}
                        </div>
                    </Field>
                    <Field label="Low Stock Alert Threshold" hint="Applies to Inventory badges, Reports, and Barcode Studio">
                        <input
                            type="number"
                            min="1"
                            max="9999"
                            value={lowStockThreshold}
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!isNaN(val) && val >= 1 && onUpdateLowStockThreshold) onUpdateLowStockThreshold(val);
                            }}
                            className={`${inputCls} font-checkout-mono tabular-nums font-bold`}
                        />
                    </Field>
                </div>
            </div>
        );
    };

    // 3. POS REGISTER & CHECKOUT RULES
    const renderRegister = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="POS Register & Checkout Rules"
                subtitle="Configure cashier behavior, cart guardrails, keyboard shortcuts, rounding, and quick-cash amounts."
                action={onOpenShortcuts && (
                    <button
                        type="button"
                        onClick={onOpenShortcuts}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                    >
                        View Shortcut Sheet
                    </button>
                )}
            />

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Field label="Default Payment Method">
                        <select className={inputCls} value={posSettings.defaultPaymentMethod || 'Cash'} onChange={e => updateSetting('defaultPaymentMethod', e.target.value)}>
                            <option value="Cash">Cash</option>
                            <option value="M-Pesa">M-Pesa</option>
                            <option value="Card">Card</option>
                            <option value="Bank">Bank Transfer</option>
                            <option value="Credit">Customer Credit</option>
                        </select>
                    </Field>
                    <Field label="Cash Rounding Rule">
                        <select className={inputCls} value={posSettings.roundingMode || 'nearest-1'} onChange={e => updateSetting('roundingMode', e.target.value)}>
                            <option value="none">Exact (No Rounding)</option>
                            <option value="nearest-1">Nearest 1 KES</option>
                            <option value="nearest-5">Nearest 5 KES</option>
                            <option value="nearest-10">Nearest 10 KES</option>
                        </select>
                    </Field>
                    <Field label="Max Cashier Discount (%)" hint="Discounts above this require manager PIN">
                        <input type="number" min="0" max="100" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.maxCashierDiscountPct ?? 10} onChange={e => updateSetting('maxCashierDiscountPct', Math.max(0, Math.min(100, Number(e.target.value) || 0)))} />
                    </Field>
                    <Field label="Return & Exchange Window (Days)">
                        <input type="number" min="0" max="90" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.returnWindowDays ?? 7} onChange={e => updateSetting('returnWindowDays', Math.max(0, Number(e.target.value) || 0))} />
                    </Field>
                    <Field label="Idle Register Auto-Lock (Minutes)" hint="0 disables automatic idle lock">
                        <input type="number" min="0" max="240" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.autoLockMinutes ?? 15} onChange={e => updateSetting('autoLockMinutes', Math.max(0, Number(e.target.value) || 0))} />
                    </Field>
                    <Field label="Parked Cart Reminder (Minutes)">
                        <input type="number" min="5" max="720" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.autoParkReminderMin ?? 30} onChange={e => updateSetting('autoParkReminderMin', Math.max(5, Number(e.target.value) || 30))} />
                    </Field>
                    <Field label="Quick Cash Denominations (KES)" hint="Comma-separated bills shown in Payment window" className="md:col-span-3">
                        <input type="text" className={`${inputCls} font-checkout-mono`} value={posSettings.quickCashDenominations || ''} onChange={e => updateSetting('quickCashDenominations', e.target.value)} />
                    </Field>
                </div>

                <div className="pt-2 border-t border-slate-100">
                    <ToggleRow
                        title="Enable Keyboard Shortcuts"
                        description="F2 Search · F4 Pay · F6 Retail/Wholesale · F7 Park · F8 Parked · F9 Drawer · F10 Scan · ? Guide"
                        checked={posSettings.enableKeyboardShortcuts !== false}
                        onChange={() => updateSetting('enableKeyboardShortcuts', posSettings.enableKeyboardShortcuts === false)}
                    />
                    <ToggleRow
                        title="Beep Sound on Barcode Scan"
                        description="Play confirmation tone whenever a SKU or weighted barcode is added"
                        checked={posSettings.enableScanBeep !== false}
                        onChange={() => updateSetting('enableScanBeep', posSettings.enableScanBeep === false)}
                    />
                    <ToggleRow
                        title="Allow Negative Stock Checkout"
                        description="Permit cashiers to sell items even if recorded branch stock is zero"
                        checked={Boolean(posSettings.allowNegativeStock)}
                        onChange={() => updateSetting('allowNegativeStock', !posSettings.allowNegativeStock)}
                    />
                    <ToggleRow
                        title="Require Customer on Credit Sales"
                        description="Block credit/debtor checkout unless a registered customer profile is attached"
                        checked={posSettings.requireCustomerOnCredit !== false}
                        onChange={() => updateSetting('requireCustomerOnCredit', posSettings.requireCustomerOnCredit === false)}
                    />
                    <ToggleRow
                        title="Require Customer on Wholesale Pricing"
                        description="Prompt cashiers to select a B2B customer when Wholesale mode is active"
                        checked={Boolean(posSettings.requireCustomerOnWholesale)}
                        onChange={() => updateSetting('requireCustomerOnWholesale', !posSettings.requireCustomerOnWholesale)}
                    />
                </div>
            </div>
        </div>
    );

    // 4. RECEIPTS, QR & PRINTING (with live B&W thermal preview)
    const renderReceipts = () => (
        <div className="space-y-6 max-w-6xl">
            <SectionHeader
                title="Receipts, QR Verification & Printing"
                subtitle="Customize thermal receipt layout, auto-close timer, return/warranty policy, and preview printed black-on-white output."
            />

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label="Thermal Paper Width">
                            <div className="flex gap-2">
                                {['80mm', '58mm'].map(w => (
                                    <button
                                        key={w}
                                        type="button"
                                        onClick={() => updateSetting('paperWidth', w)}
                                        className={`flex-1 py-2 rounded-xl text-xs font-bold font-checkout-mono border transition-colors cursor-pointer ${
                                            (posSettings.paperWidth || '80mm') === w
                                                ? 'bg-slate-900 text-white border-slate-900'
                                                : 'bg-slate-50 text-slate-700 border-slate-300'
                                        }`}
                                    >
                                        {w} Roll
                                    </button>
                                ))}
                            </div>
                        </Field>
                        <Field label="Receipt Popup Auto-Close (Seconds)" hint="Between 10 and 60 seconds (default 25s)">
                            <input
                                type="number"
                                min="10"
                                max="60"
                                className={`${inputCls} font-checkout-mono tabular-nums font-bold`}
                                value={posSettings.receiptPopupSeconds ?? 25}
                                onChange={e => updateSetting('receiptPopupSeconds', Math.max(10, Math.min(60, Number(e.target.value) || 25)))}
                            />
                        </Field>
                    </div>

                    <Field label="Header Tagline">
                        <input type="text" className={inputCls} value={posSettings.receiptHeaderNote || ''} onChange={e => updateSetting('receiptHeaderNote', e.target.value)} />
                    </Field>
                    <Field label="Footer Thank-You & Return Policy">
                        <textarea rows={2} className={inputCls} value={posSettings.receiptFooterNote || ''} onChange={e => updateSetting('receiptFooterNote', e.target.value)} />
                    </Field>
                    <Field label="Warranty Policy Text (Shown on Digital QR Receipt)">
                        <textarea rows={2} className={inputCls} value={posSettings.warrantyPolicy || ''} onChange={e => updateSetting('warrantyPolicy', e.target.value)} />
                    </Field>

                    <div className="pt-2 border-t border-slate-100">
                        <ToggleRow
                            title="Auto-Print Receipt After Payment"
                            description="Dispatch thermal print job automatically on completed sale"
                            checked={Boolean(posSettings.autoPrintReceipt)}
                            onChange={() => updateSetting('autoPrintReceipt', !posSettings.autoPrintReceipt)}
                        />
                        <ToggleRow
                            title="Print Merchant Duplicate Copy"
                            description="Output a second copy for accounting drawer filing"
                            checked={Boolean(posSettings.printDuplicateCopy)}
                            onChange={() => updateSetting('printDuplicateCopy', !posSettings.printDuplicateCopy)}
                        />
                        <ToggleRow
                            title="Show Cashier Name on Receipt"
                            description="Include cashier ID and name on printed header"
                            checked={posSettings.showCashierOnReceipt !== false}
                            onChange={() => updateSetting('showCashierOnReceipt', posSettings.showCashierOnReceipt === false)}
                        />
                        <ToggleRow
                            title="Include KRA eTIMS CUIN / SCU Block"
                            description="Display tax summary, CUIN, SCU ID, and fiscal hash"
                            checked={posSettings.showEtimsBlock !== false}
                            onChange={() => updateSetting('showEtimsBlock', posSettings.showEtimsBlock === false)}
                        />
                        <ToggleRow
                            title="Show Functional QR Verification Code"
                            description="Embed scannable link with full receipt & shop stamp"
                            checked={posSettings.showQrVerification !== false}
                            onChange={() => updateSetting('showQrVerification', posSettings.showQrVerification === false)}
                        />
                        <ToggleRow
                            title="Show WhatsApp & SMS Share Buttons"
                            description="Display quick share buttons on checkout confirmation"
                            checked={posSettings.showShareButtons !== false}
                            onChange={() => updateSetting('showShareButtons', posSettings.showShareButtons === false)}
                        />
                    </div>
                </div>

                {/* Live Thermal Preview (forced crisp black on white) */}
                <div className="xl:col-span-5 flex flex-col items-center">
                    <div className="text-xs font-semibold text-slate-500 mb-2">
                        Live {posSettings.paperWidth || '80mm'} Thermal Receipt Preview (Black &amp; White)
                    </div>
                    <div
                        className={`thermal-receipt-sheet bg-white text-black border border-slate-300 shadow-md p-5 font-checkout-mono text-[11px] leading-snug space-y-2.5 ${
                            (posSettings.paperWidth || '80mm') === '58mm' ? 'w-[260px]' : 'w-full max-w-[340px]'
                        }`}
                    >
                        <div className="text-center border-b border-dashed border-black pb-2.5 space-y-0.5">
                            <div className="font-black text-sm tracking-tight uppercase">{posSettings.businessName || 'FRESHMART SUPERMARKET'}</div>
                            <div>{posSettings.poBox}</div>
                            <div>Tel: {posSettings.phone || '+254792505624'}</div>
                            <div>KRA PIN: {posSettings.kraPin || 'P051234567Z'}</div>
                            {posSettings.receiptHeaderNote && (
                                <div className="pt-1 text-[10px]">{posSettings.receiptHeaderNote}</div>
                            )}
                        </div>

                        <div className="border-b border-dashed border-black pb-2 space-y-0.5">
                            <div className="flex justify-between"><span>Receipt:</span><span>{posSettings.receiptPrefix || 'FM-RCP'}-00482</span></div>
                            <div className="flex justify-between"><span>Terminal:</span><span>{posSettings.terminalId || 'POS-CBD-01'}</span></div>
                            {posSettings.showCashierOnReceipt !== false && (
                                <div className="flex justify-between"><span>Cashier:</span><span>{currentUser?.name || 'Admin'}</span></div>
                            )}
                            <div className="flex justify-between"><span>Date:</span><span>{new Date().toLocaleDateString('en-KE')}</span></div>
                        </div>

                        <div className="border-b border-dashed border-black pb-2 space-y-1">
                            <div className="flex justify-between"><span>2 × Fresh Milk 500ml</span><span>140.00</span></div>
                            <div className="flex justify-between"><span>1 × Wholemeal Bread</span><span>75.00</span></div>
                            <div className="flex justify-between"><span>1 × Cooking Oil 1L</span><span>320.00</span></div>
                        </div>

                        <div className="space-y-0.5 border-b border-dashed border-black pb-2">
                            <div className="flex justify-between"><span>VAT ({posSettings.defaultVatRate ?? 16}% {posSettings.vatMode || 'inclusive'}):</span><span>73.79</span></div>
                            <div className="flex justify-between font-black text-xs pt-0.5"><span>TOTAL ({posSettings.currency || 'KES'}):</span><span>535.00</span></div>
                            <div className="flex justify-between"><span>Paid (M-Pesa):</span><span>535.00</span></div>
                        </div>

                        {posSettings.showEtimsBlock !== false && (
                            <div className="text-center border-b border-dashed border-black pb-2 text-[10px] space-y-0.5">
                                <div className="font-bold">KRA eTIMS SIGNED</div>
                                <div>CUIN: KRACUIN0000482 · SCU: FM-SCU-01</div>
                            </div>
                        )}

                        {posSettings.showQrVerification !== false && (
                            <div className="flex flex-col items-center py-1.5 border-b border-dashed border-black">
                                <div className="w-16 h-16 border-2 border-black grid grid-cols-5 grid-rows-5 gap-0.5 p-1">
                                    {[1,1,1,0,1, 1,0,1,1,0, 1,1,0,1,1, 0,1,1,0,1, 1,0,1,1,1].map((b, i) => (
                                        <span key={i} className={b ? 'bg-black block' : 'bg-white block'}></span>
                                    ))}
                                </div>
                                <div className="text-[9px] mt-1">Scan to verify digital receipt</div>
                            </div>
                        )}

                        <div className="text-center text-[10px] space-y-1">
                            <div>{posSettings.receiptFooterNote}</div>
                            <div className="font-bold pt-1">Tel: {posSettings.phone || '+254792505624'}</div>
                            <div className="text-[9px]">***System Developed by clinton weisei***</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );

    // 5. TAX, VAT & CURRENCY
    const renderTax = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="Tax, VAT, Currency & Document Numbering"
                subtitle="Configure KRA VAT calculation mode, currency formatting, and automatic serial prefixes."
            />

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Field label="Currency Code">
                        <select className={inputCls} value={posSettings.currency || 'KES'} onChange={e => updateSetting('currency', e.target.value)}>
                            <option value="KES">KES — Kenyan Shilling</option>
                            <option value="USD">USD — US Dollar</option>
                            <option value="UGX">UGX — Ugandan Shilling</option>
                            <option value="TZS">TZS — Tanzanian Shilling</option>
                        </select>
                    </Field>
                    <Field label="VAT Pricing Mode">
                        <select className={inputCls} value={posSettings.vatMode || 'inclusive'} onChange={e => updateSetting('vatMode', e.target.value)}>
                            <option value="inclusive">Tax Inclusive (Shelf prices include VAT)</option>
                            <option value="exclusive">Tax Exclusive (Added at checkout)</option>
                        </select>
                    </Field>
                    <Field label="Standard VAT Rate (%)">
                        <input type="number" step="0.5" min="0" max="50" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.defaultVatRate ?? 16} onChange={e => updateSetting('defaultVatRate', Number(e.target.value) || 0)} />
                    </Field>
                    <Field label="eTIMS Mandatory Threshold (KES)" hint="Flag receipts above this value for full buyer PIN">
                        <input type="number" min="0" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.etimsThresholdKes ?? 5000} onChange={e => updateSetting('etimsThresholdKes', Number(e.target.value) || 0)} />
                    </Field>
                </div>

                <ToggleRow
                    title="Enable Withholding VAT Deduction"
                    description="Allow B2B corporate customers to apply KRA 2% withholding VAT certificates"
                    checked={Boolean(posSettings.withholdingVatEnabled)}
                    onChange={() => updateSetting('withholdingVatEnabled', !posSettings.withholdingVatEnabled)}
                />
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                    <h4 className="text-sm font-bold text-slate-900">KRA eTIMS Tax Class Mapping</h4>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-slate-500">
                            <tr>
                                <th className="p-3.5 font-semibold">Class</th>
                                <th className="p-3.5 font-semibold">Description</th>
                                <th className="p-3.5 font-semibold text-right">Rate</th>
                                <th className="p-3.5 font-semibold">Typical Products</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            <tr><td className="p-3.5 font-checkout-mono font-bold text-slate-900">A</td><td className="p-3.5 text-slate-700">Standard Rated</td><td className="p-3.5 text-right font-checkout-mono tabular-nums font-bold">16.0%</td><td className="p-3.5 text-slate-500">Groceries, electronics, beverages, household</td></tr>
                            <tr><td className="p-3.5 font-checkout-mono font-bold text-slate-900">B</td><td className="p-3.5 text-slate-700">Special / Petroleum Rate</td><td className="p-3.5 text-right font-checkout-mono tabular-nums font-bold">8.0%</td><td className="p-3.5 text-slate-500">LPG gas refills, fuel-related consumables</td></tr>
                            <tr><td className="p-3.5 font-checkout-mono font-bold text-slate-900">C</td><td className="p-3.5 text-slate-700">Zero-Rated</td><td className="p-3.5 text-right font-checkout-mono tabular-nums font-bold">0.0%</td><td className="p-3.5 text-slate-500">Milk, maize flour, basic bread, exports</td></tr>
                            <tr><td className="p-3.5 font-checkout-mono font-bold text-slate-900">E</td><td className="p-3.5 text-slate-700">VAT Exempt</td><td className="p-3.5 text-right font-checkout-mono tabular-nums font-bold">0.0%</td><td className="p-3.5 text-slate-500">Unprocessed produce, medical supplies</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h4 className="text-sm font-bold text-slate-900 mb-4">Document Serial Prefixes</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Field label="Receipt Prefix"><input type="text" className={`${inputCls} font-checkout-mono uppercase`} value={posSettings.receiptPrefix || 'FM-RCP'} onChange={e => updateSetting('receiptPrefix', e.target.value.toUpperCase())} /></Field>
                    <Field label="Invoice Prefix"><input type="text" className={`${inputCls} font-checkout-mono uppercase`} value={posSettings.invoicePrefix || 'FM-INV'} onChange={e => updateSetting('invoicePrefix', e.target.value.toUpperCase())} /></Field>
                    <Field label="Purchase Order Prefix"><input type="text" className={`${inputCls} font-checkout-mono uppercase`} value={posSettings.poPrefix || 'PO'} onChange={e => updateSetting('poPrefix', e.target.value.toUpperCase())} /></Field>
                    <Field label="Stock Transfer Prefix"><input type="text" className={`${inputCls} font-checkout-mono uppercase`} value={posSettings.transferPrefix || 'TRF'} onChange={e => updateSetting('transferPrefix', e.target.value.toUpperCase())} /></Field>
                </div>
            </div>
        </div>
    );

    // 6. PAYMENTS & M-PESA
    const renderPayments = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="Payment Methods & M-Pesa Daraja"
                subtitle="Configure accepted tenders, Lipa na M-Pesa Till/Store numbers, STK Push timeouts, and cash drawer rules."
                action={
                    <button
                        type="button"
                        onClick={loadMpesaStatus}
                        disabled={mpesaChecking}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                        {mpesaChecking ? 'Checking...' : 'Check Daraja Status'}
                    </button>
                }
            />

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                        <h4 className="text-sm font-bold text-slate-900">Lipa na M-Pesa Configuration</h4>
                        <p className="text-xs text-slate-500">Synced directly with the Payment window and debtor reminders</p>
                    </div>
                    {mpesaStatus && (
                        <span className={`text-xs font-bold font-checkout-mono ${mpesaStatus.configured || mpesaStatus.live ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {mpesaStatus.configured || mpesaStatus.live ? 'Daraja Ready' : 'Sandbox / Manual Mode'}
                            {mpesaStatus.environment ? ` · ${mpesaStatus.environment}` : ''}
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Field label="M-Pesa Store Number (HO)">
                        <input
                            type="text"
                            className={`${inputCls} font-checkout-mono font-bold`}
                            value={mpesaStoreNum}
                            onChange={e => {
                                setMpesaStoreNum(e.target.value);
                                setDirtyCount(c => c + 1);
                                try { localStorage.setItem('pos_mpesa_store_num', e.target.value); } catch {}
                            }}
                        />
                    </Field>
                    <Field label="Buy Goods Till Number">
                        <input
                            type="text"
                            className={`${inputCls} font-checkout-mono font-bold`}
                            value={mpesaTillNum}
                            onChange={e => {
                                setMpesaTillNum(e.target.value);
                                setDirtyCount(c => c + 1);
                                try { localStorage.setItem('pos_mpesa_till_num', e.target.value); } catch {}
                            }}
                        />
                    </Field>
                    <Field label="STK Push Timeout (Seconds)">
                        <input type="number" min="20" max="180" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.stkTimeoutSeconds ?? 60} onChange={e => updateSetting('stkTimeoutSeconds', Math.max(20, Number(e.target.value) || 60))} />
                    </Field>
                    <Field label="Payment Instruction Note (Receipts & Reminders)" className="md:col-span-3">
                        <input type="text" className={inputCls} value={posSettings.paybillNote || ''} onChange={e => updateSetting('paybillNote', e.target.value)} />
                    </Field>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                    <h4 className="text-sm font-bold text-slate-900 mb-2">Accepted Tender Methods</h4>
                    <ToggleRow title="Cash (KES Notes & Coins)" description="Standard drawer payment with change calculation" checked={posSettings.cashEnabled !== false} onChange={() => updateSetting('cashEnabled', posSettings.cashEnabled === false)} />
                    <ToggleRow title="M-Pesa (STK Push & Till Code)" description="Instant mobile money checkout" checked={posSettings.mpesaEnabled !== false} onChange={() => updateSetting('mpesaEnabled', posSettings.mpesaEnabled === false)} />
                    <ToggleRow title="Card (PDQ / Visa / Mastercard)" description="External card terminal slip logging" checked={posSettings.cardEnabled !== false} onChange={() => updateSetting('cardEnabled', posSettings.cardEnabled === false)} />
                    <ToggleRow title="Bank Transfer / EFT / PesaLink" description="Direct bank deposit verification" checked={posSettings.bankEnabled !== false} onChange={() => updateSetting('bankEnabled', posSettings.bankEnabled === false)} />
                    <ToggleRow title="Customer Credit / Account Tab" description="Posts invoice directly to Debtor Ledger" checked={posSettings.creditEnabled !== false} onChange={() => updateSetting('creditEnabled', posSettings.creditEnabled === false)} />
                    <ToggleRow title="Split Payments" description="Combine Cash + M-Pesa + Card on one receipt" checked={posSettings.splitPayEnabled !== false} onChange={() => updateSetting('splitPayEnabled', posSettings.splitPayEnabled === false)} />
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                    <h4 className="text-sm font-bold text-slate-900 mb-2">Cash Drawer & Reference Rules</h4>
                    <ToggleRow title="Open Cash Drawer on Cash Sale" description="Send RJ11 kick pulse automatically" checked={posSettings.drawerKickOnCash !== false} onChange={() => updateSetting('drawerKickOnCash', posSettings.drawerKickOnCash === false)} />
                    <ToggleRow title="Open Cash Drawer on Card Sale" description="Pop drawer to file printed PDQ merchant slip" checked={Boolean(posSettings.drawerKickOnCard)} onChange={() => updateSetting('drawerKickOnCard', !posSettings.drawerKickOnCard)} />
                    <ToggleRow title="Open Cash Drawer on M-Pesa Sale" description="Useful if printing & storing M-Pesa slips" checked={Boolean(posSettings.drawerKickOnMpesa)} onChange={() => updateSetting('drawerKickOnMpesa', !posSettings.drawerKickOnMpesa)} />
                    <ToggleRow title="Require Reference Code for Card & Bank" description="Ensure cashier logs RRN / EFT reference before completing" checked={posSettings.requireRefCardBank !== false} onChange={() => updateSetting('requireRefCardBank', posSettings.requireRefCardBank === false)} />
                </div>
            </div>
        </div>
    );

    // 7. LOYALTY, CRM & MESSAGING TEMPLATES
    const renderLoyalty = () => {
        const updateRule = (key, val) => {
            setLoyaltyRules(prev => {
                const num = Math.max(0, Number(val) || 0);
                const patched = { ...prev, [key]: num };
                if (key === 'spendPerPoint' || key === 'earnPerKes') {
                    patched.spendPerPoint = Math.max(1, num || 1);
                    patched.earnPerKes = patched.spendPerPoint;
                }
                if (key === 'kesPerPointRedeem' || key === 'redeemValueKes') {
                    patched.kesPerPointRedeem = Math.max(0.25, num || 0.25);
                    patched.redeemValueKes = patched.kesPerPointRedeem;
                }
                if (typeof saveLoyaltyRulesConfig === 'function') {
                    return saveLoyaltyRulesConfig(patched);
                }
                try { localStorage.setItem('smartshop_loyalty_rules', JSON.stringify(patched)); } catch {}
                return patched;
            });
            setDirtyCount(c => c + 1);
        };
        const debtorPreview = String(posSettings.debtorWaTemplate || '')
            .replace('{customer}', 'John Doe')
            .replace('{store}', posSettings.shortName || 'FreshMart')
            .replace('{amount}', '5,000')
            .replace('{ref}', 'INV-ACC-089')
            .replace('{dueDate}', '21 Dec 2026')
            .replace('{till}', mpesaTillNum)
            .replace('{phone}', posSettings.phone || '+254792505624');

        return (
            <div className="space-y-6 max-w-5xl">
                <SectionHeader
                    title="Loyalty Points & Messaging Templates"
                    subtitle="Directly synchronized with the Customers CRM automated calculation engine and WhatsApp/SMS reminder buttons."
                />

                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900">Automated Earning, Redemption & Tier Thresholds</h4>
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                            Synced with Customers CRM &amp; POS Checkout
                        </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <Field label="Earn 1 pt per (KES)"><input type="number" min="1" className={`${inputCls} font-checkout-mono tabular-nums font-bold`} value={loyaltyRules.spendPerPoint ?? loyaltyRules.earnPerKes ?? 100} onChange={e => updateRule('spendPerPoint', e.target.value)} /></Field>
                        <Field label="1 pt Redeem Value (KES)"><input type="number" step="0.25" min="0.25" className={`${inputCls} font-checkout-mono tabular-nums font-bold`} value={loyaltyRules.kesPerPointRedeem ?? loyaltyRules.redeemValueKes ?? 1} onChange={e => updateRule('kesPerPointRedeem', e.target.value)} /></Field>
                        <Field label="Min Points to Redeem"><input type="number" min="0" className={`${inputCls} font-checkout-mono tabular-nums font-bold`} value={loyaltyRules.minRedeemPoints ?? 20} onChange={e => updateRule('minRedeemPoints', e.target.value)} /></Field>
                        <Field label="Max Bill Redeem (%)"><input type="number" min="5" max="100" className={`${inputCls} font-checkout-mono tabular-nums font-bold`} value={loyaltyRules.maxRedeemPercent ?? 50} onChange={e => updateRule('maxRedeemPercent', e.target.value)} /></Field>
                        <Field label="Welcome Bonus (pts)"><input type="number" min="0" className={`${inputCls} font-checkout-mono tabular-nums font-bold`} value={loyaltyRules.welcomePoints ?? 25} onChange={e => updateRule('welcomePoints', e.target.value)} /></Field>
                        <Field label="Silver Tier Min (pts)"><input type="number" min="1" className={`${inputCls} font-checkout-mono tabular-nums font-bold`} value={loyaltyRules.silverMin ?? 200} onChange={e => updateRule('silverMin', e.target.value)} /></Field>
                        <Field label="Gold Tier Min (pts)"><input type="number" min="2" className={`${inputCls} font-checkout-mono tabular-nums font-bold`} value={loyaltyRules.goldMin ?? 600} onChange={e => updateRule('goldMin', e.target.value)} /></Field>
                        <Field label="VIP Tier Min (pts)"><input type="number" min="3" className={`${inputCls} font-checkout-mono tabular-nums font-bold`} value={loyaltyRules.vipMin ?? 1500} onChange={e => updateRule('vipMin', e.target.value)} /></Field>
                    </div>
                    <p className="text-xs text-slate-500">
                        Configure tier multipliers, visit milestone bonuses, high-spend bonuses, and spend-based qualification thresholds directly in the Customers CRM &rarr; Loyalty &amp; Reward Rules tab.
                    </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                    <h4 className="text-sm font-bold text-slate-900">WhatsApp & SMS Templates</h4>
                    <Field label="Receipt Share Template" hint="Placeholders: {store}, {receiptId}, {amount}, {method}, {link}, {phone}">
                        <textarea rows={2} className={inputCls} value={posSettings.receiptWaTemplate || ''} onChange={e => updateSetting('receiptWaTemplate', e.target.value)} />
                    </Field>
                    <Field label="Debtor Payment Reminder Template" hint="Placeholders: {customer}, {store}, {amount}, {ref}, {dueDate}, {till}, {phone}">
                        <textarea rows={3} className={inputCls} value={posSettings.debtorWaTemplate || ''} onChange={e => updateSetting('debtorWaTemplate', e.target.value)} />
                    </Field>
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-950 space-y-1">
                        <div className="font-bold text-emerald-800">Live Debtor Reminder Preview</div>
                        <p className="leading-relaxed">{debtorPreview}</p>
                    </div>
                </div>
            </div>
        );
    };

    // 8. STAFF, ROLES & SECURITY
    const renderUsers = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="Staff Roster, Role Locks & Security Policy"
                subtitle="Manage staff accounts, reset hashed PINs, inspect tab access locks, and enforce supervisor overrides."
            />

            {/* Role Matrix Table */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                    <h4 className="text-sm font-bold text-slate-900">Active Role-Based Access Control Matrix</h4>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-slate-500">
                            <tr>
                                <th className="p-3.5 font-semibold">Module / Action</th>
                                <th className="p-3.5 font-semibold text-center">Cashier</th>
                                <th className="p-3.5 font-semibold text-center">Manager</th>
                                <th className="p-3.5 font-semibold text-center">Admin</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {[
                                ['POS Register, Customers, History, Barcodes', true, true, true],
                                ['Inventory, Suppliers, Transfers, Accounting, Reports', false, true, true],
                                ['Refunds, Voids, Edit/Delete Customers, Debt Payment', false, true, true],
                                ['System Settings, eTIMS Config & Full Backups', false, false, true]
                            ].map(([label, c, m, a]) => (
                                <tr key={label}>
                                    <td className="p-3.5 font-semibold text-slate-800">{label}</td>
                                    {[c, m, a].map((allowed, idx) => (
                                        <td key={idx} className={`p-3.5 text-center font-bold ${allowed ? 'text-emerald-700' : 'text-slate-400'}`}>
                                            {allowed ? 'Allowed' : 'Locked'}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Active Staff Roster */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h4 className="font-bold text-slate-900 text-sm">Registered POS Staff Accounts</h4>
                        <span className="text-xs font-checkout-mono text-slate-500">
                            {staffLoading ? 'Refreshing...' : `${staffRoster.length} active staff`}
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleRegisterMyFingerprint}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                        >
                            <span className="icon-fingerprint text-sm"></span>
                            <span>Register Phone Fingerprint</span>
                        </button>
                        {isSupervisor && (
                            <button
                                type="button"
                                onClick={handleSetAllCashierPins8989}
                                className="px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                            >
                                Set All Staff PINs to 8989
                            </button>
                        )}
                    </div>
                </div>
                <div className="divide-y divide-slate-100">
                    {staffRoster.map((staff) => {
                        const staffGender = typeof resolveStaffGender === 'function' ? resolveStaffGender(staff) : (staff.gender === 'female' ? 'female' : 'male');
                        const isFemale = staffGender === 'female';
                        return (
                            <div key={staff.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div
                                        title={isFemale ? 'Female Staff Profile' : 'Male Staff Profile'}
                                        className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                                            isFemale ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-sky-50 border-sky-200 text-sky-700'
                                        }`}
                                    >
                                        {isFemale ? (
                                            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                <path d="M7.5 11.5c0-3.5 2-6 4.5-6s4.5 2.5 4.5 6c0 1.4.4 2.5 1 3.3" />
                                                <path d="M6.5 14.8c.6-.8 1-1.9 1-3.3" />
                                                <circle cx="12" cy="9.5" r="3" fill="currentColor" fillOpacity="0.16" />
                                                <path d="M6 20c.8-3.1 3.1-4.8 6-4.8s5.2 1.7 6 4.8" />
                                            </svg>
                                        ) : (
                                            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                <path d="M8.8 7.5c.7-1.6 1.9-2.3 3.2-2.3 1.4 0 2.6.8 3.2 2.3" />
                                                <circle cx="12" cy="9.2" r="3.1" fill="currentColor" fillOpacity="0.16" />
                                                <path d="M5 20.2c.8-3.3 3.4-5.2 7-5.2s6.2 1.9 7 5.2" />
                                                <path d="M10 15.2l2 2.1 2-2.1" />
                                            </svg>
                                        )}
                                    </div>
                                    <div>
                                        <div className="font-bold text-slate-900 text-sm">
                                            {staff.name} <span className={`text-xs font-semibold ${isFemale ? 'text-rose-600' : 'text-sky-600'}`}>· {isFemale ? 'Female' : 'Male'}</span>
                                        </div>
                                        <div className="text-xs text-slate-500 font-checkout-mono">
                                            ID: {staff.id} · Role: <span className="uppercase">{staff.role}</span> · Biometric: {staff.biometricEnrolled ? 'Bound' : 'PIN Only'}
                                        </div>
                                    </div>
                                </div>
                                {isSupervisor && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setResetTargetId(staff.id);
                                            setResetNewPin('');
                                            setStaffFeedback(null);
                                        }}
                                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                                    >
                                        Reset PIN
                                    </button>
                                )}
                            </div>
                        );
                    })}
                    {!staffLoading && staffRoster.length === 0 && (
                        <div className="p-6 text-center text-xs text-slate-500">No staff roster returned from server yet.</div>
                    )}
                </div>
            </div>

            {staffFeedback && (
                <div className={`text-xs font-semibold px-4 py-2.5 rounded-xl border ${
                    staffFeedback.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}>
                    {staffFeedback.text}
                </div>
            )}

            {isSupervisor && resetTargetId && (
                <form onSubmit={handleResetStaffPin} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-900 text-sm">
                            Set New Hashed PIN for {staffRoster.find(s => s.id === resetTargetId)?.name || resetTargetId}
                        </h4>
                        <button type="button" onClick={() => setResetTargetId('')} className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer">Cancel</button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input type="password" minLength={4} maxLength={32} value={resetNewPin} onChange={e => setResetNewPin(e.target.value)} placeholder="New PIN / password (4+ chars)" className={`${inputCls} font-checkout-mono`} required />
                        {!isAdmin && (
                            <input type="password" inputMode="numeric" value={resetAdminPin} onChange={e => setResetAdminPin(e.target.value)} placeholder="Authorize with Admin PIN" className={`${inputCls} font-checkout-mono`} required />
                        )}
                        <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer">Save Hashed PIN</button>
                    </div>
                </form>
            )}

            {isSupervisor && (
                <form onSubmit={handleCreateStaff} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                    <h4 className="font-bold text-slate-900 text-sm">Add New Staff Account</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                        <input type="text" value={newStaffName} onChange={e => setNewStaffName(e.target.value)} placeholder="Full Name" className={inputCls} required />
                        <select value={newStaffRole} onChange={e => setNewStaffRole(e.target.value)} className={inputCls}>
                            <option value="cashier">Cashier</option>
                            <option value="manager">Manager</option>
                            {isAdmin && <option value="admin">Admin</option>}
                        </select>
                        <select value={newStaffGender} onChange={e => setNewStaffGender(e.target.value)} className={inputCls}>
                            <option value="female">Female</option>
                            <option value="male">Male</option>
                        </select>
                        <input type="password" minLength={4} maxLength={32} value={newStaffPin} onChange={e => setNewStaffPin(e.target.value)} placeholder="Initial PIN (4+ chars)" className={`${inputCls} font-checkout-mono`} required />
                        <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer">Create Staff</button>
                    </div>
                </form>
            )}

            {/* Security Policies */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h4 className="text-sm font-bold text-slate-900">Supervisor &amp; PIN Policy</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Field label="Minimum PIN Length"><input type="number" min="4" max="12" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.minPinLength ?? 4} onChange={e => updateSetting('minPinLength', Math.max(4, Number(e.target.value) || 4))} /></Field>
                    <Field label="Max Failed Login Attempts"><input type="number" min="3" max="15" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.maxFailedAttempts ?? 5} onChange={e => updateSetting('maxFailedAttempts', Math.max(3, Number(e.target.value) || 5))} /></Field>
                    <Field label="Audit Log Retention (Days)"><input type="number" min="30" max="3650" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.auditLogRetentionDays ?? 365} onChange={e => updateSetting('auditLogRetentionDays', Math.max(30, Number(e.target.value) || 365))} /></Field>
                </div>
                <div className="pt-2 border-t border-slate-100">
                    <ToggleRow title="Require Supervisor PIN for Refunds" description="Force manager/admin verification before issuing cash or M-Pesa refunds" checked={posSettings.requireSupervisorRefund !== false} onChange={() => updateSetting('requireSupervisorRefund', posSettings.requireSupervisorRefund === false)} />
                    <ToggleRow title="Require Supervisor PIN for Cart Voids" description="Record void reason and manager approval in void audit log" checked={posSettings.requireSupervisorVoid !== false} onChange={() => updateSetting('requireSupervisorVoid', posSettings.requireSupervisorVoid === false)} />
                    <ToggleRow title="Require Supervisor PIN for Price Overrides" description="Prevent unauthorized ad-hoc price edits at checkout" checked={posSettings.requireSupervisorPriceEdit !== false} onChange={() => updateSetting('requireSupervisorPriceEdit', posSettings.requireSupervisorPriceEdit === false)} />
                    <ToggleRow title="Enforce Blind Cash Count on Shift Close" description="Hide expected drawer balance until cashier submits physical denomination count" checked={posSettings.requireBlindCashCount !== false} onChange={() => updateSetting('requireBlindCashCount', posSettings.requireBlindCashCount === false)} />
                </div>
            </div>
        </div>
    );

    // 9. ALERTS & NOTIFICATIONS
    const renderNotifications = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="Alerts, Reminders & Escalations"
                subtitle="Set inventory reorder warnings, batch expiry lead times, debtor follow-ups, and Z-report reminders."
            />

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <Field label="Low Stock Alert Threshold (Units)">
                        <input
                            type="number"
                            min="1"
                            max="9999"
                            value={lowStockThreshold}
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!isNaN(val) && val >= 1 && onUpdateLowStockThreshold) onUpdateLowStockThreshold(val);
                            }}
                            className={`${inputCls} font-checkout-mono tabular-nums font-bold`}
                        />
                    </Field>
                    <Field label="Product Expiry Warning (Days Ahead)">
                        <input type="number" min="1" max="365" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.expiryWarningDays ?? 30} onChange={e => updateSetting('expiryWarningDays', Math.max(1, Number(e.target.value) || 30))} />
                    </Field>
                    <Field label="Overdue Debtor Escalation (Days)">
                        <input type="number" min="1" max="90" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.overdueDebtorAlertDays ?? 3} onChange={e => updateSetting('overdueDebtorAlertDays', Math.max(1, Number(e.target.value) || 3))} />
                    </Field>
                    <Field label="Daily Z-Report Reminder Time">
                        <input type="time" className={`${inputCls} font-checkout-mono`} value={posSettings.zReportReminderTime || '21:30'} onChange={e => updateSetting('zReportReminderTime', e.target.value)} />
                    </Field>
                    <Field label="Shift Variance Alert Threshold (KES)">
                        <input type="number" min="0" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.shiftVarianceAlertKes ?? 500} onChange={e => updateSetting('shiftVarianceAlertKes', Math.max(0, Number(e.target.value) || 0))} />
                    </Field>
                    <Field label="Manager Digest Phone">
                        <input type="tel" className={`${inputCls} font-checkout-mono`} value={posSettings.managerAlertPhone || '+254792505624'} onChange={e => updateSetting('managerAlertPhone', e.target.value)} />
                    </Field>
                </div>

                <div className="pt-2 border-t border-slate-100">
                    <ToggleRow title="Show Low Stock Badge in Header & Inventory" description="Display count of SKUs currently below threshold" checked={posSettings.showLowStockBadge !== false} onChange={() => updateSetting('showLowStockBadge', posSettings.showLowStockBadge === false)} />
                    <ToggleRow title="Play Alert Chime on Out-of-Stock Scan" description="Distinct audio cue when cashier scans an unavailable SKU" checked={posSettings.lowStockSoundAlert !== false} onChange={() => updateSetting('lowStockSoundAlert', posSettings.lowStockSoundAlert === false)} />
                </div>
            </div>
        </div>
    );

    // 10. HARDWARE & eTIMS
    const renderHardware = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="Hardware Peripherals & KRA eTIMS"
                subtitle="Pair 80mm thermal printers, test cash drawer kick pulses, verify barcode/QR scanners, and configure fiscal signing."
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                {[
                    { key: 'printer', label: 'Thermal Printer', icon: 'printer' },
                    { key: 'scanner', label: 'Barcode Scanner', icon: 'scan-barcode' },
                    { key: 'drawer', label: 'Cash Drawer', icon: 'archive' },
                    { key: 'scale', label: 'Weighing Scale', icon: 'scale' },
                    { key: 'customerDisplay', label: 'Pole Display', icon: 'monitor' }
                ].map(dev => (
                    <div key={dev.key} className={`p-4 rounded-2xl border flex flex-col items-center text-center gap-2.5 transition-colors ${
                        hardware[dev.key] ? 'border-emerald-500 bg-emerald-50/60' : 'border-slate-200 bg-white'
                    }`}>
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl ${
                            hardware[dev.key] ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'
                        }`}>
                            <div className={`icon-${dev.icon}`}></div>
                        </div>
                        <div className="text-xs font-bold text-slate-900">{dev.label}</div>
                        <button
                            type="button"
                            onClick={() => toggleHardware(dev.key)}
                            className={`w-full py-1.5 rounded-lg font-bold text-[11px] cursor-pointer transition-colors ${
                                hardware[dev.key] ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-white hover:bg-slate-900'
                            }`}
                        >
                            {hardware[dev.key] ? 'Enabled' : 'Enable'}
                        </button>
                    </div>
                ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                        <h4 className="text-sm font-extrabold text-slate-900">Till Hardware Diagnostics</h4>
                        <p className="text-xs text-slate-500">Test 80mm thermal printing, RJ11 cash drawer kick pulse, and USB HID scanner input</p>
                    </div>
                    <span className={`text-xs font-bold ${printerStatus.serialConnected ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {printerStatus.serialConnected ? 'USB/Serial Printer Paired' : 'OS Print Spooler Active'}
                    </span>
                </div>

                <div className="flex flex-wrap gap-2.5">
                    {printerStatus.serialSupported && (
                        <button type="button" onClick={handleConnectPrinter} className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-2 cursor-pointer">
                            <span className="icon-usb text-sm"></span>
                            <span>{printerStatus.serialConnected ? 'Re-pair USB Printer' : 'Pair USB/Serial Printer'}</span>
                        </button>
                    )}
                    <button type="button" onClick={handleRunSelfTestPrint} className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
                        <span className="icon-printer text-sm text-emerald-400"></span>
                        <span>Run Test Receipt Print</span>
                    </button>
                    <button type="button" onClick={handleRunDrawerKick} className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-2 cursor-pointer">
                        <span className="icon-inbox text-sm"></span>
                        <span>Test Drawer RJ11 Pulse</span>
                    </button>
                </div>

                {hardwareTestNotice && (
                    <div className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl border ${
                        hardwareTestNotice.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}>
                        {hardwareTestNotice.text}
                    </div>
                )}

                <form onSubmit={handleTestScannerLoopback} className="pt-3 border-t border-slate-100 space-y-2">
                    <label className="block text-xs font-bold text-slate-700">USB HID Barcode / QR Scanner Loopback Check</label>
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={scannerLoopbackInput}
                            onChange={(e) => setScannerLoopbackInput(e.target.value)}
                            placeholder="Click here and scan any product barcode or receipt QR..."
                            className={`${inputCls} font-checkout-mono`}
                        />
                        <button type="submit" className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold whitespace-nowrap cursor-pointer">Test Scan</button>
                    </div>
                    {scannerLoopbackResult && (
                        <div className={`text-xs px-3.5 py-2.5 rounded-xl border ${
                            scannerLoopbackResult.matched ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}>
                            <div className="font-bold">{scannerLoopbackResult.kind}</div>
                            <div className="font-checkout-mono mt-0.5">{scannerLoopbackResult.detail}</div>
                        </div>
                    )}
                </form>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                        <h4 className="text-sm font-extrabold text-slate-900">KRA eTIMS Fiscal Signing (VSCU / OSCU)</h4>
                        <p className="text-xs text-slate-500">Server-signed CUIN &amp; SCU ledger with optional HTTPS VSCU forwarding</p>
                    </div>
                    {etimsStatus && (
                        <span className={`text-xs font-bold font-checkout-mono tabular-nums ${
                            etimsStatus.mode === 'vscu-live' ? 'text-emerald-700' : 'text-indigo-700'
                        }`}>
                            {etimsStatus.mode === 'vscu-live' ? 'LIVE VSCU HTTPS' : 'LOCAL SCU SIGNED'} · {etimsStatus.submissionsCount || 0} logged
                        </span>
                    )}
                </div>

                <form onSubmit={handleSaveEtimsConfig} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-3">
                        <Field label="VSCU / OSCU HTTPS Endpoint URL (empty = local HMAC-SCU signing)">
                            <input type="url" disabled={!isSupervisor || etimsBusy} value={etimsForm.vscuUrl} onChange={e => setEtimsForm(prev => ({ ...prev, vscuUrl: e.target.value }))} placeholder="https://vscu.your-kra-gateway.co.ke" className={`${inputCls} font-checkout-mono`} />
                        </Field>
                    </div>
                    <Field label="Business KRA PIN (TIN)">
                        <input type="text" disabled={!isSupervisor || etimsBusy} value={etimsForm.tin} onChange={e => setEtimsForm(prev => ({ ...prev, tin: e.target.value }))} className={`${inputCls} font-checkout-mono uppercase`} />
                    </Field>
                    <Field label="Branch ID (bhfId)">
                        <input type="text" disabled={!isSupervisor || etimsBusy} value={etimsForm.bhfId} onChange={e => setEtimsForm(prev => ({ ...prev, bhfId: e.target.value }))} className={`${inputCls} font-checkout-mono`} />
                    </Field>
                    <div className="flex items-end gap-2">
                        {isSupervisor && (
                            <button type="submit" disabled={etimsBusy} className="flex-1 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer">Save eTIMS</button>
                        )}
                        <button type="button" disabled={etimsBusy} onClick={handleRunEtimsTestSign} className="flex-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer">Test Sign</button>
                    </div>
                </form>

                {etimsNotice && (
                    <div className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl border ${
                        etimsNotice.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}>
                        {etimsNotice.text}
                    </div>
                )}

                {etimsLastTestResult && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-checkout-mono text-slate-700 space-y-1">
                        <div>CUIN: <strong className="text-slate-900">{etimsLastTestResult.cuin}</strong> · SCU: {etimsLastTestResult.scuId}</div>
                        <div>Hash: {etimsLastTestResult.fiscalHash} · {etimsLastTestResult.vscuStatus}</div>
                    </div>
                )}
            </div>
        </div>
    );

    // 11. APPEARANCE & LOCALE
    const renderAppearance = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="Appearance, Theme & Locale"
                subtitle="Personalize light/dark contrast, interface density, audio feedback, and regional date formatting."
            />

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div>
                    <div className="text-sm font-bold text-slate-900 mb-3">Display Theme</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button
                            type="button"
                            onClick={() => { if (darkMode && onToggleDarkMode) onToggleDarkMode(); }}
                            className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                                !darkMode ? 'border-emerald-600 bg-emerald-50/40' : 'border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            <div className="flex items-center gap-2.5 font-bold text-sm text-slate-900">
                                <span className="icon-sun text-amber-500"></span>
                                <span>Light Mode</span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">Bright daytime canvas optimized for sunlit retail counters.</p>
                        </button>
                        <button
                            type="button"
                            onClick={() => { if (!darkMode && onToggleDarkMode) onToggleDarkMode(); }}
                            className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                                darkMode ? 'border-emerald-600 bg-emerald-50/40' : 'border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            <div className="flex items-center gap-2.5 font-bold text-sm text-slate-900">
                                <span className="icon-moon text-indigo-500"></span>
                                <span>Dark Mode</span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">Reduced glare for evening shifts. Printed receipts stay black-on-white.</p>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                    <Field label="Interface Density">
                        <select className={inputCls} value={posSettings.uiDensity || 'comfortable'} onChange={e => updateSetting('uiDensity', e.target.value)}>
                            <option value="comfortable">Comfortable (Touch-friendly)</option>
                            <option value="compact">Compact (High-density tables)</option>
                        </select>
                    </Field>
                    <Field label="Language & Region">
                        <select className={inputCls} value={posSettings.locale || 'en-KE'} onChange={e => updateSetting('locale', e.target.value)}>
                            <option value="en-KE">English (Kenya)</option>
                            <option value="sw-KE">Kiswahili (Kenya)</option>
                            <option value="en-US">English (International)</option>
                        </select>
                    </Field>
                    <Field label="Date Display Format">
                        <select className={inputCls} value={posSettings.dateFormat || 'dd MMM yyyy'} onChange={e => updateSetting('dateFormat', e.target.value)}>
                            <option value="dd MMM yyyy">18 Dec 2026</option>
                            <option value="dd/MM/yyyy">18/12/2026</option>
                            <option value="yyyy-MM-dd">2026-12-18</option>
                        </select>
                    </Field>
                </div>

                <div className="pt-2 border-t border-slate-100">
                    <ToggleRow title="Interface Sound Feedback" description="Play soft clicks and confirmation chimes on checkout events" checked={posSettings.soundEffects !== false} onChange={() => updateSetting('soundEffects', posSettings.soundEffects === false)} />
                    <ToggleRow title="Tabular Monospace Numbers" description="Align prices, totals, and ledger columns vertically" checked={posSettings.highContrastNumbers !== false} onChange={() => updateSetting('highContrastNumbers', posSettings.highContrastNumbers === false)} />
                </div>
            </div>
        </div>
    );

    // 12. SYNC, BACKUP, RESTORE & ABOUT
    const renderBackup = () => (
        <div className="space-y-6 max-w-5xl">
            <SectionHeader
                title="Sync, Backups, Diagnostics & About"
                subtitle="Monitor ledger persistence, export full backups or CSV audits, restore settings, and manage offline mode."
            />

            {/* Live Record Counts */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                    ['Products', products.length],
                    ['Customers', customers.length],
                    ['Sales', history.length],
                    ['Suppliers', suppliers.length],
                    ['Purchase Orders', purchaseOrders.length],
                    ['Transfers', transfers.length],
                    ['Expenses', expenses.length],
                    ['Debtors', debtors.length],
                    ['Void Logs', voidLogs.length],
                    ['Shift Reports', shiftHistory.length]
                ].map(([label, count]) => (
                    <div key={label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                        <div className="text-[11px] font-semibold text-slate-500">{label}</div>
                        <div className="text-xl font-extrabold font-checkout-mono tabular-nums text-slate-900 mt-0.5">{Number(count).toLocaleString()}</div>
                    </div>
                ))}
            </div>

            {/* Sync Engine Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h4 className="font-extrabold text-slate-900 text-sm">ACID SQLite Ledger &amp; Multi-Till Sync</h4>
                        <p className="text-xs text-slate-500 mt-0.5 font-checkout-mono">
                            {lastSyncedAt ? `Last synced: ${new Date(lastSyncedAt).toLocaleString('en-KE')}` : 'Automatic sync & atomic server commits active'}
                        </p>
                    </div>
                    {onManualSync && (
                        <button
                            type="button"
                            onClick={() => {
                                onManualSync();
                                showToast('Manual server sync triggered.', true);
                            }}
                            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                            <span className="icon-refresh-cw text-sm"></span>
                            <span>Sync All Data Now</span>
                        </button>
                    )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    <Field label="Auto-Sync Interval (Seconds)">
                        <input type="number" min="10" max="600" className={`${inputCls} font-checkout-mono tabular-nums`} value={posSettings.autoSyncIntervalSec ?? 30} onChange={e => updateSetting('autoSyncIntervalSec', Math.max(10, Number(e.target.value) || 30))} />
                    </Field>
                    <div className="flex items-end">
                        <div className="w-full">
                            <ToggleRow
                                title="Offline-First Working Mode"
                                description="Pause background pushes while operating without internet"
                                checked={Boolean(offlineMode)}
                                onChange={() => { if (onToggleOfflineMode) onToggleOfflineMode(); }}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Export / Import Controls */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h4 className="font-bold text-slate-900 text-sm">Backups &amp; Configuration Transfer</h4>
                <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={handleExportFullBackup} className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
                        <span className="icon-download text-sm"></span>
                        <span>Export Full Backup (.json)</span>
                    </button>
                    <button type="button" onClick={handleExportSettingsOnly} className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold flex items-center gap-2 cursor-pointer">
                        <span className="icon-sliders text-sm"></span>
                        <span>Export Settings (.json)</span>
                    </button>
                    <button type="button" onClick={handleExportAuditCsv} className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
                        <span className="icon-file-spreadsheet text-sm"></span>
                        <span>Export Audit Snapshot (.csv)</span>
                    </button>
                    <button type="button" onClick={() => importInputRef.current?.click()} className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
                        <span className="icon-upload text-sm"></span>
                        <span>Import Settings (.json)</span>
                    </button>
                    <input ref={importInputRef} type="file" accept="application/json,.json" onChange={handleImportSettingsFile} className="hidden" />
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="text-xs font-bold text-rose-700">Reset Local Preferences</div>
                        <div className="text-[11px] text-slate-500">Restores POS settings and loyalty rules to factory defaults. Sales &amp; catalog records are untouched.</div>
                    </div>
                    {confirmResetKey ? (
                        <div className="flex items-center gap-2">
                            <button type="button" onClick={() => setConfirmResetKey(false)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer">Cancel</button>
                            <button type="button" onClick={handleResetDefaults} className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer">Confirm Reset</button>
                        </div>
                    ) : (
                        <button type="button" onClick={() => setConfirmResetKey(true)} className="px-3.5 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer">Reset Defaults</button>
                    )}
                </div>
            </div>

            {/* System About & Credits */}
            <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="text-base font-extrabold font-checkout-mono">FreshMart Supermarket &amp; Wholesale POS</div>
                    <div className="text-xs text-slate-300">Active Branch: {activeBranchName} ({activeBranchId}) · Terminal: {posSettings.terminalId || 'POS-CBD-01'}</div>
                    <div className="text-xs text-emerald-300 font-checkout-mono pt-1">***System Developed by clinton weisei***</div>
                </div>
                <div className="text-right font-checkout-mono space-y-1">
                    <div className="text-xs text-slate-400">24/7 Support &amp; Inquiries</div>
                    <div className="text-base font-bold text-white">+254792505624</div>
                </div>
            </div>
        </div>
    );

    return (
        <div className="flex flex-col md:flex-row h-full bg-slate-100/90 overflow-hidden dash-enter" data-name="settings-dashboard" data-file="components/SettingsDashboard.js">
            {/* Sidebar Navigation */}
            <aside className="w-full md:w-72 bg-white border-b md:border-b-0 md:border-r border-slate-200 flex flex-col shrink-0">
                <div className="p-4 border-b border-slate-100 space-y-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                            <div className="icon-settings text-lg"></div>
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-base font-extrabold text-slate-900 leading-tight truncate">POS Settings</h2>
                            <p className="text-[11px] text-slate-500 truncate">12 control panels · {activeBranchId}</p>
                        </div>
                    </div>
                    <div className="relative">
                        <span className="icon-search text-xs text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"></span>
                        <input
                            type="text"
                            value={settingsQuery}
                            onChange={(e) => setSettingsQuery(e.target.value)}
                            placeholder="Search settings..."
                            className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                        />
                        {settingsQuery && (
                            <button type="button" onClick={() => setSettingsQuery('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer">
                                <span className="icon-x text-xs"></span>
                            </button>
                        )}
                    </div>
                </div>

                <div className="flex-1 overflow-x-auto md:overflow-y-auto p-2.5 flex md:flex-col gap-3 custom-scrollbar">
                    {filteredNavGroups.map(group => (
                        <div key={group.label} className="flex md:flex-col gap-1 shrink-0">
                            <div className="hidden md:block px-2.5 pt-1 pb-0.5 text-[11px] font-semibold text-slate-400">{group.label}</div>
                            {group.items.map(sec => {
                                const isActive = activeSection === sec.id;
                                return (
                                    <button
                                        key={sec.id}
                                        type="button"
                                        onClick={() => setActiveSection(sec.id)}
                                        className={`text-left px-3 py-2 rounded-xl flex items-center gap-2.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                                            isActive
                                                ? 'bg-slate-900 text-white shadow-sm'
                                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                        }`}
                                    >
                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isActive ? 'bg-emerald-500/25 text-emerald-300' : 'bg-slate-100 text-slate-500'}`}>
                                            <div className={`icon-${sec.icon} text-sm`}></div>
                                        </div>
                                        <span className="font-semibold text-xs">{sec.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                    {filteredNavGroups.length === 0 && (
                        <div className="px-3 py-4 text-xs text-slate-500">No settings match "{settingsQuery}".</div>
                    )}
                </div>

                <div className="hidden md:block p-4 border-t border-slate-100 bg-slate-50/70 text-[10px] font-checkout-mono text-slate-500 space-y-0.5">
                    <div className="font-bold text-slate-700">Tel: +254792505624</div>
                    <div>***System Developed by clinton weisei***</div>
                </div>
            </aside>

            {/* Main Settings Workspace */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                {/* Sticky Top Bar */}
                <div className="bg-white border-b border-slate-200 px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                        <span>Settings</span>
                        <span aria-hidden="true">/</span>
                        <span className="font-bold text-slate-900 truncate">{currentSectionMeta.label}</span>
                        {dirtyCount > 0 && (
                            <span className="text-amber-700 font-semibold whitespace-nowrap">· Unsaved changes</span>
                        )}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                        {savedToast && (
                            <span className={`text-xs font-semibold ${savedToast.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                                {savedToast.text}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={handleSaveAllSettings}
                            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                                dirtyCount > 0
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                                    : 'bg-slate-900 hover:bg-emerald-700 text-white'
                            }`}
                        >
                            <span className="icon-save text-xs"></span>
                            <span>{dirtyCount > 0 ? 'Save Changes' : 'Save Settings'}</span>
                        </button>
                    </div>
                </div>

                {/* Scrollable Panel Content */}
                <div className="flex-1 overflow-y-auto p-5 sm:p-8 custom-scrollbar">
                    <div key={activeSection} className="dash-enter pb-10">
                        {activeSection === 'business' && renderBusiness()}
                        {activeSection === 'locations' && renderLocations()}
                        {activeSection === 'register' && renderRegister()}
                        {activeSection === 'receipts' && renderReceipts()}
                        {activeSection === 'tax' && renderTax()}
                        {activeSection === 'payments' && renderPayments()}
                        {activeSection === 'loyalty' && renderLoyalty()}
                        {activeSection === 'users' && renderUsers()}
                        {activeSection === 'notifications' && renderNotifications()}
                        {activeSection === 'hardware' && renderHardware()}
                        {activeSection === 'appearance' && renderAppearance()}
                        {activeSection === 'backup' && renderBackup()}
                        {['promotions', 'audit', 'sqlite-backup', 'zreport-alerts'].includes(activeSection) && typeof GovernanceSuite === 'function' && (
                            <GovernanceSuite mode={activeSection} activeBranchName={activeBranch?.name || 'Main Store (CBD)'} />
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}