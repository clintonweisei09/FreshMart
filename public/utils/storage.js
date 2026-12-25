const STORAGE_KEYS = {
    PRODUCTS: 'pos_products',
    HISTORY: 'pos_history',
    CASH_DRAWER: 'pos_cash_drawer',
    CUSTOMERS: 'pos_customers',
    TRANSFERS: 'pos_transfers',
    SUPPLIERS: 'pos_suppliers',
    PURCHASE_ORDERS: 'pos_purchase_orders',
    DRAWER_DENOMINATIONS: 'pos_drawer_denominations',
    PARKED_CARTS: 'pos_parked_carts',
    VOID_LOGS: 'pos_void_logs',
    ACTIVE_SHIFT: 'pos_active_shift',
    SHIFT_HISTORY: 'pos_shift_history',
    EXPENSES: 'pos_expenses',
    DEBTORS: 'pos_debtors',
    ACTIVE_BRANCH: 'pos_active_branch',
    PRICING_MODE: 'pos_pricing_mode',
    BANK_TOTAL: 'pos_bank_total',
    SALES_TOTALS: 'pos_sales_totals'
};

// Strictly in-memory session storage (never persisted to localStorage / sessionStorage)
let inMemoryAuthToken = '';
let inMemoryServerVersion = 0;

const setApiAuthToken = (token) => {
    inMemoryAuthToken = typeof token === 'string' ? token : '';
};

const getApiAuthToken = () => inMemoryAuthToken;

const getServerStateVersion = () => inMemoryServerVersion;

const setServerStateVersion = (v) => {
    const n = Number(v);
    if (!isNaN(n) && n >= 0) inMemoryServerVersion = n;
};

const getAuthHeaders = (extra = {}) => {
    const headers = { ...extra };
    if (inMemoryAuthToken) {
        headers.Authorization = `Bearer ${inMemoryAuthToken}`;
    }
    return headers;
};

const apiRequest = async (url, { method = 'GET', body, timeoutMs = 6000 } = {}) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
        const headers = getAuthHeaders({ Accept: 'application/json' });
        let encodedBody;
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
            encodedBody = JSON.stringify(body);
        }
        const res = await fetch(url, {
            method,
            headers,
            body: encodedBody,
            signal: controller ? controller.signal : undefined
        });
        if (timer) clearTimeout(timer);
        const json = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data: json };
    } catch (err) {
        if (timer) clearTimeout(timer);
        return { ok: false, status: 0, data: { success: false, error: err?.message || 'Network unavailable' } };
    }
};

const getStoredData = (key, defaultData) => {
    try {
        const stored = localStorage.getItem(key);
        return stored ? JSON.parse(stored) : defaultData;
    } catch (e) {
        console.error('Error loading data', e);
        return defaultData;
    }
};

const setStoredData = (key, data) => {
    try {
        localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
        console.error('Error saving data', e);
    }
};

const fetchServerPosState = async () => {
    if (!inMemoryAuthToken) return null;
    const res = await apiRequest('/api/pos/state', { method: 'GET', timeoutMs: 4000 });
    if (res.ok && res.data?.success) {
        if (typeof res.data.version === 'number') setServerStateVersion(res.data.version);
        return res.data;
    }
    return null;
};

const pushServerPosState = async (statePayload, updatedBy = 'POS-001', options = {}) => {
    if (!inMemoryAuthToken) return null;
    const res = await apiRequest('/api/pos/state', {
        method: 'POST',
        body: {
            state: statePayload,
            updatedBy,
            baseVersion: options.force ? undefined : (inMemoryServerVersion || undefined),
            force: Boolean(options.force)
        },
        timeoutMs: 5000
    });
    if (res.ok && res.data?.success) {
        if (typeof res.data.version === 'number') setServerStateVersion(res.data.version);
        return res.data;
    }
    if (res.status === 409) {
        return { conflict: true, ...res.data };
    }
    return null;
};

const commitServerPosTx = async (txType, payload) => {
    if (!inMemoryAuthToken) return null;
    const res = await apiRequest(`/api/pos/tx/${txType}`, {
        method: 'POST',
        body: payload,
        timeoutMs: 8000
    });
    if (res.ok && res.data?.success) {
        if (typeof res.data.version === 'number') setServerStateVersion(res.data.version);
        return res.data;
    }
    return { success: false, status: res.status, error: res.data?.error || 'Transaction error' };
};