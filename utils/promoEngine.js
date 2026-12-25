// Automated Promotions, Bundles, Happy-Hour & Coupon Engine + Audit Logger
(function () {
    const PROMO_STORAGE_KEY = 'freshmart_promotions_v1';

    const DEFAULT_PROMOTIONS = [
        {
            id: 'PRM-FRESH100',
            name: 'Fresh Basket KES 100 Off',
            type: 'coupon',
            couponCode: 'FRESH100',
            discountKind: 'fixed',
            value: 100,
            minSpend: 1000,
            minQty: 1,
            targetCategory: '',
            startHour: 0,
            endHour: 23,
            activeDays: [0, 1, 2, 3, 4, 5, 6],
            active: true,
            stackable: true,
            redemptions: 0
        },
        {
            id: 'PRM-BEV-BUNDLE',
            name: 'Beverage Multi-Buy (3+ = 10% Off)',
            type: 'bundle',
            couponCode: '',
            discountKind: 'percent',
            value: 10,
            minSpend: 0,
            minQty: 3,
            targetCategory: 'Beverages',
            startHour: 0,
            endHour: 23,
            activeDays: [0, 1, 2, 3, 4, 5, 6],
            active: true,
            stackable: true,
            redemptions: 0
        },
        {
            id: 'PRM-HAPPY-HR',
            name: 'Evening Rush Happy Hour (5% Off)',
            type: 'percent',
            couponCode: '',
            discountKind: 'percent',
            value: 5,
            minSpend: 500,
            minQty: 1,
            targetCategory: '',
            startHour: 17,
            endHour: 20,
            activeDays: [1, 2, 3, 4, 5],
            active: false,
            stackable: true,
            redemptions: 0
        }
    ];

    const loadPromotionsLocal = () => {
        try {
            const raw = localStorage.getItem(PROMO_STORAGE_KEY);
            if (!raw) return DEFAULT_PROMOTIONS.slice();
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : DEFAULT_PROMOTIONS.slice();
        } catch {
            return DEFAULT_PROMOTIONS.slice();
        }
    };

    const savePromotions = async (list) => {
        const clean = Array.isArray(list) ? list : [];
        if (window.opsSync) {
            return window.opsSync.opsSave('promotions', PROMO_STORAGE_KEY, clean);
        }
        try { localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(clean)); } catch {}
        return { synced: false, queued: true };
    };

    const matchesCategory = (item, targetCategory) => {
        if (!targetCategory || !String(targetCategory).trim()) return true;
        const target = String(targetCategory).trim().toLowerCase();
        const cat = String(item.category || '').toLowerCase();
        const name = String(item.name || '').toLowerCase();
        return cat.includes(target) || name.includes(target);
    };

    const isRuleWithinWindow = (rule, now) => {
        const day = now.getDay();
        const hr = now.getHours();
        const days = Array.isArray(rule.activeDays) && rule.activeDays.length > 0 ? rule.activeDays : [0, 1, 2, 3, 4, 5, 6];
        if (!days.includes(day)) return false;
        const startH = Number(rule.startHour ?? 0);
        const endH = Number(rule.endHour ?? 23);
        if (startH <= endH) return hr >= startH && hr <= endH;
        return hr >= startH || hr <= endH;
    };

    const evaluateCartPromotions = (cart, rules, rawCoupon, nowDate) => {
        const items = Array.isArray(cart) ? cart : [];
        const list = Array.isArray(rules) ? rules : loadPromotionsLocal();
        const now = nowDate instanceof Date ? nowDate : new Date();
        const coupon = String(rawCoupon || '').trim().toUpperCase();

        const grossTotal = items.reduce((s, it) => s + Number(it.price || 0) * Number(it.quantity || 0), 0);
        const appliedPromos = [];
        let totalPromoDiscount = 0;
        let couponApplied = null;
        let couponError = '';

        if (items.length === 0 || grossTotal <= 0) {
            return { totalPromoDiscount: 0, appliedPromos: [], couponApplied: null, couponError: '' };
        }

        let couponMatchedRule = false;

        for (const rule of list) {
            if (!rule || !rule.active) continue;
            if (!isRuleWithinWindow(rule, now)) continue;

            const isCouponRule = rule.type === 'coupon' || Boolean(String(rule.couponCode || '').trim());
            if (isCouponRule) {
                const code = String(rule.couponCode || '').trim().toUpperCase();
                if (!coupon || coupon !== code) continue;
                couponMatchedRule = true;
            }

            const eligibleItems = items.filter(it => matchesCategory(it, rule.targetCategory));
            const eligibleSpend = eligibleItems.reduce((s, it) => s + Number(it.price || 0) * Number(it.quantity || 0), 0);
            const eligibleQty = eligibleItems.reduce((s, it) => s + Number(it.quantity || 0), 0);

            if (eligibleItems.length === 0) continue;
            if (Number(rule.minSpend || 0) > 0 && eligibleSpend < Number(rule.minSpend)) continue;
            if (Number(rule.minQty || 0) > 0 && eligibleQty < Number(rule.minQty)) continue;

            let savings = 0;
            if (rule.type === 'bogo') {
                const buyQty = Math.max(1, Number(rule.minQty || 2));
                const freeSets = Math.floor(eligibleQty / (buyQty + 1));
                if (freeSets > 0) {
                    const cheapest = Math.min(...eligibleItems.map(it => Number(it.price || 0)));
                    savings = freeSets * cheapest;
                }
            } else if (rule.discountKind === 'fixed' || rule.type === 'fixed') {
                savings = Math.min(eligibleSpend, Number(rule.value || 0));
            } else {
                const pct = Math.max(0, Math.min(100, Number(rule.value || 0)));
                savings = eligibleSpend * (pct / 100);
            }

            savings = Math.round(Math.max(0, savings) * 100) / 100;
            if (savings <= 0) continue;

            const entry = {
                id: rule.id,
                name: rule.name,
                type: rule.type,
                couponCode: isCouponRule ? String(rule.couponCode || '').toUpperCase() : undefined,
                amount: savings
            };
            appliedPromos.push(entry);
            totalPromoDiscount += savings;
            if (isCouponRule) couponApplied = entry;
            if (rule.stackable === false) break;
        }

        if (coupon && !couponMatchedRule) {
            couponError = `Coupon "${coupon}" not found or inactive.`;
        } else if (coupon && couponMatchedRule && !couponApplied) {
            couponError = `Cart does not meet minimum requirement for "${coupon}".`;
        }

        totalPromoDiscount = Math.min(grossTotal, Math.round(totalPromoDiscount * 100) / 100);
        return { totalPromoDiscount, appliedPromos, couponApplied, couponError };
    };

    const logSecurityAudit = async (action, severity, target, details) => {
        try {
            const headers = typeof getAuthHeaders === 'function'
                ? getAuthHeaders({ 'Content-Type': 'application/json' })
                : { 'Content-Type': 'application/json' };
            if (!headers.Authorization) return;
            await fetch('/api/admin/audit', {
                method: 'POST',
                headers,
                body: JSON.stringify({ action, severity: severity || 'info', target: target || '', details: details || null })
            });
        } catch {}
    };

    if (typeof window !== 'undefined') {
        window.promoEngine = {
            DEFAULT_PROMOTIONS,
            PROMO_STORAGE_KEY,
            loadPromotionsLocal,
            savePromotions,
            evaluateCartPromotions,
            logSecurityAudit
        };
    }
})();
