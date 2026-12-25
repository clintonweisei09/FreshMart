// Unified SQLite Ops Sync, Offline Queue, Emerald PDF & CSV Report Export Utility
(function () {
    const QUEUE_KEY = 'freshmart_offline_queue_v1';

    const readQueue = () => {
        try {
            const raw = localStorage.getItem(QUEUE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    };

    const writeQueue = (items) => {
        try {
            localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
        } catch {}
        try {
            window.dispatchEvent(new CustomEvent('freshmart-queue-change', { detail: { count: items.length } }));
        } catch {}
    };

    const buildHeaders = (extra = {}) => {
        if (typeof getAuthHeaders === 'function') {
            return getAuthHeaders(extra);
        }
        return { ...extra };
    };

    const hasAuth = () => {
        if (typeof getApiAuthToken === 'function') return Boolean(getApiAuthToken());
        return false;
    };

    const enqueueOfflineOp = (op) => {
        const list = readQueue();
        // Deduplicate ops targeting the same collection so latest state wins
        const filtered = op.collection
            ? list.filter(item => !(item.type === 'ops_save' && item.collection === op.collection))
            : list;
        filtered.push({
            id: `Q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            createdAt: new Date().toISOString(),
            ...op
        });
        writeQueue(filtered);
        return filtered.length;
    };

    const flushOfflineQueue = async () => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return { flushed: 0, remaining: readQueue().length, offline: true };
        }
        if (!hasAuth()) {
            return { flushed: 0, remaining: readQueue().length, unauthenticated: true };
        }
        const queue = readQueue();
        if (queue.length === 0) return { flushed: 0, remaining: 0 };

        let flushed = 0;
        const remaining = [];
        for (const item of queue) {
            try {
                if (item.type === 'ops_save' && item.collection) {
                    const res = await fetch(`/api/ops/${encodeURIComponent(item.collection)}`, {
                        method: 'PUT',
                        headers: buildHeaders({ 'Content-Type': 'application/json' }),
                        body: JSON.stringify({ data: item.data })
                    });
                    if (res.ok) { flushed++; continue; }
                } else if (item.type === 'sale_tx' && item.payload) {
                    const res = await fetch('/api/pos/tx/sale', {
                        method: 'POST',
                        headers: buildHeaders({ 'Content-Type': 'application/json' }),
                        body: JSON.stringify(item.payload)
                    });
                    if (res.ok) {
                        flushed++;
                        try {
                            const json = await res.json();
                            if (json && json.state) {
                                window.dispatchEvent(new CustomEvent('freshmart-state-synced', { detail: json }));
                            }
                        } catch {}
                        continue;
                    }
                    if (res.status === 409) {
                        flushed++;
                        continue;
                    }
                }
                remaining.push(item);
            } catch {
                remaining.push(item);
            }
        }
        writeQueue(remaining);
        return { flushed, remaining: remaining.length };
    };

    const opsLoadLocal = (localKey, fallback) => {
        try {
            const raw = localStorage.getItem(localKey);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            if (Array.isArray(fallback)) return Array.isArray(parsed) ? parsed : fallback;
            return parsed && typeof parsed === 'object' ? parsed : fallback;
        } catch {
            return fallback;
        }
    };

    const opsFetchFromServer = async (collection) => {
        if (!hasAuth()) return null;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
        try {
            const res = await fetch(`/api/ops/${encodeURIComponent(collection)}`, {
                headers: buildHeaders({ Accept: 'application/json' })
            });
            if (!res.ok) return null;
            const json = await res.json();
            return json && json.success ? json.data : null;
        } catch {
            return null;
        }
    };

    const opsSave = async (collection, localKey, data) => {
        try {
            localStorage.setItem(localKey, JSON.stringify(data));
        } catch {}
        if (!hasAuth() || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
            enqueueOfflineOp({ type: 'ops_save', collection, data, label: `Sync ${collection.replace(/_/g, ' ')}` });
            return { synced: false, queued: true };
        }
        try {
            const res = await fetch(`/api/ops/${encodeURIComponent(collection)}`, {
                method: 'PUT',
                headers: buildHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ data })
            });
            if (!res.ok) {
                enqueueOfflineOp({ type: 'ops_save', collection, data, label: `Sync ${collection.replace(/_/g, ' ')}` });
                return { synced: false, queued: true };
            }
            return { synced: true, queued: false };
        } catch {
            enqueueOfflineOp({ type: 'ops_save', collection, data, label: `Sync ${collection.replace(/_/g, ' ')}` });
            return { synced: false, queued: true };
        }
    };

    const downloadCsvReport = (filename, headers, rows) => {
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const lines = [headers.map(esc).join(',')];
        (Array.isArray(rows) ? rows : []).forEach(r => lines.push(r.map(esc).join(',')));
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
    };

    const downloadEmeraldReportPdf = async (payload) => {
        const res = await fetch('/api/reports/pdf', {
            method: 'POST',
            headers: buildHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload)
        });
        if (!res.ok) {
            throw new Error(`PDF export failed (${res.status}). Sign in or check connection.`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const safe = String(payload.filename || payload.title || 'FreshMart-Report').replace(/[^A-Za-z0-9_-]+/g, '-');
        a.download = safe.endsWith('.pdf') ? safe : `${safe}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        return true;
    };

    // Automatically flush queued updates whenever the browser comes back online
    if (typeof window !== 'undefined') {
        window.addEventListener('online', () => {
            flushOfflineQueue().catch(() => {});
        });
    }

    const api = {
        readQueue,
        enqueueOfflineOp,
        flushOfflineQueue,
        opsLoadLocal,
        opsFetchFromServer,
        opsSave,
        downloadCsvReport,
        downloadEmeraldReportPdf
    };

    if (typeof window !== 'undefined') {
        window.opsSync = api;
    }
})();
