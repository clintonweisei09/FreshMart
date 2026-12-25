function ReceiptPanel({ cart, total, taxSummary = null, discount = 0, branchName = 'Main Store (CBD)', lastTransaction, customer, cashier, onSaleClick, onPaymentClick, onViewReceipts, formatPrice }) {
    const isLive = cart.length > 0;
    const data = isLive
        ? { items: cart, total: total, discount: Number(discount || 0), date: new Date(), id: 'TRX-PENDING', branchName }
        : (lastTransaction || null);

    const scrollRef = React.useRef(null);
    React.useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [cart, lastTransaction]);

    const renderReceiptContent = () => {
        if (!data && !isLive) {
            return (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 p-6">
                    <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mb-4 shadow-sm border border-gray-200 animate-pulse">
                        <div className="icon-printer text-3xl text-gray-300"></div>
                    </div>
                    <p className="text-center font-bold text-gray-500 uppercase tracking-widest text-xs">Printer Ready</p>
                    <p className="text-center text-[10px] mt-2 text-gray-400">Waiting for next transaction...</p>
                </div>
            );
        }

        const computedSummary = isLive && taxSummary
            ? taxSummary
            : (typeof calculateCartTaxSummary === 'function'
                ? calculateCartTaxSummary(data.items || [], data.discount || 0)
                : { netSubtotal: data.total / 1.16, taxAmount: data.total - data.total / 1.16, byClass: {} });

        const taxAmount = Number(data.taxAmount ?? computedSummary.taxAmount);
        const subtotal = Number(data.netSubtotal ?? computedSummary.netSubtotal);
        const fmt = (amt) => (formatPrice ? formatPrice(amt) : new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2 }).format(Number(amt || 0)));
        const custName = customer ? customer.name : (data.customerName || 'Walk-in');
        const servedBy = data.cashier || (cashier ? cashier.name : 'Cashier on Duty');
        const etims = data.etims || (typeof generateEtimsMeta === 'function' ? generateEtimsMeta(data.id, data.total, data.branchCode || 'CBD-01', { ...data, cashier: servedBy, branchName: data.branchName || branchName }) : null);
        const legalQrPayload = typeof buildLegalReceiptQrPayload === 'function'
            ? buildLegalReceiptQrPayload({ ...data, cashier: servedBy, branchName: data.branchName || branchName }, etims)
            : (etims?.qrPayload || '');

        return (
            <div className="bg-white w-full max-w-[280px] shadow-xl text-[10px] leading-tight text-black relative h-fit pb-2 mx-auto"
                 style={{ fontFamily: "'Share Tech Mono', 'JetBrains Mono', monospace" }}>

                <div className="absolute top-0 left-0 w-full h-1 bg-white"></div>

                <div className="p-4 relative z-0 bg-white text-black">
                    {/* Header */}
                    <div className="text-center mb-3">
                        <h1 className="text-xl font-black font-mono uppercase tracking-[0.14em] mb-1 text-black">Freshmart</h1>
                        <p className="font-bold uppercase text-[9.5px] text-black">FreshMart Supermarket &amp; Wholesale</p>
                        <p className="font-bold uppercase text-black">{data.branchName || branchName}</p>
                        <p className="text-black">P.O. Box 100200, Nairobi · Tel: +254792505624</p>
                        <p className="text-black">PIN: P051234567Z | VAT: 0123456K | Till: 1878889</p>
                        <div className="mt-2 border-y border-black py-1 font-bold text-xs text-black bg-white">KRA eTIMS TAX INVOICE</div>
                    </div>

                    {/* Meta */}
                    <div className="mb-3 flex flex-col gap-0.5 text-black">
                        <div className="flex justify-between">
                            <span>Receipt #:</span>
                            <span className="font-bold">{data.id.replace('TRX-', '')}</span>
                        </div>
                        {etims && (
                            <div className="flex justify-between text-[9px]">
                                <span>CUIN:</span>
                                <span className="font-bold">{etims.cuin}</span>
                            </div>
                        )}
                        <div className="flex justify-between">
                            <span>Date: {new Date(data.date).toLocaleDateString()}</span>
                            <span>Time: {new Date(data.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>Cashier:</span>
                            <span className="font-bold uppercase">{servedBy}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>Customer:</span>
                            <span className="uppercase font-bold">{custName.substring(0, 15)}</span>
                        </div>
                    </div>

                    {/* Columns */}
                    <div className="border-b border-dashed border-black pb-1 mb-2 flex font-bold uppercase text-black">
                        <span className="flex-1">Desc</span>
                        <span className="w-8 text-center">Qty</span>
                        <span className="w-16 text-right">Amt</span>
                    </div>

                    {/* Items */}
                    <div className="space-y-2 mb-4 min-h-[50px] text-black">
                        {data.items.map((item, i) => (
                            <div key={i} className="flex flex-col">
                                <span className="uppercase font-bold truncate text-black">{item.name}</span>
                                <div className="flex justify-between items-end pl-2 text-black">
                                    <div className="flex items-center gap-1">
                                        <span>{item.quantity}{item.unitMode === 'pack' ? `Pk` : ''}</span>
                                        <span>@{Number(item.price).toFixed(0)}</span>
                                    </div>
                                    <span className="font-bold">{(item.price * item.quantity).toFixed(2)} [{item.taxClass || 'A'}]</span>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Totals */}
                    <div className="border-t border-dashed border-black pt-2 space-y-1 text-black">
                        <div className="flex justify-between">
                            <span>Net Taxable</span>
                            <span>{fmt(subtotal)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>VAT (16% Code A)</span>
                            <span>{fmt(taxAmount)}</span>
                        </div>
                        {(computedSummary.byClass?.E?.gross || 0) > 0 && (
                            <div className="flex justify-between">
                                <span>Exempt (Code E)</span>
                                <span>{fmt(computedSummary.byClass.E.gross)}</span>
                            </div>
                        )}
                        {Number(data.discount || 0) > 0 && (
                            <div className="flex justify-between text-black font-bold">
                                <span>Discount</span>
                                <span>-{fmt(data.discount)}</span>
                            </div>
                        )}
                        <div className="my-2 border-y-2 border-black py-1 flex justify-between items-center text-lg font-black bg-white text-black">
                            <span>TOTAL</span>
                            <span>{fmt(data.total)}</span>
                        </div>
                        {data.paymentMethod && (
                            <div className="flex justify-between text-[9px] font-bold text-black">
                                <span>METHOD ({data.paymentMethod}):</span>
                                <span>{fmt(data.paymentMethod === 'Credit Account' ? data.total : (data.amountPaid || data.total))}</span>
                            </div>
                        )}
                        {data.mpesaReceipt && (
                            <div className="flex justify-between text-[9px] font-black text-black font-mono bg-white px-1 py-0.5 border border-black">
                                <span>M-PESA TX:</span>
                                <span>{data.mpesaReceipt}</span>
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="text-center space-y-1.5 mt-4 border-t border-black pt-2 relative text-black">
                        <div className="relative py-2">
                            <p className="uppercase font-black text-[9.5px] tracking-tight relative z-0">
                                YOU WERE SERVED BY: {String(servedBy).toUpperCase()}
                            </p>
                            <p className="uppercase relative z-0 text-[9px] font-bold">PRICES INCLUSIVE OF APPLICABLE VAT</p>
                            <p className="uppercase relative z-0 text-[9px]">Thank you for shopping with FreshMart!</p>
                        </div>

                        {legalQrPayload && typeof QrMatrixSvg === 'function' && (
                            <div className="flex flex-col items-center py-1.5 relative z-0 bg-white">
                                <QrMatrixSvg value={legalQrPayload} size={96} />
                                <p className="font-mono text-[8.5px] font-bold mt-1 text-black">
                                    {legalQrPayload.includes('/r/') ? 'Scan QR for Official PDF Receipt' : 'Scan QR for Legal Tax Receipt'}
                                </p>
                                {legalQrPayload.includes('/r/') && (
                                    <a
                                        href={legalQrPayload}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1 px-2 py-0.5 border border-black text-black text-[8px] font-bold uppercase tracking-wider hover:bg-black hover:text-white transition-colors"
                                    >
                                        Open Official PDF
                                    </a>
                                )}
                            </div>
                        )}

                        <div className="flex flex-col items-center mt-1 relative z-0">
                            <div className="h-7 overflow-hidden flex justify-center items-center">
                                <div className="font-barcode text-4xl transform scale-x-150 scale-y-75 text-black">
                                    {data.id.replace(/\D/g, '').substring(0, 8) || '123456'}
                                </div>
                            </div>
                            <p className="font-mono text-[9px] tracking-[0.2em] font-bold mt-0.5 text-black">
                                {data.id.replace(/\D/g, '').substring(0, 8) || '123456'}
                            </p>
                        </div>

                        <div className="pt-1 border-t border-dashed border-black text-[8.5px] space-y-0.5 text-black">
                            <p>KRA PIN: P051234567Z · VAT: 0123456K · Till: 1878889</p>
                            {etims && <p>CUIN: {etims.cuin} · SCU: {etims.scuId}</p>}
                            <p className="font-bold">Serial: {data.fiscalSerial || 'KRA-PENDING'}</p>
                            {data.fiscalHash && <p className="break-all text-[8px] leading-tight">Hash: {data.fiscalHash}</p>}
                            <p className="text-[8px]">Goods once sold can be exchanged within 7 days with receipt.</p>
                        </div>

                        <p className="font-black uppercase relative z-0 border-t border-dashed border-black pt-1.5 mt-1 text-[10px] tracking-wide">
                            ***END OF LEGAL RECEIPT***
                        </p>
                        <p className="font-bold relative z-0 text-[8.5px] text-black tracking-tight">
                            ***System Developed by clinton weisei***
                        </p>
                    </div>
                </div>
                <div className="absolute -bottom-1 left-0 w-full h-2 bg-transparent" style={{
                    borderBottom: '2px dashed #cbd5e1',
                    backgroundSize: '10px 20px',
                    backgroundPosition: '0 0, 0 0'
                }}></div>
            </div>
        );
    };

    return (
        <div className="h-full flex flex-col font-mono text-sm bg-slate-100 border-l border-slate-200">
            <div className="px-4 py-3 bg-slate-900 text-white flex justify-between items-center border-b border-slate-800 shrink-0 z-10">
                <h3 className="font-bold text-xs flex items-center gap-2 tracking-wide">
                    <div className="icon-receipt text-emerald-400 text-sm"></div>
                    <span>{isLive ? 'Live eTIMS Preview' : 'Last Receipt'}</span>
                </h3>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${isLive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                    {isLive ? 'Active' : 'Idle'}
                </span>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 custom-scrollbar bg-slate-200/60">
                {renderReceiptContent()}
            </div>
        </div>
    );
}