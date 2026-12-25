function EmergencyPopup({ onClose }) {
    const contacts = [
        { role: 'Store Manager', name: 'James Mwangi', phone: '+254 711 000 001', color: 'bg-blue-50 text-blue-700' },
        { role: 'System Admin', name: 'IT Support', phone: '+254 711 000 002', color: 'bg-purple-50 text-purple-700' },
        { role: 'Technician', name: 'Maintenance', phone: '+254 711 000 003', color: 'bg-orange-50 text-orange-700' },
        { role: 'Security', name: 'Head Guard', phone: '+254 711 000 999', color: 'bg-red-50 text-red-700' },
    ];

    const actions = [
        { id: 'call', icon: 'phone', label: 'Call', color: 'bg-green-600 text-white' },
        { id: 'msg', icon: 'message-square', label: 'Message', color: 'bg-blue-600 text-white' },
        { id: 'whatsapp', icon: 'message-circle', label: 'WhatsApp', color: 'bg-emerald-500 text-white' },
    ];

    const [dispatchStatus, setDispatchStatus] = React.useState(null);

    const handleAction = (action, contact) => {
        setDispatchStatus(`${action} dispatch sent to ${contact.name} (${contact.phone}) at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
    };

    return (
        <div className="fixed inset-0 bg-red-900/40 z-[70] flex items-center justify-center backdrop-blur-sm animate-in zoom-in-95 duration-200">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden border-2 border-red-500/30">
                {/* Header */}
                <div className="bg-red-600 p-6 text-white flex justify-between items-start">
                    <div>
                        <div className="flex items-center gap-3 mb-1">
                            <div className="p-2 bg-white/20 rounded-lg animate-pulse">
                                <div className="icon-siren text-2xl"></div>
                            </div>
                            <h2 className="text-2xl font-bold">Emergency Assistance</h2>
                        </div>
                        <p className="text-red-100 text-sm">Select a contact to reach out immediately</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                        <div className="icon-x text-xl"></div>
                    </button>
                </div>

                {dispatchStatus && (
                    <div className="mx-6 mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                        <div className="icon-circle-check text-emerald-600"></div>
                        <span>{dispatchStatus}</span>
                    </div>
                )}

                <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                    {contacts.map((contact, idx) => (
                        <div key={idx} className={`p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col sm:flex-row gap-4 items-center ${contact.color}`}>
                            <div className="flex-1 text-center sm:text-left">
                                <h3 className="font-bold text-lg leading-tight">{contact.role}</h3>
                                <p className="font-medium opacity-80">{contact.name}</p>
                                <p className="text-xs mt-1 font-mono opacity-70">{contact.phone}</p>
                            </div>
                            <div className="flex gap-2">
                                {actions.map(action => (
                                    <button 
                                        key={action.id}
                                        onClick={() => handleAction(action.label, contact)}
                                        className={`w-10 h-10 rounded-full flex items-center justify-center shadow-md transition-transform active:scale-90 hover:scale-110 ${action.color}`}
                                        title={action.label}
                                    >
                                        <div className={`icon-${action.icon} text-lg`}></div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
                
                <div className="p-4 bg-gray-50 border-t border-gray-200 text-center">
                    <p className="text-xs text-gray-500">All calls are logged for security purposes.</p>
                </div>
            </div>
        </div>
    );
}