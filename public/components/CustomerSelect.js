function CustomerSelect({ customers = CUSTOMERS, onSelect, selectedCustomer, onViewProfile, onAddCustomer }) {
    const [searchTerm, setSearchTerm] = React.useState('');
    const [showList, setShowList] = React.useState(false);
    const [showCreateModal, setShowCreateModal] = React.useState(false);

    const [newName, setNewName] = React.useState('');
    const [newPhone, setNewPhone] = React.useState('');
    const [newEmail, setNewEmail] = React.useState('');
    const [newType, setNewType] = React.useState('Retail');
    const [newTier, setNewTier] = React.useState('Silver');
    const [newTaxPin, setNewTaxPin] = React.useState('');
    const [newCreditLimit, setNewCreditLimit] = React.useState('25000');
    const [formError, setFormError] = React.useState('');

    const filtered = (customers || []).filter(c =>
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (c.phone && c.phone.includes(searchTerm))
    );

    const handleCreateSubmit = (e) => {
        e.preventDefault();
        if (!newName.trim() || !newPhone.trim()) {
            setFormError('Customer name and mobile number are required.');
            return;
        }
        const created = {
            id: 'CUST-' + Date.now().toString().slice(-5),
            name: newName.trim(),
            phone: newPhone.trim(),
            email: newEmail.trim() || 'customer@freshmart.co.ke',
            points: 0,
            tier: newTier,
            accountType: newType,
            taxPin: newTaxPin.trim().toUpperCase(),
            creditLimit: Math.max(0, Number(newCreditLimit) || 0),
            creditBalance: 0
        };
        if (onAddCustomer) {
            onAddCustomer(created);
        }
        onSelect(created);
        setShowCreateModal(false);
        setShowList(false);
        setSearchTerm('');
        setNewName('');
        setNewPhone('');
        setNewEmail('');
        setNewTaxPin('');
        setFormError('');
    };

    return (
        <div className="bg-white p-3 border-b border-slate-200 relative z-30 shrink-0">
            {selectedCustomer ? (
                <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200/90 p-2.5 rounded-xl">
                    <div
                        className="flex items-center gap-3 cursor-pointer min-w-0"
                        onClick={() => onViewProfile && onViewProfile(selectedCustomer)}
                    >
                        <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-bold shadow-sm relative group shrink-0">
                            {selectedCustomer.name.charAt(0)}
                            <div className="absolute inset-0 bg-slate-950/30 rounded-xl hidden group-hover:flex items-center justify-center text-white">
                                <div className="icon-eye text-xs"></div>
                            </div>
                        </div>
                        <div className="min-w-0">
                            <p className="font-bold text-sm text-slate-900 leading-tight truncate hover:underline">{selectedCustomer.name}</p>
                            <div className="flex items-center gap-1.5 text-xs mt-0.5 truncate">
                                <span className="text-slate-600 font-checkout-mono">{selectedCustomer.phone}</span>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span className="text-amber-700 font-bold">{selectedCustomer.accountType === 'Wholesale B2B' ? 'B2B' : selectedCustomer.tier}</span>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span className="text-emerald-700 font-bold font-checkout-mono">{selectedCustomer.points || 0} pts</span>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => onSelect(null)}
                        aria-label="Remove selected customer"
                        className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-white rounded-lg transition-colors shrink-0"
                    >
                        <div className="icon-x text-sm"></div>
                    </button>
                </div>
            ) : (
                <div className="flex items-center gap-1.5 relative">
                    <div className="relative flex-1 min-w-0">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600">
                            <div className="icon-user-plus text-sm"></div>
                        </div>
                        <input
                            type="text"
                            placeholder="Customer / B2B..."
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setShowList(true);
                            }}
                            onFocus={() => setShowList(true)}
                            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none transition-colors"
                        />

                        {showList && (
                            <div className="absolute top-full left-0 w-full bg-white shadow-xl rounded-xl border border-slate-200 mt-1.5 max-h-56 overflow-y-auto z-50">
                                {filtered.length > 0 ? (
                                    filtered.map(c => (
                                        <div
                                            key={c.id}
                                            onClick={() => {
                                                onSelect(c);
                                                setSearchTerm('');
                                                setShowList(false);
                                            }}
                                            className="p-2.5 hover:bg-emerald-50/60 cursor-pointer border-b border-slate-100 last:border-0 flex justify-between items-center group transition-colors"
                                        >
                                            <div className="min-w-0">
                                                <p className="font-bold text-xs text-slate-900 truncate">{c.name}</p>
                                                <p className="text-[11px] text-slate-500 font-checkout-mono truncate">
                                                    {c.phone} · {c.accountType || 'Retail'}
                                                </p>
                                            </div>
                                            <span className="text-emerald-700 text-[11px] font-bold shrink-0">Select</span>
                                        </div>
                                    ))
                                ) : (
                                    <div className="p-3 text-center text-slate-400 text-xs">No matching customers</div>
                                )}
                                <div className="p-2 bg-slate-50 border-t border-slate-100 flex gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => { setShowList(false); setShowCreateModal(true); }}
                                        className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1"
                                    >
                                        <div className="icon-plus text-xs"></div> New Customer
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowList(false)}
                                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => { setShowList(false); setShowCreateModal(true); }}
                        className="px-2.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 whitespace-nowrap"
                        title="Register New Retail or Wholesale B2B Customer"
                    >
                        <div className="icon-plus text-xs text-emerald-400"></div>
                        <span>New</span>
                    </button>
                </div>
            )}

            {showList && <div className="fixed inset-0 z-40" onClick={() => setShowList(false)}></div>}

            {/* New Customer / B2B Credit Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 bg-slate-950/65 z-[75] flex items-center justify-center p-4 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="icon-user-plus text-emerald-400 text-lg"></div>
                                <h3 className="font-bold text-sm">New Customer / B2B Account</h3>
                            </div>
                            <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-white">
                                <div className="icon-x text-base"></div>
                            </button>
                        </div>
                        <form onSubmit={handleCreateSubmit} className="p-5 space-y-3 text-xs">
                            <div>
                                <label className="block font-semibold text-slate-700 mb-1">Full Name / Business Name</label>
                                <input
                                    type="text"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    placeholder="e.g. Rift Valley Grocers Ltd"
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                                    required
                                    autoFocus
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                                    <input
                                        type="tel"
                                        value={newPhone}
                                        onChange={(e) => setNewPhone(e.target.value)}
                                        placeholder="0712 345 678"
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-checkout-mono text-sm focus:outline-none focus:border-emerald-600"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block font-semibold text-slate-700 mb-1">Email (Optional)</label>
                                    <input
                                        type="email"
                                        value={newEmail}
                                        onChange={(e) => setNewEmail(e.target.value)}
                                        placeholder="orders@company.co.ke"
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-semibold text-slate-700 mb-1">Account Type</label>
                                    <select
                                        value={newType}
                                        onChange={(e) => setNewType(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                                    >
                                        <option value="Retail">Retail Customer</option>
                                        <option value="Wholesale B2B">Wholesale B2B</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-semibold text-slate-700 mb-1">Loyalty Tier</label>
                                    <select
                                        value={newTier}
                                        onChange={(e) => setNewTier(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                                    >
                                        <option value="Bronze">Bronze</option>
                                        <option value="Silver">Silver</option>
                                        <option value="Gold">Gold</option>
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-semibold text-slate-700 mb-1">KRA PIN (Optional)</label>
                                    <input
                                        type="text"
                                        value={newTaxPin}
                                        onChange={(e) => setNewTaxPin(e.target.value.toUpperCase())}
                                        placeholder="P051..."
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-checkout-mono text-sm uppercase focus:outline-none focus:border-emerald-600"
                                    />
                                </div>
                                <div>
                                    <label className="block font-semibold text-slate-700 mb-1">Credit Limit (KES)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={newCreditLimit}
                                        onChange={(e) => setNewCreditLimit(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-checkout-mono text-sm focus:outline-none focus:border-emerald-600"
                                    />
                                </div>
                            </div>

                            {formError && <p className="text-rose-600 font-semibold">{formError}</p>}

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                >
                                    Save &amp; Select
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}