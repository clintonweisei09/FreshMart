function PaymentModal({
    total,
    subtotal = 0,
    taxAmount = 0,
    taxSummary = null,
    branchName = 'Main Store (CBD)',
    cartItems = [],
    cashierName = 'Cashier',
    customer,
    initialMethod = 'cash',
    initialDiscountType = 'none',
    initialDiscountValue = '',
    completedTransaction = null,
    onConfirm,
    onCancel,
    onViewReceipt,
    formatPrice
}) {
    const [selectedMethod, setSelectedMethod] = React.useState(initialMethod || 'cash');
    const [amountTendered, setAmountTendered] = React.useState('');
    const [discountType, setDiscountType] = React.useState(initialDiscountType || 'none'); // none, percent, fixed
    const [discountValue, setDiscountValue] = React.useState(initialDiscountValue != null ? String(initialDiscountValue) : '');
    const [redeemPoints, setRedeemPoints] = React.useState(false);
    const [error, setError] = React.useState('');

    // Credit Account (B2B / Tab) state
    const defaultDueDate = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
    const [creditDueDate, setCreditDueDate] = React.useState(defaultDueDate);
    const [creditInvoiceNote, setCreditInvoiceNote] = React.useState('');

    // Payer Identity, Bank & Card metadata
    const [payerName, setPayerName] = React.useState(customer ? customer.name : '');
    const [phoneNumber, setPhoneNumber] = React.useState(customer ? customer.phone : '07');
    const [bankName, setBankName] = React.useState('Equity Bank Kenya');
    const [bankReference, setBankReference] = React.useState('');
    const [cardLast4, setCardLast4] = React.useState('');
    const [cardAuthCode, setCardAuthCode] = React.useState('');
    const [showBagItems, setShowBagItems] = React.useState(false);
    const [copiedReceiptLink, setCopiedReceiptLink] = React.useState(false);

    // M-Pesa State
    const [mpesaStatus, setMpesaStatus] = React.useState('idle'); // idle, sending, pending, timeout
    const [mpesaChannel, setMpesaChannel] = React.useState('till'); // 'till' | 'paybill'
    const [merchantName, setMerchantName] = React.useState('FreshMart Supermarket');
    const [mpesaShortCode, setMpesaShortCode] = React.useState('1404688');
    const [tillNumber, setTillNumber] = React.useState(() => localStorage.getItem('pos_mpesa_till_num') || '1878889');
    const [storeNumber, setStoreNumber] = React.useState(() => localStorage.getItem('pos_mpesa_store_num') || '1404688');
    const [showConfigDrawer, setShowConfigDrawer] = React.useState(false);
    const [showTroubleshoot, setShowTroubleshoot] = React.useState(false);
    const [checkoutRequestId, setCheckoutRequestId] = React.useState('');
    const [mpesaElapsed, setMpesaElapsed] = React.useState(0);
    const [mpesaMessage, setMpesaMessage] = React.useState('');
    const [showManualCode, setShowManualCode] = React.useState(false);
    const [manualCodeInput, setManualCodeInput] = React.useState('');
    const [mpesaViewTab, setMpesaViewTab] = React.useState('stk'); // 'stk' | 'sms' | 'c2b'
    const [c2bFeed, setC2bFeed] = React.useState([]);
    const [c2bLoading, setC2bLoading] = React.useState(false);
    const [c2bStatusMsg, setC2bStatusMsg] = React.useState('');
    const [escPosStatus, setEscPosStatus] = React.useState('');
    const [autoPrintThermal, setAutoPrintThermal] = React.useState(() =>
        typeof isThermalAutoPrintEnabled === 'function' ? isThermalAutoPrintEnabled() : true
    );
    const [printerStatus, setPrinterStatus] = React.useState(() =>
        typeof getThermalPrinterStatus === 'function'
            ? getThermalPrinterStatus()
            : { serialSupported: false, serialConnected: false }
    );

    const fetchC2bFeed = React.useCallback(async () => {
        setC2bLoading(true);
        try {
            const headers = typeof getAuthHeaders === 'function' ? getAuthHeaders({ Accept: 'application/json' }) : {};
            const res = await fetch('/api/mpesa/c2b/feed?limit=25', { headers });
            if (res.ok) {
                const json = await res.json();
                if (Array.isArray(json?.events)) setC2bFeed(json.events);
            }
        } catch {}
        finally { setC2bLoading(false); }
    }, []);

    React.useEffect(() => {
        if (mpesaViewTab !== 'c2b' || mpesaStatus !== 'idle') return;
        fetchC2bFeed();
        const t = setInterval(fetchC2bFeed, 4000);
        return () => clearInterval(t);
    }, [mpesaViewTab, mpesaStatus, fetchC2bFeed]);

    const handleSimulateC2bPayment = async () => {
        setC2bStatusMsg('');
        try {
            const headers = typeof getAuthHeaders === 'function' ? getAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' };
            const res = await fetch('/api/mpesa/c2b/simulate', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    amount: roundedKesAmount,
                    phone: phone || '254712345678',
                    payerName: payerName || 'Walk-in M-Pesa',
                    billRef: `TILL-${activeTillDisplay}`
                })
            });
            const json = await res.json();
            if (json?.success) {
                setC2bStatusMsg(`Logged incoming ${json.event.receiptNo} (KES ${json.event.amount}). Tap Match to complete.`);
                fetchC2bFeed();
            }
        } catch {
            setC2bStatusMsg('Could not log test payment.');
        }
    };

    const handleMatchC2bEvent = async (ev) => {
        try {
            const headers = typeof getAuthHeaders === 'function' ? getAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' };
            await fetch('/api/mpesa/c2b/match', {
                method: 'POST',
                headers,
                body: JSON.stringify({ receiptNo: ev.receiptNo, txId: `TX-${ev.receiptNo}` })
            });
        } catch {}
        finalizeMpesaSuccess(ev.receiptNo, ev.phone || phone);
    };

    const handleDirectEscPosPrint = async (openDrawerToo = false) => {
        if (!window.escPos) { setEscPosStatus('ESC/POS utility unavailable.'); return; }
        setEscPosStatus('Sending to thermal printer...');
        const txPayload = completedTransaction || {
            id: paymentSuccessData?.txRef || 'TX',
            date: paymentSuccessData?.paidAtIso || new Date().toISOString(),
            cashier: paymentSuccessData?.cashierName || 'Staff',
            customerName: paymentSuccessData?.payerName || 'Walk-in',
            paymentMethod: paymentSuccessData?.method || 'Cash',
            mpesaReceipt: paymentSuccessData?.mpesaReceipt,
            items: paymentSuccessData?.items || [],
            total: paymentSuccessData?.finalTotal || 0,
            taxAmount: paymentSuccessData?.taxAmount || 0,
            change: paymentSuccessData?.change || 0
        };
        const res = await window.escPos.printReceiptEscPos(txPayload, { openDrawer: openDrawerToo, cut: true });
        if (res.ok) setEscPosStatus(`Printed via ${res.mode}.`);
        else setEscPosStatus(res.error || 'Printer not paired — use View / Print Receipt.');
    };

    // Colorful Post-Payment Celebration State -> Remains open until dismissed by user
    const [paymentSuccessData, setPaymentSuccessData] = React.useState(null);

    // Split Payment State (Cash + M-Pesa + Card combined)
    const [splitCash, setSplitCash] = React.useState('');
    const [splitMpesa, setSplitMpesa] = React.useState('');
    const [splitCard, setSplitCard] = React.useState('');
    const [splitMpesaCode, setSplitMpesaCode] = React.useState('');

    const pollIntervalRef = React.useRef(null);
    const hasRecordedRef = React.useRef(false);
    const autoPrintRef = React.useRef(autoPrintThermal);
    const isLockedRef = React.useRef(false);

    React.useEffect(() => {
        autoPrintRef.current = autoPrintThermal;
    }, [autoPrintThermal]);

    React.useEffect(() => {
        isLockedRef.current = mpesaStatus === 'sending' || mpesaStatus === 'pending';
    }, [mpesaStatus]);

    // Snapshot initial cart items on modal open so empty cart after recording never clears the summary
    const itemsSnapshotRef = React.useRef(
        (cartItems || []).map((item) => ({
            id: item.id,
            sku: item.sku || '',
            uom: item.uom || 'pcs',
            taxClass: item.taxClass || 'A',
            packSize: Number(item.packSize || 1),
            unitMode: item.unitMode || 'unit',
            name: item.name,
            quantity: item.quantity,
            price: item.price
        }))
    );
    const subtotalSnapshotRef = React.useRef(subtotal || 0);
    const taxSnapshotRef = React.useRef(taxAmount || 0);

    // Fetch live M-Pesa config status on mount & clean up timers on unmount
    React.useEffect(() => {
        localStorage.removeItem('pos_stk_prompt_bg');

        if (localStorage.getItem('pos_mpesa_store_num') === '1411049') {
            localStorage.removeItem('pos_mpesa_store_num');
            setStoreNumber('');
        }
        if (localStorage.getItem('pos_mpesa_till_num') === '1411049') {
            localStorage.removeItem('pos_mpesa_till_num');
            setTillNumber('');
        }
        if (localStorage.getItem('pos_mpesa_store_num') === '1878889') {
            localStorage.removeItem('pos_mpesa_store_num');
            localStorage.setItem('pos_mpesa_till_num', '1878889');
            setStoreNumber('1404688');
            setTillNumber('1878889');
        }

        fetch('/api/mpesa/status')
            .then(r => r.json())
            .then(data => {
                if (data?.merchantName) setMerchantName(data.merchantName);
                if (data?.shortCode) setMpesaShortCode(data.shortCode);
                if (data?.storeNumber && (!localStorage.getItem('pos_mpesa_store_num') || localStorage.getItem('pos_mpesa_store_num') === '1878889')) {
                    setStoreNumber(data.storeNumber);
                }
                if (data?.tillNumber && (!localStorage.getItem('pos_mpesa_till_num') || localStorage.getItem('pos_mpesa_till_num') === data.shortCode)) {
                    setTillNumber(data.tillNumber);
                }
            })
            .catch(() => {});

        const handleKeyDown = (e) => {
            if (!e || typeof e.key !== 'string') return;
            if (e.key === 'Escape' && !isLockedRef.current) {
                onCancel();
            }
        };
        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        };
    }, []);

    const handleToggleAutoPrint = () => {
        const next = !autoPrintThermal;
        setAutoPrintThermal(next);
        if (typeof setThermalAutoPrintEnabled === 'function') {
            setThermalAutoPrintEnabled(next);
        }
    };

    const handleConnectThermalPrinter = async () => {
        if (typeof connectSerialThermalPrinter !== 'function') return;
        const result = await connectSerialThermalPrinter();
        if (typeof getThermalPrinterStatus === 'function') {
            setPrinterStatus(getThermalPrinterStatus());
        }
        if (!result.ok && result.error && !/cancelled|no port/i.test(result.error)) {
            setError(result.error);
        }
    };

    const activeTillDisplay = tillNumber.trim() || '1878889';
    const activeAccountDisplay = mpesaChannel === 'till' ? activeTillDisplay : (mpesaShortCode || '1404688');

    // Loyalty & Discount Math (synced with CRM loyalty rules & strictly clamped to [0, total])
    const activeLoyaltyRules = typeof getLoyaltyRules === 'function'
        ? getLoyaltyRules()
        : { kesPerPointRedeem: 1, minRedeemPoints: 20, maxRedeemPercent: 50 };
    const redeemRateKes = Math.max(0.25, Number(activeLoyaltyRules.kesPerPointRedeem || activeLoyaltyRules.redeemValueKes || 1));
    const minRedeemPts = Math.max(0, Number(activeLoyaltyRules.minRedeemPoints ?? 20));
    const maxRedeemPct = Math.max(5, Math.min(100, Number(activeLoyaltyRules.maxRedeemPercent ?? 50)));
    const availableCustomerPts = customer ? Math.max(0, Number(customer.points || 0)) : 0;
    const canRedeemLoyalty = Boolean(customer) && availableCustomerPts >= minRedeemPts && availableCustomerPts > 0;

    let rawBaseDiscount = 0;
    if (discountType === 'percent' && discountValue) {
        const pct = Math.max(0, Math.min(100, parseFloat(discountValue) || 0));
        rawBaseDiscount = total * (pct / 100);
    } else if (discountType === 'fixed' && discountValue) {
        rawBaseDiscount = Math.max(0, parseFloat(discountValue) || 0);
    }
    const baseDiscount = Math.min(total, Math.round(rawBaseDiscount * 100) / 100);

    const remainingAfterBase = Math.max(0, total - baseDiscount);
    const maxBillRedeemKes = remainingAfterBase * (maxRedeemPct / 100);
    const maxCustomerRedeemKes = Math.min(availableCustomerPts * redeemRateKes, maxBillRedeemKes);
    const effectivePointsValue = redeemPoints && canRedeemLoyalty
        ? Math.round(Math.min(maxCustomerRedeemKes, remainingAfterBase) * 100) / 100
        : 0;
    const pointsToRedeemCount = effectivePointsValue > 0
        ? Math.min(availableCustomerPts, Math.ceil(effectivePointsValue / redeemRateKes))
        : 0;
    const totalDiscount = baseDiscount + effectivePointsValue;
    const liveTaxSummary = React.useMemo(() => {
        if (typeof calculateCartTaxSummary === 'function' && itemsSnapshotRef.current.length > 0) {
            return calculateCartTaxSummary(itemsSnapshotRef.current, totalDiscount);
        }
        return taxSummary || {
            netSubtotal: Math.max(0, total - totalDiscount) / 1.16,
            taxAmount: (Math.max(0, total - totalDiscount) * 0.16) / 1.16,
            finalTotal: Math.max(0, total - totalDiscount),
            byClass: {}
        };
    }, [totalDiscount, total, taxSummary]);
    const finalTotal = Math.max(0, Math.round((total - totalDiscount) * 100) / 100);
    const roundedKesAmount = Math.max(1, Math.round(finalTotal));

    const fmt = (val) => (formatPrice ? formatPrice(val) : formatCurrency(val));

    React.useEffect(() => {
        if (mpesaStatus !== 'pending') return;
        const tick = setInterval(() => {
            setMpesaElapsed((prev) => (prev < 90 ? prev + 1 : 90));
        }, 1000);
        return () => clearInterval(tick);
    }, [mpesaStatus]);

    React.useEffect(() => {
        if (paymentSuccessData || mpesaStatus === 'sending' || mpesaStatus === 'pending' || mpesaStatus === 'timeout') return;
        setMpesaStatus('idle');
        setCheckoutRequestId('');
        setMpesaElapsed(0);
        setShowManualCode(false);
        setShowTroubleshoot(false);
        setError('');
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    }, [selectedMethod]);

    React.useEffect(() => {
        if (paymentSuccessData || mpesaStatus === 'sending' || mpesaStatus === 'pending') return;
        if (selectedMethod !== 'cash') {
            setAmountTendered(finalTotal.toString());
        }
    }, [selectedMethod, finalTotal]);

    const recordTransactionKeepingWindowOpen = (summary) => {
        if (hasRecordedRef.current || !summary) return;
        hasRecordedRef.current = true;
        onConfirm({
            clientTxKey: summary.clientTxKey,
            method: summary.method,
            amountPaid: summary.amountPaid,
            change: summary.change,
            discount: baseDiscount,
            pointsRedeemed: summary.pointsRedeemed,
            pointsValue: summary.pointsValue,
            finalTotal: summary.finalTotal,
            payerName: summary.payerName,
            phoneNumber: summary.phoneNumber,
            paidAt: summary.paidAtIso,
            mpesaReceipt: summary.mpesaReceipt,
            paymentReference: summary.paymentReference,
            bankName: summary.bankName,
            cardLast4: summary.cardLast4,
            splitBreakdown: summary.splitBreakdown,
            creditDueDate: summary.creditDueDate,
            creditInvoiceNote: summary.creditInvoiceNote,
            triggerThermalJob: Boolean(summary.triggerThermalJob),
            keepModalOpen: true
        });
    };

    const showColorfulSuccessScreen = ({
        method,
        amountPaid,
        change,
        phoneVal,
        receiptCode,
        paymentReference,
        bankNameVal,
        cardLast4Val,
        triggerThermalJob,
        splitBreakdown,
        creditDue
    }) => {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);

        const now = new Date();
        const clientTxKey = `CK-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const resolvedPayer = payerName.trim() || (customer ? customer.name : 'Walk-in Customer');
        const cleanedPhone = (phoneVal || '').trim();
        const resolvedPhone = cleanedPhone && cleanedPhone !== '07' ? cleanedPhone : (customer?.phone || 'Counter / Walk-in');
        const snapshotItems = itemsSnapshotRef.current || [];
        const totalItemQty = snapshotItems.reduce((s, i) => s + (i.quantity || 1), 0);
        const generatedRef = receiptCode || ('TX' + Date.now().toString().slice(-8));

        const summary = {
            clientTxKey,
            method,
            payerName: resolvedPayer,
            customerTier: customer ? customer.tier : null,
            phoneNumber: resolvedPhone,
            amountPaid,
            finalTotal,
            subtotal: liveTaxSummary?.netSubtotal ?? subtotalSnapshotRef.current ?? finalTotal,
            taxAmount: liveTaxSummary?.taxAmount ?? taxSnapshotRef.current ?? 0,
            discount: baseDiscount,
            pointsRedeemed: redeemPoints && canRedeemLoyalty ? pointsToRedeemCount : 0,
            pointsValue: effectivePointsValue,
            change: Math.max(0, change || 0),
            paidAtIso: now.toISOString(),
            timeFormatted: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            dateFormatted: now.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }),
            mpesaReceipt: receiptCode || undefined,
            paymentReference: paymentReference || receiptCode || undefined,
            bankName: bankNameVal || undefined,
            cardLast4: cardLast4Val || undefined,
            splitBreakdown: splitBreakdown || undefined,
            creditDueDate: creditDue || undefined,
            creditInvoiceNote: creditInvoiceNote || undefined,
            txRef: paymentReference || generatedRef,
            accountRef: bankNameVal || activeAccountDisplay,
            cashierName: cashierName || 'Cashier',
            items: snapshotItems,
            itemCount: totalItemQty,
            triggerThermalJob: Boolean(triggerThermalJob),
        };

        setError('');
        setMpesaStatus('idle');
        setPaymentSuccessData(summary);
        if (typeof playBeep === 'function') playBeep();

        // Commit transaction immediately (stock deduction, history, auto thermal print) while keeping window open!
        recordTransactionKeepingWindowOpen(summary);
    };

    const handleCashConfirm = () => {
        const parsed = parseFloat(amountTendered);
        const tenderedVal = finalTotal === 0 && (amountTendered === '' || isNaN(parsed)) ? 0 : parsed;
        if (isNaN(tenderedVal) || (tenderedVal < finalTotal && Math.abs(tenderedVal - finalTotal) > 0.01)) {
            setError('Amount tendered is less than the final total.');
            return;
        }
        showColorfulSuccessScreen({
            method: 'Cash',
            amountPaid: tenderedVal,
            change: Math.max(0, tenderedVal - finalTotal),
            phoneVal: phoneNumber,
            triggerThermalJob: false,
        });
    };

    const handleCardConfirm = () => {
        const cleanLast4 = cardLast4.replace(/\D/g, '').slice(-4);
        const cleanAuth = cardAuthCode.trim().toUpperCase() || (cleanLast4 ? `VISA-${cleanLast4}` : 'POS-AUTH');
        showColorfulSuccessScreen({
            method: 'Card',
            amountPaid: finalTotal,
            change: 0,
            phoneVal: phoneNumber,
            paymentReference: cleanAuth,
            cardLast4Val: cleanLast4,
            triggerThermalJob: false,
        });
    };

    const handleBankConfirm = () => {
        const refClean = bankReference.trim().toUpperCase();
        if (!refClean) {
            setError('Enter the bank transfer / EFT / RTGS reference number from the slip or SMS.');
            return;
        }
        showColorfulSuccessScreen({
            method: 'Bank Transfer',
            amountPaid: finalTotal,
            change: 0,
            phoneVal: phoneNumber,
            paymentReference: refClean,
            bankNameVal: bankName,
            triggerThermalJob: false,
        });
    };

    const customerCreditLimit = Number(customer?.creditLimit || 0);
    const customerCreditBalance = Number(customer?.creditBalance || 0);
    const customerCreditAvailable = Math.max(0, customerCreditLimit - customerCreditBalance);

    const handleCreditConfirm = () => {
        if (!customer) {
            setError('Select or create a registered Retail / Wholesale B2B customer to bill on Credit Account.');
            return;
        }
        if (customerCreditLimit > 0 && finalTotal > customerCreditAvailable + 0.01) {
            setError(`Exceeds available customer credit (${fmt(customerCreditAvailable)} available of ${fmt(customerCreditLimit)} limit).`);
            return;
        }
        showColorfulSuccessScreen({
            method: 'Credit Account',
            amountPaid: 0,
            change: 0,
            phoneVal: phoneNumber,
            creditDue: creditDueDate,
            triggerThermalJob: false,
        });
    };

    const finalizeMpesaSuccess = (receiptCode, overridePhone) => {
        const cleanReceipt = receiptCode || ('MP' + Date.now().toString().slice(-8));
        showColorfulSuccessScreen({
            method: 'Lipa na M-Pesa (STK Push)',
            amountPaid: finalTotal,
            change: 0,
            phoneVal: overridePhone || phoneNumber,
            receiptCode: cleanReceipt,
            triggerThermalJob: autoPrintRef.current,
        });
    };

    const handleConfirmManualCode = (e) => {
        if (e) e.preventDefault();
        const code = manualCodeInput.trim().toUpperCase() || ('MP' + Date.now().toString().slice(-8));
        finalizeMpesaSuccess(code, phoneNumber);
    };

    const handleQuickCash = (amount) => {
        setError('');
        setAmountTendered(amount.toString());
    };

    const handleSTKPush = async (channelOverride) => {
        let cleanPhone = phoneNumber.replace(/\D/g, '');
        if (cleanPhone.startsWith('0')) cleanPhone = '254' + cleanPhone.slice(1);
        if (cleanPhone.startsWith('7') || cleanPhone.startsWith('1')) cleanPhone = '254' + cleanPhone;

        if (!/^254[17]\d{8}$/.test(cleanPhone)) {
            setError('Enter a valid Kenyan mobile number starting with 07 or 01 (e.g. 0712345678).');
            return;
        }

        const activeChannel = channelOverride || mpesaChannel;
        const txType = activeChannel === 'till' ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline';
        const targetAccountRef = activeChannel === 'till' ? activeTillDisplay : mpesaShortCode;

        hasRecordedRef.current = false;
        setError('');
        setMpesaStatus('sending');
        setMpesaMessage(`Dispatching request to ${cleanPhone} for ${merchantName} (${targetAccountRef})...`);
        setMpesaElapsed(0);

        try {
            const res = await fetch('/api/mpesa/stkpush', {
                method: 'POST',
                headers: typeof getAuthHeaders === 'function' ? getAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phoneNumber: cleanPhone,
                    amount: roundedKesAmount,
                    accountReference: targetAccountRef,
                    transactionDesc: merchantName,
                    transactionType: txType,
                    shortCode: mpesaShortCode,
                    tillNumber: activeChannel === 'till' ? activeTillDisplay : mpesaShortCode,
                    storeNumber: activeChannel === 'till' ? (storeNumber.trim() || undefined) : undefined
                })
            });

            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to initiate STK push on Safaricom');
            }

            setCheckoutRequestId(data.checkoutRequestId);
            setMpesaStatus('pending');
            setMpesaMessage(data.customerMessage || `STK Push delivered to ${cleanPhone}.`);

            let seconds = 0;
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = setInterval(async () => {
                seconds += 2.5;

                if (seconds > 90) {
                    clearInterval(pollIntervalRef.current);
                    setMpesaStatus('timeout');
                    setError('STK Push timed out after 90s. You may retry or verify manually.');
                    return;
                }

                try {
                    const qRes = await fetch(`/api/mpesa/query/${data.checkoutRequestId}`, {
                        headers: typeof getAuthHeaders === 'function' ? getAuthHeaders() : {}
                    });
                    const qData = await qRes.json();

                    if (qData.status === 'success') {
                        finalizeMpesaSuccess(
                            qData.receiptNumber || ('MP' + Date.now().toString().slice(-8)),
                            qData.phoneNumber || cleanPhone
                        );
                    } else if (qData.status === 'cancelled') {
                        clearInterval(pollIntervalRef.current);
                        setMpesaStatus('idle');
                        setError('Customer cancelled M-Pesa transaction on their phone.');
                    } else if (qData.status === 'failed') {
                        clearInterval(pollIntervalRef.current);
                        setMpesaStatus('idle');
                        setError(qData.resultDesc || 'M-Pesa payment failed.');
                    } else if (qData.status === 'pending') {
                        setMpesaMessage(qData.resultDesc || 'Prompt active on customer handset. Waiting for PIN...');
                    }
                } catch (qErr) {
                    console.warn('M-Pesa polling check:', qErr);
                }
            }, 2500);
        } catch (err) {
            setMpesaStatus('idle');
            setError(err.message || 'Could not send STK push');
        }
    };

    const handleSimulateApproval = async () => {
        try {
            const res = await fetch('/api/mpesa/simulate-success', {
                method: 'POST',
                headers: typeof getAuthHeaders === 'function' ? getAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
                body: JSON.stringify({ checkoutRequestId })
            });
            const data = await res.json();
            finalizeMpesaSuccess(
                data.receiptNumber || ('MP' + Math.floor(10000000 + Math.random() * 90000000)),
                data.phoneNumber || phoneNumber
            );
        } catch (e) {
            finalizeMpesaSuccess('MP' + Math.floor(10000000 + Math.random() * 90000000), phoneNumber);
        }
    };

    const splitCashVal = Math.max(0, parseFloat(splitCash) || 0);
    const splitMpesaVal = Math.max(0, parseFloat(splitMpesa) || 0);
    const splitCardVal = Math.max(0, parseFloat(splitCard) || 0);
    const splitAllocated = splitCashVal + splitMpesaVal + splitCardVal;
    const splitRemaining = Math.max(0, Math.round((finalTotal - splitAllocated) * 100) / 100);
    const splitBalanced = Math.abs(splitAllocated - finalTotal) < 0.05 && finalTotal > 0;

    const finalizeSplitPayment = (mpesaReceiptCode, overridePhone) => {
        const cleanMpesaCode = splitMpesaVal > 0 ? (mpesaReceiptCode || splitMpesaCode.trim().toUpperCase() || ('MP' + Date.now().toString().slice(-8))) : undefined;
        showColorfulSuccessScreen({
            method: 'Split',
            amountPaid: finalTotal,
            change: 0,
            phoneVal: overridePhone || phoneNumber,
            receiptCode: cleanMpesaCode,
            splitBreakdown: {
                cash: splitCashVal,
                mpesa: splitMpesaVal,
                card: splitCardVal,
                mpesaReceipt: cleanMpesaCode
            },
            triggerThermalJob: splitMpesaVal > 0 ? autoPrintRef.current : false
        });
    };

    const handleSplitConfirm = async () => {
        if (!splitBalanced) {
            setError(`Split legs (${fmt(splitAllocated)}) must equal Total Due (${fmt(finalTotal)}).`);
            return;
        }
        if (splitMpesaVal > 0 && !splitMpesaCode.trim()) {
            // Send live STK Push for just the M-Pesa split leg
            let cleanPhone = phoneNumber.replace(/\D/g, '');
            if (cleanPhone.startsWith('0')) cleanPhone = '254' + cleanPhone.slice(1);
            if (cleanPhone.startsWith('7') || cleanPhone.startsWith('1')) cleanPhone = '254' + cleanPhone;
            if (!/^254[17]\d{8}$/.test(cleanPhone)) {
                setError('Enter customer M-Pesa number (07XX / 01XX) or enter an M-Pesa SMS receipt code to complete split payment.');
                return;
            }
            const splitMpesaRounded = Math.max(1, Math.round(splitMpesaVal));
            const txType = mpesaChannel === 'till' ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline';
            const targetAccountRef = mpesaChannel === 'till' ? activeTillDisplay : mpesaShortCode;
            hasRecordedRef.current = false;
            setError('');
            setMpesaStatus('sending');
            setMpesaMessage(`Sending split M-Pesa STK Push for KES ${splitMpesaRounded.toLocaleString()}...`);
            setMpesaElapsed(0);
            try {
                const res = await fetch('/api/mpesa/stkpush', {
                    method: 'POST',
                    headers: typeof getAuthHeaders === 'function' ? getAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        phoneNumber: cleanPhone,
                        amount: splitMpesaRounded,
                        accountReference: targetAccountRef,
                        transactionDesc: merchantName,
                        transactionType: txType,
                        shortCode: mpesaShortCode,
                        tillNumber: mpesaChannel === 'till' ? activeTillDisplay : mpesaShortCode,
                        storeNumber: mpesaChannel === 'till' ? (storeNumber.trim() || undefined) : undefined
                    })
                });
                const data = await res.json();
                if (!res.ok || !data.success) throw new Error(data.error || 'Failed to initiate split STK push');
                setCheckoutRequestId(data.checkoutRequestId);
                setMpesaStatus('pending');
                setMpesaMessage(data.customerMessage || `Split M-Pesa prompt sent for KES ${splitMpesaRounded.toLocaleString()}.`);

                let seconds = 0;
                if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = setInterval(async () => {
                    seconds += 2.5;
                    if (seconds > 90) {
                        clearInterval(pollIntervalRef.current);
                        setMpesaStatus('timeout');
                        setError('Split M-Pesa STK Push timed out after 90s.');
                        return;
                    }
                    try {
                        const qRes = await fetch(`/api/mpesa/query/${data.checkoutRequestId}`, {
                            headers: typeof getAuthHeaders === 'function' ? getAuthHeaders() : {}
                        });
                        const qData = await qRes.json();
                        if (qData.status === 'success') {
                            finalizeSplitPayment(qData.receiptNumber || ('MP' + Date.now().toString().slice(-8)), qData.phoneNumber || cleanPhone);
                        } else if (qData.status === 'cancelled') {
                            clearInterval(pollIntervalRef.current);
                            setMpesaStatus('idle');
                            setError('Customer cancelled split M-Pesa prompt.');
                        } else if (qData.status === 'failed') {
                            clearInterval(pollIntervalRef.current);
                            setMpesaStatus('idle');
                            setError(qData.resultDesc || 'Split M-Pesa payment failed.');
                        }
                    } catch {}
                }, 2500);
            } catch (err) {
                setMpesaStatus('idle');
                setError(err.message || 'Could not send split STK push');
            }
            return;
        }
        finalizeSplitPayment(splitMpesaCode.trim().toUpperCase(), phoneNumber);
    };

    const balance = amountTendered ? (parseFloat(amountTendered) - finalTotal) : -finalTotal;
    const isShortcodeConfigError = Boolean(error && (error.includes('2002') || error.includes('2029') || error.includes('4999') || error.includes('Merchant') || error.includes('Store Number') || error.includes('PartyB')));

    // Channel Accent Theme
    const channelTheme = selectedMethod === 'mpesa'
        ? {
            bar: 'bg-emerald-500',
            badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            focusBorder: 'focus:border-emerald-600 focus:ring-emerald-600',
            cta: 'bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20',
            label: 'M-Pesa Express Checkout',
        }
        : selectedMethod === 'card'
        ? {
            bar: 'bg-indigo-500',
            badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
            focusBorder: 'focus:border-indigo-600 focus:ring-indigo-600',
            cta: 'bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-600/20',
            label: 'Card Terminal Checkout',
        }
        : selectedMethod === 'bank'
        ? {
            bar: 'bg-teal-600',
            badgeBg: 'bg-teal-50 text-teal-800 border-teal-200',
            focusBorder: 'focus:border-teal-600 focus:ring-teal-600',
            cta: 'bg-teal-600 hover:bg-teal-700 shadow-lg shadow-teal-600/20',
            label: 'Bank Transfer / EFT Checkout',
        }
        : selectedMethod === 'split'
        ? {
            bar: 'bg-emerald-600',
            badgeBg: 'bg-cyan-50 text-cyan-800 border-cyan-200',
            focusBorder: 'focus:border-cyan-600 focus:ring-cyan-600',
            cta: 'bg-slate-900 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20',
            label: 'Split Tender Checkout',
        }
        : selectedMethod === 'credit'
        ? {
            bar: 'bg-sky-600',
            badgeBg: 'bg-sky-50 text-sky-800 border-sky-200',
            focusBorder: 'focus:border-sky-600 focus:ring-sky-600',
            cta: 'bg-slate-900 hover:bg-sky-700 shadow-lg shadow-sky-600/20',
            label: 'B2B / Credit Account',
        }
        : {
            bar: 'bg-amber-500',
            badgeBg: 'bg-amber-50 text-amber-800 border-amber-200',
            focusBorder: 'focus:border-emerald-600 focus:ring-emerald-600',
            cta: 'bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20',
            label: 'Cash Tender Checkout',
        };

    return (
        <div className="font-checkout fixed inset-0 bg-slate-950/70 z-50 flex items-center justify-center p-3 sm:p-6 backdrop-blur-sm">
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Checkout Payment"
                className="bg-white rounded-2xl w-full max-w-4xl border border-slate-200/80 shadow-[0_28px_72px_-16px_rgba(15,23,42,0.55)] overflow-hidden flex flex-col max-h-[92vh]"
            >
                {/* Crisp Channel Accent Ribbon */}
                <div className={`h-1.5 w-full ${paymentSuccessData ? 'bg-emerald-500' : channelTheme.bar} shrink-0`}></div>

                {/* COLORFUL PAYMENT SUCCESS CELEBRATION VIEW — STAYS OPEN WITH FULL DETAILS */}
                {paymentSuccessData ? (
                    <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col">
                        {/* Vibrant Celebration Banner */}
                        <div className="bg-emerald-700 text-white px-6 py-7 sm:px-9 sm:py-8 relative overflow-hidden">
                            <div className="max-w-2xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-2xl bg-white text-emerald-600 flex items-center justify-center shadow-lg shrink-0">
                                        <div className="icon-circle-check text-3xl"></div>
                                    </div>
                                    <div>
                                        <div className="text-xs font-semibold text-emerald-100 tracking-wide">
                                            Transaction Completed
                                        </div>
                                        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                                            Payment Successful
                                        </h2>
                                        <p className="text-emerald-50 text-xs sm:text-sm mt-0.5">
                                            {merchantName} · {paymentSuccessData.method}
                                        </p>
                                    </div>
                                </div>

                                <div className="sm:text-right bg-white/15 border border-white/25 rounded-2xl px-4 py-3 shrink-0">
                                    <div className="text-[11px] font-medium text-emerald-100">Amount Paid</div>
                                    <div className="text-2xl sm:text-3xl font-extrabold font-checkout-mono tracking-tight">
                                        {fmt(paymentSuccessData.amountPaid)}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Rich Colorful Payment Details Grid */}
                        <div className="p-5 sm:p-7 bg-slate-50 flex-1 flex flex-col justify-between gap-5">
                            <div className="max-w-2xl w-full mx-auto space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    <div className="bg-white border border-emerald-200/90 rounded-xl p-3.5 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                            <div className="icon-user text-lg"></div>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[11px] font-medium text-slate-500">Payer Name</div>
                                            <div className="text-sm font-bold text-slate-900 truncate">{paymentSuccessData.payerName}</div>
                                            {paymentSuccessData.customerTier && (
                                                <div className="text-[11px] font-semibold text-amber-700">{paymentSuccessData.customerTier} Member</div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="bg-white border border-cyan-200/90 rounded-xl p-3.5 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
                                            <div className="icon-smartphone text-lg"></div>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[11px] font-medium text-slate-500">Mobile Number</div>
                                            <div className="text-sm font-bold font-checkout-mono text-slate-900 truncate">{paymentSuccessData.phoneNumber}</div>
                                        </div>
                                    </div>

                                    <div className="bg-white border border-indigo-200/90 rounded-xl p-3.5 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                                            <div className="icon-hash text-lg"></div>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[11px] font-medium text-slate-500">
                                                {paymentSuccessData.mpesaReceipt ? 'M-Pesa Receipt No.' : 'Transaction Ref'}
                                            </div>
                                            <div className="text-sm font-bold font-checkout-mono text-indigo-700 truncate">
                                                {paymentSuccessData.mpesaReceipt || paymentSuccessData.txRef}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-white border border-teal-200/90 rounded-xl p-3.5 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                                            <div className="icon-wallet text-lg"></div>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[11px] font-medium text-slate-500">Payment Channel</div>
                                            <div className="text-sm font-bold text-slate-900 truncate">{paymentSuccessData.method}</div>
                                            <div className="text-[11px] font-checkout-mono text-slate-500 truncate">Acc {paymentSuccessData.accountRef}</div>
                                        </div>
                                    </div>

                                    <div className="bg-white border border-violet-200/90 rounded-xl p-3.5 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                                            <div className="icon-clock text-lg"></div>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[11px] font-medium text-slate-500">Date &amp; Time</div>
                                            <div className="text-sm font-bold font-checkout-mono text-slate-900 truncate">{paymentSuccessData.timeFormatted}</div>
                                            <div className="text-[11px] text-slate-500 truncate">{paymentSuccessData.dateFormatted}</div>
                                        </div>
                                    </div>

                                    <div className="bg-white border border-amber-200/90 rounded-xl p-3.5 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                                            <div className="icon-shopping-bag text-lg"></div>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[11px] font-medium text-slate-500">Order &amp; Cashier</div>
                                            <div className="text-sm font-bold text-slate-900 truncate">{paymentSuccessData.itemCount} items purchased</div>
                                            <div className="text-[11px] text-slate-500 truncate">You were served by: {paymentSuccessData.cashierName}</div>
                                        </div>
                                    </div>
                                </div>

                                {/* Financial Summary Strip */}
                                <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                    <div>
                                        <div className="text-slate-500">Order Total</div>
                                        <div className="font-bold font-checkout-mono text-slate-900 text-sm mt-0.5">{fmt(paymentSuccessData.finalTotal)}</div>
                                    </div>
                                    <div>
                                        <div className="text-slate-500">Amount Paid</div>
                                        <div className="font-bold font-checkout-mono text-emerald-700 text-sm mt-0.5">{fmt(paymentSuccessData.amountPaid)}</div>
                                    </div>
                                    <div>
                                        <div className="text-slate-500">Discount / Points</div>
                                        <div className="font-bold font-checkout-mono text-indigo-700 text-sm mt-0.5">
                                            {paymentSuccessData.discount + paymentSuccessData.pointsValue > 0
                                                ? `-${fmt(paymentSuccessData.discount + paymentSuccessData.pointsValue)}`
                                                : fmt(0)}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-slate-500">Change Due</div>
                                        <div className="font-bold font-checkout-mono text-amber-700 text-sm mt-0.5">{fmt(paymentSuccessData.change)}</div>
                                    </div>
                                </div>

                                {paymentSuccessData.splitBreakdown && (
                                    <div className="bg-white border border-cyan-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                                        <span className="font-bold text-slate-800">Split Tender Breakdown:</span>
                                        <div className="flex flex-wrap items-center gap-4 font-checkout-mono font-bold">
                                            {paymentSuccessData.splitBreakdown.cash > 0 && (
                                                <span className="text-amber-700">Cash: {fmt(paymentSuccessData.splitBreakdown.cash)}</span>
                                            )}
                                            {paymentSuccessData.splitBreakdown.mpesa > 0 && (
                                                <span className="text-emerald-700">M-Pesa: {fmt(paymentSuccessData.splitBreakdown.mpesa)}</span>
                                            )}
                                            {paymentSuccessData.splitBreakdown.card > 0 && (
                                                <span className="text-indigo-700">Card: {fmt(paymentSuccessData.splitBreakdown.card)}</span>
                                            )}
                                            {paymentSuccessData.splitBreakdown.bank > 0 && (
                                                <span className="text-teal-700">Bank: {fmt(paymentSuccessData.splitBreakdown.bank)}</span>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {paymentSuccessData.triggerThermalJob && (
                                    <div className="flex items-center gap-2.5 px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800">
                                        <div className="icon-printer text-sm text-emerald-700 shrink-0"></div>
                                        <span>Thermal receipt print job triggered automatically upon confirmation.</span>
                                    </div>
                                )}

                                {/* Verified Scannable Digital Receipt Card */}
                                {(() => {
                                    const txMatched = completedTransaction && (
                                        (paymentSuccessData.clientTxKey && completedTransaction.clientTxKey === paymentSuccessData.clientTxKey) ||
                                        (!completedTransaction.clientTxKey && paymentSuccessData.mpesaReceipt && completedTransaction.mpesaReceipt === paymentSuccessData.mpesaReceipt)
                                    ) ? completedTransaction : null;
                                    const digitalUrl = txMatched?.digitalReceiptUrl || (txMatched && typeof buildLegalReceiptQrPayload === 'function' ? buildLegalReceiptQrPayload(txMatched) : null);
                                    const safePortalUrl = digitalUrl && (typeof isSafeHttpUrl !== 'function' || isSafeHttpUrl(digitalUrl)) ? digitalUrl : null;
                                    const qrVal = safePortalUrl || (typeof buildLegalReceiptQrPayload === 'function' ? buildLegalReceiptQrPayload({
                                        id: txMatched?.id || paymentSuccessData.txRef,
                                        date: paymentSuccessData.paidAtIso,
                                        total: paymentSuccessData.finalTotal,
                                        taxAmount: paymentSuccessData.taxAmount,
                                        paymentMethod: paymentSuccessData.method,
                                        cashier: paymentSuccessData.cashierName,
                                        customerName: paymentSuccessData.payerName,
                                        items: paymentSuccessData.items
                                    }) : '');

                                    return (
                                        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4">
                                            {qrVal && typeof QrMatrixSvg === 'function' && (
                                                <div className="p-2 bg-white border border-slate-200 rounded-xl shrink-0">
                                                    <QrMatrixSvg value={qrVal} size={108} />
                                                </div>
                                            )}
                                            <div className="flex-1 min-w-0 space-y-1.5 text-center sm:text-left">
                                                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                                    <span className="text-xs font-extrabold text-slate-900">Verified Digital Receipt QR</span>
                                                    {txMatched?.etims?.cuin && (
                                                        <span className="text-[11px] font-checkout-mono font-semibold text-emerald-700">
                                                            CUIN {txMatched.etims.cuin}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-slate-600 leading-relaxed">
                                                    Customer can scan this QR code on any phone to view itemization, KRA tax info, authenticity verification, PDF download, and WhatsApp share.
                                                </p>
                                                <div className="text-[11px] font-checkout-mono text-slate-500">
                                                    Unique Receipt ID: <strong className="text-slate-800">{txMatched?.uniqueReceiptId || txMatched?.id || paymentSuccessData.txRef}</strong>
                                                </div>
                                                {safePortalUrl && (
                                                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                                                        <a
                                                            href={safePortalUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="px-3 py-1.5 bg-slate-900 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                                                        >
                                                            <span className="icon-external-link text-xs"></span>
                                                            <span>Open Digital Receipt</span>
                                                        </a>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (navigator.clipboard?.writeText) {
                                                                    navigator.clipboard.writeText(safePortalUrl).then(() => {
                                                                        setCopiedReceiptLink(true);
                                                                        setTimeout(() => setCopiedReceiptLink(false), 2000);
                                                                    }).catch(() => {});
                                                                }
                                                            }}
                                                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                                        >
                                                            <span className="icon-copy text-xs"></span>
                                                            <span>{copiedReceiptLink ? 'Copied!' : 'Copy Link'}</span>
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>

                            {/* Action Footer */}
                            <div className="max-w-2xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200">
                                <span className="text-xs font-medium text-slate-500">
                                    Payment confirmed and recorded in sales history
                                </span>

                                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                                    {escPosStatus && (
                                        <span className="text-[11px] font-semibold text-emerald-700 mr-1">{escPosStatus}</span>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => handleDirectEscPosPrint(true)}
                                        className="min-h-[44px] px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                                        title="Print raw ESC/POS thermal receipt and kick cash drawer"
                                    >
                                        <div className="icon-zap text-sm text-amber-400"></div>
                                        <span>ESC/POS Print</span>
                                    </button>
                                    {onViewReceipt && (
                                        <button
                                            type="button"
                                            onClick={onViewReceipt}
                                            className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                                        >
                                            <div className="icon-printer text-sm"></div>
                                            <span>View / Print Receipt</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={onCancel}
                                        className="flex-1 sm:flex-initial min-h-[44px] px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md whitespace-nowrap flex items-center justify-center gap-1.5"
                                    >
                                        <div className="icon-check text-sm"></div>
                                        <span>Done · New Sale</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    /* MAIN CHECKOUT SPLIT WORKSPACE */
                    <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
                        {/* LEFT LEDGER RAIL: Rich Midnight Emerald-Slate Theme */}
                        <aside className="w-full md:w-[310px] shrink-0 bg-slate-900 text-white p-5 md:p-6 flex flex-col justify-between gap-5 overflow-y-auto custom-scrollbar">
                            <div className="space-y-6">
                                {/* Brand + Total Due */}
                                <div>
                                    <div className="flex items-center gap-2 text-xs text-slate-400 mb-3">
                                        <span className="font-bold text-white tracking-wide">{merchantName}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>POS Checkout</span>
                                    </div>

                                    <div className="bg-white/10 border border-white/15 rounded-2xl p-4">
                                        <div className="text-xs text-emerald-200/90 mb-1">Amount Due · {branchName}</div>
                                        <div className="text-3xl font-extrabold tracking-tight font-checkout-mono text-white">
                                            {fmt(finalTotal)}
                                        </div>

                                        <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5 text-xs">
                                            <div className="flex items-center justify-between text-slate-300">
                                                <span>Net Taxable</span>
                                                <span className="font-checkout-mono">{fmt(liveTaxSummary ? liveTaxSummary.netSubtotal : subtotal)}</span>
                                            </div>
                                            <div className="flex items-center justify-between text-slate-300">
                                                <span>VAT Included (A 16%)</span>
                                                <span className="font-checkout-mono">{fmt(liveTaxSummary ? liveTaxSummary.taxAmount : taxAmount)}</span>
                                            </div>
                                            {liveTaxSummary && (liveTaxSummary.byClass?.E?.gross || 0) > 0 && (
                                                <div className="flex items-center justify-between text-emerald-300/90">
                                                    <span>VAT Exempt (Code E)</span>
                                                    <span className="font-checkout-mono">{fmt(liveTaxSummary.byClass.E.gross)}</span>
                                                </div>
                                            )}
                                            {baseDiscount > 0 && (
                                                <div className="flex items-center justify-between text-emerald-300">
                                                    <span>Discount</span>
                                                    <span className="font-checkout-mono">-{fmt(baseDiscount)}</span>
                                                </div>
                                            )}
                                            {effectivePointsValue > 0 && (
                                                <div className="flex items-center justify-between text-amber-300">
                                                    <span>Loyalty Points</span>
                                                    <span className="font-checkout-mono">-{fmt(effectivePointsValue)}</span>
                                                </div>
                                            )}
                                            {selectedMethod === 'cash' && amountTendered !== '' && (
                                                <div className="flex items-center justify-between text-white pt-1">
                                                    <span>{balance >= 0 ? 'Change Due' : 'Remaining'}</span>
                                                    <span className={`font-checkout-mono tabular-nums font-bold ${balance >= 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                                                        {fmt(Math.abs(balance))}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setShowBagItems(!showBagItems)}
                                            className="mt-3 w-full pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] font-semibold text-emerald-200/90 hover:text-white transition-colors"
                                        >
                                            <span>
                                                {itemsSnapshotRef.current.reduce((s, it) => s + Number(it.quantity || 1), 0)} items in checkout
                                            </span>
                                            <span>{showBagItems ? 'Hide items' : 'Review items'}</span>
                                        </button>
                                        {showBagItems && itemsSnapshotRef.current.length > 0 && (
                                            <div className="mt-2 max-h-28 overflow-y-auto custom-scrollbar space-y-1 text-[11px] text-slate-300 pr-1">
                                                {itemsSnapshotRef.current.map((item, idx) => (
                                                    <div key={`${item.id}-${idx}`} className="flex items-center justify-between gap-2">
                                                        <span className="truncate">{item.quantity}× {item.name}</span>
                                                        <span className="font-checkout-mono tabular-nums shrink-0">{fmt(Number(item.price || 0) * Number(item.quantity || 1))}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Payment Method Selector */}
                                <div>
                                    <div className="text-xs font-semibold text-slate-400 mb-2.5">Payment Method</div>
                                    <div className="space-y-2">
                                        {PAYMENT_METHODS.map((method) => {
                                            const active = selectedMethod === method.id;
                                            const activeClass =
                                                method.id === 'mpesa'
                                                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                                    : method.id === 'card'
                                                    ? 'bg-indigo-500 text-white border-indigo-400'
                                                    : method.id === 'bank'
                                                    ? 'bg-teal-500 text-slate-950 border-teal-400'
                                                    : 'bg-amber-400 text-slate-950 border-amber-300';
                                            return (
                                                <button
                                                    key={method.id}
                                                    type="button"
                                                    onClick={() => setSelectedMethod(method.id)}
                                                    className={`w-full min-h-[44px] px-4 py-2 rounded-xl flex items-center gap-3 text-sm font-bold transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                                                        active
                                                            ? activeClass
                                                            : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                                                    }`}
                                                >
                                                    <div className={`icon-${method.icon} text-base shrink-0`}></div>
                                                    <span className="whitespace-nowrap">{method.name}</span>
                                                    {active && <div className="ml-auto icon-check text-base shrink-0"></div>}
                                                </button>
                                            );
                                        })}
                                        <button
                                            type="button"
                                            onClick={() => setSelectedMethod('split')}
                                            className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl flex items-center gap-3 text-sm font-bold transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                                                selectedMethod === 'split'
                                                    ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                                                    : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                                            }`}
                                        >
                                            <div className="icon-split text-base shrink-0"></div>
                                            <span className="whitespace-nowrap">Split Pay (Multi)</span>
                                            {selectedMethod === 'split' && <div className="ml-auto icon-check text-base shrink-0"></div>}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedMethod('credit')}
                                            className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl flex items-center gap-3 text-sm font-bold transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                                                selectedMethod === 'credit'
                                                    ? 'bg-sky-400 text-slate-950 border-sky-300'
                                                    : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                                            }`}
                                        >
                                            <div className="icon-file-text text-base shrink-0"></div>
                                            <span className="whitespace-nowrap">Credit Account (B2B)</span>
                                            {selectedMethod === 'credit' && <div className="ml-auto icon-check text-base shrink-0"></div>}
                                        </button>
                                    </div>
                                </div>

                                {/* Discounts & Loyalty */}
                                <div className="pt-4 border-t border-white/10 space-y-3">
                                    <div className="text-xs font-semibold text-slate-400">Discounts &amp; Loyalty</div>

                                    {customer && (
                                        <div className="bg-white/10 border border-white/15 rounded-xl p-3 flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                                                    <span>{customer.name}</span>
                                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-300/30">{customer.tier || 'Bronze'}</span>
                                                </div>
                                                <div className="text-xs text-emerald-200/90 font-checkout-mono">
                                                    {availableCustomerPts} pts · {canRedeemLoyalty
                                                        ? `Save up to ${fmt(Math.round(maxCustomerRedeemKes * 100) / 100)}`
                                                        : `Min ${minRedeemPts} pts to redeem`}
                                                </div>
                                                <div className="text-[10px] text-slate-400 mt-0.5">
                                                    1 pt = KES {redeemRateKes} · Max {maxRedeemPct}% of bill
                                                </div>
                                            </div>
                                            {canRedeemLoyalty ? (
                                                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                                                    <input
                                                        type="checkbox"
                                                        className="sr-only peer"
                                                        checked={redeemPoints}
                                                        onChange={() => setRedeemPoints(!redeemPoints)}
                                                    />
                                                    <div className="w-10 h-5 bg-slate-700 rounded-full peer peer-checked:bg-emerald-500 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:after:translate-x-5"></div>
                                                </label>
                                            ) : (
                                                <span className="text-[10px] text-slate-400 font-semibold shrink-0">Locked</span>
                                            )}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setDiscountType(discountType === 'percent' ? 'none' : 'percent')}
                                            className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                                discountType === 'percent'
                                                    ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                                    : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                                            }`}
                                        >
                                            % Percent
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDiscountType(discountType === 'fixed' ? 'none' : 'fixed')}
                                            className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                                discountType === 'fixed'
                                                    ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                                    : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                                            }`}
                                        >
                                            KES Fixed
                                        </button>
                                    </div>

                                    {discountType !== 'none' && (
                                        <input
                                            type="number"
                                            min="0"
                                            max={discountType === 'percent' ? '100' : String(Math.round(total * 100) / 100)}
                                            step={discountType === 'percent' ? '1' : '5'}
                                            value={discountValue}
                                            onChange={(e) => {
                                                const raw = e.target.value;
                                                if (raw === '') {
                                                    setDiscountValue('');
                                                    return;
                                                }
                                                const num = parseFloat(raw);
                                                if (Number.isNaN(num)) return;
                                                if (num < 0) setDiscountValue('0');
                                                else if (discountType === 'percent' && num > 100) setDiscountValue('100');
                                                else if (discountType === 'fixed' && num > total) setDiscountValue(String(Math.round(total * 100) / 100));
                                                else setDiscountValue(raw);
                                            }}
                                            className="w-full px-3 py-2.5 bg-slate-800 border border-white/20 rounded-lg text-sm font-checkout-mono text-white placeholder-slate-400 focus:outline-none focus:border-emerald-400"
                                            placeholder={discountType === 'percent' ? 'Percentage (0-100)' : 'Fixed KES (e.g. 100)'}
                                            autoFocus
                                        />
                                    )}
                                </div>
                            </div>

                            <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 pt-3 border-t border-white/10">
                                <span className="font-checkout-mono">Store {mpesaShortCode}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-checkout-mono">Till {activeTillDisplay}</span>
                            </div>
                        </aside>

                        {/* RIGHT EXECUTION WORKSPACE */}
                        <main className="flex-1 bg-white p-5 md:p-7 flex flex-col min-w-0 overflow-hidden">
                            {/* Workspace Header */}
                            <div className="flex items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200 shrink-0">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${channelTheme.badgeBg}`}>
                                        <div className={`icon-${
                                            selectedMethod === 'mpesa' ? 'smartphone' :
                                            selectedMethod === 'card' ? 'credit-card' :
                                            selectedMethod === 'bank' ? 'landmark' :
                                            selectedMethod === 'split' ? 'split' :
                                            selectedMethod === 'credit' ? 'file-text' :
                                            'banknote'
                                        } text-lg`}></div>
                                    </div>
                                    <div className="min-w-0">
                                        <h2 className="text-lg font-bold text-slate-900 truncate">{channelTheme.label}</h2>
                                        <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                                            <span>{merchantName}</span>
                                            <span aria-hidden="true">·</span>
                                            <span className="font-checkout-mono">Account {activeAccountDisplay}</span>
                                        </div>
                                    </div>
                                </div>

                                {(mpesaStatus === 'sending' || mpesaStatus === 'pending') ? (
                                    <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                                        <div className="icon-lock text-xs"></div>
                                        <span>Awaiting PIN</span>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={onCancel}
                                        aria-label="Close payment modal"
                                        className="w-10 h-10 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                                    >
                                        <div className="icon-x text-lg"></div>
                                    </button>
                                )}
                            </div>

                            {/* CASH WORKSPACE */}
                            {selectedMethod === 'cash' && (
                                <div className="flex-1 flex flex-col justify-between gap-5 overflow-y-auto custom-scrollbar pr-1">
                                    <div className="space-y-4">
                                        {/* Payer Identity Row */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                                    Payer Name
                                                </label>
                                                <input
                                                    type="text"
                                                    value={payerName}
                                                    onChange={(e) => setPayerName(e.target.value)}
                                                    placeholder="Walk-in Customer"
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                                    Mobile Number (Optional)
                                                </label>
                                                <input
                                                    type="tel"
                                                    value={phoneNumber === '07' ? '' : phoneNumber}
                                                    onChange={(e) => setPhoneNumber(e.target.value)}
                                                    placeholder="0712 345 678"
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-checkout-mono font-semibold text-slate-900 focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="text-xs font-semibold text-slate-700">
                                                    Amount Tendered (KES)
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => handleQuickCash(Math.ceil(finalTotal))}
                                                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                                                >
                                                    Fill Exact ({Math.ceil(finalTotal).toLocaleString()})
                                                </button>
                                            </div>
                                            <div className="relative">
                                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-sm font-checkout-mono">
                                                    KES
                                                </span>
                                                <input
                                                    type="number"
                                                    value={amountTendered}
                                                    onChange={(e) => {
                                                        setError('');
                                                        setAmountTendered(e.target.value);
                                                    }}
                                                    className="w-full pl-14 pr-4 py-3.5 bg-slate-50 border border-slate-300 rounded-xl text-3xl font-bold font-checkout-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none transition-colors"
                                                    placeholder="0.00"
                                                    autoFocus
                                                />
                                            </div>
                                            {error && (
                                                <p className="text-red-600 text-xs font-medium mt-2 flex items-center gap-1.5">
                                                    <span className="icon-circle-alert"></span>
                                                    <span>{error}</span>
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <div className="text-xs font-semibold text-slate-600 mb-2">Quick Denominations</div>
                                            <div className="grid grid-cols-3 gap-2.5">
                                                {[100, 200, 500, 1000, 2000].map((amt) => (
                                                    <button
                                                        key={amt}
                                                        type="button"
                                                        onClick={() => handleQuickCash(amt)}
                                                        className="min-h-[44px] px-4 py-2 bg-white border border-slate-200 rounded-xl text-base font-bold font-checkout-mono tabular-nums text-slate-800 hover:border-emerald-600 hover:bg-emerald-50/40 transition-colors"
                                                    >
                                                        {amt.toLocaleString()}
                                                    </button>
                                                ))}
                                                <button
                                                    type="button"
                                                    onClick={() => handleQuickCash(Math.ceil(finalTotal))}
                                                    className="min-h-[44px] px-4 py-2 bg-slate-900 border border-slate-900 rounded-xl text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                                                >
                                                    Exact ({Math.ceil(finalTotal).toLocaleString()})
                                                </button>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between px-4 py-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl text-sm">
                                            <span className="text-slate-700 font-medium">
                                                {balance >= 0 ? 'Customer Change Due' : 'Balance Remaining'}
                                            </span>
                                            <span className={`font-checkout-mono tabular-nums font-bold text-base ${balance >= 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                                                {fmt(Math.abs(balance))}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 pt-4 border-t border-slate-200 shrink-0">
                                        <button
                                            type="button"
                                            onClick={onCancel}
                                            className="min-h-[48px] px-6 py-3 rounded-xl font-semibold text-sm text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleCashConfirm}
                                            disabled={finalTotal > 0 && (!amountTendered || parseFloat(amountTendered) < finalTotal)}
                                            className={`flex-1 min-h-[48px] px-6 py-3 rounded-xl font-semibold text-sm text-white transition-all disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed flex items-center justify-center gap-2 whitespace-nowrap ${channelTheme.cta}`}
                                        >
                                            <div className="icon-circle-check text-base"></div>
                                            <span>Complete Cash Payment · {fmt(finalTotal)}</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* M-PESA WORKSPACE */}
                            {selectedMethod === 'mpesa' && (
                                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                                    {/* Toolbar: Sub-tabs + Printer & Till Settings */}
                                    {mpesaStatus === 'idle' && (
                                        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4 shrink-0">
                                            <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                                                <button
                                                    type="button"
                                                    onClick={() => { setMpesaViewTab('stk'); setError(''); }}
                                                    className={`min-h-[36px] px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                                                        mpesaViewTab === 'stk'
                                                            ? 'bg-white text-slate-900 shadow-sm'
                                                            : 'text-slate-600 hover:text-slate-900'
                                                    }`}
                                                >
                                                    <div className="icon-smartphone text-xs"></div>
                                                    <span>STK Push</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => { setMpesaViewTab('sms'); setError(''); }}
                                                    className={`min-h-[36px] px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                                                        mpesaViewTab === 'sms'
                                                            ? 'bg-white text-slate-900 shadow-sm'
                                                            : 'text-slate-600 hover:text-slate-900'
                                                    }`}
                                                >
                                                    <div className="icon-receipt text-xs"></div>
                                                    <span>Verify SMS Code</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => { setMpesaViewTab('c2b'); setError(''); }}
                                                    className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                                                        mpesaViewTab === 'c2b'
                                                            ? 'bg-emerald-700 text-white shadow-sm'
                                                            : 'text-slate-600 hover:text-slate-900'
                                                    }`}
                                                >
                                                    <div className="icon-zap text-xs"></div>
                                                    <span>Till Auto-Match</span>
                                                </button>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={handleToggleAutoPrint}
                                                    className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                                                        autoPrintThermal
                                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                                    }`}
                                                    title="Automatically trigger thermal print job when STK push confirms Success"
                                                >
                                                    <div className="icon-printer text-xs"></div>
                                                    <span>Auto-Print: {autoPrintThermal ? 'On' : 'Off'}</span>
                                                </button>

                                                {printerStatus.serialSupported && (
                                                    <button
                                                        type="button"
                                                        onClick={handleConnectThermalPrinter}
                                                        className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                                                            printerStatus.serialConnected
                                                                ? 'bg-slate-900 border-slate-900 text-white'
                                                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                                        }`}
                                                        title="Pair direct USB/Serial ESC-POS thermal printer"
                                                    >
                                                        <div className="icon-usb text-xs"></div>
                                                        <span>{printerStatus.serialConnected ? 'USB Thermal Ready' : 'Pair Thermal'}</span>
                                                    </button>
                                                )}

                                                {mpesaViewTab === 'stk' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowConfigDrawer(!showConfigDrawer)}
                                                        className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                                                            showConfigDrawer
                                                                ? 'bg-slate-900 border-slate-900 text-white'
                                                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                                        }`}
                                                    >
                                                        <div className="icon-settings text-xs"></div>
                                                        <span>Till {activeTillDisplay}</span>
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* TAB A: STK PUSH */}
                                    {mpesaViewTab === 'stk' && mpesaStatus === 'idle' && (
                                        <div className="flex-1 flex flex-col justify-between overflow-y-auto custom-scrollbar pr-1 gap-4">
                                            <div className="space-y-4">
                                                {/* Error Diagnostic Banner */}
                                                {error && (
                                                    <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs space-y-2.5">
                                                        <div className="flex items-start gap-2">
                                                            <div className="icon-circle-alert text-base shrink-0 mt-0.5 text-red-600"></div>
                                                            <span className="font-semibold leading-relaxed">{error}</span>
                                                        </div>
                                                        {isShortcodeConfigError && (
                                                            <div className="pt-2 border-t border-red-200 space-y-2">
                                                                <p className="text-slate-700 leading-relaxed">
                                                                    {error.includes('Merchant does not exist')
                                                                        ? `Safaricom rejected BusinessShortCode=${storeNumber.trim() || mpesaShortCode} / PartyB=${tillNumber.trim() || mpesaShortCode}. Ensure Store is ${mpesaShortCode} and Till is 1878889.`
                                                                        : `Ensure Store Number (${mpesaShortCode}) and counter Till Number (${activeTillDisplay}) match Safaricom *234# Store Details.`}
                                                                </p>
                                                                <div className="flex flex-wrap gap-2">
                                                                    {(storeNumber || tillNumber) && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                const prevStore = storeNumber.trim() || mpesaShortCode;
                                                                                const prevTill = tillNumber.trim() || mpesaShortCode;
                                                                                setStoreNumber(prevTill);
                                                                                setTillNumber(prevStore);
                                                                                localStorage.setItem('pos_mpesa_store_num', prevTill);
                                                                                localStorage.setItem('pos_mpesa_till_num', prevStore);
                                                                                setError('');
                                                                            }}
                                                                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold whitespace-nowrap"
                                                                        >
                                                                            Swap Store &amp; Till
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            localStorage.removeItem('pos_mpesa_store_num');
                                                                            localStorage.removeItem('pos_mpesa_till_num');
                                                                            fetch('/api/mpesa/status')
                                                                                .then(r => r.json())
                                                                                .then(data => {
                                                                                    setStoreNumber(data?.storeNumber || '1404688');
                                                                                    setTillNumber(data?.tillNumber || '1878889');
                                                                                })
                                                                                .catch(() => {
                                                                                    setStoreNumber('1404688');
                                                                                    setTillNumber('1878889');
                                                                                });
                                                                            setError('');
                                                                        }}
                                                                        className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold whitespace-nowrap"
                                                                    >
                                                                        Reset Defaults
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Collapsible Store / Till Configuration */}
                                                {showConfigDrawer && (
                                                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                                                        <div className="flex items-center justify-between gap-3">
                                                            <span className="text-xs font-semibold text-slate-800">Channel &amp; Shortcode Setup</span>
                                                            <div className="inline-flex bg-white p-0.5 rounded-lg border border-slate-200">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setMpesaChannel('till')}
                                                                    className={`px-3 py-1 rounded text-xs font-semibold whitespace-nowrap ${
                                                                        mpesaChannel === 'till' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                                                                    }`}
                                                                >
                                                                    Buy Goods
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setMpesaChannel('paybill')}
                                                                    className={`px-3 py-1 rounded text-xs font-semibold whitespace-nowrap ${
                                                                        mpesaChannel === 'paybill' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                                                                    }`}
                                                                >
                                                                    Paybill
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {mpesaChannel === 'till' && (
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                                <div>
                                                                    <label className="block text-xs font-medium text-slate-600 mb-1">
                                                                        Store / HO Number (BusinessShortCode)
                                                                    </label>
                                                                    <input
                                                                        type="text"
                                                                        value={storeNumber}
                                                                        onChange={(e) => {
                                                                            setStoreNumber(e.target.value);
                                                                            localStorage.setItem('pos_mpesa_store_num', e.target.value);
                                                                        }}
                                                                        placeholder={`Store: ${mpesaShortCode}`}
                                                                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-checkout-mono font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="block text-xs font-medium text-slate-600 mb-1">
                                                                        Buy Goods Till Number (PartyB)
                                                                    </label>
                                                                    <input
                                                                        type="text"
                                                                        value={tillNumber}
                                                                        onChange={(e) => {
                                                                            setTillNumber(e.target.value);
                                                                            localStorage.setItem('pos_mpesa_till_num', e.target.value);
                                                                        }}
                                                                        placeholder="1878889"
                                                                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-checkout-mono font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                                                                    />
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Payer Name */}
                                                <div>
                                                    <label htmlFor="mpesa-payer-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                                                        Payer Name
                                                    </label>
                                                    <div className="relative">
                                                        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 icon-user text-base"></div>
                                                        <input
                                                            id="mpesa-payer-name"
                                                            type="text"
                                                            value={payerName}
                                                            onChange={(e) => setPayerName(e.target.value)}
                                                            placeholder="Walk-in Customer"
                                                            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none transition-colors"
                                                        />
                                                    </div>
                                                </div>

                                                {/* Customer Mobile Number */}
                                                <div>
                                                    <label htmlFor="mpesa-phone-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                                                        Customer Safaricom Mobile Number
                                                    </label>
                                                    <div className="relative">
                                                        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-600 icon-smartphone text-lg"></div>
                                                        <input
                                                            id="mpesa-phone-input"
                                                            type="tel"
                                                            inputMode="tel"
                                                            value={phoneNumber}
                                                            onChange={(e) => {
                                                                setError('');
                                                                setPhoneNumber(e.target.value);
                                                            }}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter') {
                                                                    e.preventDefault();
                                                                    handleSTKPush();
                                                                }
                                                            }}
                                                            className="w-full pl-11 pr-14 py-3.5 bg-slate-50 border border-slate-300 rounded-xl text-2xl font-bold font-checkout-mono tracking-wide text-slate-900 focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none transition-colors"
                                                            placeholder="0712 345 678"
                                                            autoFocus
                                                        />
                                                        {phoneNumber && phoneNumber.length > 2 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setPhoneNumber('07')}
                                                                aria-label="Clear phone number"
                                                                className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors"
                                                            >
                                                                <div className="icon-x text-sm"></div>
                                                            </button>
                                                        )}
                                                    </div>
                                                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                                                        <span>Supports 07XX, 01XX, or 2547XX</span>
                                                        <span aria-hidden="true">·</span>
                                                        <span>Customer must unlock phone screen to enter M-Pesa PIN</span>
                                                    </div>
                                                </div>

                                                {/* Clean Payment Dispatch Summary Grid */}
                                                <div className="grid grid-cols-3 gap-4 p-4 bg-emerald-50 border border-emerald-200/80 rounded-xl">
                                                    <div className="min-w-0">
                                                        <div className="text-xs text-slate-500 mb-0.5">Merchant</div>
                                                        <div className="text-sm font-bold text-slate-900 truncate">{merchantName}</div>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="text-xs text-slate-500 mb-0.5">Account No.</div>
                                                        <div className="text-sm font-bold font-checkout-mono text-slate-900 truncate">{activeAccountDisplay}</div>
                                                    </div>
                                                    <div className="min-w-0 text-right">
                                                        <div className="text-xs text-slate-500 mb-0.5">Charge Amount</div>
                                                        <div className="text-sm font-bold font-checkout-mono text-emerald-700">KES {roundedKesAmount.toLocaleString()}</div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Bottom Primary CTA */}
                                            <div className="flex items-center gap-3 pt-4 border-t border-slate-200 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={onCancel}
                                                    className="min-h-[48px] px-5 py-3 rounded-xl font-semibold text-sm text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleSTKPush()}
                                                    className={`flex-1 min-h-[48px] px-6 py-3 text-white rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${channelTheme.cta}`}
                                                >
                                                    <div className="icon-send text-base"></div>
                                                    <span>Send STK Push · KES {roundedKesAmount.toLocaleString()}</span>
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* TAB C: INCOMING C2B TILL AUTO-MATCH */}
                                    {mpesaViewTab === 'c2b' && mpesaStatus === 'idle' && (
                                        <div className="flex-1 flex flex-col gap-3 overflow-y-auto custom-scrollbar pr-1">
                                            <div className="bg-slate-900 text-white rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <div className="text-xs font-extrabold">Live M-Pesa Till Auto-Match Feed</div>
                                                    <div className="text-[11px] text-slate-300 font-checkout-mono">Target: KES {roundedKesAmount.toLocaleString()} · Till {activeTillDisplay}</div>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <button type="button" onClick={handleSimulateC2bPayment} className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer">
                                                        + Log Test Payment
                                                    </button>
                                                    <button type="button" onClick={fetchC2bFeed} className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[11px] font-bold cursor-pointer">
                                                        {c2bLoading ? '...' : 'Refresh'}
                                                    </button>
                                                </div>
                                            </div>
                                            {c2bStatusMsg && (
                                                <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800">{c2bStatusMsg}</div>
                                            )}
                                            <div className="border border-slate-200 rounded-xl overflow-hidden">
                                                <table className="w-full text-xs pos-dense">
                                                    <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                                                        <tr>
                                                            <th className="px-3 text-left">Receipt #</th>
                                                            <th className="px-3 text-left">Payer / Phone</th>
                                                            <th className="px-3 text-right">Amount</th>
                                                            <th className="px-3 text-right">Action</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {c2bFeed.filter(ev => ev.status !== 'matched').map(ev => {
                                                            const exact = Math.abs(Number(ev.amount) - roundedKesAmount) < 1;
                                                            return (
                                                                <tr key={ev.receiptNo} className={exact ? 'bg-emerald-50' : ''}>
                                                                    <td className="px-3 font-checkout-mono font-bold text-slate-900">
                                                                        {ev.receiptNo}
                                                                        {exact && <span className="ml-1.5 px-1.5 py-0.5 bg-emerald-700 text-white rounded text-[9px] font-bold">EXACT</span>}
                                                                    </td>
                                                                    <td className="px-3 text-slate-700">{ev.payerName} <span className="text-[10px] font-checkout-mono text-slate-400">{ev.phone}</span></td>
                                                                    <td className="px-3 text-right font-checkout-mono font-bold text-slate-900">KES {Number(ev.amount).toLocaleString()}</td>
                                                                    <td className="px-3 text-right">
                                                                        <button type="button" onClick={() => handleMatchC2bEvent(ev)} className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-[11px] font-bold cursor-pointer">
                                                                            Match &amp; Finish
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                        {c2bFeed.filter(ev => ev.status !== 'matched').length === 0 && (
                                                            <tr><td colSpan={4} className="py-6 text-center text-slate-400">No unmatched incoming M-Pesa Till payments yet. Use &ldquo;Log Test Payment&rdquo; or connect Daraja C2B webhook.</td></tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    {/* TAB B: VERIFY SMS CODE */}
                                    {mpesaViewTab === 'sms' && mpesaStatus === 'idle' && (
                                        <div className="flex-1 flex flex-col justify-between overflow-y-auto custom-scrollbar pr-1 gap-4">
                                            <div className="space-y-4">
                                                <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-4 space-y-2.5">
                                                    <div className="text-xs font-semibold text-slate-800">Direct Lipa na M-Pesa Payment</div>
                                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
                                                        <div>
                                                            <div className="text-slate-500">Menu</div>
                                                            <div className="font-semibold text-slate-900">Buy Goods</div>
                                                        </div>
                                                        <div>
                                                            <div className="text-slate-500">Merchant</div>
                                                            <div className="font-semibold text-slate-900">{merchantName}</div>
                                                        </div>
                                                        <div>
                                                            <div className="text-slate-500">Till Number</div>
                                                            <div className="font-bold font-checkout-mono text-emerald-700">{activeTillDisplay}</div>
                                                        </div>
                                                        <div>
                                                            <div className="text-slate-500">Amount</div>
                                                            <div className="font-bold font-checkout-mono text-slate-900">KES {roundedKesAmount.toLocaleString()}</div>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                    <div>
                                                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payer Name</label>
                                                        <input
                                                            type="text"
                                                            value={payerName}
                                                            onChange={(e) => setPayerName(e.target.value)}
                                                            placeholder="Walk-in Customer"
                                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">Customer Mobile Number</label>
                                                        <input
                                                            type="tel"
                                                            value={phoneNumber}
                                                            onChange={(e) => setPhoneNumber(e.target.value)}
                                                            placeholder="0712 345 678"
                                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-checkout-mono font-semibold text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                                        />
                                                    </div>
                                                </div>

                                                <form id="manual-sms-form" onSubmit={handleConfirmManualCode} className="space-y-2">
                                                    <label className="block text-xs font-semibold text-slate-700">
                                                        Customer M-Pesa Confirmation SMS Code
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={manualCodeInput}
                                                        onChange={(e) => setManualCodeInput(e.target.value.toUpperCase())}
                                                        placeholder="e.g. TK72A01234"
                                                        className="w-full px-4 py-3.5 bg-slate-50 border border-slate-300 rounded-xl text-xl font-bold font-checkout-mono text-slate-900 tracking-widest uppercase focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                                                        autoFocus
                                                    />
                                                    <p className="text-xs text-slate-500">Enter the 10-character transaction code from the customer's confirmation SMS.</p>
                                                </form>
                                            </div>

                                            <div className="flex items-center gap-3 pt-4 border-t border-slate-200 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const sampleCode = 'MP' + Math.random().toString(36).substring(2, 10).toUpperCase();
                                                        setManualCodeInput(sampleCode);
                                                    }}
                                                    className="min-h-[48px] px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap"
                                                >
                                                    Sample Code
                                                </button>
                                                <button
                                                    type="submit"
                                                    form="manual-sms-form"
                                                    className={`flex-1 min-h-[48px] px-5 py-3 text-white rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap ${channelTheme.cta}`}
                                                >
                                                    <div className="icon-circle-check text-base"></div>
                                                    <span>Verify &amp; Complete Sale</span>
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* SENDING STATE */}
                                    {mpesaStatus === 'sending' && (
                                        <div className="flex-1 flex flex-col justify-center gap-4 overflow-y-auto custom-scrollbar pr-1">
                                            <PaymentProgress
                                                stage="sending"
                                                elapsedSeconds={0}
                                                maxSeconds={90}
                                                phoneNumber={phoneNumber}
                                                amount={roundedKesAmount}
                                                merchantName={merchantName}
                                                accountReference={activeAccountDisplay}
                                                statusMessage={mpesaMessage}
                                            />
                                            <div className="flex justify-end">
                                                <button
                                                    type="button"
                                                    onClick={() => setMpesaStatus('idle')}
                                                    className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                                                >
                                                    Cancel Wait
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* PENDING HANDSET ENTRY STATE */}
                                    {mpesaStatus === 'pending' && (
                                        <div className="flex-1 flex flex-col justify-between overflow-y-auto custom-scrollbar pr-1 gap-4">
                                            <div className="space-y-4">
                                                <PaymentProgress
                                                    stage="pending"
                                                    elapsedSeconds={mpesaElapsed}
                                                    maxSeconds={90}
                                                    phoneNumber={phoneNumber}
                                                    amount={roundedKesAmount}
                                                    merchantName={merchantName}
                                                    accountReference={activeAccountDisplay}
                                                    statusMessage={mpesaMessage}
                                                />

                                                {showTroubleshoot && (
                                                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 space-y-1.5">
                                                        <div className="font-semibold text-slate-800">Handset Troubleshooting</div>
                                                        <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                                                            <li>Keep the customer phone screen awake and unlocked.</li>
                                                            <li>Dial <strong>*334#</strong> once to clear a stalled SIM Toolkit prompt queue.</li>
                                                            <li>Dual-SIM devices require the Safaricom line in SIM Slot 1.</li>
                                                        </ul>
                                                    </div>
                                                )}
                                            </div>

                                            {showManualCode ? (
                                                <form onSubmit={handleConfirmManualCode} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="text"
                                                            placeholder="e.g. SJ82KA91B3"
                                                            value={manualCodeInput}
                                                            onChange={(e) => setManualCodeInput(e.target.value)}
                                                            className="flex-1 px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-checkout-mono font-bold uppercase outline-none focus:border-emerald-600"
                                                            autoFocus
                                                        />
                                                        <button
                                                            type="submit"
                                                            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold whitespace-nowrap"
                                                        >
                                                            Verify SMS
                                                        </button>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowManualCode(false)}
                                                        className="text-xs text-slate-600 hover:text-slate-900 underline"
                                                    >
                                                        Back to live wait
                                                    </button>
                                                </form>
                                            ) : (
                                                <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-200 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowManualCode(true)}
                                                        className="min-h-[42px] px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5"
                                                    >
                                                        <div className="icon-receipt text-xs"></div>
                                                        <span>Enter SMS Code</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const altChannel = mpesaChannel === 'till' ? 'paybill' : 'till';
                                                            setMpesaChannel(altChannel);
                                                            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
                                                            handleSTKPush(altChannel);
                                                        }}
                                                        className="min-h-[42px] px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5"
                                                    >
                                                        <div className="icon-refresh-cw text-xs"></div>
                                                        <span>Retry as {mpesaChannel === 'till' ? 'Paybill' : 'Till'}</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={handleSimulateApproval}
                                                        className="min-h-[42px] px-3.5 py-2 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold whitespace-nowrap"
                                                    >
                                                        Dev Approve
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowTroubleshoot(!showTroubleshoot)}
                                                        className="min-h-[42px] px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-xs font-semibold whitespace-nowrap"
                                                    >
                                                        {showTroubleshoot ? 'Hide Help' : 'Phone Help'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
                                                            setMpesaStatus('idle');
                                                        }}
                                                        className="ml-auto min-h-[42px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold whitespace-nowrap"
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* TIMEOUT STATE */}
                                    {mpesaStatus === 'timeout' && (
                                        <div className="flex-1 flex flex-col items-center justify-center text-center py-6 space-y-4">
                                            <div className="w-12 h-12 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl flex items-center justify-center text-2xl">
                                                <div className="icon-clock"></div>
                                            </div>
                                            <div>
                                                <h3 className="text-base font-bold text-slate-900">Request Timed Out</h3>
                                                <p className="text-xs text-slate-500 mt-1 max-w-sm">{error || 'Customer did not enter their M-Pesa PIN within 90 seconds.'}</p>
                                            </div>
                                            <div className="flex gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => handleSTKPush()}
                                                    className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold whitespace-nowrap"
                                                >
                                                    Retry STK Push
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => { setMpesaStatus('idle'); setMpesaViewTab('sms'); }}
                                                    className="min-h-[44px] px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold whitespace-nowrap"
                                                >
                                                    Verify SMS Instead
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* CARD WORKSPACE */}
                            {selectedMethod === 'card' && (
                                <div className="flex-1 flex flex-col justify-between gap-5 overflow-y-auto custom-scrollbar pr-1">
                                    <div className="space-y-4">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payer Name</label>
                                                <input
                                                    type="text"
                                                    value={payerName}
                                                    onChange={(e) => setPayerName(e.target.value)}
                                                    placeholder="Walk-in Customer"
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 outline-none"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mobile Number (Optional)</label>
                                                <input
                                                    type="tel"
                                                    value={phoneNumber === '07' ? '' : phoneNumber}
                                                    onChange={(e) => setPhoneNumber(e.target.value)}
                                                    placeholder="0712 345 678"
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-checkout-mono font-semibold text-slate-900 focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 outline-none"
                                                />
                                            </div>
                                        </div>

                                        <div className="bg-indigo-50 border border-indigo-200/80 rounded-2xl p-5 text-center space-y-2.5">
                                            <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/20">
                                                <div className="icon-credit-card text-xl"></div>
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-base text-slate-900">Card Terminal Ready</h3>
                                                <p className="text-xs text-slate-600 mt-0.5">
                                                    Tap, insert, or swipe Visa / Mastercard on the PDQ terminal for{' '}
                                                    <strong className="font-checkout-mono tabular-nums text-indigo-700">{fmt(finalTotal)}</strong>
                                                </p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Card Last 4 Digits (Optional)</label>
                                                <input
                                                    type="text"
                                                    maxLength={4}
                                                    inputMode="numeric"
                                                    value={cardLast4}
                                                    onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                                    placeholder="e.g. 4821"
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-checkout-mono font-bold text-slate-900 focus:bg-white focus:border-indigo-600 outline-none"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">PDQ Auth / RRN Code (Optional)</label>
                                                <input
                                                    type="text"
                                                    value={cardAuthCode}
                                                    onChange={(e) => setCardAuthCode(e.target.value.toUpperCase())}
                                                    placeholder="e.g. AUTH98412"
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-checkout-mono font-bold uppercase text-slate-900 focus:bg-white focus:border-indigo-600 outline-none"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 pt-4 border-t border-slate-200 shrink-0">
                                        <button
                                            type="button"
                                            onClick={onCancel}
                                            className="min-h-[48px] px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold whitespace-nowrap"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleCardConfirm}
                                            className={`flex-1 min-h-[48px] px-6 py-3 text-white rounded-xl text-sm font-semibold transition-all whitespace-nowrap flex items-center justify-center gap-2 ${channelTheme.cta}`}
                                        >
                                            <div className="icon-circle-check text-base"></div>
                                            <span>Confirm Card Payment · {fmt(finalTotal)}</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* BANK TRANSFER WORKSPACE */}
                            {selectedMethod === 'bank' && (
                                <div className="flex-1 flex flex-col justify-between gap-5 overflow-y-auto custom-scrollbar pr-1">
                                    <div className="space-y-4">
                                        <div className="bg-teal-50/70 border border-teal-200/80 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                            <div>
                                                <div className="text-slate-500">Account Name</div>
                                                <div className="font-bold text-slate-900 mt-0.5">{merchantName}</div>
                                            </div>
                                            <div>
                                                <div className="text-slate-500">Settlement Channel</div>
                                                <div className="font-bold font-checkout-mono text-teal-800 mt-0.5">PesaLink / EFT / RTGS</div>
                                            </div>
                                            <div className="sm:text-right">
                                                <div className="text-slate-500">Amount Due</div>
                                                <div className="font-bold font-checkout-mono tabular-nums text-teal-700 text-sm mt-0.5">{fmt(finalTotal)}</div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Remitting Bank</label>
                                                <select
                                                    value={bankName}
                                                    onChange={(e) => setBankName(e.target.value)}
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-teal-600 outline-none"
                                                >
                                                    <option value="Equity Bank Kenya">Equity Bank Kenya</option>
                                                    <option value="KCB Bank Kenya">KCB Bank Kenya</option>
                                                    <option value="Co-operative Bank">Co-operative Bank</option>
                                                    <option value="NCBA Bank">NCBA Bank</option>
                                                    <option value="Absa Bank Kenya">Absa Bank Kenya</option>
                                                    <option value="Stanbic Bank Kenya">Stanbic Bank Kenya</option>
                                                    <option value="I&M Bank">I&amp;M Bank</option>
                                                    <option value="DTB Kenya">Diamond Trust Bank (DTB)</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payer / Company Name</label>
                                                <input
                                                    type="text"
                                                    value={payerName}
                                                    onChange={(e) => setPayerName(e.target.value)}
                                                    placeholder="Walk-in / Corporate Client"
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-teal-600 outline-none"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="block text-xs font-semibold text-slate-700">
                                                    Bank Transfer Reference / EFT Slip Code
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setError('');
                                                        setBankReference('EFT' + Date.now().toString().slice(-8));
                                                    }}
                                                    className="text-xs font-semibold text-teal-700 hover:underline"
                                                >
                                                    Auto-Generate Ref
                                                </button>
                                            </div>
                                            <input
                                                type="text"
                                                value={bankReference}
                                                onChange={(e) => { setError(''); setBankReference(e.target.value.toUpperCase()); }}
                                                placeholder="e.g. EFT26120988A or FT26344001"
                                                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-300 rounded-xl text-lg font-bold font-checkout-mono uppercase tracking-wide text-slate-900 focus:bg-white focus:border-teal-600 focus:ring-1 focus:ring-teal-600 outline-none"
                                                autoFocus
                                            />
                                        </div>

                                        {error && (
                                            <p className="text-rose-600 text-xs font-semibold flex items-center gap-1.5">
                                                <span className="icon-circle-alert"></span>
                                                <span>{error}</span>
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-3 pt-4 border-t border-slate-200 shrink-0">
                                        <button
                                            type="button"
                                            onClick={onCancel}
                                            className="min-h-[48px] px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold whitespace-nowrap"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleBankConfirm}
                                            className={`flex-1 min-h-[48px] px-6 py-3 text-white rounded-xl text-sm font-semibold transition-all whitespace-nowrap flex items-center justify-center gap-2 ${channelTheme.cta}`}
                                        >
                                            <div className="icon-circle-check text-base"></div>
                                            <span>Confirm Bank Settlement · {fmt(finalTotal)}</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* SPLIT PAYMENT WORKSPACE (CASH + M-PESA + CARD) */}
                            {selectedMethod === 'split' && (
                                <div className="flex-1 flex flex-col justify-between gap-4 overflow-y-auto custom-scrollbar pr-1">
                                    {mpesaStatus === 'sending' || mpesaStatus === 'pending' ? (
                                        <div className="space-y-4">
                                            <PaymentProgress
                                                stage={mpesaStatus}
                                                elapsedSeconds={mpesaElapsed}
                                                maxSeconds={90}
                                                phoneNumber={phoneNumber}
                                                amount={Math.max(1, Math.round(splitMpesaVal))}
                                                merchantName={merchantName}
                                                accountReference={activeAccountDisplay}
                                                statusMessage={mpesaMessage}
                                            />
                                            <div className="flex flex-wrap gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => finalizeSplitPayment('MP' + Math.floor(10000000 + Math.random() * 90000000), phoneNumber)}
                                                    className="min-h-[40px] px-4 py-2 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold"
                                                >
                                                    Dev Approve M-Pesa Leg
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
                                                        setMpesaStatus('idle');
                                                    }}
                                                    className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                                                >
                                                    Cancel Wait
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="space-y-4">
                                                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                                                    <div>
                                                        <div className="text-xs font-semibold text-slate-500">Allocated vs Total Due</div>
                                                        <div className="text-sm font-extrabold font-checkout-mono text-slate-900 mt-0.5">
                                                            {fmt(splitAllocated)} / {fmt(finalTotal)}
                                                            {!splitBalanced && (
                                                                <span className="ml-2 text-amber-700">
                                                                    ({splitAllocated > finalTotal ? `Over by ${fmt(splitAllocated - finalTotal)}` : `Remaining ${fmt(splitRemaining)}`})
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const half = Math.round((finalTotal / 2) * 100) / 100;
                                                            const rest = Math.round((finalTotal - half) * 100) / 100;
                                                            setSplitCash(String(half));
                                                            setSplitMpesa(String(rest));
                                                            setSplitCard('');
                                                            setError('');
                                                        }}
                                                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap"
                                                    >
                                                        50% Cash + 50% M-Pesa
                                                    </button>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                    <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 space-y-2">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-xs font-bold text-amber-900">Cash Portion</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setSplitCash(String(Math.max(0, Math.round((finalTotal - splitMpesaVal - splitCardVal) * 100) / 100)))}
                                                                className="text-[11px] font-semibold text-amber-800 hover:underline"
                                                            >
                                                                Fill Rest
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step="any"
                                                            value={splitCash}
                                                            onChange={(e) => { setError(''); setSplitCash(e.target.value); }}
                                                            placeholder="0.00"
                                                            className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg font-checkout-mono font-bold text-slate-900 text-sm focus:outline-none focus:border-amber-600"
                                                        />
                                                    </div>

                                                    <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-xs font-bold text-emerald-900">M-Pesa Portion</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setSplitMpesa(String(Math.max(0, Math.round((finalTotal - splitCashVal - splitCardVal) * 100) / 100)))}
                                                                className="text-[11px] font-semibold text-emerald-800 hover:underline"
                                                            >
                                                                Fill Rest
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step="any"
                                                            value={splitMpesa}
                                                            onChange={(e) => { setError(''); setSplitMpesa(e.target.value); }}
                                                            placeholder="0.00"
                                                            className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg font-checkout-mono font-bold text-slate-900 text-sm focus:outline-none focus:border-emerald-600"
                                                        />
                                                    </div>

                                                    <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-xs font-bold text-indigo-900">Card Portion</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setSplitCard(String(Math.max(0, Math.round((finalTotal - splitCashVal - splitMpesaVal) * 100) / 100)))}
                                                                className="text-[11px] font-semibold text-indigo-800 hover:underline"
                                                            >
                                                                Fill Rest
                                                            </button>
                                                        </div>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step="any"
                                                            value={splitCard}
                                                            onChange={(e) => { setError(''); setSplitCard(e.target.value); }}
                                                            placeholder="0.00"
                                                            className="w-full px-3 py-2 bg-white border border-indigo-300 rounded-lg font-checkout-mono font-bold text-slate-900 text-sm focus:outline-none focus:border-indigo-600"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                    <div>
                                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Payer Name</label>
                                                        <input
                                                            type="text"
                                                            value={payerName}
                                                            onChange={(e) => setPayerName(e.target.value)}
                                                            placeholder="Walk-in Customer"
                                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-semibold text-slate-700 mb-1">M-Pesa Mobile (If using STK)</label>
                                                        <input
                                                            type="tel"
                                                            value={phoneNumber}
                                                            onChange={(e) => { setError(''); setPhoneNumber(e.target.value); }}
                                                            placeholder="0712 345 678"
                                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-checkout-mono text-sm font-semibold text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Or M-Pesa SMS Code</label>
                                                        <input
                                                            type="text"
                                                            value={splitMpesaCode}
                                                            onChange={(e) => setSplitMpesaCode(e.target.value.toUpperCase())}
                                                            placeholder="Optional if sending STK"
                                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-checkout-mono text-sm font-bold uppercase text-slate-900 focus:bg-white focus:border-emerald-600 outline-none"
                                                        />
                                                    </div>
                                                </div>

                                                {error && (
                                                    <p className="text-rose-600 text-xs font-semibold flex items-center gap-1.5">
                                                        <span className="icon-circle-alert"></span>
                                                        <span>{error}</span>
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-3 pt-4 border-t border-slate-200 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={onCancel}
                                                    className="min-h-[48px] px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold whitespace-nowrap"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={handleSplitConfirm}
                                                    disabled={!splitBalanced}
                                                    className={`flex-1 min-h-[48px] px-6 py-3 text-white rounded-xl text-sm font-semibold transition-all disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap flex items-center justify-center gap-2 ${channelTheme.cta}`}
                                                >
                                                    <div className="icon-split text-base"></div>
                                                    <span>
                                                        {splitMpesaVal > 0 && !splitMpesaCode.trim()
                                                            ? `Complete Split & Push STK (KES ${Math.max(1, Math.round(splitMpesaVal)).toLocaleString()})`
                                                            : `Complete Split Payment · ${fmt(finalTotal)}`}
                                                    </span>
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}

                            {/* CREDIT ACCOUNT (B2B / CUSTOMER TAB) WORKSPACE */}
                            {selectedMethod === 'credit' && (
                                <div className="flex-1 flex flex-col justify-between gap-5 overflow-y-auto custom-scrollbar pr-1">
                                    <div className="space-y-4">
                                        {customer ? (
                                            <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 space-y-2.5">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <div className="text-xs font-semibold text-sky-700">{customer.accountType || 'Retail'} Credit Account</div>
                                                        <div className="text-base font-extrabold text-slate-900">{customer.name}</div>
                                                        <div className="text-xs font-checkout-mono text-slate-500">
                                                            {customer.phone}{customer.taxPin ? ` · PIN ${customer.taxPin}` : ''}
                                                        </div>
                                                    </div>
                                                    <div className="text-right font-checkout-mono">
                                                        <div className="text-[11px] text-slate-500">Available Credit</div>
                                                        <div className="text-lg font-extrabold text-emerald-700">
                                                            {customerCreditLimit > 0 ? fmt(customerCreditAvailable) : 'Unrestricted'}
                                                        </div>
                                                        {customerCreditLimit > 0 && (
                                                            <div className="text-[10px] text-slate-500">
                                                                Used {fmt(customerCreditBalance)} / {fmt(customerCreditLimit)}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 flex items-center gap-2.5">
                                                <div className="icon-triangle-alert text-lg text-amber-700 shrink-0"></div>
                                                <div>
                                                    <div className="font-bold">Customer Account Required</div>
                                                    <div>Select or register a Retail / Wholesale B2B customer in the cart header before posting an invoice on credit.</div>
                                                </div>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payment Due Date</label>
                                                <input
                                                    type="date"
                                                    value={creditDueDate}
                                                    onChange={(e) => setCreditDueDate(e.target.value)}
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-checkout-mono font-semibold text-slate-900 focus:bg-white focus:border-sky-600 outline-none"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">LPO / Invoice Reference (Optional)</label>
                                                <input
                                                    type="text"
                                                    value={creditInvoiceNote}
                                                    onChange={(e) => setCreditInvoiceNote(e.target.value)}
                                                    placeholder="e.g. LPO-2026-088"
                                                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-checkout-mono text-slate-900 focus:bg-white focus:border-sky-600 outline-none"
                                                />
                                            </div>
                                        </div>

                                        {error && (
                                            <p className="text-rose-600 text-xs font-semibold flex items-center gap-1.5">
                                                <span className="icon-circle-alert"></span>
                                                <span>{error}</span>
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-3 pt-4 border-t border-slate-200 shrink-0">
                                        <button
                                            type="button"
                                            onClick={onCancel}
                                            className="min-h-[48px] px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold whitespace-nowrap"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleCreditConfirm}
                                            disabled={!customer}
                                            className={`flex-1 min-h-[48px] px-6 py-3 text-white rounded-xl text-sm font-semibold transition-all disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap flex items-center justify-center gap-2 ${channelTheme.cta}`}
                                        >
                                            <div className="icon-file-check text-base"></div>
                                            <span>Post Credit Invoice · {fmt(finalTotal)}</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </main>
                    </div>
                )}
            </div>
        </div>
    );
}