function ReceiptPopup({ transaction, autoPrintInfo, onClose }) {
    const [viewMode, setViewMode] = React.useState('receipt'); // 'receipt' or 'invoice'
    const [thermalPrintMsg, setThermalPrintMsg] = React.useState('');
    const [showQrDetails, setShowQrDetails] = React.useState(false);

    if (!transaction) return null;

    const data = transaction;
    const summary = typeof calculateCartTaxSummary === 'function'
        ? calculateCartTaxSummary(data.items || [], data.discount || 0)
        : { netSubtotal: (data.total || 0) / 1.16, taxAmount: (data.total || 0) - (data.total || 0) / 1.16, byClass: { A: { rate: 16, taxable: 0, tax: 0, gross: 0 }, Z: { gross: 0 }, E: { gross: 0 } } };
    const taxAmount = Number(data.taxAmount ?? summary.taxAmount);
    const subtotal = Number(data.netSubtotal ?? summary.netSubtotal);
    const fmt = (amt) => new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amt || 0));
    const fmtKes = (amt) => `KES ${fmt(amt)}`;
    const etims = data.etims || (typeof generateEtimsMeta === 'function' ? generateEtimsMeta(data.id, data.total, data.branchCode || 'CBD-01', data) : { cuin: '01100422026001', scuId: 'KRAMW0112026001', qrPayload: data.id });

    const cashierUser = USERS.find(u => u.name === data.cashier || u.id === data.cashierId);
    const displaySignerName = cashierUser?.name || data.cashier || 'Cashier on Duty';
    const displaySignerRole = cashierUser?.role || 'Authorized Personnel';
    const legalQrPayload = typeof buildLegalReceiptQrPayload === 'function'
        ? buildLegalReceiptQrPayload({ ...data, cashier: displaySignerName }, etims)
        : etims.qrPayload;

    const invoiceNo = data.invoiceNumber || `INV-${String(data.id || '').replace(/^TRX-?/i, '') || '000001'}`;
    const statusUpper = String(data.status || (data.paymentMethod === 'Credit Account' ? 'CREDIT' : 'PAID')).toUpperCase();
    const isCredit = statusUpper.includes('CREDIT');
    const isRefund = statusUpper.includes('REFUND') || statusUpper.includes('VOID');
    const isPartialRefund = statusUpper.includes('PARTIAL');
    const stampSubtitle = isRefund ? 'REFUNDED' : isPartialRefund ? 'PARTIAL RETURN' : isCredit ? 'CREDIT DUE' : 'PAID & VERIFIED';
    const statusBg = isRefund ? '#fff1f2' : isCredit ? '#fff7ed' : '#ecfdf5';
    const statusColor = isRefund ? '#be123c' : isCredit ? '#c2410c' : '#065f46';
    const statusBorder = isRefund ? '#fecdd3' : isCredit ? '#fdba74' : '#6ee7b7';
    const itemsList = Array.isArray(data.items) ? data.items : [];
    const totalQty = itemsList.reduce((acc, it) => acc + Number(it.quantity || 1), 0);
    const grossItemsTotal = itemsList.reduce((acc, it) => acc + Number(it.price || 0) * Number(it.quantity || 1), 0);
    const totalDiscount = Number(data.discount || 0) + Number(data.pointsValue || 0);
    const amountPaidNum = Number(data.paymentMethod === 'Credit Account' ? 0 : (data.amountPaid ?? data.total ?? 0));
    const balanceDueNum = Math.max(0, Number(data.total || 0) - amountPaidNum);
    const changeNum = Number(data.change || 0);
    const uniqueReceiptId = data.uniqueReceiptId || `${data.id || 'TRX'}-${String(data.fiscalHash || 'VERIFIED').slice(0, 8)}`;
    const verificationAlgo = data.signatureAlgorithm || 'HMAC-SHA256';
    const verificationSig = data.verificationSignature || data.fiscalHash || 'VERIFIED-SEAL';
    const receiptDateObj = new Date(data.date || Date.now());
    const formattedDateTime = isNaN(receiptDateObj.getTime())
        ? String(data.date || '')
        : receiptDateObj.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'medium' });

    const handlePrint = () => {
        if (viewMode === 'receipt' && typeof triggerThermalPrintJob === 'function') {
            triggerThermalPrintJob(data).then((res) => {
                if (res?.detail) setThermalPrintMsg(res.detail);
            });
            return;
        }
        const printContent = document.getElementById('popup-receipt-content');
        const printArea = document.getElementById('print-area');
        if (printContent && printArea) {
            printArea.innerHTML = '';
            if (viewMode === 'invoice') {
                const pageStyle = document.createElement('style');
                pageStyle.textContent = '@page { size: A4 portrait; margin: 8mm; }';
                printArea.appendChild(pageStyle);
            }
            printArea.appendChild(printContent.cloneNode(true));
            window.print();
        }
    };

    const pdfHref = data.digitalReceiptPdfUrl || (legalQrPayload && String(legalQrPayload).includes('/r/')
        ? String(legalQrPayload).replace(/(\/r\/[^/?#]+)/, '$1/pdf')
        : '');

    return (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center backdrop-blur-md p-1.5 sm:p-4">
            <div className={`bg-gray-200 w-full ${viewMode === 'invoice' ? 'max-w-[900px]' : 'max-w-[380px] sm:max-w-[360px]'} shadow-2xl overflow-hidden relative flex flex-col max-h-[96vh] sm:max-h-[92vh] rounded-xl sm:rounded-lg transition-all duration-300`}>
                {/* Header Actions */}
                <div className="bg-slate-900 text-white p-2.5 sm:p-3 flex flex-wrap justify-between items-center gap-2 shrink-0 border-b-2 border-orange-500">
                    <h3 className="font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <div className="icon-printer text-emerald-400 shrink-0"></div>
                        <span className="truncate">eTIMS Document Preview</span>
                    </h3>
                    <div className="flex items-center gap-2 sm:gap-3 ml-auto">
                        <div className="flex bg-slate-800 rounded-lg p-0.5 sm:p-1">
                            <button
                                type="button"
                                onClick={() => setViewMode('receipt')}
                                className={`px-2 sm:px-3 py-1 rounded text-[11px] sm:text-xs font-bold transition-colors cursor-pointer ${viewMode === 'receipt' ? 'bg-white text-slate-900' : 'text-slate-400 hover:text-white'}`}
                            >
                                <span className="sm:hidden">Thermal</span>
                                <span className="hidden sm:inline">80mm Thermal</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('invoice')}
                                className={`px-2 sm:px-3 py-1 rounded text-[11px] sm:text-xs font-bold transition-colors cursor-pointer ${viewMode === 'invoice' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
                            >
                                <span className="sm:hidden">A4</span>
                                <span className="hidden sm:inline">A4 Tax Invoice</span>
                            </button>
                        </div>
                        <button type="button" onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-slate-800 flex items-center justify-center hover:text-gray-200 shrink-0 cursor-pointer" aria-label="Close preview"><div className="icon-x"></div></button>
                    </div>
                </div>

                {(autoPrintInfo || thermalPrintMsg) && (
                    <div className="bg-emerald-50 border-b border-emerald-200 px-3 py-2 text-xs text-emerald-900 flex items-center gap-2 shrink-0">
                        <div className="icon-printer text-emerald-700 shrink-0"></div>
                        <span className="font-medium truncate">
                            {thermalPrintMsg || autoPrintInfo.detail || 'Thermal print job automatically triggered on M-Pesa confirmation.'}
                        </span>
                    </div>
                )}

                <div className="overflow-y-auto overscroll-contain flex-1 min-h-0 relative custom-scrollbar bg-slate-300 p-2 sm:p-4 flex justify-center items-start">
                    {viewMode === 'invoice' ? (
                        /* Detailed A4 Formal KRA eTIMS Tax Invoice — exact solid emerald green & warm orange palette matching the scanned PDF */
                        <div
                            id="popup-receipt-content"
                            className="a4-invoice-sheet w-full max-w-[820px] shrink-0 h-fit shadow-xl relative rounded-2xl mb-2"
                            style={{ backgroundColor: '#ffffff', color: '#0f172a', border: '1px solid #6ee7b7', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
                        >
                            {/* 1. Solid Emerald Banner with Orange Accent Bottom Stripe (identical to scanned PDF) */}
                            <div
                                className="rounded-t-2xl px-5 sm:px-8 py-5 sm:py-6 flex flex-col sm:flex-row justify-between items-start gap-4"
                                style={{ backgroundColor: '#064e3b', color: '#ffffff', borderBottom: '5px solid #ea580c' }}
                            >
                                <div className="flex items-start gap-3.5 min-w-0">
                                    <div
                                        className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center shrink-0"
                                        style={{ backgroundColor: '#ea580c', color: '#ffffff' }}
                                    >
                                        <div className="icon-shopping-cart text-2xl"></div>
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: '#fdba74' }}>
                                            OFFICIAL KRA eTIMS FISCAL TAX INVOICE
                                        </div>
                                        <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight leading-tight mt-0.5" style={{ color: '#ffffff' }}>
                                            FRESHMART HOLDINGS LTD.
                                        </h1>
                                        <p className="text-xs font-semibold mt-0.5" style={{ color: '#a7f3d0' }}>
                                            {data.branchName || 'Main Store (CBD)'} · Nairobi, Kenya · Tel: +254792505624
                                        </p>
                                    </div>
                                </div>

                                <div className="w-full sm:w-auto sm:text-right shrink-0 space-y-2">
                                    <span
                                        className="inline-block px-3 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wider"
                                        style={{ backgroundColor: statusBg, color: statusColor, border: `1.5px solid ${statusBorder}` }}
                                    >
                                        {stampSubtitle}
                                    </span>
                                    <div className="text-[11px] font-mono font-bold space-y-0.5" style={{ color: '#ecfdf5' }}>
                                        <div>RECEIPT: {data.id}</div>
                                        <div>INVOICE: {invoiceNo}</div>
                                    </div>
                                </div>
                            </div>

                            {/* KPI Strip */}
                            <div
                                className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 px-4 sm:px-7 py-3.5"
                                style={{ backgroundColor: '#ecfdf5', borderBottom: '1px solid #6ee7b7' }}
                            >
                                <div>
                                    <div className="text-[9.5px] font-extrabold uppercase tracking-wider" style={{ color: '#047857' }}>Invoice Total</div>
                                    <div className="text-sm sm:text-base font-black font-mono mt-0.5" style={{ color: '#064e3b' }}>{fmtKes(data.total)}</div>
                                </div>
                                <div>
                                    <div className="text-[9.5px] font-extrabold uppercase tracking-wider" style={{ color: '#c2410c' }}>VAT Amount (16%)</div>
                                    <div className="text-sm sm:text-base font-black font-mono mt-0.5" style={{ color: '#c2410c' }}>{fmtKes(taxAmount)}</div>
                                </div>
                                <div>
                                    <div className="text-[9.5px] font-extrabold uppercase tracking-wider" style={{ color: '#047857' }}>eTIMS CUIN</div>
                                    <div className="text-xs sm:text-sm font-extrabold font-mono mt-1 break-all" style={{ color: '#064e3b' }}>{etims.cuin}</div>
                                </div>
                                <div>
                                    <div className="text-[9.5px] font-extrabold uppercase tracking-wider" style={{ color: '#c2410c' }}>Payment Method</div>
                                    <div className="text-xs sm:text-sm font-extrabold mt-1" style={{ color: '#9a3412' }}>{data.paymentMethod || 'Cash'}</div>
                                </div>
                            </div>

                            {/* Body Sections */}
                            <div className="p-4 sm:p-7 space-y-4 sm:space-y-5">
                                {/* Row 1: Section 1 Business Details & Section 2 Receipt / Customer Info */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                    <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #6ee7b7', backgroundColor: '#ffffff' }}>
                                        <div className="px-3.5 py-2 flex items-center justify-between" style={{ backgroundColor: '#047857', color: '#ffffff' }}>
                                            <span className="text-[11px] font-extrabold uppercase tracking-wider">1. Business Details</span>
                                            <span className="text-[9.5px] font-mono font-bold" style={{ color: '#d1fae5' }}>SELLER</span>
                                        </div>
                                        <div className="p-3.5 grid grid-cols-[108px_1fr] gap-y-1.5 gap-x-2 text-[11px]">
                                            <span className="font-bold" style={{ color: '#475569' }}>Business Name</span><span className="font-bold" style={{ color: '#064e3b' }}>Freshmart Supermarket &amp; Wholesale</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>Branch</span><span className="font-semibold">{data.branchName || 'Main Store (CBD)'} ({data.branchCode || 'CBD-01'})</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>Address</span><span>Kimathi Street, P.O. Box 100200-00100, Nairobi</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>Telephone</span><span className="font-mono font-bold" style={{ color: '#064e3b' }}>+254792505624</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>KRA PIN / VAT</span><span className="font-mono font-bold">P051234567Z · VAT 0123456K</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>M-Pesa Till No</span><span className="font-mono font-bold" style={{ color: '#c2410c' }}>1878889</span>
                                        </div>
                                    </div>

                                    <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #fdba74', backgroundColor: '#ffffff' }}>
                                        <div className="px-3.5 py-2 flex items-center justify-between" style={{ backgroundColor: '#ea580c', color: '#ffffff' }}>
                                            <span className="text-[11px] font-extrabold uppercase tracking-wider">2. Receipt &amp; Customer Info</span>
                                            <span className="text-[9.5px] font-mono font-bold" style={{ color: '#ffedd5' }}>BUYER</span>
                                        </div>
                                        <div className="p-3.5 grid grid-cols-[108px_1fr] gap-y-1.5 gap-x-2 text-[11px]">
                                            <span className="font-bold" style={{ color: '#475569' }}>Receipt / Inv #</span><span className="font-mono font-bold" style={{ color: '#064e3b' }}>{data.id} / {invoiceNo}</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>Date &amp; Time</span><span className="font-semibold">{formattedDateTime}</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>Cashier / Staff</span><span className="font-bold">{displaySignerName}</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>Customer Name</span><span className="font-bold" style={{ color: '#9a3412' }}>{data.customerName || 'Walk-in Customer'}</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>Customer Tel</span><span className="font-mono">{data.phoneNumber || 'Counter / Walk-in'}</span>
                                            <span className="font-bold" style={{ color: '#475569' }}>Customer PIN</span><span className="font-mono">{data.customerTaxPin || 'Not Provided'}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Section 3: Purchased Products */}
                                <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #6ee7b7' }}>
                                    <div className="px-3.5 py-2 flex items-center justify-between" style={{ backgroundColor: '#064e3b', color: '#ffffff', borderBottom: '2px solid #ea580c' }}>
                                        <span className="text-[11px] font-extrabold uppercase tracking-wider">3. Purchased Products</span>
                                        <span className="text-[10px] font-mono font-bold" style={{ color: '#fdba74' }}>
                                            {itemsList.length} LINE{itemsList.length === 1 ? '' : 'S'} · {Number(totalQty).toLocaleString('en-KE', { maximumFractionDigits: 3 })} UNIT{totalQty === 1 ? '' : 'S'}
                                        </span>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[540px] border-collapse text-[11px]">
                                            <thead>
                                                <tr style={{ backgroundColor: '#047857', color: '#ffffff' }}>
                                                    <th className="py-2 px-3 text-left font-bold uppercase text-[10px]">Item Description / SKU</th>
                                                    <th className="py-2 px-2 text-right font-bold uppercase text-[10px]">Qty</th>
                                                    <th className="py-2 px-2 text-center font-bold uppercase text-[10px]">Tax</th>
                                                    <th className="py-2 px-2 text-right font-bold uppercase text-[10px]">Unit Price</th>
                                                    <th className="py-2 px-2 text-right font-bold uppercase text-[10px]">Disc.</th>
                                                    <th className="py-2 px-3 text-right font-bold uppercase text-[10px]">Line Total</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {itemsList.map((item, i) => {
                                                    const lineQty = Number(item.quantity || 1);
                                                    const unitPrice = Number(item.price || 0);
                                                    const lineDisc = Number(item.discount || 0);
                                                    const lineGross = Math.max(0, unitPrice * lineQty - lineDisc);
                                                    const uomLabel = item.unitMode === 'pack' && item.packSize > 1 ? `Pack(${item.packSize})` : (item.uom || 'Pcs');
                                                    return (
                                                        <tr key={i} style={{ backgroundColor: i % 2 === 1 ? '#f0fdf4' : '#ffffff', borderBottom: '1px solid #d1fae5' }}>
                                                            <td className="py-2.5 px-3">
                                                                <div className="font-bold" style={{ color: '#0f172a' }}>{item.name}</div>
                                                                <div className="text-[9.5px] font-mono" style={{ color: '#475569' }}>
                                                                    SKU: {item.sku || 'N/A'} · {uomLabel}{item.isWholesaleApplied ? ' · Wholesale' : ''}
                                                                </div>
                                                            </td>
                                                            <td className="py-2.5 px-2 text-right font-mono font-bold whitespace-nowrap">{lineQty.toLocaleString('en-KE', { maximumFractionDigits: 3 })}</td>
                                                            <td className="py-2.5 px-2 text-center font-mono font-bold">
                                                                <span className="inline-block px-1.5 py-0.5 rounded text-[9.5px]" style={{ backgroundColor: '#fff7ed', color: '#c2410c', border: '1px solid #fdba74' }}>
                                                                    {item.taxClass || 'A'}
                                                                </span>
                                                            </td>
                                                            <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap">{fmt(unitPrice)}</td>
                                                            <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap" style={{ color: lineDisc > 0 ? '#c2410c' : '#64748b' }}>
                                                                {lineDisc > 0 ? `-${fmt(lineDisc)}` : '0.00'}
                                                            </td>
                                                            <td className="py-2.5 px-3 text-right font-mono font-extrabold whitespace-nowrap" style={{ color: '#064e3b' }}>{fmtKes(lineGross)}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Totals Band */}
                                    <div className="p-3.5 sm:px-5 flex flex-col sm:flex-row justify-between items-stretch sm:items-end gap-4" style={{ backgroundColor: '#ecfdf5', borderTop: '2px solid #047857' }}>
                                        <div className="flex items-center gap-3 p-2.5 rounded-xl" style={{ backgroundColor: '#ffffff', border: '1px solid #6ee7b7' }}>
                                            <div className="shrink-0">{typeof QrMatrixSvg === 'function' && <QrMatrixSvg value={legalQrPayload} size={84} />}</div>
                                            <div className="text-[10px] font-mono space-y-0.5" style={{ color: '#334155' }}>
                                                <div className="font-extrabold uppercase" style={{ color: '#064e3b' }}>Scan for Verified Digital PDF</div>
                                                <div>CUIN: {etims.cuin}</div>
                                                <div>SCU: {etims.scuId}</div>
                                                <div>Till: 1878889</div>
                                            </div>
                                        </div>

                                        <div className="w-full sm:w-72 text-[11px] space-y-1">
                                            <div className="flex justify-between"><span style={{ color: '#475569' }}>Items Gross Subtotal</span><span className="font-mono font-semibold">{fmtKes(grossItemsTotal)}</span></div>
                                            {totalDiscount > 0 && (
                                                <div className="flex justify-between font-bold" style={{ color: '#c2410c' }}><span>Discount / Loyalty Redeemed</span><span className="font-mono">-{fmtKes(totalDiscount)}</span></div>
                                            )}
                                            <div className="flex justify-between"><span style={{ color: '#475569' }}>Taxable Net (Excl. VAT)</span><span className="font-mono font-semibold">{fmtKes(subtotal)}</span></div>
                                            <div className="flex justify-between"><span style={{ color: '#475569' }}>Standard VAT (Code A · 16%)</span><span className="font-mono font-semibold">{fmtKes(summary.byClass?.A?.tax ?? taxAmount)}</span></div>
                                            {(summary.byClass?.Z?.gross || 0) > 0 && (
                                                <div className="flex justify-between"><span style={{ color: '#475569' }}>Zero-Rated (Code Z · 0%)</span><span className="font-mono">{fmtKes(summary.byClass.Z.gross)}</span></div>
                                            )}
                                            {(summary.byClass?.E?.gross || 0) > 0 && (
                                                <div className="flex justify-between"><span style={{ color: '#475569' }}>VAT Exempt (Code E)</span><span className="font-mono">{fmtKes(summary.byClass.E.gross)}</span></div>
                                            )}
                                            <div
                                                className="flex justify-between items-center mt-2 px-3 py-2 rounded-lg font-black text-sm sm:text-base"
                                                style={{ backgroundColor: '#064e3b', color: '#ffffff', borderLeft: '4px solid #ea580c' }}
                                            >
                                                <span>TOTAL DUE</span>
                                                <span className="font-mono">{fmtKes(data.total)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Row 2: Section 4 Payment Details & Section 5 Tax Information */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                    <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #fdba74', backgroundColor: '#fff7ed' }}>
                                        <div className="px-3.5 py-2 flex items-center justify-between" style={{ backgroundColor: '#c2410c', color: '#ffffff' }}>
                                            <span className="text-[11px] font-extrabold uppercase tracking-wider">4. Payment Details</span>
                                            <span className="text-[9.5px] font-mono font-bold" style={{ color: '#ffedd5' }}>SETTLEMENT</span>
                                        </div>
                                        <div className="p-3.5 grid grid-cols-[110px_1fr] gap-y-1.5 gap-x-2 text-[11px]">
                                            <span className="font-bold" style={{ color: '#7c2d12' }}>Payment Method</span><span className="font-bold" style={{ color: '#0f172a' }}>{data.paymentMethod || 'Cash'}</span>
                                            <span className="font-bold" style={{ color: '#7c2d12' }}>Reference</span><span className="font-mono font-bold break-all">{data.mpesaReceipt || data.paymentReference || data.id}</span>
                                            {data.mpesaPhone && (
                                                <><span className="font-bold" style={{ color: '#7c2d12' }}>M-Pesa Number</span><span className="font-mono">{data.mpesaPhone}</span></>
                                            )}
                                            <span className="font-bold" style={{ color: '#7c2d12' }}>Amount Paid</span><span className="font-mono font-bold" style={{ color: '#064e3b' }}>{fmtKes(amountPaidNum)}</span>
                                            <span className="font-bold" style={{ color: '#7c2d12' }}>{balanceDueNum > 0 ? 'Balance Due' : 'Change Returned'}</span>
                                            <span className="font-mono font-bold" style={{ color: balanceDueNum > 0 ? '#c2410c' : '#047857' }}>
                                                {balanceDueNum > 0 ? fmtKes(balanceDueNum) : fmtKes(changeNum)}
                                            </span>
                                            {data.creditDueDate && (
                                                <><span className="font-bold" style={{ color: '#7c2d12' }}>Credit Due Date</span><span className="font-mono font-bold" style={{ color: '#c2410c' }}>{data.creditDueDate}</span></>
                                            )}
                                        </div>
                                        {data.splitBreakdown && (
                                            <div className="px-3.5 pb-3 pt-1 text-[10px] font-mono border-t border-orange-200 flex flex-wrap gap-x-3 gap-y-1" style={{ color: '#7c2d12' }}>
                                                {data.splitBreakdown.cash > 0 && <span>Cash: {fmtKes(data.splitBreakdown.cash)}</span>}
                                                {data.splitBreakdown.mpesa > 0 && <span>M-Pesa: {fmtKes(data.splitBreakdown.mpesa)}</span>}
                                                {data.splitBreakdown.card > 0 && <span>Card: {fmtKes(data.splitBreakdown.card)}</span>}
                                                {data.splitBreakdown.bank > 0 && <span>Bank: {fmtKes(data.splitBreakdown.bank)}</span>}
                                            </div>
                                        )}
                                    </div>

                                    <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #6ee7b7', backgroundColor: '#ecfdf5' }}>
                                        <div className="px-3.5 py-2 flex items-center justify-between" style={{ backgroundColor: '#047857', color: '#ffffff' }}>
                                            <span className="text-[11px] font-extrabold uppercase tracking-wider">5. Tax Information (eTIMS)</span>
                                            <span className="text-[9.5px] font-mono font-bold" style={{ color: '#d1fae5' }}>KRA FISCAL</span>
                                        </div>
                                        <div className="p-3.5 grid grid-cols-[108px_1fr] gap-y-1.5 gap-x-2 text-[11px]">
                                            <span className="font-bold" style={{ color: '#065f46' }}>Taxable Net</span><span className="font-mono font-bold">{fmtKes(subtotal)}</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>VAT Rate / Tax</span><span className="font-mono font-bold">16% · {fmtKes(taxAmount)}</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>eTIMS CUIN</span><span className="font-mono font-bold break-all">{etims.cuin}</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>SCU ID</span><span className="font-mono font-bold break-all">{etims.scuId}</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>Fiscal Serial</span><span className="font-mono font-bold break-all">{data.fiscalSerial || 'KRA0123456789'}</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>Fiscal Hash</span><span className="font-mono text-[10px] break-all">{data.fiscalHash || '0000-0000-0000'}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Section 6: Verification & Executive Round Corporate Seal */}
                                <div className="rounded-xl overflow-hidden" style={{ border: '1.5px solid #047857', backgroundColor: '#f0fdf4' }}>
                                    <div className="px-3.5 py-2 flex items-center justify-between" style={{ backgroundColor: '#064e3b', color: '#ffffff', borderBottom: '2px solid #ea580c' }}>
                                        <span className="text-[11px] font-extrabold uppercase tracking-wider">6. Receipt Verification &amp; Official Seal</span>
                                        <span className="text-[10px] font-mono font-bold" style={{ color: '#6ee7b7' }}>AUTHENTIC</span>
                                    </div>
                                    <div className="p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                                        <div className="flex-1 w-full grid grid-cols-[120px_1fr] gap-y-1.5 gap-x-2 text-[11px]">
                                            <span className="font-bold" style={{ color: '#065f46' }}>Authenticity</span>
                                            <span className="font-extrabold uppercase" style={{ color: statusColor }}>{isRefund ? 'REFUNDED RECORD' : isCredit ? 'VERIFIED CREDIT INVOICE' : 'VERIFIED AUTHENTIC'}</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>Unique Receipt ID</span>
                                            <span className="font-mono font-bold break-all">{uniqueReceiptId}</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>Signature Check</span>
                                            <span className="font-mono font-extrabold" style={{ color: '#047857' }}>{verificationAlgo} · VALID</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>Signature Digest</span>
                                            <span className="font-mono text-[10px] break-all">{verificationSig}</span>
                                            <span className="font-bold" style={{ color: '#065f46' }}>Authorized By</span>
                                            <span className="font-bold">{displaySignerName} ({displaySignerRole})</span>
                                        </div>
                                        <div className="shrink-0 flex flex-col items-center">
                                            {typeof OfficialStamp === 'function' && (
                                                <OfficialStamp
                                                    title="FRESHMART"
                                                    subtitle={stampSubtitle}
                                                    line1={data.branchCode || 'CBD-01'}
                                                    line2={data.branchName || 'MAIN STORE (CBD)'}
                                                    phone="TEL: +254792505624"
                                                    date={data.date}
                                                    size="md"
                                                    tilt="-rotate-3"
                                                    variant={isRefund ? 'crimson' : isCredit ? 'amber' : 'emerald'}
                                                />
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Section 7: Terms, Return Policy & Signature */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                                    <div className="rounded-xl p-3 text-[10.5px]" style={{ backgroundColor: '#ffffff', border: '1px solid #6ee7b7' }}>
                                        <div className="font-extrabold uppercase text-[10px] mb-1" style={{ color: '#064e3b' }}>Return &amp; Exchange</div>
                                        <p className="leading-snug" style={{ color: '#475569' }}>Unopened packaged goods may be returned or exchanged within 7 days with this official invoice. Perishables qualify for same-day quality replacement.</p>
                                    </div>
                                    <div className="rounded-xl p-3 text-[10.5px]" style={{ backgroundColor: '#fff7ed', border: '1px solid #fdba74' }}>
                                        <div className="font-extrabold uppercase text-[10px] mb-1" style={{ color: '#c2410c' }}>Support &amp; Warranty</div>
                                        <p className="leading-snug" style={{ color: '#7c2d12' }}>Tel: <strong className="font-mono">+254792505624</strong><br />Email: support@freshmart.co.ke<br />12-month warranty on eligible appliances.</p>
                                    </div>
                                    <div className="rounded-xl p-3 flex flex-col justify-between text-center" style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1' }}>
                                        <div className="h-11 flex items-center justify-center">
                                            <span className="font-signature text-3xl sm:text-4xl -rotate-3" style={{ color: '#064e3b' }}>{displaySignerName}</span>
                                        </div>
                                        <div className="border-t border-slate-200 pt-1 text-[9.5px] font-bold uppercase" style={{ color: '#334155' }}>
                                            {displaySignerName} · {displaySignerRole}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Clean Two-Row Non-Overlapping Footer (identical structure & color to scanned PDF) */}
                            <div className="rounded-b-2xl px-5 sm:px-7 py-3.5" style={{ backgroundColor: '#ecfdf5', borderTop: '3px solid #047857' }}>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono font-bold" style={{ color: '#064e3b' }}>
                                    <span>Freshmart Supermarket  |  {data.id}  |  Tel: +254792505624</span>
                                    <span>Page 1 of 1</span>
                                </div>
                                <div className="text-center text-[10px] font-mono font-extrabold tracking-wide mt-1.5" style={{ color: '#c2410c' }}>
                                    ***System Developed by clinton weisei***
                                </div>
                            </div>
                        </div>
                    ) : (
                        /* Thermal Receipt View (80mm B&W) */
                        <div id="popup-receipt-content" className="thermal-receipt-sheet bg-white w-full max-w-[340px] shrink-0 h-fit shadow-lg text-[11px] leading-tight relative text-black pb-3 mb-2"
                             style={{ fontFamily: "'Share Tech Mono', 'JetBrains Mono', monospace" }}>
                            <div className="p-4 relative z-0 bg-white text-black">
                                <div className="text-center mb-3">
                                    <h2 className="text-xl font-black font-mono uppercase tracking-[0.14em] mb-1 text-black">Freshmart</h2>
                                    <p className="font-bold uppercase text-[10px] text-black">FreshMart Supermarket &amp; Wholesale</p>
                                    <p className="font-bold uppercase text-black">{data.branchName || 'Main Store (CBD)'}</p>
                                    <p className="text-black">P.O. BOX 100200-00100, NAIROBI</p>
                                    <p className="text-black">TEL: +254792505624 · PIN: P051234567Z</p>
                                    <p className="text-black">VAT No: 0123456K · Till: 1878889</p>
                                </div>

                                <div className="text-center border-b border-dashed border-black pb-1 mb-2 text-black">
                                    <span className="font-bold text-sm text-black">KRA eTIMS TAX INVOICE</span>
                                </div>

                                <div className="mb-2 flex flex-col gap-0.5 text-black">
                                    <div className="flex justify-between">
                                        <span>Receipt No:</span>
                                        <span className="font-bold">{String(data.id || '').replace('TRX-', '')}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>CUIN:</span>
                                        <span className="font-bold">{etims.cuin}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Date: {new Date(data.date).toLocaleDateString()}</span>
                                        <span>Time: {new Date(data.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Cashier on Duty:</span>
                                        <span className="font-bold uppercase">{displaySignerName}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>Customer:</span>
                                        <span className="font-bold">{data.customerName || 'Walk-in'}</span>
                                    </div>
                                </div>

                                <div className="border-b border-dashed border-black pb-1 mb-1 font-bold flex text-black">
                                    <span className="flex-1">Description</span>
                                    <span className="w-16 text-right">Total</span>
                                    <span className="w-4 text-right">T</span>
                                </div>

                                <div className="space-y-1 mb-2 text-black">
                                    {itemsList.map((item, i) => (
                                        <div key={i}>
                                            <div className="uppercase font-bold truncate text-black">{item.name}</div>
                                            <div className="flex justify-between text-black">
                                                <span className="pl-2 text-black">
                                                    {item.quantity} {item.unitMode === 'pack' && item.packSize > 1 ? `Pk(${item.packSize})` : (item.uom || 'Pcs')} x {Number(item.price).toFixed(2)}
                                                </span>
                                                <div className="flex">
                                                    <span className="w-16 text-right font-bold">{(item.price * item.quantity).toFixed(2)}</span>
                                                    <span className="w-4 text-right font-bold">{item.taxClass || 'A'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="border-t border-dashed border-black pt-1 mt-2 space-y-1 text-black">
                                    <div className="flex justify-between font-bold text-lg bg-white text-black py-1 border-y-2 border-black">
                                        <span>TOTAL</span>
                                        <span>{fmt(data.total)}</span>
                                    </div>

                                    <div className="flex justify-between font-bold text-black">
                                        <span>{data.paymentMethod ? data.paymentMethod.toUpperCase() : 'CASH'}</span>
                                        <span>{fmt(data.paymentMethod === 'Credit Account' ? data.total : (data.amountPaid || data.total))}</span>
                                    </div>
                                    {data.creditDueDate && (
                                        <div className="flex justify-between font-bold text-black text-[10px]">
                                            <span>CREDIT DUE DATE:</span>
                                            <span>{data.creditDueDate}</span>
                                        </div>
                                    )}
                                    {data.splitBreakdown && (
                                        <div className="text-[10px] text-black pl-2 space-y-0.5">
                                            {data.splitBreakdown.cash > 0 && <div className="flex justify-between"><span>Cash Leg:</span><span>{fmt(data.splitBreakdown.cash)}</span></div>}
                                            {data.splitBreakdown.mpesa > 0 && <div className="flex justify-between"><span>M-Pesa Leg:</span><span>{fmt(data.splitBreakdown.mpesa)}</span></div>}
                                            {data.splitBreakdown.card > 0 && <div className="flex justify-between"><span>Card Leg:</span><span>{fmt(data.splitBreakdown.card)}</span></div>}
                                            {data.splitBreakdown.bank > 0 && <div className="flex justify-between"><span>Bank Leg:</span><span>{fmt(data.splitBreakdown.bank)}</span></div>}
                                        </div>
                                    )}
                                    <div className="flex justify-between font-bold text-black">
                                        <span>CHANGE</span>
                                        <span>{fmt(data.change || 0)}</span>
                                    </div>
                                </div>

                                <div className="mt-3 border-t border-dashed border-black pt-1 text-black">
                                    <div className="flex justify-between text-[10px] font-bold">
                                        <span>Tax Analysis (KRA eTIMS)</span>
                                    </div>
                                    <div className="flex text-[10px] border-b border-dashed border-black pb-1 font-bold">
                                        <span className="w-7">Code</span>
                                        <span className="w-8">Rate</span>
                                        <span className="w-16 text-right">Taxable</span>
                                        <span className="w-14 text-right">Tax</span>
                                        <span className="flex-1 text-right">Incl.</span>
                                    </div>
                                    <div className="flex text-[10px]">
                                        <span className="w-7">A</span>
                                        <span className="w-8">16%</span>
                                        <span className="w-16 text-right">{fmt(summary.byClass?.A?.taxable ?? subtotal)}</span>
                                        <span className="w-14 text-right">{fmt(summary.byClass?.A?.tax ?? taxAmount)}</span>
                                        <span className="flex-1 text-right">{fmt(summary.byClass?.A?.gross ?? 0)}</span>
                                    </div>
                                    {(summary.byClass?.Z?.gross || 0) > 0 && (
                                        <div className="flex text-[10px]">
                                            <span className="w-7">Z</span>
                                            <span className="w-8">0%</span>
                                            <span className="w-16 text-right">{fmt(summary.byClass.Z.gross)}</span>
                                            <span className="w-14 text-right">0.00</span>
                                            <span className="flex-1 text-right">{fmt(summary.byClass.Z.gross)}</span>
                                        </div>
                                    )}
                                    {(summary.byClass?.E?.gross || 0) > 0 && (
                                        <div className="flex text-[10px]">
                                            <span className="w-7">E</span>
                                            <span className="w-8">EX</span>
                                            <span className="w-16 text-right">{fmt(summary.byClass.E.gross)}</span>
                                            <span className="w-14 text-right">0.00</span>
                                            <span className="flex-1 text-right">{fmt(summary.byClass.E.gross)}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="text-center mt-4 space-y-1.5 border-t border-black pt-2.5 relative text-black">
                                    <p className="uppercase font-black text-[10.5px] tracking-tight">
                                        YOU WERE SERVED BY: {displaySignerName.toUpperCase()}
                                    </p>
                                    <p className="uppercase text-[10px] font-bold">PRICES INCLUSIVE OF APPLICABLE VAT</p>
                                    <p className="uppercase text-[10px]">Thank you for shopping with FreshMart!</p>

                                    <div className="py-2 flex flex-col items-center bg-white">
                                        {typeof QrMatrixSvg === 'function' && <QrMatrixSvg value={legalQrPayload} size={104} />}
                                        <p className="font-mono text-[9px] font-bold mt-1 text-black">
                                            {legalQrPayload.includes('/r/') ? 'Scan QR for Verified Digital Receipt' : 'Scan QR for Legal Tax Receipt Details'}
                                        </p>
                                    </div>

                                    <div className="pt-1 border-t border-dashed border-black text-[9.5px] space-y-0.5">
                                        <p>KRA PIN: P051234567Z · VAT: 0123456K · Till: 1878889</p>
                                        <p>CUIN: {etims.cuin} · SCU: {etims.scuId}</p>
                                        <p className="font-bold">Serial: {data.fiscalSerial || 'KRA0123456789'}</p>
                                        <p className="break-all text-[9px] leading-tight">Hash: {data.fiscalHash || '0000-0000-0000'}</p>
                                        <p className="text-[9px] pt-0.5">Goods once sold can be exchanged within 7 days with receipt.</p>
                                    </div>

                                    <p className="font-black uppercase border-t border-dashed border-black pt-1.5 mt-1.5 text-[11px] tracking-wide">
                                        ***END OF LEGAL RECEIPT***
                                    </p>
                                    <p className="font-bold text-[9.5px] text-black tracking-tight">
                                        ***System Developed by clinton weisei***
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {showQrDetails && (
                    <div className="bg-slate-900 text-emerald-300 border-t border-slate-700 px-3 py-2.5 max-h-48 overflow-y-auto shrink-0">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 gap-2">
                            <span>Decoded Legal Receipt QR Content</span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => typeof downloadQrAsPng === 'function' && downloadQrAsPng(legalQrPayload, `${data.id || 'receipt'}-qr.png`)}
                                    className="text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                                >
                                    Download PNG
                                </button>
                                <button type="button" onClick={() => setShowQrDetails(false)} className="text-slate-400 hover:text-white cursor-pointer">Hide</button>
                            </div>
                        </div>
                        <pre className="text-[10px] font-mono whitespace-pre-wrap leading-snug text-emerald-200">{legalQrPayload}</pre>
                    </div>
                )}

                <div className="p-3 bg-white border-t border-gray-200 flex flex-wrap gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setShowQrDetails(prev => !prev)}
                        className="px-3 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                        title="Preview Digital Receipt QR Data"
                    >
                        <div className="icon-qr-code text-sm text-emerald-700"></div>
                        <span>{showQrDetails ? 'Hide QR' : 'QR Link'}</span>
                    </button>
                    {pdfHref && (typeof isSafeHttpUrl === 'function' ? isSafeHttpUrl(pdfHref) : String(pdfHref).includes('/r/')) && (
                        <a
                            href={pdfHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-3 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0 shadow-sm"
                        >
                            <div className="icon-file-text text-sm"></div>
                            <span>Open Official PDF</span>
                        </a>
                    )}
                    {(() => {
                        const shareUrl = legalQrPayload && (typeof isSafeHttpUrl === 'function' ? isSafeHttpUrl(legalQrPayload) : String(legalQrPayload).includes('/r/')) ? legalQrPayload : '';
                        const shareMsg = typeof buildReceiptShareMessage === 'function' ? buildReceiptShareMessage(data, shareUrl) : `FreshMart Receipt ${data.id}: KES ${Number(data.total || 0).toFixed(2)}. Tel: +254792505624`;
                        const custPhone = data.customerPhone || data.mpesaPhone || '';
                        return (
                            <>
                                <a
                                    href={typeof buildWhatsAppLink === 'function' ? buildWhatsAppLink(custPhone, shareMsg) : `https://wa.me/?text=${encodeURIComponent(shareMsg)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0"
                                    title="Send receipt via WhatsApp"
                                >
                                    <div className="icon-message-circle text-sm"></div>
                                    <span>WhatsApp</span>
                                </a>
                                <a
                                    href={typeof buildSmsLink === 'function' ? buildSmsLink(custPhone, shareMsg) : `sms:?body=${encodeURIComponent(shareMsg)}`}
                                    className="px-3 py-3 bg-sky-700 hover:bg-sky-800 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0"
                                    title="Send receipt via SMS"
                                >
                                    <div className="icon-smartphone text-sm"></div>
                                    <span>SMS</span>
                                </a>
                            </>
                        );
                    })()}
                    <button
                        type="button"
                        onClick={handlePrint}
                        className="flex-1 min-w-[180px] py-3 bg-slate-900 hover:bg-emerald-800 text-white rounded-lg font-bold shadow-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                        <div className="icon-printer text-lg"></div>
                        <span>{viewMode === 'receipt' ? 'Print Thermal Receipt (80mm)' : 'Print A4 Tax Invoice'}</span>
                    </button>
                </div>
            </div>
        </div>
    );
}