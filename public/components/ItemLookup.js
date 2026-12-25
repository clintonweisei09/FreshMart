function ItemLookup({
    isOpen,
    onClose,
    onAddProduct,
    products = [],
    activeBranchId = 'L1',
    activeBranch = null,
    initialScanPayload = null,
    latestReceipt = null
}) {
    const [activeTab, setActiveTab] = React.useState('camera'); // 'camera' | 'manual'
    const [code, setCode] = React.useState('');
    const [error, setError] = React.useState('');
    const [lastScanned, setLastScanned] = React.useState(null);
    const [scannedQrInfo, setScannedQrInfo] = React.useState(null);
    const [scannedSessionItems, setScannedSessionItems] = React.useState([]);
    const [continuousMode, setContinuousMode] = React.useState(true);
    const [isCameraActive, setIsCameraActive] = React.useState(false);
    const [cameraDevices, setCameraDevices] = React.useState([]);
    const [selectedCameraId, setSelectedCameraId] = React.useState('');
    const [torchActive, setTorchActive] = React.useState(false);
    const [torchSupported, setTorchSupported] = React.useState(false);
    const [cameraError, setCameraError] = React.useState('');
    const [assignModalCode, setAssignModalCode] = React.useState(null);
    const [brokenImages, setBrokenImages] = React.useState({});
    const [qrActionNotice, setQrActionNotice] = React.useState('');

    const html5QrCodeRef = React.useRef(null);
    const scannerContainerId = 'interactive-barcode-scanner';
    const lastScanTimeRef = React.useRef(0);
    const inputRef = React.useRef(null);

    const branchList = typeof BRANCHES !== 'undefined' ? BRANCHES : [
        { id: 'L1', name: 'Main Store (CBD)', code: 'CBD-01', address: 'Kimathi Street, Nairobi CBD', phone: '+254792505624' }
    ];
    const resolvedBranch = activeBranch || branchList.find(b => b.id === activeBranchId) || branchList[0];

    const getStock = (prod) => (
        typeof getBranchStock === 'function' ? getBranchStock(prod, activeBranchId) : (prod?.stock || 0)
    );

    const processBarcodeScan = React.useCallback((scannedCode, source = 'camera') => {
        const clean = String(scannedCode || '').trim();
        if (!clean) return;

        // 1. Check Supermarket Info QR / KRA eTIMS Verification QR
        if (typeof parseSupermarketQrPayload === 'function') {
            const qrInfo = parseSupermarketQrPayload(clean);
            if (qrInfo) {
                if (typeof playBeep === 'function') {
                    try { playBeep(); } catch {}
                }
                let linkedProduct = null;
                if (qrInfo.item) {
                    const itemBarcode = String(qrInfo.item.barcode || '').trim();
                    const itemSku = String(qrInfo.item.sku || '').trim().toLowerCase();
                    const itemName = String(qrInfo.item.name || '').trim().toLowerCase();
                    linkedProduct = products.find(p =>
                        (itemBarcode && String(p.barcode || '').trim() === itemBarcode) ||
                        (itemSku && String(p.sku || '').trim().toLowerCase() === itemSku) ||
                        (itemName && String(p.name || '').trim().toLowerCase() === itemName)
                    ) || null;
                }

                setScannedQrInfo({
                    ...qrInfo,
                    linkedProduct,
                    source,
                    verifying: qrInfo.kind === 'digital-receipt-url',
                    rawDate: qrInfo.dateStr || new Date().toISOString(),
                    scannedIso: new Date().toISOString(),
                    scannedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                });
                setError('');
                setAssignModalCode(null);

                if (qrInfo.kind === 'digital-receipt-url' && qrInfo.receiptId) {
                    const urlQuery = qrInfo.token ? `?t=${encodeURIComponent(qrInfo.token)}` : '';
                    fetch(`/api/public/receipt/${encodeURIComponent(qrInfo.receiptId)}${urlQuery}`)
                        .then(r => r.json().then(d => ({ ok: r.ok, d })))
                        .then(({ ok, d }) => {
                            if (ok && d?.success) {
                                setScannedQrInfo(prev => prev && prev.receiptId === qrInfo.receiptId ? {
                                    ...prev,
                                    verifying: false,
                                    verifiedReceipt: d,
                                    branch: d.businessDetails?.branchName || prev.branch,
                                    location: d.businessDetails?.businessAddress || prev.location,
                                    phone: d.businessDetails?.contactInfo?.phone || prev.phone || '+254792505624',
                                    email: d.businessDetails?.contactInfo?.email || prev.email,
                                    rawDate: d.receiptDetails?.dateAndTime || prev.rawDate,
                                    dateStr: d.receiptDetails?.dateAndTime ? new Date(d.receiptDetails.dateAndTime).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'medium' }) : prev.dateStr,
                                    servedBy: d.receiptDetails?.cashierName || prev.servedBy,
                                    customer: d.receiptDetails?.customerName || prev.customer,
                                    totalPaid: `KES ${Number(d.totals?.totalAmount || 0).toFixed(2)} (${d.paymentDetails?.paymentMethod || 'Paid'})`,
                                    cuin: d.taxInformation?.etimsCuin || prev.cuin,
                                    scuId: d.taxInformation?.scuId || prev.scuId,
                                    serial: d.taxInformation?.receiptSerialNumber || prev.serial,
                                    status: d.receiptVerification?.authenticityStatus || 'VERIFIED AUTHENTIC',
                                    systemCredit: d.systemDeveloper || prev.systemCredit || '***System Developed by clinton weisei***'
                                } : prev);
                            } else {
                                setScannedQrInfo(prev => prev && prev.receiptId === qrInfo.receiptId ? {
                                    ...prev,
                                    verifying: false,
                                    verifyError: d?.error || 'Could not verify receipt signature on server.'
                                } : prev);
                            }
                        })
                        .catch(() => {
                            setScannedQrInfo(prev => prev && prev.receiptId === qrInfo.receiptId ? {
                                ...prev,
                                verifying: false,
                                verifyError: 'Network error verifying digital receipt.'
                            } : prev);
                        });
                }

                if (linkedProduct && source !== 'qr-preview') {
                    if (onAddProduct) onAddProduct(linkedProduct);
                    setLastScanned({
                        product: linkedProduct,
                        code: linkedProduct.barcode || linkedProduct.sku,
                        time: new Date().toLocaleTimeString(),
                        source: source === 'test-qr' ? 'qr-test' : source
                    });
                    setScannedSessionItems(prev => [
                        {
                            id: Date.now(),
                            product: linkedProduct,
                            code: linkedProduct.barcode || linkedProduct.sku,
                            time: new Date().toLocaleTimeString()
                        },
                        ...prev.slice(0, 9)
                    ]);
                }
                return;
            }
        }

        // 2. Check EAN-13 Weighted Scale Barcode (Prefix 20/21)
        if (typeof parseWeightedScaleBarcode === 'function') {
            const scaleMatch = parseWeightedScaleBarcode(clean, products);
            if (scaleMatch) {
                if (typeof playBeep === 'function') {
                    try { playBeep(); } catch {}
                }
                if (onAddProduct) onAddProduct(scaleMatch.product, scaleMatch.weightKg);
                setScannedQrInfo(null);
                setLastScanned({
                    product: scaleMatch.product,
                    code: `${clean} (${scaleMatch.weightKg} Kg)`,
                    time: new Date().toLocaleTimeString(),
                    source
                });
                setScannedSessionItems(prev => [
                    {
                        id: Date.now(),
                        product: scaleMatch.product,
                        code: `${scaleMatch.weightKg} Kg`,
                        time: new Date().toLocaleTimeString()
                    },
                    ...prev.slice(0, 9)
                ]);
                setError('');
                if (!continuousMode) {
                    stopCamera();
                    onClose();
                }
                return;
            }
        }

        // 3. Match Product by Barcode, SKU, or ID
        const matchedProduct = products.find(p => {
            const matchBarcode = p.barcode && String(p.barcode).trim() === clean;
            const matchSku = p.sku && String(p.sku).trim().toLowerCase() === clean.toLowerCase();
            const matchId = String(p.id).trim() === clean;
            return matchBarcode || matchSku || matchId;
        });

        if (matchedProduct) {
            if (typeof playBeep === 'function') {
                try { playBeep(); } catch {}
            }
            if (onAddProduct) onAddProduct(matchedProduct);

            setScannedQrInfo(null);
            setLastScanned({
                product: matchedProduct,
                code: clean,
                time: new Date().toLocaleTimeString(),
                source
            });

            setScannedSessionItems(prev => [
                {
                    id: Date.now(),
                    product: matchedProduct,
                    code: clean,
                    time: new Date().toLocaleTimeString()
                },
                ...prev.slice(0, 9)
            ]);

            setError('');

            if (!continuousMode) {
                stopCamera();
                onClose();
            }
        } else {
            if (typeof playBeep === 'function') {
                try { playBeep(); } catch {}
            }
            setScannedQrInfo(null);
            setError(`Barcode "${clean}" not found in current inventory.`);
            setAssignModalCode(clean);
        }
    }, [products, onAddProduct, continuousMode, onClose]);

    React.useEffect(() => {
        if (isOpen && initialScanPayload) {
            processBarcodeScan(initialScanPayload, 'qr-preview');
        }
    }, [isOpen, initialScanPayload, processBarcodeScan]);

    const fileInputRef = React.useRef(null);

    // Hardware scanner listener inside the modal
    React.useEffect(() => {
        if (!isOpen) return;

        let hardwareBuffer = '';
        let lastKeyTime = 0;

        const handleModalKeyDown = (e) => {
            if (!e || typeof e.key !== 'string') return;
            const tag = e.target?.tagName;
            if (tag === 'TEXTAREA' || (tag === 'INPUT' && e.target !== inputRef.current)) return;

            const now = Date.now();
            if (now - lastKeyTime > 150) {
                hardwareBuffer = '';
            }
            lastKeyTime = now;

            if (e.key === 'Enter') {
                if (hardwareBuffer.length >= 2) {
                    e.preventDefault();
                    processBarcodeScan(hardwareBuffer.trim(), 'hardware');
                    hardwareBuffer = '';
                }
            } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                hardwareBuffer += e.key;
            }
        };

        window.addEventListener('keydown', handleModalKeyDown);
        return () => window.removeEventListener('keydown', handleModalKeyDown);
    }, [isOpen, processBarcodeScan]);

    const formatCameraErrorMessage = (err) => {
        const raw = typeof err === 'string' ? err : (err?.message || err?.name || '');
        const lower = String(raw).toLowerCase();
        if (lower.includes('notallowed') || lower.includes('permission denied') || lower.includes('permission dismissed')) {
            return 'Camera permission was denied or blocked by the browser. Allow camera access and click Retry, upload a QR image, or enter codes manually.';
        }
        if (lower.includes('notfound') || lower.includes('requested device not found') || lower.includes('no camera')) {
            return 'No active camera device detected on this terminal. You can upload a QR image or use Manual Entry / USB barcode scanner.';
        }
        if (lower.includes('notreadable') || lower.includes('in use')) {
            return 'Camera is currently in use by another app or tab. Close other camera apps and retry, or upload a QR image.';
        }
        return raw || 'Unable to access device camera. You can upload a QR image or enter codes manually.';
    };

    const initCamera = async () => {
        try {
            setCameraError('');

            if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
                setCameraError('Live camera streaming is unavailable in this browser context. Upload a QR image or use Manual Entry.');
                return;
            }

            if (navigator.permissions && typeof navigator.permissions.query === 'function') {
                try {
                    const perm = await navigator.permissions.query({ name: 'camera' });
                    if (perm && perm.state === 'denied') {
                        setCameraError(formatCameraErrorMessage('NotAllowedError: Permission denied'));
                        return;
                    }
                } catch {
                    // permissions.query({ name: 'camera' }) is not supported in all browsers; continue safely
                }
            }

            if (window.Html5Qrcode && Html5Qrcode.getCameras) {
                try {
                    const devices = await Html5Qrcode.getCameras();
                    if (devices && devices.length > 0) {
                        setCameraDevices(devices);
                        const backCam = devices.find(d =>
                            d.label.toLowerCase().includes('back') ||
                            d.label.toLowerCase().includes('rear') ||
                            d.label.toLowerCase().includes('environment')
                        );
                        const chosenId = backCam ? backCam.id : devices[0].id;
                        setSelectedCameraId(chosenId);
                        startScanning(chosenId);
                        return;
                    }
                } catch (enumErr) {
                    const enumMsg = formatCameraErrorMessage(enumErr);
                    if (String(enumErr).toLowerCase().includes('notallowed') || String(enumErr).toLowerCase().includes('permission')) {
                        setCameraError(enumMsg);
                        setIsCameraActive(false);
                        return;
                    }
                }
            }

            startScanning({ facingMode: 'environment' });
        } catch (err) {
            setCameraError(formatCameraErrorMessage(err));
            setIsCameraActive(false);
        }
    };

    const initCameraRef = React.useRef(initCamera);
    initCameraRef.current = initCamera;

    // Handle Camera initialization and cleanup
    React.useEffect(() => {
        if (!isOpen || activeTab !== 'camera') {
            stopCamera();
            return;
        }

        const timer = setTimeout(() => {
            if (initCameraRef.current) initCameraRef.current();
        }, 200);

        return () => {
            clearTimeout(timer);
            stopCamera();
        };
    }, [isOpen, activeTab]);

    const startScanning = async (cameraConfig) => {
        try {
            if (html5QrCodeRef.current) {
                await stopCamera();
            }

            const container = document.getElementById(scannerContainerId);
            if (!container) return;
            container.innerHTML = '';

            if (window.Html5Qrcode) {
                // Probe getUserMedia first so Html5Qrcode.start() does not emit a console.error on NotAllowedError
                if (typeof navigator !== 'undefined' && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
                    const probeConstraint = typeof cameraConfig === 'string'
                        ? { video: { deviceId: { exact: cameraConfig } } }
                        : { video: cameraConfig || { facingMode: 'environment' } };
                    const probeStream = await navigator.mediaDevices.getUserMedia(probeConstraint);
                    probeStream.getTracks().forEach(t => t.stop());
                }

                const Html5Qr = window.Html5Qrcode;
                const formatsEnum = window.Html5QrcodeSupportedFormats;
                const scannerOpts = { verbose: false };
                if (formatsEnum) {
                    scannerOpts.formatsToSupport = [
                        formatsEnum.EAN_13,
                        formatsEnum.EAN_8,
                        formatsEnum.UPC_A,
                        formatsEnum.UPC_E,
                        formatsEnum.CODE_128,
                        formatsEnum.CODE_39,
                        formatsEnum.QR_CODE
                    ].filter(v => v !== undefined);
                }
                const scanner = new Html5Qr(scannerContainerId, scannerOpts);

                html5QrCodeRef.current = scanner;

                const qrCodeSuccessCallback = (decodedText) => {
                    const now = Date.now();
                    if (now - lastScanTimeRef.current < 1200) return;
                    lastScanTimeRef.current = now;
                    processBarcodeScan(decodedText, 'camera');
                };

                const config = {
                    fps: 15,
                    qrbox: { width: 220, height: 220 },
                    aspectRatio: 1.333
                };

                await scanner.start(
                    cameraConfig,
                    config,
                    qrCodeSuccessCallback,
                    () => {}
                );

                setIsCameraActive(true);

                try {
                    const capabilities = scanner.getRunningTrackCapabilities();
                    if (capabilities && capabilities.torch) {
                        setTorchSupported(true);
                    }
                } catch {
                    setTorchSupported(false);
                }
            } else {
                startNativeBarcodeDetector(container);
            }
        } catch (err) {
            html5QrCodeRef.current = null;
            setCameraError(formatCameraErrorMessage(err));
            setIsCameraActive(false);
        }
    };

    const startNativeBarcodeDetector = async (container) => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' } }
            });

            const video = document.createElement('video');
            video.srcObject = stream;
            video.setAttribute('playsinline', 'true');
            video.className = 'w-full h-full object-cover rounded-xl';
            container.appendChild(video);
            await video.play();
            setIsCameraActive(true);

            if ('BarcodeDetector' in window) {
                const detector = new window.BarcodeDetector({
                    formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code']
                });

                const interval = setInterval(async () => {
                    if (!video.videoWidth) return;
                    try {
                        const barcodes = await detector.detect(video);
                        if (barcodes.length > 0) {
                            const now = Date.now();
                            if (now - lastScanTimeRef.current < 1200) return;
                            lastScanTimeRef.current = now;
                            processBarcodeScan(barcodes[0].rawValue, 'camera');
                        }
                    } catch {}
                }, 200);

                html5QrCodeRef.current = {
                    stop: async () => {
                        clearInterval(interval);
                        stream.getTracks().forEach(t => t.stop());
                    }
                };
            }
        } catch (err) {
            setCameraError(formatCameraErrorMessage(err));
            setIsCameraActive(false);
        }
    };

    const stopCamera = async () => {
        if (html5QrCodeRef.current) {
            try {
                if (typeof html5QrCodeRef.current.stop === 'function') {
                    await html5QrCodeRef.current.stop();
                }
                if (typeof html5QrCodeRef.current.clear === 'function') {
                    html5QrCodeRef.current.clear();
                }
            } catch (err) {
                console.warn('Error stopping camera:', err);
            }
            html5QrCodeRef.current = null;
        }
        setIsCameraActive(false);
        setTorchActive(false);
    };

    const toggleTorch = async () => {
        if (!html5QrCodeRef.current) return;
        try {
            const nextState = !torchActive;
            await html5QrCodeRef.current.applyVideoConstraints({
                advanced: [{ torch: nextState }]
            });
            setTorchActive(nextState);
        } catch (err) {
            console.warn('Torch toggle failed:', err);
        }
    };

    const switchCamera = async (cameraId) => {
        setSelectedCameraId(cameraId);
        await stopCamera();
        await startScanning(cameraId);
    };

    const handleManualSubmit = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        processBarcodeScan(code, 'manual');
        setCode('');
    };

    const handleQrImageUpload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setError('');

        // 1. Try native BarcodeDetector on loaded ImageBitmap first (instant & supports SVG/PNG/JPEG)
        if ('BarcodeDetector' in window) {
            try {
                const bitmap = await createImageBitmap(file);
                const detector = new window.BarcodeDetector({
                    formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e']
                });
                const detected = await detector.detect(bitmap);
                if (detected && detected.length > 0 && detected[0].rawValue) {
                    processBarcodeScan(detected[0].rawValue, 'camera');
                    return;
                }
            } catch {}
        }

        // 2. Fallback to Html5Qrcode file scanner
        if (window.Html5Qrcode) {
            const tempId = 'qr-file-scan-temp';
            let tempEl = document.getElementById(tempId);
            if (!tempEl) {
                tempEl = document.createElement('div');
                tempEl.id = tempId;
                tempEl.style.display = 'none';
                document.body.appendChild(tempEl);
            }
            try {
                const fileScanner = new Html5Qrcode(tempId, { verbose: false });
                const decoded = await fileScanner.scanFile(file, false);
                try { fileScanner.clear(); } catch {}
                if (decoded) {
                    processBarcodeScan(decoded, 'camera');
                    return;
                }
            } catch (scanErr) {
                setError('Could not detect a valid QR code or barcode in that image. Ensure the QR has a clear white border.');
                return;
            }
        }

        setError('No readable QR code or barcode detected in image.');
    };

    const handleSimulateSupermarketQr = () => {
        const sampleProd = products[0] || null;
        const payload = typeof buildSupermarketQrPayload === 'function'
            ? buildSupermarketQrPayload({ product: sampleProd, branch: resolvedBranch, includeItem: true })
            : '';
        if (payload) {
            processBarcodeScan(payload, 'test-qr');
        }
    };

    const handleSimulateLegalReceiptQr = () => {
        if (latestReceipt && latestReceipt.digitalReceiptUrl) {
            processBarcodeScan(latestReceipt.digitalReceiptUrl, 'test-qr');
            return;
        }
        const sampleProd = products[0] || { name: 'Fresh Milk 500ml', price: 65, taxClass: 'A' };
        const sampleTx = {
            id: 'TRX-894210',
            date: new Date().toISOString(),
            branchId: resolvedBranch.id,
            branchName: resolvedBranch.name,
            branchCode: resolvedBranch.code || 'CBD-01',
            cashier: 'Alice Wambui',
            customerName: 'Walk-in Customer',
            paymentMethod: 'M-Pesa',
            mpesaReceipt: 'UC49X8K2M1',
            fiscalSerial: 'KRA0129845120',
            items: [{ ...sampleProd, quantity: 2 }],
            total: Number(sampleProd.price || 65) * 2
        };
        const payload = typeof buildLegalReceiptQrPayload === 'function'
            ? buildLegalReceiptQrPayload(sampleTx)
            : '';
        if (payload) {
            processBarcodeScan(payload, 'test-qr');
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-slate-950/80 z-[70] flex items-center justify-center p-1.5 sm:p-5 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[96vh] sm:max-h-[92vh] border border-slate-200">
                {/* Header */}
                <div className="bg-slate-900 text-white p-3 sm:p-5 flex justify-between items-center gap-2 shrink-0 border-b border-slate-800">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-emerald-500 flex items-center justify-center text-slate-950 font-black shadow-sm shrink-0">
                            <div className="icon-scan-line text-xl sm:text-2xl"></div>
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-extrabold text-sm sm:text-lg tracking-tight truncate">Barcode &amp; QR Lookup</h3>
                                <span className="bg-emerald-500/20 text-emerald-400 text-[9px] sm:text-[10px] font-mono px-1.5 sm:px-2 py-0.5 rounded border border-emerald-500/30 font-bold uppercase shrink-0">
                                    {isCameraActive ? 'Cam Live' : 'POS Ready'}
                                </span>
                            </div>
                            <p className="text-[11px] sm:text-xs text-slate-400 truncate">Scan barcodes, scale tags, or FreshMart QR receipts</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => { stopCamera(); onClose(); }}
                        className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0"
                        aria-label="Close scanner"
                    >
                        <div className="icon-x text-lg"></div>
                    </button>
                </div>

                {/* Mode Tabs & Hardware Banner */}
                <div className="bg-slate-50 px-2.5 sm:px-6 pt-2.5 pb-2 border-b border-slate-200 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 shrink-0">
                    <div className="flex bg-slate-200/80 p-1 rounded-xl w-full sm:w-auto">
                        <button
                            type="button"
                            onClick={() => setActiveTab('camera')}
                            className={`flex-1 sm:flex-initial justify-center px-2.5 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-black transition-all flex items-center gap-1.5 sm:gap-2 ${
                                activeTab === 'camera'
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <div className="icon-camera text-sm"></div>
                            <span className="sm:hidden">Camera</span>
                            <span className="hidden sm:inline">Device Camera Scanner</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('manual')}
                            className={`flex-1 sm:flex-initial justify-center px-2.5 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-black transition-all flex items-center gap-1.5 sm:gap-2 ${
                                activeTab === 'manual'
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <div className="icon-hash text-sm"></div>
                            <span className="sm:hidden">Manual SKU/QR</span>
                            <span className="hidden sm:inline">Manual SKU / QR Input</span>
                        </button>
                    </div>

                    <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleQrImageUpload}
                            className="hidden"
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-2 sm:px-2.5 py-1.5 sm:py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[10px] sm:text-[11px] text-slate-800 font-bold flex items-center justify-center gap-1 transition-colors"
                            title="Upload a PNG/JPG/SVG QR or barcode screenshot to decode"
                        >
                            <div className="icon-upload text-xs text-emerald-700 shrink-0"></div>
                            <span className="truncate">Upload QR</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleSimulateSupermarketQr}
                            className="px-2 sm:px-2.5 py-1.5 sm:py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-[10px] sm:text-[11px] text-emerald-800 font-bold flex items-center justify-center gap-1 transition-colors"
                        >
                            <div className="icon-qr-code text-xs shrink-0"></div>
                            <span className="truncate">Store QR</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleSimulateLegalReceiptQr}
                            className="px-2 sm:px-2.5 py-1.5 sm:py-1 bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-slate-700 rounded-lg text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
                        >
                            <div className="icon-receipt text-xs shrink-0"></div>
                            <span className="truncate">Receipt QR</span>
                        </button>
                    </div>
                </div>

                {/* Modal Body */}
                <div className="p-2.5 sm:p-6 overflow-y-auto overscroll-contain flex-1 space-y-3 sm:space-y-4 custom-scrollbar">
                    {error && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <div className="icon-triangle-alert text-base shrink-0"></div>
                                <span>{error}</span>
                            </div>
                            {assignModalCode && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCode(assignModalCode);
                                        setActiveTab('manual');
                                        setError('');
                                    }}
                                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-[10px] uppercase shrink-0"
                                >
                                    Lookup
                                </button>
                            )}
                        </div>
                    )}

                    {/* Decoded Supermarket & Verified Digital Receipt Dashboard */}
                    {scannedQrInfo && (() => {
                        const vr = scannedQrInfo.verifiedReceipt || null;
                        const vb = vr?.businessDetails || {};
                        const vd = vr?.receiptDetails || {};
                        const vt = vr?.totals || {};
                        const vp = vr?.paymentDetails || {};
                        const vtax = vr?.taxInformation || {};
                        const vver = vr?.receiptVerification || {};
                        const vItems = Array.isArray(vr?.purchasedProducts) ? vr.purchasedProducts : [];
                        const isReceipt = scannedQrInfo.kind === 'digital-receipt-url' || scannedQrInfo.kind === 'legal-receipt' || scannedQrInfo.kind === 'etims-receipt';
                        const hasWarning = Boolean(scannedQrInfo.verifyError);
                        const phoneVal = vb.contactInfo?.phone || scannedQrInfo.phone || '+254792505624';
                        const creditVal = vr?.systemDeveloper || scannedQrInfo.systemCredit || '***System Developed by clinton weisei***';
                        const receiptNo = vd.receiptNumber || scannedQrInfo.receiptId || 'N/A';
                        const totalVal = vt.totalAmount != null ? `KES ${Number(vt.totalAmount).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : (scannedQrInfo.totalPaid || (scannedQrInfo.amount != null ? `KES ${scannedQrInfo.amount.toFixed(2)}` : '—'));
                        const shareHrefUrl = (scannedQrInfo.url && (typeof isSafeHttpUrl !== 'function' || isSafeHttpUrl(scannedQrInfo.url))) ? scannedQrInfo.url : (vr?.digitalReceiptUrl || '');
                        const officialPdfUrl = (vr?.digitalReceiptPdfUrl && (typeof isSafeHttpUrl !== 'function' || isSafeHttpUrl(vr.digitalReceiptPdfUrl)))
                            ? vr.digitalReceiptPdfUrl
                            : ((scannedQrInfo.pdfUrl && (typeof isSafeHttpUrl !== 'function' || isSafeHttpUrl(scannedQrInfo.pdfUrl))) ? scannedQrInfo.pdfUrl : '');
                        const summaryText = [
                            `FreshMart Verified Receipt`,
                            `Receipt #: ${receiptNo}`,
                            scannedQrInfo.dateStr ? `Date: ${scannedQrInfo.dateStr}` : '',
                            `Total: ${totalVal}`,
                            scannedQrInfo.cuin ? `eTIMS CUIN: ${scannedQrInfo.cuin}` : '',
                            `Contact: ${phoneVal}`,
                            officialPdfUrl ? `Official PDF: ${officialPdfUrl}` : (shareHrefUrl ? `Verify: ${shareHrefUrl}` : ''),
                            creditVal
                        ].filter(Boolean).join('\n');

                        const handleCopyScanned = () => {
                            const target = shareHrefUrl || summaryText;
                            if (navigator.clipboard && navigator.clipboard.writeText) {
                                navigator.clipboard.writeText(target).catch(() => {});
                            } else {
                                const ta = document.createElement('textarea');
                                ta.value = target;
                                document.body.appendChild(ta);
                                ta.select();
                                try { document.execCommand('copy'); } catch {}
                                ta.remove();
                            }
                            setQrActionNotice(shareHrefUrl ? 'Receipt link copied!' : 'Receipt details copied!');
                            setTimeout(() => setQrActionNotice(''), 2500);
                        };

                        const handlePrintScanned = () => {
                            const area = document.getElementById('print-area');
                            if (!area) return;
                            const esc = typeof escapeHtmlText === 'function' ? escapeHtmlText : (x) => String(x ?? '');
                            const stampHtml = typeof buildOfficialStampHtml === 'function'
                                ? buildOfficialStampHtml({
                                    title: 'FRESHMART',
                                    subtitle: scannedQrInfo.status || (isReceipt ? 'VERIFIED AUTHENTIC' : 'OFFICIAL STORE QR'),
                                    line1: scannedQrInfo.branch || resolvedBranch.name || 'P.O. BOX 100200-00100',
                                    line2: 'MOI AVENUE, NAIROBI',
                                    phone: phoneVal,
                                    date: scannedQrInfo.rawDate || scannedQrInfo.scannedIso
                                })
                                : '';
                            const rowsHtml = vItems.map(it => `
                                <tr>
                                    <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${esc(it.name)}</td>
                                    <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${esc(it.quantity)}</td>
                                    <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">KES ${Number(it.unitPrice || 0).toFixed(2)}</td>
                                    <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;font-weight:700;">KES ${Number(it.totalAmount || 0).toFixed(2)}</td>
                                </tr>
                            `).join('');
                            area.innerHTML = `
                                <div style="font-family:'Inter',sans-serif;max-width:680px;margin:0 auto;padding:24px;color:#0f172a;">
                                    <div style="border-bottom:3px solid #047857;padding-bottom:12px;margin-bottom:14px;">
                                        <h1 style="margin:0;font-family:monospace;font-size:24px;letter-spacing:0.12em;">FRESHMART</h1>
                                        <p style="margin:2px 0;font-size:12px;color:#475569;">${esc(vb.businessName || scannedQrInfo.storeName)} · ${esc(phoneVal)}</p>
                                    </div>
                                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;margin-bottom:14px;font-family:monospace;">
                                        <div><strong>Receipt #:</strong> ${esc(receiptNo)}</div>
                                        <div><strong>Date:</strong> ${esc(scannedQrInfo.dateStr || scannedQrInfo.scannedAt)}</div>
                                        <div><strong>Cashier:</strong> ${esc(vd.cashierName || scannedQrInfo.servedBy || '-')}</div>
                                        <div><strong>CUIN:</strong> ${esc(vtax.etimsCuin || scannedQrInfo.cuin || '-')}</div>
                                        <div><strong>Total:</strong> ${esc(totalVal)}</div>
                                        <div><strong>Method:</strong> ${esc(vp.paymentMethod || 'Paid')}</div>
                                    </div>
                                    ${rowsHtml ? `<table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;"><thead><tr style="background:#f1f5f9;"><th style="padding:6px 8px;text-align:left;">Item</th><th style="padding:6px 8px;text-align:right;">Qty</th><th style="padding:6px 8px;text-align:right;">Price</th><th style="padding:6px 8px;text-align:right;">Total</th></tr></thead><tbody>${rowsHtml}</tbody></table>` : ''}
                                    ${stampHtml}
                                    <p style="text-align:center;font-family:monospace;font-size:11px;font-weight:800;margin-top:12px;border-top:1px dashed #94a3b8;padding-top:10px;">***END OF LEGAL RECEIPT***<br/>${esc(creditVal)}</p>
                                </div>
                            `;
                            window.print();
                            setQrActionNotice('Print dialog opened!');
                            setTimeout(() => setQrActionNotice(''), 2500);
                        };

                        const handleDownloadPdf = () => {
                            if (officialPdfUrl) {
                                const dlUrl = officialPdfUrl + (officialPdfUrl.includes('?') ? '&' : '?') + 'download=1';
                                const a = document.createElement('a');
                                a.href = dlUrl;
                                a.download = `FreshMart-Receipt-${receiptNo}.pdf`;
                                document.body.appendChild(a);
                                a.click();
                                a.remove();
                                setQrActionNotice('Downloading official detailed PDF receipt...');
                                setTimeout(() => setQrActionNotice(''), 2500);
                                return;
                            }
                            const escPdf = (s) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
                            const fmtMoney = (n) => `KES ${Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                            const trunc = (s, max) => { const t = String(s ?? '').trim(); return t.length > max ? t.slice(0, max - 1) + '.' : t; };
                            const rg = (c) => `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} rg`;
                            const RG = (c) => `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} RG`;
                            const C = {
                                emeraldDark: [0.024, 0.306, 0.231],
                                emeraldMain: [0.016, 0.471, 0.341],
                                emeraldSoft: [0.925, 0.992, 0.961],
                                emeraldBorder: [0.655, 0.953, 0.816],
                                ink: [0.059, 0.090, 0.165],
                                slate: [0.278, 0.333, 0.412],
                                muted: [0.392, 0.455, 0.545],
                                line: [0.827, 0.863, 0.902],
                                card: [0.973, 0.980, 0.988],
                                stripe: [0.965, 0.976, 0.988],
                                white: [1, 1, 1],
                                red: [0.600, 0.106, 0.106],
                                amber: [0.573, 0.251, 0.055],
                            };
                            const W = 595.28, H = 841.89, M = 32, CW = W - M * 2;
                            const pagesOps = [];
                            let ops = [];
                            const pushPage = () => { if (ops.length) { pagesOps.push(ops); ops = []; } };
                            const rect = (x, y, w, h, f, s, lw = 0.6) => {
                                ops.push('q');
                                if (f && s) ops.push(`${rg(f)} ${RG(s)} ${lw} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`);
                                else if (f) ops.push(`${rg(f)} ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
                                else if (s) ops.push(`${RG(s)} ${lw} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
                                ops.push('Q');
                            };
                            const ln = (x1, y1, x2, y2, s, lw = 0.6, dash = '') => {
                                ops.push(`q ${RG(s)} ${lw} w ${dash ? `[${dash}] 0 d ` : ''}${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`);
                            };
                            const txt = (str, x, y, sz = 9, f = 'F1', c = C.ink) => {
                                ops.push(`q ${rg(c)} BT /${f} ${sz.toFixed(1)} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escPdf(str)}) Tj ET Q`);
                            };
                            const approxW = (str, sz, f = 'F1') => String(str || '').length * sz * (f === 'F3' ? 0.60 : f === 'F2' ? 0.56 : 0.52);
                            const txtR = (str, rx, y, sz = 9, f = 'F1', c = C.ink) => txt(str, rx - approxW(str, sz, f), y, sz, f, c);
                            const txtC = (str, cx, y, sz = 9, f = 'F1', c = C.ink) => txt(str, cx - approxW(str, sz, f) / 2, y, sz, f, c);
                            const drawCircle = (cx, cy, r) => {
                                const k = 0.5522847498;
                                return `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m ${(cx + r).toFixed(2)} ${(cy + k * r).toFixed(2)} ${(cx + k * r).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c ${(cx - k * r).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k * r).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c ${(cx - r).toFixed(2)} ${(cy - k * r).toFixed(2)} ${(cx - k * r).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c ${(cx + k * r).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k * r).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c h`;
                            };
                            const drawDiamond = (cx, cy, r) => `${cx.toFixed(2)} ${(cy + r).toFixed(2)} m ${(cx + r).toFixed(2)} ${cy.toFixed(2)} l ${cx.toFixed(2)} ${(cy - r).toFixed(2)} l ${(cx - r).toFixed(2)} ${cy.toFixed(2)} l h`;
                            const drawArcText = (text, cx, cy, radius, startDeg, endDeg, fontSize, fontName, color, bottom = false) => {
                                const s = String(text || '').toUpperCase();
                                if (!s.length) return;
                                const step = s.length === 1 ? 0 : (endDeg - startDeg) / (s.length - 1);
                                for (let i = 0; i < s.length; i++) {
                                    const deg = startDeg + i * step;
                                    const rad = deg * Math.PI / 180;
                                    const px = cx + radius * Math.cos(rad);
                                    const py = cy + radius * Math.sin(rad);
                                    const rot = (bottom ? deg + 90 : deg - 90) * Math.PI / 180;
                                    const ca = Math.cos(rot).toFixed(4), sa = Math.sin(rot).toFixed(4), nsa = (-Math.sin(rot)).toFixed(4);
                                    const ch = escPdf(s[i]);
                                    ops.push(`q ${rg(color)} BT /${fontName} ${fontSize.toFixed(1)} Tf ${ca} ${sa} ${nsa} ${ca} ${px.toFixed(2)} ${py.toFixed(2)} Tm (${ch}) Tj ET Q`);
                                }
                            };
                            const drawExecutiveSeal = (cx, cy, inkColor, statusLabel, branchNameStr, phoneStr, stampDateStr, refCodeStr) => {
                                const rad = -4.5 * Math.PI / 180;
                                const ca = Math.cos(rad).toFixed(4), sa = Math.sin(rad).toFixed(4), nsa = (-Math.sin(rad)).toFixed(4);
                                const R = 52;
                                ops.push(`q 1 0 0 1 ${cx.toFixed(2)} ${cy.toFixed(2)} cm ${ca} ${sa} ${nsa} ${ca} 0 0 cm`);
                                // White subtle knock-out backing
                                ops.push(`${rg(C.white)} ${drawCircle(0, 0, R + 2)} f`);
                                // Outer hairline + bold structural ring + inner guide ring
                                ops.push(`${RG(inkColor)} 0.55 w ${drawCircle(0, 0, R)} S 2.15 w ${drawCircle(0, 0, R - 2.6)} S 0.65 w ${drawCircle(0, 0, R - 5.2)} S`);
                                // 60 radial precision security tick notches
                                ops.push(`${RG(inkColor)} 0.5 w`);
                                for (let i = 0; i < 60; i++) {
                                    const a = (i / 60) * Math.PI * 2;
                                    const rIn = (i % 5 === 0) ? R - 18.4 : R - 17.2;
                                    const rOut = R - 15.8;
                                    ops.push(`${(rIn * Math.cos(a)).toFixed(2)} ${(rIn * Math.sin(a)).toFixed(2)} m ${(rOut * Math.cos(a)).toFixed(2)} ${(rOut * Math.sin(a)).toFixed(2)} l S`);
                                }
                                // Inner medallion double ring
                                ops.push(`${RG(inkColor)} 0.7 w ${drawCircle(0, 0, R - 19.2)} S 0.45 w ${drawCircle(0, 0, R - 21.0)} S`);
                                // Balanced arc text
                                drawArcText('FRESHMART HOLDINGS LTD.', 0, 0, R - 10.6, 152, 28, 5.2, 'F2', inkColor, false);
                                const shortBr = trunc(branchNameStr || 'CBD BRANCH', 16).toUpperCase();
                                drawArcText(`${shortBr} - NAIROBI`, 0, 0, R - 11.4, -148, -32, 4.9, 'F2', inkColor, true);
                                // Diamond dividers at 9 & 3 o'clock
                                ops.push(`${rg(inkColor)} ${drawDiamond(-(R - 10.8), 0, 2.5)} f ${drawDiamond(R - 10.8, 0, 2.5)} f`);
                                // Upper inner metadata
                                const up1 = 'OFFICIAL SEAL';
                                ops.push(`${rg(inkColor)} BT /F2 5.0 Tf 1 0 0 1 ${(-approxW(up1, 5.0, 'F2') / 2).toFixed(2)} 19.0 Tm (${escPdf(up1)}) Tj ET`);
                                const up2 = `BR: ${trunc(resolvedBranch.code || 'CBD-01', 10).toUpperCase()}`;
                                ops.push(`${rg(inkColor)} BT /F3 4.6 Tf 1 0 0 1 ${(-approxW(up2, 4.6, 'F3') / 2).toFixed(2)} 12.6 Tm (${escPdf(up2)}) Tj ET`);
                                // Central Trodat/Colop status ribbon
                                ops.push(`${rg(C.white)} ${RG(inkColor)} 1.05 w -39.5 -8.5 79 17 re B`);
                                ops.push(`${RG(inkColor)} 0.4 w -37.8 -6.8 75.6 13.6 re S`);
                                ops.push(`${rg(inkColor)} ${drawDiamond(-34.2, 0, 1.4)} f ${drawDiamond(34.2, 0, 1.4)} f`);
                                const stLbl = escPdf(trunc(statusLabel || 'PAID & VERIFIED', 16).toUpperCase());
                                ops.push(`${rg(inkColor)} BT /F2 6.8 Tf 1 0 0 1 ${(-approxW(stLbl, 6.8, 'F2') / 2).toFixed(2)} 1.2 Tm (${stLbl}) Tj ET`);
                                const telLbl = escPdf(`TEL: ${trunc(phoneStr, 14)}`);
                                ops.push(`${rg(inkColor)} BT /F3 4.7 Tf 1 0 0 1 ${(-approxW(telLbl, 4.7, 'F3') / 2).toFixed(2)} -5.0 Tm (${telLbl}) Tj ET`);
                                // Framed timestamp box + AUTH code
                                ops.push(`${RG(inkColor)} 0.55 w -24 -18.5 48 7.5 re S`);
                                const dtLbl = escPdf(String(stampDateStr || '').slice(0, 16).replace('T', ' '));
                                ops.push(`${rg(inkColor)} BT /F3 4.4 Tf 1 0 0 1 ${(-approxW(dtLbl, 4.4, 'F3') / 2).toFixed(2)} -16.2 Tm (${dtLbl}) Tj ET`);
                                const authLbl = escPdf(`AUTH: ${trunc(refCodeStr, 10).toUpperCase()}`);
                                ops.push(`${rg(inkColor)} BT /F3 4.2 Tf 1 0 0 1 ${(-approxW(authLbl, 4.2, 'F3') / 2).toFixed(2)} -24.5 Tm (${authLbl}) Tj ET`);
                                ops.push('Q');
                            };

                            const branchTitle = vb.branchName || scannedQrInfo.branch || resolvedBranch.name || 'Main Store (CBD)';
                            const branchAddr = vb.businessAddress || scannedQrInfo.location || resolvedBranch.address || 'Kimathi Street, Nairobi CBD';
                            const kraPinVal = vb.kraPin || scannedQrInfo.kraPin || 'P051234567Z';
                            const cuinVal = vtax.etimsCuin || scannedQrInfo.cuin || 'KRA-PENDING';
                            const scuVal = vtax.scuId || scannedQrInfo.scuId || 'KRACU0200012345';
                            const serialVal = vtax.receiptSerialNumber || scannedQrInfo.serial || `FM-${receiptNo}`;
                            const payMethod = vp.paymentMethod || 'Paid';
                            const statusText = String(scannedQrInfo.status || (hasWarning ? 'VERIFY WARN' : 'VERIFIED AUTHENTIC'));
                            const upperPay = `${payMethod} ${statusText}`.toUpperCase();
                            const sealColor = /REFUND|VOID|CANCEL|FAIL/.test(upperPay) ? C.red : (/CREDIT|DEBT|PENDING/.test(upperPay) ? C.amber : C.emeraldDark);
                            const sealStatus = /REFUND|VOID/.test(upperPay) ? 'REFUNDED' : (/CREDIT|DEBT/.test(upperPay) ? 'CREDIT DUE' : 'PAID & VERIFIED');
                            const dateDisplay = scannedQrInfo.dateStr || (scannedQrInfo.rawDate ? new Date(scannedQrInfo.rawDate).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : new Date().toLocaleString('en-KE'));
                            const cashierVal = vd.cashierName || scannedQrInfo.servedBy || 'Staff';
                            const customerVal = vd.customerName || scannedQrInfo.customer || 'Walk-in Customer';
                            const itemsList = vItems.length > 0 ? vItems : (scannedQrInfo.item ? [{ name: scannedQrInfo.item.name, sku: scannedQrInfo.item.sku, quantity: 1, taxClass: 'A', unitPrice: scannedQrInfo.item.price || 0, discount: 0, totalAmount: scannedQrInfo.item.price || 0 }] : []);
                            const subtotalV = vt.subtotal != null ? Number(vt.subtotal) : itemsList.reduce((s, it) => s + Number(it.totalAmount || 0), 0);
                            const discV = Number(vt.discounts || 0);
                            const grandV = vt.totalAmount != null ? Number(vt.totalAmount) : Math.max(0, subtotalV - discV);
                            const vatV = vt.vatAmount != null ? Number(vt.vatAmount) : (grandV - grandV / 1.16);
                            const taxableV = vt.taxableAmount != null ? Number(vt.taxableAmount) : (grandV - vatV);
                            const paidV = vp.amountPaid != null ? Number(vp.amountPaid) : grandV;
                            const changeV = Number(vp.changeAmount || 0);

                            // Tax class aggregation (A=16%, Z=0%, E=Exempt)
                            const taxBuckets = { A: { net: 0, vat: 0, gross: 0 }, Z: { net: 0, vat: 0, gross: 0 }, E: { net: 0, vat: 0, gross: 0 } };
                            if (itemsList.length > 0) {
                                itemsList.forEach(it => {
                                    const code = ['Z', 'E'].includes(String(it.taxClass || 'A').toUpperCase()) ? String(it.taxClass).toUpperCase() : 'A';
                                    const g = Number(it.totalAmount || 0);
                                    const v = code === 'A' ? (g - g / 1.16) : 0;
                                    taxBuckets[code].gross += g;
                                    taxBuckets[code].vat += v;
                                    taxBuckets[code].net += g - v;
                                });
                            } else {
                                taxBuckets.A = { net: taxableV, vat: vatV, gross: grandV };
                            }

                            const drawFooter = (pageNum, totalPages) => {
                                ln(M, 34, W - M, 34, C.emeraldBorder, 0.7);
                                txt(`FreshMart Supermarket Ltd  |  Tel: ${phoneVal}  |  KRA PIN: ${kraPinVal}`, M, 23, 6.8, 'F1', C.muted);
                                txtR(`Page ${pageNum} of ${totalPages}`, W - M, 23, 6.8, 'F2', C.emeraldDark);
                                txtC(creditVal, W / 2, 13, 6.8, 'F3', C.ink);
                            };

                            // PAGE 1 HEADER BANNER (emerald green palette retained!)
                            let y = H - 30;
                            rect(M, y - 68, CW, 68, C.emeraldDark, null);
                            rect(M, y - 68, CW, 3.5, C.emeraldMain, null);
                            txt('FRESHMART', M + 16, y - 27, 21, 'F2', C.white);
                            txt('SUPERMARKET & FRESH GROCERY LTD  -  OFFICIAL TAX INVOICE', M + 16, y - 41, 7.2, 'F2', C.emeraldBorder);
                            txt(`${branchTitle}  |  ${branchAddr}`, M + 16, y - 53, 7.0, 'F1', C.white);
                            txt(`Tel: ${phoneVal}   |   KRA PIN: ${kraPinVal}   |   M-Pesa Till: ${scannedQrInfo.tillNo || '1878889'}`, M + 16, y - 62.5, 6.8, 'F3', C.emeraldBorder);
                            // Right badge box
                            rect(W - M - 148, y - 57, 134, 46, C.white, C.emeraldBorder, 0.8);
                            txtC('SCANNED E-RECEIPT', W - M - 81, y - 24, 6.4, 'F2', C.emeraldMain);
                            txtC(trunc(receiptNo, 18), W - M - 81, y - 38, 10.5, 'F3', C.emeraldDark);
                            txtC(sealStatus, W - M - 81, y - 50, 6.4, 'F2', sealColor);
                            y -= 82;

                            // 1. METADATA CARDS (Receipt Details | Customer & Payment)
                            const cardW = (CW - 12) / 2, cardH = 66;
                            rect(M, y - cardH, cardW, cardH, C.card, C.line, 0.7);
                            rect(M, y - 14, cardW, 14, C.emeraldSoft, C.emeraldBorder, 0.5);
                            txt('1. TRANSACTION & FISCAL DETAILS', M + 8, y - 10, 6.8, 'F2', C.emeraldDark);
                            txt(`Date / Time:`, M + 8, y - 25, 7.2, 'F2', C.slate); txt(trunc(dateDisplay, 26), M + 66, y - 25, 7.2, 'F3', C.ink);
                            txt(`Cashier:`, M + 8, y - 36, 7.2, 'F2', C.slate); txt(trunc(cashierVal, 26), M + 66, y - 36, 7.2, 'F1', C.ink);
                            txt(`eTIMS CUIN:`, M + 8, y - 47, 7.2, 'F2', C.slate); txt(trunc(cuinVal, 24), M + 66, y - 47, 7.0, 'F3', C.emeraldDark);
                            txt(`SCU / Serial:`, M + 8, y - 58, 7.2, 'F2', C.slate); txt(trunc(`${scuVal} / ${serialVal}`, 26), M + 66, y - 58, 6.6, 'F3', C.muted);

                            const c2x = M + cardW + 12;
                            rect(c2x, y - cardH, cardW, cardH, C.card, C.line, 0.7);
                            rect(c2x, y - 14, cardW, 14, C.emeraldSoft, C.emeraldBorder, 0.5);
                            txt('2. CUSTOMER & PAYMENT DETAILS', c2x + 8, y - 10, 6.8, 'F2', C.emeraldDark);
                            txt(`Customer:`, c2x + 8, y - 25, 7.2, 'F2', C.slate); txt(trunc(customerVal, 26), c2x + 66, y - 25, 7.2, 'F2', C.ink);
                            txt(`Method:`, c2x + 8, y - 36, 7.2, 'F2', C.slate); txt(trunc(payMethod, 26), c2x + 66, y - 36, 7.2, 'F2', C.emeraldMain);
                            txt(`Reference:`, c2x + 8, y - 47, 7.2, 'F2', C.slate); txt(trunc(vp.mpesaReference || vver.uniqueReceiptId || receiptNo, 25), c2x + 66, y - 47, 7.0, 'F3', C.ink);
                            txt(`Auth Status:`, c2x + 8, y - 58, 7.2, 'F2', C.slate); txt(trunc(statusText, 24), c2x + 66, y - 58, 7.0, 'F2', sealColor);
                            y -= cardH + 14;

                            // 3. ITEMIZED PURCHASE TABLE (multi-page aware)
                            const drawTableHeader = () => {
                                txt(`3. ITEMIZED PURCHASE BREAKDOWN (${itemsList.length} ${itemsList.length === 1 ? 'ITEM' : 'ITEMS'})`, M, y - 1, 7.6, 'F2', C.emeraldDark);
                                y -= 6;
                                rect(M, y - 18, CW, 18, C.emeraldDark, null);
                                txt('#', M + 6, y - 12, 6.8, 'F2', C.white);
                                txt('ITEM DESCRIPTION', M + 24, y - 12, 6.8, 'F2', C.white);
                                txt('SKU / TAX', M + 244, y - 12, 6.8, 'F2', C.white);
                                txtR('QTY', M + 322, y - 12, 6.8, 'F2', C.white);
                                txtR('UNIT PRICE', M + 392, y - 12, 6.8, 'F2', C.white);
                                txtR('DISC', M + 448, y - 12, 6.8, 'F2', C.white);
                                txtR('LINE TOTAL', W - M - 8, y - 12, 6.8, 'F2', C.white);
                                y -= 18;
                            };
                            drawTableHeader();
                            if (itemsList.length === 0) {
                                rect(M, y - 22, CW, 22, C.card, C.line, 0.5);
                                txt('Verified digital transaction summary (scan live receipt link for full line items).', M + 12, y - 14, 7.4, 'F1', C.muted);
                                y -= 26;
                            } else {
                                itemsList.forEach((it, idx) => {
                                    if (y < 92) {
                                        pushPage();
                                        y = H - 36;
                                        rect(M, y - 26, CW, 26, C.emeraldDark, null);
                                        txt(`FRESHMART OFFICIAL INVOICE - ${receiptNo} (CONT.)`, M + 12, y - 16, 8.6, 'F2', C.white);
                                        y -= 36;
                                        drawTableHeader();
                                    }
                                    const rowH = 17.5;
                                    rect(M, y - rowH, CW, rowH, idx % 2 === 1 ? C.stripe : C.white, C.line, 0.35);
                                    txt(String(idx + 1), M + 6, y - 11.5, 7.0, 'F3', C.muted);
                                    txt(trunc(it.name || 'Item', 38), M + 24, y - 11.5, 7.4, 'F2', C.ink);
                                    txt(`${trunc(it.sku || '-', 11)} / ${String(it.taxClass || 'A').toUpperCase()}`, M + 244, y - 11.5, 6.4, 'F3', C.slate);
                                    txtR(String(it.quantity || 1), M + 322, y - 11.5, 7.2, 'F3', C.ink);
                                    txtR(Number(it.unitPrice || 0).toFixed(2), M + 392, y - 11.5, 7.2, 'F3', C.slate);
                                    txtR(Number(it.discount || 0) > 0 ? `-${Number(it.discount).toFixed(2)}` : '-', M + 448, y - 11.5, 6.8, 'F3', Number(it.discount || 0) > 0 ? C.red : C.muted);
                                    txtR(fmtMoney(it.totalAmount), W - M - 8, y - 11.5, 7.2, 'F3', C.emeraldDark);
                                    y -= rowH;
                                });
                                y -= 12;
                            }

                            // Ensure space for Tax Summary + Totals + Verification & Executive Seal
                            if (y < 292) {
                                pushPage();
                                y = H - 36;
                                rect(M, y - 26, CW, 26, C.emeraldDark, null);
                                txt(`FRESHMART OFFICIAL INVOICE - ${receiptNo} (SUMMARY & VERIFICATION)`, M + 12, y - 16, 8.6, 'F2', C.white);
                                y -= 40;
                            }

                            // 4. TOTALS SUMMARY (Right) + PAYMENT / LOYALTY CARD (Left)
                            const sumW = 228, sumX = W - M - sumW, leftW = CW - sumW - 14;
                            rect(M, y - 88, leftW, 88, C.card, C.line, 0.7);
                            rect(M, y - 14, leftW, 14, C.emeraldSoft, C.emeraldBorder, 0.5);
                            txt('4. KRA eTIMS TAX CLASS SUMMARY', M + 8, y - 10, 6.7, 'F2', C.emeraldDark);
                            txt('CLASS', M + 8, y - 25, 6.2, 'F2', C.muted);
                            txtR('TAXABLE NET', M + 148, y - 25, 6.2, 'F2', C.muted);
                            txtR('VAT AMT', M + 216, y - 25, 6.2, 'F2', C.muted);
                            txtR('GROSS', M + leftW - 8, y - 25, 6.2, 'F2', C.muted);
                            ln(M + 8, y - 28, M + leftW - 8, y - 28, C.line, 0.5);
                            [['Code A (16% VAT)', taxBuckets.A], ['Code Z (0% Zero)', taxBuckets.Z], ['Code E (Exempt)', taxBuckets.E]].forEach(([lbl, b], i) => {
                                const ry = y - 39 - i * 13;
                                txt(lbl, M + 8, ry, 6.8, 'F2', C.ink);
                                txtR(b.net.toFixed(2), M + 148, ry, 6.8, 'F3', C.slate);
                                txtR(b.vat.toFixed(2), M + 216, ry, 6.8, 'F3', C.slate);
                                txtR(b.gross.toFixed(2), M + leftW - 8, ry, 6.8, 'F3', C.emeraldDark);
                            });
                            if (Number(vp.loyaltyPointsEarned || 0) > 0 || Number(vp.loyaltyRedeemed || 0) > 0) {
                                ln(M + 8, y - 73, M + leftW - 8, y - 73, C.emeraldBorder, 0.5);
                                txt(`Loyalty: +${Number(vp.loyaltyPointsEarned || 0)} pts earned  |  -${Number(vp.loyaltyRedeemed || 0)} pts redeemed`, M + 8, y - 82, 6.4, 'F2', C.emeraldMain);
                            }

                            rect(sumX, y - 88, sumW, 88, C.white, C.emeraldBorder, 0.8);
                            txt('Gross Subtotal', sumX + 10, y - 16, 7.6, 'F1', C.slate); txtR(fmtMoney(subtotalV), sumX + sumW - 10, y - 16, 7.6, 'F3', C.ink);
                            txt('Discounts Applied', sumX + 10, y - 29, 7.6, 'F1', C.slate); txtR(discV > 0 ? `-${fmtMoney(discV)}` : 'KES 0.00', sumX + sumW - 10, y - 29, 7.6, 'F3', discV > 0 ? C.red : C.muted);
                            txt('Taxable Net (Excl. VAT)', sumX + 10, y - 42, 7.6, 'F1', C.slate); txtR(fmtMoney(taxableV), sumX + sumW - 10, y - 42, 7.6, 'F3', C.ink);
                            txt(`VAT Amount (${vt.vatRate || '16%'})`, sumX + 10, y - 55, 7.6, 'F1', C.slate); txtR(fmtMoney(vatV), sumX + sumW - 10, y - 55, 7.6, 'F3', C.ink);
                            rect(sumX, y - 88, sumW, 24, C.emeraldDark, null);
                            txt('GRAND TOTAL', sumX + 10, y - 79, 8.8, 'F2', C.white);
                            txtR(fmtMoney(grandV), sumX + sumW - 10, y - 79, 10.4, 'F3', C.emeraldBorder);
                            y -= 102;

                            // Tender line
                            rect(M, y - 20, CW, 20, C.emeraldSoft, C.emeraldBorder, 0.6);
                            txt(`Tendered: ${fmtMoney(paidV)} (${payMethod})`, M + 10, y - 12.5, 7.4, 'F2', C.emeraldDark);
                            txtR(`Change Returned: ${fmtMoney(changeV)}`, W - M - 10, y - 12.5, 7.4, 'F3', C.ink);
                            y -= 32;

                            // 5. VERIFICATION & EXECUTIVE ROUND SEAL BLOCK
                            const verH = 140;
                            rect(M, y - verH, CW, verH, C.card, C.emeraldBorder, 0.9);
                            rect(M, y - 15, CW, 15, C.emeraldDark, null);
                            txt('5. OFFICIAL VERIFICATION, AUTHENTICITY & CORPORATE SEAL', M + 10, y - 10.5, 6.8, 'F2', C.white);
                            txt(`Receipt No: ${receiptNo}`, M + 12, y - 30, 7.5, 'F3', C.ink);
                            txt(`Verification ID: ${vver.uniqueReceiptId || `FM-OFFLINE-${receiptNo}`}`, M + 12, y - 42, 7.0, 'F3', C.emeraldMain);
                            txt(`KRA eTIMS CUIN: ${cuinVal}   |   SCU: ${scuVal}`, M + 12, y - 54, 7.0, 'F3', C.slate);
                            txt(`Store / Branch: ${branchTitle} (${resolvedBranch.code || 'CBD-01'})`, M + 12, y - 66, 7.0, 'F1', C.slate);
                            txt(`Issued Timestamp: ${dateDisplay}`, M + 12, y - 78, 7.0, 'F1', C.slate);
                            txt(`Support & Enquiries: ${phoneVal}  |  M-Pesa Till: ${scannedQrInfo.tillNo || '1878889'}`, M + 12, y - 90, 7.0, 'F2', C.emeraldDark);
                            ln(M + 12, y - 114, M + 210, y - 114, C.slate, 0.6);
                            txt('Authorized Cashier / Store Manager Signature', M + 12, y - 124, 6.2, 'F1', C.muted);
                            txt('Goods sold are returnable within 7 days with this original tax invoice.', M + 12, y - 133, 6.0, 'F1', C.muted);

                            // Executive 60-tick Corporate Round Rubber Seal
                            drawExecutiveSeal(W - M - 76, y - 78, sealColor, sealStatus, branchTitle, phoneVal, scannedQrInfo.rawDate || scannedQrInfo.scannedIso || new Date().toISOString(), receiptNo);
                            y -= verH + 14;

                            txtC('***END OF LEGAL RECEIPT***', W / 2, Math.max(54, y), 7.8, 'F3', C.emeraldDark);
                            pushPage();

                            const totalPages = pagesOps.length;
                            pagesOps.forEach((pOps, idx) => {
                                ops = pOps;
                                drawFooter(idx + 1, totalPages);
                                pagesOps[idx] = ops;
                            });

                            // Assemble multi-page PDF with exact byte offsets
                            const objs = [];
                            const addObj = (body) => { objs.push(body); return objs.length; };
                            const catalogId = addObj('');
                            const pagesId = addObj('');
                            const f1 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
                            const f2 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
                            const f3 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>');
                            const pageIds = [];
                            pagesOps.forEach((pOps) => {
                                const stream = pOps.join('\n');
                                const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
                                pageIds.push(addObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595.28 841.89] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R >> >> >>`));
                            });
                            objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
                            objs[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

                            let pdf = '%PDF-1.4\n';
                            const offsets = [0];
                            objs.forEach((body, idx) => {
                                offsets.push(pdf.length);
                                pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
                            });
                            const xrefStart = pdf.length;
                            pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
                            for (let i = 1; i < offsets.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
                            pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

                            const blob = new Blob([pdf], { type: 'application/pdf' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `FreshMart-Receipt-${receiptNo}.pdf`;
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            setTimeout(() => URL.revokeObjectURL(url), 1500);
                            setQrActionNotice('Detailed emerald PDF invoice downloaded!');
                            setTimeout(() => setQrActionNotice(''), 2500);
                        };

                        const fmtKes = (n) => `KES ${Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                        const discountNum = Number(vt.discounts || 0);
                        const vatNum = Number(vt.vatAmount || 0);
                        const subtotalNum = Number(vt.subtotal || 0);
                        const taxableNum = Number(vt.taxableAmount || 0);
                        const paidNum = vp.amountPaid != null ? Number(vp.amountPaid) : (vt.totalAmount != null ? Number(vt.totalAmount) : null);
                        const changeNum = vp.changeAmount != null ? Number(vp.changeAmount) : 0;

                        return (
                            <div className={`rounded-2xl border overflow-hidden shadow-md dash-modal-in ${
                                hasWarning ? 'border-rose-300 bg-white' : isReceipt ? 'border-emerald-300 bg-white' : 'border-indigo-300 bg-white'
                            }`}>
                                {/* Vibrant Result Banner */}
                                <div className={`px-3 py-3 sm:px-4 sm:py-3.5 text-white flex items-start justify-between gap-2 sm:gap-3 ${
                                    hasWarning
                                        ? 'bg-rose-700'
                                        : isReceipt
                                            ? 'bg-emerald-900'
                                            : 'bg-slate-900'
                                }`}>
                                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                        <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                                            <div className={`icon-${hasWarning ? 'triangle-alert' : isReceipt ? 'badge-check' : 'store'} text-lg sm:text-xl text-emerald-300`}></div>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-widest text-emerald-200 leading-tight">
                                                {scannedQrInfo.kind === 'digital-receipt-url'
                                                    ? (scannedQrInfo.verifying ? 'Verifying Digital Receipt...' : (hasWarning ? 'Verification Warning' : 'Verified Digital Receipt'))
                                                    : scannedQrInfo.kind === 'legal-receipt'
                                                        ? 'Verified KRA eTIMS Legal Receipt'
                                                        : (scannedQrInfo.kind === 'etims-receipt' ? 'Verified KRA eTIMS Fiscal QR' : 'Official Supermarket Store QR')}
                                            </div>
                                            <h4 className="font-extrabold text-sm sm:text-base leading-tight break-words">{vb.businessName || scannedQrInfo.storeName || 'FreshMart Supermarket'}</h4>
                                            {(vb.branchName || scannedQrInfo.branch) && (
                                                <p className="text-[11px] sm:text-xs text-slate-200 leading-snug break-words">{vb.branchName || scannedQrInfo.branch}</p>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => { setScannedQrInfo(null); setQrActionNotice(''); }}
                                        className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
                                        aria-label="Dismiss scanned result"
                                    >
                                        <div className="icon-x text-sm"></div>
                                    </button>
                                </div>

                                <div className="p-3 sm:p-4 space-y-3 sm:space-y-3.5">
                                    {scannedQrInfo.verifyError && (
                                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold break-words">
                                            {scannedQrInfo.verifyError}
                                        </div>
                                    )}

                                    {/* Quick KPI Cards */}
                                    {isReceipt && (
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                                            <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200 min-w-0">
                                                <div className="text-[9.5px] sm:text-[10px] uppercase font-bold text-slate-400">Receipt #</div>
                                                <div className="font-checkout-mono font-extrabold text-slate-900 break-all mt-0.5 text-[11px] sm:text-xs">{receiptNo}</div>
                                            </div>
                                            <div className="p-2 sm:p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 min-w-0">
                                                <div className="text-[9.5px] sm:text-[10px] uppercase font-bold text-emerald-700">Grand Total</div>
                                                <div className="font-checkout-mono font-extrabold text-emerald-800 break-words mt-0.5 text-[11px] sm:text-xs">{totalVal}</div>
                                            </div>
                                            <div className="p-2 sm:p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 min-w-0">
                                                <div className="text-[9.5px] sm:text-[10px] uppercase font-bold text-indigo-700">Payment</div>
                                                <div className="font-bold text-indigo-900 break-words mt-0.5 text-[11px] sm:text-xs">{vp.paymentMethod || 'Verified'}</div>
                                            </div>
                                            <div className="p-2 sm:p-2.5 rounded-xl bg-amber-50 border border-amber-200 min-w-0">
                                                <div className="text-[9.5px] sm:text-[10px] uppercase font-bold text-amber-700">eTIMS CUIN</div>
                                                <div className="font-checkout-mono font-bold text-amber-900 break-all mt-0.5 text-[10.5px] sm:text-xs">{vtax.etimsCuin || scannedQrInfo.cuin || 'VERIFIED'}</div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Detailed Metadata Grid */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 text-[11px] sm:text-xs bg-slate-50/70 border border-slate-200 rounded-xl p-2.5 sm:p-3 font-checkout-mono">
                                        {scannedQrInfo.dateStr && <div className="break-words"><span className="text-slate-400">Date:</span> <strong className="text-slate-800">{scannedQrInfo.dateStr}</strong></div>}
                                        {(vd.cashierName || scannedQrInfo.servedBy) && <div className="break-words"><span className="text-slate-400">Cashier:</span> <strong className="text-emerald-700">{vd.cashierName || scannedQrInfo.servedBy}</strong></div>}
                                        {(vd.customerName || scannedQrInfo.customer) && <div className="break-words"><span className="text-slate-400">Customer:</span> <strong className="text-slate-800">{vd.customerName || scannedQrInfo.customer}</strong></div>}
                                        {(phoneVal) && <div className="break-words"><span className="text-slate-400">Tel:</span> <strong className="text-slate-800">{phoneVal}</strong></div>}
                                        {scannedQrInfo.email && <div className="break-all"><span className="text-slate-400">Email:</span> <strong className="text-slate-800">{scannedQrInfo.email}</strong></div>}
                                        {scannedQrInfo.tillNo && <div><span className="text-slate-400">M-Pesa Till:</span> <strong className="text-emerald-700">{scannedQrInfo.tillNo}</strong></div>}
                                        {vp.mpesaReference && <div className="break-all"><span className="text-slate-400">M-Pesa Ref:</span> <strong className="text-emerald-700">{vp.mpesaReference}</strong></div>}
                                        {(vb.kraPin || scannedQrInfo.kraPin) && <div className="break-all"><span className="text-slate-400">KRA PIN:</span> <strong className="text-slate-800">{vb.kraPin || scannedQrInfo.kraPin}</strong></div>}
                                        {(vtax.scuId || scannedQrInfo.scuId) && <div className="break-all"><span className="text-slate-400">SCU ID:</span> <strong className="text-slate-800">{vtax.scuId || scannedQrInfo.scuId}</strong></div>}
                                        {(vtax.receiptSerialNumber || scannedQrInfo.serial) && <div className="sm:col-span-2 break-all"><span className="text-slate-400">Serial #:</span> <strong className="text-slate-800">{vtax.receiptSerialNumber || scannedQrInfo.serial}</strong></div>}
                                        {vver.uniqueReceiptId && <div className="sm:col-span-2 break-all"><span className="text-slate-400">Verification ID:</span> <strong className="text-indigo-700">{vver.uniqueReceiptId}</strong></div>}
                                    </div>

                                    {/* Detailed Purchased Items Breakdown */}
                                    {vItems.length > 0 && (
                                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                                            <div className="px-3 py-2 bg-slate-100 flex items-center justify-between text-[10.5px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                                                <span>Purchased Items ({vItems.length})</span>
                                                <span className="font-checkout-mono text-slate-500">Line Total</span>
                                            </div>
                                            <div className="max-h-[40vh] sm:max-h-64 overflow-y-auto divide-y divide-slate-100 text-[11.5px] sm:text-xs">
                                                {vItems.map((it, idx) => (
                                                    <div key={idx} className="px-3 py-2 flex items-start justify-between gap-2.5">
                                                        <div className="min-w-0 flex-1">
                                                            <div className="font-bold text-slate-900 break-words leading-snug">{it.name}</div>
                                                            <div className="text-[10px] sm:text-[10.5px] font-checkout-mono text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                                                <span>{it.quantity} × {fmtKes(it.unitPrice)}</span>
                                                                {it.taxClass && <span className="px-1 rounded bg-slate-100 text-slate-600 font-bold">Tax {it.taxClass}</span>}
                                                                {Number(it.discount || 0) > 0 && <span className="text-rose-600">-{fmtKes(it.discount)}</span>}
                                                            </div>
                                                        </div>
                                                        <div className="font-checkout-mono font-bold text-slate-900 shrink-0 tabular-nums">{fmtKes(it.totalAmount)}</div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Complete Financial & Tax Totals Breakdown */}
                                    {vr && (
                                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 overflow-hidden text-[11.5px] sm:text-xs">
                                            <div className="px-3 py-2 space-y-1 font-checkout-mono">
                                                <div className="flex justify-between gap-2 text-slate-600">
                                                    <span>Gross Subtotal</span>
                                                    <span className="font-semibold tabular-nums">{fmtKes(subtotalNum)}</span>
                                                </div>
                                                {discountNum > 0 && (
                                                    <div className="flex justify-between gap-2 text-rose-600">
                                                        <span>Discounts Applied</span>
                                                        <span className="font-semibold tabular-nums">-{fmtKes(discountNum)}</span>
                                                    </div>
                                                )}
                                                <div className="flex justify-between gap-2 text-slate-600">
                                                    <span>Net Taxable (Excl. VAT)</span>
                                                    <span className="font-semibold tabular-nums">{fmtKes(taxableNum)}</span>
                                                </div>
                                                <div className="flex justify-between gap-2 text-slate-600">
                                                    <span>VAT Amount ({vt.vatRate || '16%'})</span>
                                                    <span className="font-semibold tabular-nums">{fmtKes(vatNum)}</span>
                                                </div>
                                                {paidNum != null && (
                                                    <div className="flex justify-between gap-2 text-slate-700 pt-1 border-t border-emerald-200/70">
                                                        <span>Amount Paid ({vp.paymentMethod || 'Paid'})</span>
                                                        <span className="font-bold tabular-nums">{fmtKes(paidNum)}</span>
                                                    </div>
                                                )}
                                                {changeNum > 0 && (
                                                    <div className="flex justify-between gap-2 text-slate-600">
                                                        <span>Change Returned</span>
                                                        <span className="font-semibold tabular-nums">{fmtKes(changeNum)}</span>
                                                    </div>
                                                )}
                                                {(Number(vp.loyaltyPointsEarned || 0) > 0 || Number(vp.loyaltyRedeemed || 0) > 0) && (
                                                    <div className="flex justify-between gap-2 text-amber-800">
                                                        <span>Loyalty Points</span>
                                                        <span className="font-bold tabular-nums">
                                                            {Number(vp.loyaltyPointsEarned || 0) > 0 ? `+${vp.loyaltyPointsEarned} pts` : ''}
                                                            {Number(vp.loyaltyPointsEarned || 0) > 0 && Number(vp.loyaltyRedeemed || 0) > 0 ? ' · ' : ''}
                                                            {Number(vp.loyaltyRedeemed || 0) > 0 ? `-${vp.loyaltyRedeemed} used` : ''}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="px-3 py-2.5 bg-emerald-800 text-white flex justify-between items-center font-checkout-mono">
                                                <span className="text-[11px] sm:text-xs font-extrabold tracking-wider uppercase">Grand Total</span>
                                                <span className="text-sm sm:text-base font-black tabular-nums">{totalVal}</span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Linked Product Quick Add */}
                                    {scannedQrInfo.item && (
                                        <div className="bg-slate-900 text-white rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                            <div className="min-w-0">
                                                <div className="text-xs font-extrabold text-emerald-400 break-words">{scannedQrInfo.item.name}</div>
                                                <div className="text-[11px] font-checkout-mono text-slate-300 mt-0.5 break-all">
                                                    SKU: {scannedQrInfo.item.sku || '-'} · Barcode: {scannedQrInfo.item.barcode || '-'}
                                                </div>
                                            </div>
                                            {scannedQrInfo.linkedProduct && onAddProduct && (
                                                <button
                                                    type="button"
                                                    onClick={() => onAddProduct(scannedQrInfo.linkedProduct)}
                                                    className="w-full sm:w-auto px-3.5 py-2.5 sm:py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-lg transition-colors shrink-0 cursor-pointer"
                                                >
                                                    + Add Item to Cart
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    {/* Thumb-Friendly Mobile Action Grid */}
                                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 pt-1">
                                        <button type="button" onClick={handleDownloadPdf} className="col-span-2 sm:col-span-1 min-h-[42px] sm:min-h-0 px-3 py-2 bg-slate-900 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                                            <div className="icon-file-down text-sm sm:text-xs text-emerald-300"></div><span>Download Official PDF</span>
                                        </button>
                                        {officialPdfUrl && (
                                            <a href={officialPdfUrl} target="_blank" rel="noopener noreferrer" className="min-h-[42px] sm:min-h-0 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5">
                                                <div className="icon-file-text text-sm sm:text-xs"></div><span>Open PDF</span>
                                            </a>
                                        )}
                                        <button type="button" onClick={handlePrintScanned} className="min-h-[42px] sm:min-h-0 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                                            <div className="icon-printer text-sm sm:text-xs"></div><span>Print</span>
                                        </button>
                                        <button type="button" onClick={handleCopyScanned} className="min-h-[42px] sm:min-h-0 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                                            <div className="icon-copy text-sm sm:text-xs"></div><span>{shareHrefUrl ? 'Copy Link' : 'Copy'}</span>
                                        </button>
                                        <a href={`https://wa.me/?text=${encodeURIComponent(summaryText)}`} target="_blank" rel="noopener noreferrer" className="min-h-[42px] sm:min-h-0 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5">
                                            <div className="icon-message-circle text-sm sm:text-xs"></div><span>WhatsApp</span>
                                        </a>
                                        <a href={`mailto:?subject=${encodeURIComponent(`FreshMart Receipt ${receiptNo}`)}&body=${encodeURIComponent(summaryText)}`} className="min-h-[42px] sm:min-h-0 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5">
                                            <div className="icon-mail text-sm sm:text-xs"></div><span>Email</span>
                                        </a>
                                        {shareHrefUrl && (
                                            <a href={shareHrefUrl} target="_blank" rel="noopener noreferrer" className="col-span-2 sm:col-span-1 min-h-[42px] sm:min-h-0 px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5">
                                                <div className="icon-external-link text-sm sm:text-xs"></div><span>Full Web Portal</span>
                                            </a>
                                        )}
                                    </div>
                                    {qrActionNotice && (
                                        <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                                            {qrActionNotice}
                                        </div>
                                    )}

                                    {/* Official Round Shop Stamp on Scanned Result */}
                                    {typeof OfficialStamp === 'function' && (
                                        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                                            <OfficialStamp
                                                title="FRESHMART"
                                                subtitle={scannedQrInfo.status || (scannedQrInfo.kind === 'supermarket-info' ? 'OFFICIAL STORE QR' : 'VERIFIED AUTHENTIC')}
                                                line1={resolvedBranch.name || 'OFFICIAL SEAL'}
                                                line2={scannedQrInfo.branch || 'MOI AVENUE, NAIROBI'}
                                                phone={phoneVal}
                                                date={scannedQrInfo.rawDate || scannedQrInfo.scannedIso}
                                                size="md"
                                                tilt="-rotate-3"
                                            />
                                        </div>
                                    )}

                                    <div className="pt-2 border-t border-slate-200 text-center font-checkout-mono space-y-0.5">
                                        <div className="text-[10.5px] sm:text-[11px] font-bold text-slate-700 break-words">
                                            Contact: {phoneVal} · Till: {scannedQrInfo.tillNo || '1878889'}
                                        </div>
                                        <div className="text-[10.5px] sm:text-[11px] font-black text-slate-900">
                                            {creditVal}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })()}

                    {lastScanned && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-12 h-12 rounded-xl bg-white p-1 border border-emerald-200 flex items-center justify-center shrink-0 shadow-sm overflow-hidden text-emerald-700">
                                    {(() => {
                                        const art = (lastScanned.product.image && !String(lastScanned.product.image).includes('unsplash.com') && !String(lastScanned.product.image).startsWith('data:image/svg+xml'))
                                            ? lastScanned.product.image
                                            : '';
                                        return art && !brokenImages[lastScanned.product.id] ? (
                                            <img
                                                src={art}
                                                alt={lastScanned.product.name}
                                                onError={() => setBrokenImages(prev => ({ ...prev, [lastScanned.product.id]: true }))}
                                                className="w-full h-full object-cover rounded-lg"
                                            />
                                        ) : (
                                            <div className={`icon-${lastScanned.product.icon || 'package'} text-xl`}></div>
                                        );
                                    })()}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="bg-emerald-600 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded">
                                            Added
                                        </span>
                                        <h4 className="font-extrabold text-sm text-slate-900 truncate">{lastScanned.product.name}</h4>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-0.5 font-checkout-mono">
                                        <span>KES {lastScanned.product.price}</span>
                                        <span>·</span>
                                        <span>Stock: {getStock(lastScanned.product)}</span>
                                        <span>·</span>
                                        <span className="text-[10px] text-slate-400">Code: {lastScanned.code}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="text-right shrink-0">
                                <span className="text-[10px] text-emerald-800 bg-emerald-100 font-bold px-2 py-1 rounded-lg">
                                    {lastScanned.source === 'hardware' ? 'Hardware' : lastScanned.source === 'camera' ? 'Camera' : 'Lookup'}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* TAB 1: CAMERA SCANNER */}
                    {activeTab === 'camera' && (
                        <div className="space-y-4">
                            <div className="relative bg-slate-950 rounded-2xl overflow-hidden aspect-[16/10] sm:aspect-[16/9] shadow-inner border-2 border-slate-800 flex items-center justify-center">
                                <div id={scannerContainerId} className="w-full h-full flex items-center justify-center"></div>

                                <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-6">
                                    <div className="w-64 h-40 border-2 border-emerald-400/80 rounded-2xl relative flex items-center justify-center bg-emerald-500/5 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
                                        <div className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg"></div>
                                        <div className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg"></div>
                                        <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg"></div>
                                        <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-lg"></div>
                                        <div className="w-full h-0.5 bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.85)] animate-bounce absolute"></div>
                                        <span className="text-[10px] font-mono text-emerald-300 bg-black/60 px-2 py-0.5 rounded backdrop-blur-md absolute bottom-2 font-bold tracking-widest">
                                            ALIGN BARCODE / QR
                                        </span>
                                    </div>
                                </div>

                                <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                                    {torchSupported && (
                                        <button
                                            type="button"
                                            onClick={toggleTorch}
                                            className={`p-2 rounded-full backdrop-blur-md text-xs font-bold transition-all ${
                                                torchActive
                                                    ? 'bg-yellow-400 text-slate-950 shadow-lg shadow-yellow-400/50'
                                                    : 'bg-black/50 text-white hover:bg-black/70'
                                            }`}
                                            title="Toggle Flashlight / Torch"
                                        >
                                            <div className="icon-zap text-sm"></div>
                                        </button>
                                    )}

                                    {cameraDevices.length > 1 && (
                                        <select
                                            value={selectedCameraId}
                                            onChange={(e) => switchCamera(e.target.value)}
                                            className="bg-black/60 text-white text-[11px] px-2.5 py-1.5 rounded-xl border border-white/20 backdrop-blur-md outline-none"
                                        >
                                            {cameraDevices.map((d, idx) => (
                                                <option key={d.id} value={d.id}>
                                                    {d.label || `Camera ${idx + 1}`}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </div>

                                {cameraError && (
                                    <div className="absolute inset-0 bg-slate-950/92 flex flex-col items-center justify-center p-6 text-center text-white z-20">
                                        <div className="icon-camera-off text-4xl text-amber-400 mb-2"></div>
                                        <h4 className="font-bold text-sm mb-1">Camera Unavailable</h4>
                                        <p className="text-xs text-slate-300 max-w-sm mb-4 leading-relaxed">{cameraError}</p>
                                        <div className="flex flex-wrap items-center justify-center gap-2">
                                            <button
                                                type="button"
                                                onClick={initCamera}
                                                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold rounded-xl text-xs transition-colors"
                                            >
                                                Retry Camera
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => fileInputRef.current?.click()}
                                                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition-colors"
                                            >
                                                Scan QR Image
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setActiveTab('manual')}
                                                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-colors"
                                            >
                                                Manual / Paste QR
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs">
                                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={continuousMode}
                                        onChange={(e) => setContinuousMode(e.target.checked)}
                                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                                    />
                                    <span>Continuous Mode (Keep scanner open)</span>
                                </label>
                                <span className="text-slate-400 font-checkout-mono text-[11px]">EAN-13, Code 128, Scale 20/21, QR</span>
                            </div>

                            <div>
                                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                                    Quick Test Barcodes (Click to simulate scan)
                                </label>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {products.slice(0, 4).map(p => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => processBarcodeScan(p.barcode || p.sku, 'test')}
                                            className="p-2 bg-slate-100 hover:bg-emerald-50 hover:border-emerald-300 border border-slate-200 rounded-xl text-left transition-all group"
                                        >
                                            <div className="font-bold text-xs text-slate-800 truncate group-hover:text-emerald-700">{p.name}</div>
                                            <div className="font-mono text-[10px] text-slate-500">{p.barcode || p.sku}</div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TAB 2: MANUAL / NUMPAD ENTRY */}
                    {activeTab === 'manual' && (
                        <div className="space-y-4">
                            <form onSubmit={handleManualSubmit}>
                                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-2">
                                    Type Product SKU / Barcode / Paste Multi-line QR Payload
                                </label>
                                <div className="relative mb-3">
                                    <textarea
                                        ref={inputRef}
                                        rows={2}
                                        value={code}
                                        onChange={e => { setCode(e.target.value); setError(''); }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && !e.shiftKey) {
                                                e.preventDefault();
                                                handleManualSubmit(e);
                                            }
                                        }}
                                        className="w-full pl-4 pr-24 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-sm font-mono font-bold text-slate-900 focus:border-emerald-500 focus:bg-white outline-none transition-colors resize-none"
                                        placeholder="e.g. 616400000001, FRU-0001 or paste scanned QR text"
                                        autoFocus
                                    />
                                    <button
                                        type="submit"
                                        className="absolute right-2.5 bottom-2.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs transition-colors shadow-sm flex items-center gap-1"
                                    >
                                        <span>Lookup</span>
                                        <div className="icon-search text-xs"></div>
                                    </button>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(n => (
                                        <button
                                            key={n}
                                            type="button"
                                            onClick={() => setCode(prev => prev + n)}
                                            className="py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-black text-base transition-colors active:scale-95 shadow-sm"
                                        >
                                            {n}
                                        </button>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={() => setCode('')}
                                        className="py-3 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-xl font-black text-sm transition-colors"
                                    >
                                        CLEAR
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setCode(prev => prev + '0')}
                                        className="py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-black text-base transition-colors"
                                    >
                                        0
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setCode(prev => prev.slice(0, -1))}
                                        className="py-3 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-black transition-colors flex items-center justify-center"
                                    >
                                        <div className="icon-delete text-lg"></div>
                                    </button>
                                </div>
                            </form>

                            {code.length > 0 && (
                                <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                                    <div className="bg-slate-100 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-600">
                                        Matching Catalog Products
                                    </div>
                                    <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                                        {products.filter(p =>
                                            p.name.toLowerCase().includes(code.toLowerCase()) ||
                                            (p.barcode && String(p.barcode).includes(code)) ||
                                            (p.sku && p.sku.toLowerCase().includes(code.toLowerCase())) ||
                                            p.id.toString() === code
                                        ).map(p => (
                                            <div
                                                key={p.id}
                                                onClick={() => {
                                                    processBarcodeScan(p.barcode || p.sku, 'manual');
                                                    setCode('');
                                                }}
                                                className="p-2.5 hover:bg-emerald-50 cursor-pointer flex items-center justify-between text-xs transition-colors"
                                            >
                                                <div className="font-bold text-slate-800">{p.name} ({p.sku})</div>
                                                <div className="font-mono font-bold text-emerald-700">KES {p.price}</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {scannedSessionItems.length > 0 && (
                        <div className="border-t border-slate-200 pt-3">
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-2">
                                <span>Recent Scans in this session ({scannedSessionItems.length})</span>
                                <button type="button" onClick={() => setScannedSessionItems([])} className="text-rose-600 hover:underline">Clear</button>
                            </div>
                            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                                {scannedSessionItems.map(item => (
                                    <div key={item.id} className="bg-slate-100 px-3 py-1.5 rounded-xl shrink-0 flex items-center gap-2 text-xs border border-slate-200 font-medium">
                                        <div className="icon-check text-emerald-600"></div>
                                        <span className="font-bold text-slate-800">{item.product.name}</span>
                                        <span className="text-slate-500 font-mono">KES {item.product.price}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                    <span className="text-xs text-slate-500">
                        Press <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-bold text-[10px]">ESC</kbd> to close
                    </span>
                    <button
                        type="button"
                        onClick={() => { stopCamera(); onClose(); }}
                        className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs shadow transition-all"
                    >
                        Done Scanning
                    </button>
                </div>
            </div>
        </div>
    );
}