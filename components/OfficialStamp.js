function OfficialStamp({
    title = 'FRESHMART',
    subtitle = '',
    line1 = 'P.O. BOX 100200-00100',
    line2 = 'MOI AVENUE, NAIROBI',
    phone = 'TEL: +254792505624',
    date = null,
    size = 'md',
    tilt = '-rotate-4',
    variant = 'emerald',
    className = ''
}) {
    const stampUid = React.useMemo(() => `fm-seal-${Math.random().toString(36).slice(2, 9)}`, []);

    const { formattedDate, formattedTime } = React.useMemo(() => {
        const pad2 = (n) => String(n).padStart(2, '0');
        const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        const fmtTime = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
        if (!date) {
            const now = new Date();
            return { formattedDate: fmtDate(now), formattedTime: fmtTime(now) };
        }
        const parsed = new Date(date);
        if (!isNaN(parsed.getTime())) {
            return { formattedDate: fmtDate(parsed), formattedTime: fmtTime(parsed) };
        }
        const parts = String(date).trim().split(/\s+/);
        return {
            formattedDate: parts[0] || String(date),
            formattedTime: parts.slice(1).join(' ')
        };
    }, [date]);

    const normalizedPhone = React.useMemo(() => {
        if (!phone) return 'TEL: +254792505624';
        const clean = String(phone).trim();
        return /^tel:/i.test(clean) ? clean.toUpperCase() : `TEL: ${clean}`;
    }, [phone]);

    const statusText = String(subtitle || 'PAID & VERIFIED').trim().toUpperCase();
    const isRefund = /REFUND|VOID|OVERDUE|CANCEL/i.test(statusText);
    const isCredit = /CREDIT|PENDING|IN TRANSIT|ORDER/i.test(statusText);
    const effectiveVariant = variant === 'auto' || variant === 'emerald'
        ? (isRefund ? 'crimson' : isCredit ? 'amber' : 'emerald')
        : variant;

    const palette = {
        emerald: { ink: '#065f46', accent: '#047857', bg: 'rgba(236, 253, 245, 0.72)' },
        crimson: { ink: '#991b1b', accent: '#b91c1c', bg: 'rgba(254, 242, 242, 0.72)' },
        amber: { ink: '#92400e', accent: '#b45309', bg: 'rgba(255, 251, 235, 0.72)' },
        slate: { ink: '#0f172a', accent: '#334155', bg: 'rgba(248, 250, 252, 0.72)' }
    }[effectiveVariant] || { ink: '#065f46', accent: '#047857', bg: 'rgba(236, 253, 245, 0.72)' };

    const topArcLabel = React.useMemo(() => {
        const cleanTitle = String(title || 'FRESHMART').trim().toUpperCase();
        return cleanTitle.length <= 12 ? `${cleanTitle} HOLDINGS LTD.` : cleanTitle;
    }, [title]);

    const bottomArcLabel = React.useMemo(() => {
        const raw = String(line2 || line1 || 'NAIROBI, KENYA - KRA eTIMS').trim().toUpperCase();
        return raw.length > 28 ? raw.slice(0, 28) : raw;
    }, [line1, line2]);

    const branchTag = String(line1 || 'OFFICIAL SEAL').trim().toUpperCase().slice(0, 20);
    const statusFontSize = statusText.length > 18 ? 9.8 : statusText.length > 14 ? 11.2 : statusText.length > 10 ? 12.6 : 13.8;
    const dtCompact = `${formattedDate}${formattedTime ? ` ${formattedTime}` : ''}`;

    const ticks = React.useMemo(() => {
        const list = [];
        for (let i = 0; i < 60; i++) {
            const a = (i * 2 * Math.PI) / 60;
            const rOuter = i % 5 === 0 ? 79.5 : 77.5;
            const rInner = 73.2;
            list.push({
                x1: (110 + Math.cos(a) * rOuter).toFixed(2),
                y1: (110 + Math.sin(a) * rOuter).toFixed(2),
                x2: (110 + Math.cos(a) * rInner).toFixed(2),
                y2: (110 + Math.sin(a) * rInner).toFixed(2),
                w: i % 5 === 0 ? 1.15 : 0.75
            });
        }
        return list;
    }, []);

    const sizePx = {
        sm: 'w-32 h-32 sm:w-36 sm:h-36',
        md: 'w-36 h-36 sm:w-44 sm:h-44',
        lg: 'w-44 h-44 sm:w-52 sm:h-52'
    }[size] || 'w-36 h-36 sm:w-44 sm:h-44';

    const topPathId = `${stampUid}-top`;
    const botPathId = `${stampUid}-bot`;

    return (
        <div
            className={`${sizePx} max-w-full relative inline-flex items-center justify-center transform ${tilt} pointer-events-none select-none ${className}`}
            role="img"
            aria-label={`Official corporate seal: ${topArcLabel} - ${statusText}`}
        >
            <svg viewBox="0 0 220 220" className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <path id={topPathId} d="M 21,110 A 89,89 0 0,1 199,110" />
                    <path id={botPathId} d="M 18,110 A 92,92 0 0,0 202,110" />
                </defs>

                {/* Crisp tinted backing + authoritative outer architectural rings */}
                <circle cx="110" cy="110" r="106" fill={palette.bg} stroke={palette.ink} strokeWidth="1.2" strokeOpacity="0.9" />
                <circle cx="110" cy="110" r="102" fill="none" stroke={palette.ink} strokeWidth="3.8" strokeOpacity="0.92" />
                <circle cx="110" cy="110" r="97.5" fill="none" stroke={palette.accent} strokeWidth="0.9" strokeOpacity="0.75" />

                {/* 60-tick precision security notched ring */}
                <g stroke={palette.ink} strokeOpacity="0.75">
                    {ticks.map((tk, idx) => (
                        <line key={idx} x1={tk.x1} y1={tk.y1} x2={tk.x2} y2={tk.y2} strokeWidth={tk.w} />
                    ))}
                </g>

                {/* Inner medallion double containment rings */}
                <circle cx="110" cy="110" r="71.5" fill="none" stroke={palette.ink} strokeWidth="1.8" strokeOpacity="0.9" />
                <circle cx="110" cy="110" r="68" fill="none" stroke={palette.accent} strokeWidth="0.75" strokeOpacity="0.7" />

                {/* Balanced corporate rim typography */}
                <text fill={palette.ink} fontFamily="'Plus Jakarta Sans', 'JetBrains Mono', sans-serif" fontSize="10.8" fontWeight="800" letterSpacing="2.0">
                    <textPath href={`#${topPathId}`} startOffset="50%" textAnchor="middle">
                        {topArcLabel}
                    </textPath>
                </text>
                <text fill={palette.ink} fontFamily="'Plus Jakarta Sans', 'JetBrains Mono', sans-serif" fontSize="8.8" fontWeight="700" letterSpacing="1.3">
                    <textPath href={`#${botPathId}`} startOffset="50%" textAnchor="middle">
                        {bottomArcLabel}
                    </textPath>
                </text>

                {/* Clean diamond lozenge dividers at 9 o'clock & 3 o'clock */}
                <g fill={palette.ink}>
                    <polygon points="22,107 26.5,110 22,113 17.5,110" />
                    <polygon points="198,107 202.5,110 198,113 193.5,110" />
                </g>

                {/* Top inner medallion seal mark */}
                <text x="110" y="65" textAnchor="middle" fill={palette.ink} fontFamily="'JetBrains Mono', monospace" fontSize="7.4" fontWeight="800" letterSpacing="1.0">
                    OFFICIAL SEAL
                </text>
                <line x1="82" y1="70" x2="138" y2="70" stroke={palette.accent} strokeWidth="0.8" strokeOpacity="0.75" />
                <text x="110" y="81" textAnchor="middle" fill={palette.accent} fontFamily="'JetBrains Mono', monospace" fontSize="6.9" fontWeight="700" letterSpacing="0.5">
                    {branchTag}
                </text>

                {/* Authoritative Trodat/Colop central horizontal status frame */}
                <rect x="33" y="88" width="154" height="40" rx="2" fill="#ffffff" fillOpacity="0.92" stroke={palette.ink} strokeWidth="2.1" />
                <line x1="36" y1="91.5" x2="184" y2="91.5" stroke={palette.accent} strokeWidth="0.7" />
                <line x1="36" y1="124.5" x2="184" y2="124.5" stroke={palette.accent} strokeWidth="0.7" />
                <polygon points="41,106 43.2,108 41,110 38.8,108" fill={palette.accent} />
                <polygon points="179,106 181.2,108 179,110 176.8,108" fill={palette.accent} />

                <text x="110" y="109" textAnchor="middle" fill={palette.ink} fontFamily="'Plus Jakarta Sans', sans-serif" fontSize={statusFontSize} fontWeight="900" letterSpacing="0.8">
                    {statusText}
                </text>
                <text x="110" y="121" textAnchor="middle" fill={palette.ink} fontFamily="'JetBrains Mono', monospace" fontSize="8.3" fontWeight="800" letterSpacing="0.4">
                    {normalizedPhone}
                </text>

                {/* Precision framed bottom date-stamp box */}
                <rect x="52" y="136" width="116" height="17" rx="1.5" fill="none" stroke={palette.ink} strokeWidth="1.0" />
                <text x="110" y="147.8" textAnchor="middle" fill={palette.ink} fontFamily="'JetBrains Mono', monospace" fontSize="7.8" fontWeight="800" letterSpacing="0.35">
                    {dtCompact}
                </text>
                <text x="110" y="164" textAnchor="middle" fill={palette.accent} fontFamily="'JetBrains Mono', monospace" fontSize="6.6" fontWeight="700" letterSpacing="0.8">
                    KRA eTIMS VERIFIED
                </text>
            </svg>
        </div>
    );
}
