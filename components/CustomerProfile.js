function CustomerProfile({ customer, history = [], onClose }) {
    const [note, setNote] = React.useState('');
    const [notesList, setNotesList] = React.useState([
        { date: '2025-01-10', text: 'Verified account holder preferences & billing terms.' }
    ]);

    if (!customer) return null;

    const addNote = () => {
        if (!note.trim()) return;
        setNotesList([{ date: new Date().toISOString().split('T')[0], text: note }, ...notesList]);
        setNote('');
    };

    const customerPurchases = (history || []).filter(tx =>
        (tx.customerId && tx.customerId === customer.id) ||
        (tx.phoneNumber && customer.phone && tx.phoneNumber === customer.phone) ||
        (tx.customerName && tx.customerName.toLowerCase() === customer.name.toLowerCase())
    ).slice(0, 8);

    const creditLimit = Number(customer.creditLimit || 0);
    const creditBalance = Number(customer.creditBalance || 0);
    const creditAvailable = Math.max(0, creditLimit - creditBalance);
    const creditUsagePct = creditLimit > 0 ? Math.min(100, Math.round((creditBalance / creditLimit) * 100)) : 0;

    return (
        <div className="fixed inset-0 bg-slate-950/60 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white w-full max-w-4xl h-[620px] rounded-2xl shadow-2xl flex overflow-hidden border border-slate-200">
                {/* Sidebar Info */}
                <div className="w-80 bg-slate-50 border-r border-slate-200 p-6 flex flex-col shrink-0 overflow-y-auto">
                    <div className="text-center mb-5">
                        <div className="w-20 h-20 bg-emerald-100 rounded-2xl flex items-center justify-center text-3xl text-emerald-700 font-bold mx-auto mb-3 border-2 border-white shadow-sm">
                            {customer.name.charAt(0)}
                        </div>
                        <h2 className="text-lg font-extrabold text-slate-900 leading-tight">{customer.name}</h2>
                        <p className="text-xs font-semibold text-emerald-700 mt-1">
                            {customer.accountType || 'Retail'} · {customer.tier || 'Silver'} Member
                        </p>
                    </div>

                    <div className="space-y-2.5 text-xs text-slate-600 mb-5">
                        <div className="flex items-center gap-2.5">
                            <div className="icon-phone text-slate-400"></div>
                            <span className="font-checkout-mono font-semibold text-slate-800">{customer.phone}</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                            <div className="icon-mail text-slate-400"></div>
                            <span className="truncate">{customer.email}</span>
                        </div>
                        {customer.taxPin && (
                            <div className="flex items-center gap-2.5">
                                <div className="icon-file-text text-slate-400"></div>
                                <span className="font-checkout-mono">PIN: {customer.taxPin}</span>
                            </div>
                        )}
                    </div>

                    <div className="p-3.5 bg-white rounded-xl border border-slate-200 mb-3">
                        <p className="text-[11px] text-slate-500 font-semibold mb-1">Loyalty Points</p>
                        <p className="text-2xl font-extrabold font-checkout-mono text-emerald-700">{customer.points || 0} pts</p>
                    </div>

                    <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                            <span className="text-slate-500">B2B / Credit Facility</span>
                            <span className="font-checkout-mono text-slate-900">{creditUsagePct}% used</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                                className={`h-full rounded-full ${creditUsagePct >= 85 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                                style={{ width: `${creditUsagePct}%` }}
                            ></div>
                        </div>
                        <div className="flex justify-between text-xs font-checkout-mono pt-1">
                            <span className="text-rose-700 font-bold">Owed: {formatCurrency(creditBalance)}</span>
                            <span className="text-emerald-700 font-bold">Avail: {formatCurrency(creditAvailable)}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-checkout-mono">
                            Limit: {formatCurrency(creditLimit)}
                        </div>
                    </div>

                    {typeof OfficialStamp === 'function' && (
                        <div className="mt-4 flex justify-center">
                            <OfficialStamp
                                title="FRESHMART"
                                subtitle={customer.accountType === 'Wholesale' ? 'B2B ACCOUNT' : 'VERIFIED MEMBER'}
                                line1="MOI AVENUE, NAIROBI"
                                line2=""
                                phone="TEL: +254792505624"
                                size="sm"
                                tilt="-rotate-6"
                            />
                        </div>
                    )}
                </div>

                {/* Main Content */}
                <div className="flex-1 flex flex-col min-w-0">
                    <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-white">
                        <h3 className="font-bold text-slate-900">Customer Account &amp; Order History</h3>
                        <button type="button" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500">
                            <div className="icon-x text-lg"></div>
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/50">
                        {/* Purchase History */}
                        <div>
                            <h4 className="font-bold text-sm text-slate-800 mb-3 flex items-center gap-2">
                                <div className="icon-history text-emerald-600"></div> Recent Orders ({customerPurchases.length})
                            </h4>
                            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                                {customerPurchases.length === 0 ? (
                                    <div className="p-6 text-center text-xs text-slate-400">No recorded POS transactions for this customer yet.</div>
                                ) : (
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                                            <tr>
                                                <th className="px-4 py-2.5">Receipt #</th>
                                                <th className="px-4 py-2.5">Date</th>
                                                <th className="px-4 py-2.5">Method</th>
                                                <th className="px-4 py-2.5 text-right">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {customerPurchases.map(tx => (
                                                <tr key={tx.id} className="hover:bg-slate-50">
                                                    <td className="px-4 py-2.5 font-checkout-mono font-bold text-slate-800">{tx.id}</td>
                                                    <td className="px-4 py-2.5 text-slate-500 font-checkout-mono">{new Date(tx.date).toLocaleDateString()}</td>
                                                    <td className="px-4 py-2.5 text-slate-700">{tx.paymentMethod}</td>
                                                    <td className="px-4 py-2.5 text-right font-checkout-mono font-bold text-slate-900">{formatCurrency(tx.total)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </div>

                        {/* Notes */}
                        <div>
                            <h4 className="font-bold text-sm text-slate-800 mb-3 flex items-center gap-2">
                                <div className="icon-notebook-text text-emerald-600"></div> Account &amp; Preference Notes
                            </h4>
                            <div className="bg-white rounded-xl border border-slate-200 p-4">
                                <div className="space-y-2.5 mb-4 max-h-36 overflow-y-auto">
                                    {notesList.map((n, i) => (
                                        <div key={i} className="text-xs border-b border-slate-100 pb-2 last:border-0">
                                            <span className="text-slate-400 font-checkout-mono mr-2">{n.date}</span>
                                            <span className="text-slate-700">{n.text}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={note}
                                        onChange={e => setNote(e.target.value)}
                                        className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
                                        placeholder="Add account note or delivery instruction..."
                                    />
                                    <button type="button" onClick={addNote} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold">Add</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}