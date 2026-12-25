function LoginScreen({ onLogin }) {
    const [staffRoster, setStaffRoster] = React.useState(typeof USERS !== 'undefined' ? USERS : []);
    const [requiresSetup, setRequiresSetup] = React.useState(false);
    const [setupLoading, setSetupLoading] = React.useState(true);
    const [setupAdminPin, setSetupAdminPin] = React.useState('');
    const [setupCashierPin, setSetupCashierPin] = React.useState('8989');
    const [selectedUser, setSelectedUser] = React.useState(null);
    const [authMode, setAuthMode] = React.useState('pin'); // pin | finger
    const [inputVal, setInputVal] = React.useState('');
    const [resetNewPin, setResetNewPin] = React.useState('');
    const [error, setError] = React.useState('');
    const [successMsg, setSuccessMsg] = React.useState('');
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [scanning, setScanning] = React.useState(false);
    const [scanProgress, setScanProgress] = React.useState(0);
    const [resetMode, setResetMode] = React.useState(false);
    const [showPinValue, setShowPinValue] = React.useState(false);
    const [platformBioAvailable, setPlatformBioAvailable] = React.useState(false);
    const [pendingBioEnroll, setPendingBioEnroll] = React.useState(null); // { user, token }
    const [enrollingBio, setEnrollingBio] = React.useState(false);
    const scanIntervalRef = React.useRef(null);
    const pinInputRef = React.useRef(null);
    // In-memory biometric keys bound during this browser session only (never persisted)
    const sessionBiometricTokensRef = React.useRef({});

    const loadAuthStatus = React.useCallback(async () => {
        setSetupLoading(true);
        try {
            const res = await fetch('/api/auth/staff');
            const data = await res.json();
            if (res.ok && data?.success) {
                if (Array.isArray(data.staff) && data.staff.length > 0) {
                    setStaffRoster(data.staff);
                }
                setRequiresSetup(Boolean(data.requiresSetup));
            }
        } catch {
            // Fallback to roster display
        } finally {
            setSetupLoading(false);
        }
    }, []);

    React.useEffect(() => {
        loadAuthStatus();
        if (typeof isPlatformFingerprintSupported === 'function') {
            isPlatformFingerprintSupported().then((ok) => setPlatformBioAvailable(Boolean(ok))).catch(() => {});
        }
        return () => {
            if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
        };
    }, [loadAuthStatus]);

    const handleFirstRunSetup = async (e) => {
        e.preventDefault();
        const adminPin = setupAdminPin.trim();
        const cashierPin = (setupCashierPin.trim() || '8989');
        if (adminPin.length < 4) {
            setError('Admin PIN must be at least 4 characters.');
            return;
        }
        if (cashierPin.length < 4) {
            setError('Staff Cashier PIN must be at least 4 characters.');
            return;
        }
        setIsSubmitting(true);
        setError('');
        try {
            const res = await fetch('/api/auth/setup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ adminPin, cashierPin })
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                setError(data.error || 'Unable to initialize store credentials.');
                return;
            }
            if (typeof setApiAuthToken === 'function' && data.token) {
                setApiAuthToken(data.token);
            }
            if (typeof playBeep === 'function') playBeep();
            onLogin(data.user, data.token);
        } catch (err) {
            setError(err?.message || 'Setup failed');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleUserSelect = (user) => {
        setSelectedUser(user);
        setInputVal('');
        setResetNewPin('');
        setError('');
        setSuccessMsg('');
        setResetMode(false);
        setAuthMode('pin');
    };

    const attemptPinLogin = async (pin) => {
        if (!selectedUser || isSubmitting) return;
        setIsSubmitting(true);
        setError('');

        if (resetMode) {
            const nextPin = resetNewPin.trim();
            if (nextPin.length < 4) {
                setError('Enter the new 4-digit PIN first, then enter Admin PIN.');
                setIsSubmitting(false);
                setInputVal('');
                return;
            }
            try {
                const res = await fetch('/api/auth/reset-pin', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId: selectedUser.id,
                        newPin: nextPin,
                        adminPin: pin
                    })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    setError(data.error || 'Admin Authorization Failed');
                    setTimeout(() => { setInputVal(''); setError(''); }, 1200);
                } else {
                    setSuccessMsg(`PIN updated cleanly for ${selectedUser.name}. Sign in with new PIN.`);
                    setResetMode(false);
                    setResetNewPin('');
                    setInputVal('');
                }
            } catch {
                setError('Unable to reach server for PIN reset');
            } finally {
                setIsSubmitting(false);
            }
            return;
        }

        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: selectedUser.id, pin })
            });
            const data = await res.json();
            if (res.ok && data.success && data.user) {
                if (typeof setApiAuthToken === 'function' && data.token) {
                    setApiAuthToken(data.token);
                }
                if (typeof playBeep === 'function') playBeep();
                // Enroll session biometric helper after successful PIN authentication
                try {
                    const enrollRes = await fetch('/api/auth/biometric-enroll', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${data.token}`
                        },
                        body: JSON.stringify({ userId: data.user.id })
                    });
                    const enrollData = await enrollRes.json();
                    if (enrollRes.ok && enrollData.biometricToken) {
                        sessionBiometricTokensRef.current[data.user.id] = enrollData.biometricToken;
                    }
                } catch {}
                // On mobile devices with a fingerprint/Face ID sensor, offer one-tap registration
                if (platformBioAvailable && !data.user.biometricEnrolled && typeof registerMobileFingerprint === 'function') {
                    setPendingBioEnroll({ user: data.user, token: data.token });
                    setSuccessMsg('');
                    setError('');
                    return;
                }
                onLogin(data.user, data.token);
            } else {
                setError(data.error || 'Invalid PIN');
                setTimeout(() => { setInputVal(''); setError(''); }, 1100);
            }
        } catch {
            setError('Server connection unavailable for authentication');
            setTimeout(() => { setInputVal(''); }, 1000);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCompleteMobileBioEnroll = async () => {
        if (!pendingBioEnroll || enrollingBio) return;
        setEnrollingBio(true);
        setError('');
        const res = await registerMobileFingerprint(pendingBioEnroll.user.id, pendingBioEnroll.token);
        setEnrollingBio(false);
        if (res.ok) {
            if (typeof playBeep === 'function') playBeep();
            const updatedUser = { ...pendingBioEnroll.user, biometricEnrolled: true };
            if (Array.isArray(res.staff)) setStaffRoster(res.staff);
            const tok = pendingBioEnroll.token;
            setPendingBioEnroll(null);
            onLogin(updatedUser, tok);
        } else {
            setError(res.error || 'Could not register fingerprint.');
        }
    };

    const handleNumClick = (num) => {
        if (isSubmitting) return;
        if (inputVal.length < 32) {
            const newVal = inputVal + num;
            setError('');
            setInputVal(newVal);
            if (newVal.length === 4 && /^\d{4}$/.test(newVal)) {
                attemptPinLogin(newVal);
            }
        }
    };

    React.useEffect(() => {
        if (!selectedUser || requiresSetup || authMode !== 'pin') return;
        const focusTimer = setTimeout(() => {
            if (!resetMode && pinInputRef.current) {
                try { pinInputRef.current.focus(); } catch {}
            }
        }, 40);

        const handleGlobalKeyDown = (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const activeTag = document.activeElement?.tagName;
            if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

            if (/^[0-9]$/.test(e.key)) {
                e.preventDefault();
                handleNumClick(e.key);
            } else if (e.key === 'Backspace') {
                e.preventDefault();
                setInputVal(prev => prev.slice(0, -1));
            } else if (e.key === 'Escape') {
                e.preventDefault();
                setInputVal('');
                setError('');
            } else if (e.key === 'Enter' && inputVal.trim().length >= 4) {
                e.preventDefault();
                attemptPinLogin(inputVal.trim());
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => {
            clearTimeout(focusTimer);
            window.removeEventListener('keydown', handleGlobalKeyDown);
        };
    }, [selectedUser, requiresSetup, authMode, resetMode, inputVal, isSubmitting]);

    const triggerFingerprintScan = async (userToLogin = selectedUser) => {
        const target = userToLogin || staffRoster[0];
        if (!target || scanning || isSubmitting) return;

        setSelectedUser(target);
        setAuthMode('finger');
        setError('');
        setSuccessMsg('');

        if (navigator.vibrate) {
            try { navigator.vibrate(40); } catch {}
        }

        // 1. Try real device WebAuthn mobile fingerprint / Touch ID / Face ID first
        if (platformBioAvailable && typeof verifyMobileFingerprintLogin === 'function') {
            setScanning(true);
            setScanProgress(45);
            const bioRes = await verifyMobileFingerprintLogin(target.id);
            if (bioRes.ok && bioRes.user) {
                setScanProgress(100);
                if (typeof setApiAuthToken === 'function' && bioRes.token) {
                    setApiAuthToken(bioRes.token);
                }
                if (typeof playBeep === 'function') playBeep();
                setSuccessMsg(`Fingerprint Verified: Welcome, ${bioRes.user.name}!`);
                setTimeout(() => onLogin(bioRes.user, bioRes.token), 250);
                return;
            }
            // If user hasn't registered a phone fingerprint yet, or sensor was blocked,
            // fall through to session token if available, otherwise guide clearly.
            if (!sessionBiometricTokensRef.current[target.id]) {
                setScanning(false);
                setScanProgress(0);
                setAuthMode('pin');
                setError(bioRes.error || 'Sign in with your PIN (default 8989) once on this phone to register your fingerprint.');
                return;
            }
        }

        // 2. Same-session fallback when already PIN-verified on this tab
        const boundBioToken = sessionBiometricTokensRef.current[target.id];
        if (!boundBioToken) {
            setAuthMode('pin');
            setError('Sign in with your PIN (default 8989) once on this phone to register your fingerprint.');
            return;
        }

        setScanning(true);
        setScanProgress(0);
        let progress = 0;
        if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);

        scanIntervalRef.current = setInterval(async () => {
            progress += 15;
            setScanProgress(Math.min(100, progress));

            if (progress >= 100) {
                clearInterval(scanIntervalRef.current);
                try {
                    const res = await fetch('/api/auth/login', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            userId: target.id,
                            mode: 'biometric',
                            biometricToken: boundBioToken
                        })
                    });
                    const data = await res.json();
                    if (res.ok && data.success) {
                        if (typeof setApiAuthToken === 'function' && data.token) {
                            setApiAuthToken(data.token);
                        }
                        if (typeof playBeep === 'function') playBeep();
                        setSuccessMsg(`Biometric Verified: Welcome, ${target.name}!`);
                        setTimeout(() => onLogin(data.user, data.token), 300);
                    } else {
                        setScanning(false);
                        setAuthMode('pin');
                        setError(data.error || 'Biometric verification expired. Sign in with PIN.');
                    }
                } catch {
                    setScanning(false);
                    setError('Authentication service unreachable.');
                }
            }
        }, 45);
    };

    return (
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
                <div className="absolute -top-10 -left-10 w-96 h-96 bg-emerald-600/20 rounded-full filter blur-3xl animate-pulse"></div>
                <div className="absolute -bottom-10 -right-10 w-96 h-96 bg-teal-600/20 rounded-full filter blur-3xl animate-pulse delay-1000"></div>
            </div>

            <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl flex flex-col md:flex-row max-w-5xl w-full overflow-hidden min-h-[580px] z-10">
                {/* Left: User Selection */}
                <div className="w-full md:w-1/2 p-6 md:p-8 border-r border-white/10 bg-black/30 overflow-y-auto custom-scrollbar flex flex-col justify-between">
                    <div>
                        <div className="mb-6 flex items-center gap-3">
                            <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center text-slate-950 shadow-lg font-black text-2xl">
                                <div className="icon-shopping-cart"></div>
                            </div>
                            <div>
                                <h1 className="text-2xl font-black text-white tracking-wide">FreshMart <span className="text-emerald-400 font-light">POS</span></h1>
                                <p className="text-white/60 text-xs">Supermarket Workstation • Server-Verified Access</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {staffRoster.map(user => {
                                const isSelected = selectedUser?.id === user.id;
                                return (
                                    <div
                                        key={user.id}
                                        className={`p-3 rounded-2xl transition-all border flex items-center justify-between gap-2 group ${
                                            isSelected
                                                ? 'bg-emerald-600 border-emerald-400 shadow-lg scale-[1.02]'
                                                : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
                                        }`}
                                    >
                                        <div
                                            onClick={() => !requiresSetup && handleUserSelect(user)}
                                            className="flex items-center gap-2.5 flex-1 cursor-pointer overflow-hidden"
                                        >
                                            {(() => {
                                                const g = typeof resolveStaffGender === 'function' ? resolveStaffGender(user) : (user.gender === 'female' ? 'female' : 'male');
                                                const isFem = g === 'female';
                                                return (
                                                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 shadow-md ${
                                                        user.role === 'admin' ? 'bg-purple-600' :
                                                        user.role === 'manager' ? 'bg-blue-600' : (isFem ? 'bg-rose-600' : 'bg-emerald-600')
                                                    }`}>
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
                                            <div className="overflow-hidden">
                                                <p className="font-extrabold text-white text-xs truncate">{user.name}</p>
                                                <p className="text-[10px] text-white/60 uppercase tracking-wider font-mono">{user.role}</p>
                                            </div>
                                        </div>

                                        {!requiresSetup && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleUserSelect(user);
                                                    triggerFingerprintScan(user);
                                                }}
                                                className="p-2 rounded-xl bg-white/10 hover:bg-emerald-400 hover:text-slate-950 text-white/80 transition-all shadow-sm shrink-0 flex items-center gap-1"
                                                title={`Sign in as ${user.name}`}
                                            >
                                                <div className="icon-fingerprint text-base"></div>
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-white/60">
                        <div className="flex items-center gap-2">
                            <div className="icon-shield-check text-emerald-400 text-base"></div>
                            <span>SQLite Encrypted PIN &amp; Session Auth</span>
                        </div>
                        <span className="font-mono text-[10px] text-white/40">eTIMS Ready</span>
                    </div>
                </div>

                {/* Right: First-Run Setup or Staff Auth Methods */}
                <div className="w-full md:w-1/2 p-6 md:p-8 flex flex-col items-center justify-center relative bg-black/10">
                    {setupLoading ? (
                        <div className="text-center text-white/70 text-xs">Checking store workstation authentication...</div>
                    ) : pendingBioEnroll ? (
                        <div className="w-full max-w-sm bg-slate-950/75 border border-emerald-400/40 rounded-2xl p-6 space-y-4 text-center">
                            <div className="w-20 h-20 mx-auto rounded-full bg-emerald-500/20 border-2 border-emerald-400/60 flex items-center justify-center text-emerald-300">
                                <div className="icon-fingerprint text-4xl"></div>
                            </div>
                            <h3 className="text-lg font-extrabold text-white">Enable Phone Fingerprint?</h3>
                            <p className="text-xs text-white/75 leading-relaxed">
                                Register your mobile fingerprint / Touch ID for <strong>{pendingBioEnroll.user.name}</strong> so you can unlock FreshMart POS with one touch next time.
                            </p>
                            {error && <div className="text-rose-300 text-xs font-bold">{error}</div>}
                            <div className="flex flex-col gap-2.5 pt-1">
                                <button
                                    type="button"
                                    disabled={enrollingBio}
                                    onClick={handleCompleteMobileBioEnroll}
                                    className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs cursor-pointer flex items-center justify-center gap-2"
                                >
                                    <span className="icon-fingerprint text-base"></span>
                                    <span>{enrollingBio ? 'Touch Sensor Now...' : 'Register This Phone Fingerprint'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const u = pendingBioEnroll.user;
                                        const t = pendingBioEnroll.token;
                                        setPendingBioEnroll(null);
                                        onLogin(u, t);
                                    }}
                                    className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 text-xs font-bold cursor-pointer"
                                >
                                    Skip for Now &amp; Open POS
                                </button>
                            </div>
                        </div>
                    ) : requiresSetup ? (
                        <form onSubmit={handleFirstRunSetup} className="w-full max-w-sm bg-slate-950/65 border border-emerald-400/30 rounded-2xl p-6 space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                                    <div className="icon-shield-alert text-xl"></div>
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-white">First-Run Admin Setup</h3>
                                    <p className="text-xs text-white/65">Set initial hashed PINs for store owner &amp; cashiers</p>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-emerald-200 mb-1">Admin / Manager 4-Digit PIN (Default: 8989)</label>
                                <input
                                    type="password"
                                    value={setupAdminPin}
                                    onChange={(e) => { setError(''); setSetupAdminPin(e.target.value); }}
                                    placeholder="8989"
                                    required
                                    minLength={4}
                                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/20 text-white font-mono text-sm focus:outline-none focus:border-emerald-400"
                                    autoFocus
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-white/80 mb-1">Initial Cashier Roster 4-Digit PIN (Default: 8989)</label>
                                <input
                                    type="password"
                                    value={setupCashierPin}
                                    onChange={(e) => { setError(''); setSetupCashierPin(e.target.value); }}
                                    placeholder="8989"
                                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/20 text-white font-mono text-sm focus:outline-none focus:border-emerald-400"
                                />
                            </div>

                            {error && <div className="text-red-400 text-xs font-bold">{error}</div>}

                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs transition-colors"
                            >
                                {isSubmitting ? 'Securing Credentials...' : 'Claim Admin & Launch Till'}
                            </button>
                        </form>
                    ) : !selectedUser ? (
                        <div className="text-center text-white/70 max-w-xs">
                            <div
                                onClick={() => {
                                    const defaultUser = staffRoster[0];
                                    if (defaultUser) handleUserSelect(defaultUser);
                                }}
                                className="w-24 h-24 mx-auto mb-4 rounded-full border-2 border-emerald-400/50 bg-emerald-500/10 flex items-center justify-center cursor-pointer hover:scale-105 hover:bg-emerald-500/20 transition-all shadow-[0_0_30px_rgba(16,185,129,0.2)] group"
                                title="Select Admin to enter PIN"
                            >
                                <div className="icon-key-round text-4xl text-emerald-400 group-hover:scale-110 transition-transform"></div>
                            </div>
                            <h3 className="font-extrabold text-lg text-white mb-1">Select Cashier Account</h3>
                            <p className="text-xs text-white/60 mb-4">Choose any staff member on the left and enter their 4-digit server-verified PIN.</p>
                            <button
                                type="button"
                                onClick={() => staffRoster[0] && handleUserSelect(staffRoster[0])}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2 mx-auto"
                            >
                                <div className="icon-user-check text-sm"></div>
                                <span>Sign In as {staffRoster[0]?.name || 'Admin'}</span>
                            </button>
                        </div>
                    ) : (
                        <div className="w-full max-w-xs">
                            <div className="text-center mb-5">
                                <div className="w-16 h-16 mx-auto bg-white/10 rounded-2xl p-1 mb-2 ring-2 ring-white/20 flex items-center justify-center shadow-inner">
                                    <div className={`w-full h-full rounded-xl flex items-center justify-center text-xl font-black text-white shadow-inner ${
                                        selectedUser.role === 'admin' ? 'bg-purple-600' : 'bg-emerald-600'
                                    }`}>
                                        {selectedUser.name.charAt(0)}
                                    </div>
                                </div>
                                <h2 className="text-xl font-black text-white">Welcome, {selectedUser.name.split(' ')[0]}</h2>
                                <p className="text-white/60 text-xs">{selectedUser.name} • {selectedUser.role.toUpperCase()}</p>
                            </div>

                            <div className="flex gap-2 mb-4 p-1 bg-black/40 rounded-xl border border-white/10">
                                <button
                                    type="button"
                                    onClick={() => { setAuthMode('finger'); setResetMode(false); setError(''); }}
                                    className={`flex-1 py-2 rounded-lg text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                                        authMode === 'finger' && !resetMode
                                            ? 'bg-emerald-500 text-slate-950 shadow-md'
                                            : 'text-white/70 hover:text-white'
                                    }`}
                                >
                                    <div className="icon-fingerprint text-sm"></div>
                                    <span>Biometric</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { setAuthMode('pin'); setResetMode(false); setError(''); }}
                                    className={`flex-1 py-2 rounded-lg text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                                        authMode === 'pin' && !resetMode
                                            ? 'bg-white text-slate-950 shadow-md'
                                            : 'text-white/70 hover:text-white'
                                    }`}
                                >
                                    <div className="icon-key-round text-sm"></div>
                                    <span>PIN Code</span>
                                </button>
                            </div>

                            {successMsg && (
                                <div className="mb-4 p-3 bg-emerald-500/20 border border-emerald-400/50 rounded-xl text-emerald-300 text-xs font-bold text-center flex items-center justify-center gap-2">
                                    <div className="icon-circle-check text-base"></div>
                                    <span>{successMsg}</span>
                                </div>
                            )}

                            {authMode === 'finger' && (
                                <div className="flex flex-col items-center py-4 select-none">
                                    <div className="relative mb-4">
                                        <svg className="absolute inset-0 w-40 h-40 -m-3 transform -rotate-90 pointer-events-none">
                                            <circle cx="80" cy="80" r="72" stroke="currentColor" strokeWidth="4" fill="transparent" className="text-white/10" />
                                            <circle
                                                cx="80" cy="80" r="72" stroke="currentColor" strokeWidth="5" fill="transparent"
                                                strokeDasharray="452"
                                                strokeDashoffset={452 - (452 * scanProgress) / 100}
                                                className="text-emerald-400 transition-all duration-75"
                                            />
                                        </svg>

                                        <button
                                            type="button"
                                            onClick={() => triggerFingerprintScan(selectedUser)}
                                            className={`w-36 h-36 rounded-full border-4 flex flex-col items-center justify-center transition-all cursor-pointer relative z-10 shadow-2xl ${
                                                scanning
                                                    ? 'border-emerald-400 text-emerald-300 bg-emerald-500/30 shadow-[0_0_40px_rgba(16,185,129,0.5)] scale-105'
                                                    : 'border-emerald-400/50 text-white/90 hover:border-emerald-300 bg-white/5 hover:bg-emerald-500/10'
                                            }`}
                                        >
                                            <div className={`icon-fingerprint ${scanning ? 'text-6xl animate-pulse text-emerald-400' : 'text-5xl text-emerald-300'}`}></div>
                                        </button>
                                    </div>
                                    <p className="text-white font-extrabold text-sm">
                                        {scanning ? `Verifying Biometric... ${scanProgress}%` : 'Tap Sensor to Verify'}
                                    </p>
                                    <p className="text-white/65 text-xs text-center mt-1 max-w-[240px]">
                                        {platformBioAvailable
                                            ? (selectedUser.biometricEnrolled
                                                ? 'Phone fingerprint ready — tap to unlock with your sensor'
                                                : 'Sign in once with PIN (8989) on this phone to bind your fingerprint')
                                            : (sessionBiometricTokensRef.current[selectedUser.id]
                                                ? 'Session biometric bound — one-tap login active'
                                                : 'Open on your phone (Chrome/Safari HTTPS) to use mobile fingerprint')}
                                    </p>
                                </div>
                            )}

                            {authMode === 'pin' && (
                                <>
                                    {resetMode && (
                                        <div className="mb-3 space-y-2">
                                            <p className="text-amber-300 font-bold text-xs text-center">Set New PIN / Password, then enter Admin credentials below</p>
                                            <input
                                                type="password"
                                                maxLength={32}
                                                value={resetNewPin}
                                                onChange={(e) => setResetNewPin(e.target.value.slice(0, 32))}
                                                placeholder="New PIN or password (4+ chars)"
                                                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-amber-400/50 text-white text-center font-mono text-sm focus:outline-none focus:border-amber-300"
                                            />
                                        </div>
                                    )}
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const clean = inputVal.trim();
                                            if (clean.length < 4) {
                                                setError('Enter at least 4 characters for PIN or password.');
                                                return;
                                            }
                                            attemptPinLogin(clean);
                                        }}
                                        className="mb-3 space-y-2"
                                    >
                                        <label className="block text-[11px] font-bold text-white/75 text-center">
                                            {resetMode ? 'Type Admin PIN / Password or tap keypad' : 'Type PIN / Password on keyboard or tap keypad'}
                                        </label>
                                        <div className="flex items-center gap-1.5">
                                            <div className="relative flex-1">
                                                <input
                                                    ref={pinInputRef}
                                                    type={showPinValue ? 'text' : 'password'}
                                                    value={inputVal}
                                                    maxLength={32}
                                                    autoComplete="current-password"
                                                    disabled={isSubmitting}
                                                    onChange={(e) => {
                                                        setError('');
                                                        setInputVal(e.target.value.slice(0, 32));
                                                    }}
                                                    placeholder={resetMode ? 'Admin PIN / password...' : 'PIN or password...'}
                                                    className="w-full px-3.5 py-2.5 pr-9 rounded-xl bg-black/50 border border-white/20 text-white font-mono text-sm tracking-wider focus:outline-none focus:border-emerald-400"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPinValue(prev => !prev)}
                                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60 hover:text-white text-xs"
                                                    title={showPinValue ? 'Hide password' : 'Show password'}
                                                >
                                                    <span className={showPinValue ? 'icon-eye-off' : 'icon-eye'}></span>
                                                </button>
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={isSubmitting || inputVal.trim().length < 4}
                                                className="px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs transition-colors shrink-0"
                                            >
                                                {isSubmitting ? '...' : (resetMode ? 'Verify' : 'Unlock')}
                                            </button>
                                        </div>
                                    </form>
                                    <div className="flex justify-center gap-2.5 mb-4">
                                        {Array.from({ length: Math.min(Math.max(4, inputVal.length), 12) }).map((_, i) => (
                                            <div
                                                key={i}
                                                className={`w-3.5 h-3.5 rounded-full border-2 border-white/30 transition-all ${
                                                    inputVal.length > i ? 'bg-emerald-400 border-emerald-400 scale-110 shadow-sm' : 'bg-transparent'
                                                }`}
                                            ></div>
                                        ))}
                                    </div>
                                    <div className="grid grid-cols-3 gap-2.5 mb-3">
                                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
                                            <button
                                                key={num}
                                                type="button"
                                                onClick={() => handleNumClick(num.toString())}
                                                className="h-12 bg-white/10 hover:bg-white/20 active:bg-emerald-500/30 rounded-xl text-xl font-black text-white transition-all active:scale-95 border border-white/5"
                                            >
                                                {num}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            onClick={() => setInputVal('')}
                                            className="h-12 bg-red-500/20 hover:bg-red-500/40 text-red-200 rounded-xl text-xs font-black"
                                        >
                                            CLR
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleNumClick('0')}
                                            className="h-12 bg-white/10 hover:bg-white/20 rounded-xl text-xl font-black text-white active:scale-95 border border-white/5"
                                        >
                                            0
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setInputVal(prev => prev.slice(0, -1))}
                                            className="h-12 bg-white/10 hover:bg-white/20 text-white rounded-xl flex items-center justify-center border border-white/5"
                                        >
                                            <div className="icon-delete text-lg"></div>
                                        </button>
                                    </div>

                                    {!resetMode ? (
                                        <div className="text-center mt-2">
                                            <button
                                                type="button"
                                                onClick={() => { setResetMode(true); setInputVal(''); setError(''); }}
                                                className="text-white/55 hover:text-white text-[11px] font-bold transition-colors"
                                            >
                                                Forgot PIN? Admin Reset
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="text-center mt-2">
                                            <button
                                                type="button"
                                                onClick={() => { setResetMode(false); setInputVal(''); setResetNewPin(''); setError(''); }}
                                                className="text-white/55 hover:text-white text-[11px] font-bold transition-colors"
                                            >
                                                Cancel Reset
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}

                            {error && <div className="text-red-300 text-center font-bold text-xs mt-2">{error}</div>}
                        </div>
                    )}
                </div>
            </div>

            <div className="mt-4 w-full text-center font-mono text-[11px] font-bold text-white/75 z-10">
                FreshMart POS · Tel: +254792505624 · ***System Developed by clinton weisei***
            </div>
        </div>
    );
}