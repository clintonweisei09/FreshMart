function ScannerPopup({ onClose }) {
    React.useEffect(() => {
        // Auto close after 5 seconds to simulate scan completion or timeout
        const timer = setTimeout(() => {
             onClose();
        }, 5000);
        return () => clearTimeout(timer);
    }, [onClose]);

    return (
        <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center animate-in fade-in duration-200">
            <div className="relative bg-black rounded-3xl overflow-hidden w-full max-w-md aspect-[3/4] shadow-2xl border-4 border-gray-800">
                
                {/* Simulated Camera Feed */}
                <div className="absolute inset-0 bg-slate-950 flex items-center justify-center">
                    <div className="w-full h-full opacity-20" style={{ backgroundColor: 'rgba(16,185,129,0.06)' }}></div>
                    <p className="absolute text-white/50 text-xs bottom-4">Simulated Camera Feed</p>
                </div>

                {/* Scanner Overlay UI */}
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-8">
                    {/* Scanning Frame */}
                    <div className="w-64 h-40 border-2 border-red-500/50 rounded-lg relative flex items-center justify-center bg-white/5 backdrop-blur-[1px]">
                        {/* Corner Markers */}
                        <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-red-500 -mt-1 -ml-1"></div>
                        <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-red-500 -mt-1 -mr-1"></div>
                        <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-red-500 -mb-1 -ml-1"></div>
                        <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-red-500 -mb-1 -mr-1"></div>
                        
                        {/* Laser Line */}
                        <div className="w-full h-0.5 bg-red-600 shadow-[0_0_15px_rgba(220,38,38,1)] animate-[pulse_1s_ease-in-out_infinite] absolute top-1/2 -translate-y-1/2"></div>
                        <div className="absolute w-full h-8 bg-red-500/10 top-1/2 -translate-y-1/2 animate-pulse"></div>
                    </div>

                    <div className="mt-8 text-center space-y-2">
                        <div className="inline-flex items-center gap-2 px-4 py-2 bg-black/50 backdrop-blur-md rounded-full text-white font-mono text-sm border border-white/10">
                            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                            Scanning...
                        </div>
                        <p className="text-white/70 text-sm">Align barcode within frame</p>
                    </div>
                </div>

                {/* Close Button */}
                <button 
                    onClick={onClose}
                    className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 transition-colors z-20 backdrop-blur-md border border-white/10"
                >
                    <div className="icon-x text-lg"></div>
                </button>
            </div>
        </div>
    );
}