// Direct ESC/POS Thermal Printer & Cash Drawer Utility (WebSerial / WebUSB + Browser Fallback)
(function () {
    const ESC = 0x1b;
    const GS = 0x1d;
    const LF = 0x0a;

    const toAsciiBytes = (str) => {
        const clean = String(str ?? '').replace(/[^\x20-\x7e]/g, ' ');
        const arr = new Array(clean.length);
        for (let i = 0; i < clean.length; i++) arr[i] = clean.charCodeAt(i);
        return arr;
    };

    const padLine = (left, right, cols) => {
        const l = String(left ?? '');
        const r = String(right ?? '');
        const maxLeft = Math.max(4, cols - r.length - 1);
        const lCut = l.length > maxLeft ? l.slice(0, maxLeft) : l;
        const spaces = Math.max(1, cols - lCut.length - r.length);
        return lCut + ' '.repeat(spaces) + r;
    };

    const encodeQrCommands = (text) => {
        const bytes = toAsciiBytes(text);
        const len = bytes.length + 3;
        const pL = len & 0xff;
        const pH = (len >> 8) & 0xff;
        return [
            GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00, // QR model 2
            GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x05,       // Module size 5
            GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x30,       // ECC L
            GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...bytes, // Store data
            GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30,       // Print QR
            LF
        ];
    };

    const encodeEscPosReceipt = (tx, opts = {}) => {
        const cols = opts.paperWidth === '58mm' ? 32 : 48;
        const divider = '-'.repeat(cols);
        const out = [];
        const push = (...b) => out.push(...b);
        const line = (s = '') => { out.push(...toAsciiBytes(s), LF); };

        // Init
        push(ESC, 0x40);
        // Header centered + double height bold
        push(ESC, 0x61, 0x01, ESC, 0x45, 0x01, GS, 0x21, 0x11);
        line(opts.storeName || 'FRESHMART POS');
        push(GS, 0x21, 0x00, ESC, 0x45, 0x00);
        line(opts.branchName || 'Main Store (CBD), Nairobi');
        line('Tel: +254792505624');
        line(divider);

        // Left aligned receipt meta
        push(ESC, 0x61, 0x00);
        line(padLine(`Receipt: ${tx?.id || 'TX'}`, String(tx?.date || new Date().toISOString()).slice(0, 10), cols));
        line(padLine(`Cashier: ${tx?.cashier || 'Staff'}`, tx?.paymentMethod || 'Cash', cols));
        if (tx?.customerName && tx.customerName !== 'Walk-in') {
            line(`Customer: ${tx.customerName}`);
        }
        if (tx?.mpesaReceipt) {
            line(`M-Pesa Ref: ${tx.mpesaReceipt}`);
        }
        line(divider);

        // Items
        const items = Array.isArray(tx?.items) ? tx.items : [];
        for (const it of items) {
            const qty = Number(it.quantity || it.qty || 1);
            const price = Number(it.price || 0);
            line(String(it.name || 'Item').slice(0, cols));
            line(padLine(`  ${qty} x ${price.toFixed(2)}`, (qty * price).toFixed(2), cols));
        }
        line(divider);

        const total = Number(tx?.total || 0);
        const disc = Number(tx?.discount || 0);
        const vat = Number(tx?.taxAmount ?? (total - total / 1.16));
        if (disc > 0) line(padLine('Discount / Promo:', `-${disc.toFixed(2)}`, cols));
        line(padLine('VAT (16% incl.):', vat.toFixed(2), cols));

        push(ESC, 0x45, 0x01, GS, 0x21, 0x01);
        line(padLine('TOTAL KES', total.toFixed(2), cols));
        push(GS, 0x21, 0x00, ESC, 0x45, 0x00);

        if (Number(tx?.change || 0) > 0) {
            line(padLine('Change Given:', Number(tx.change).toFixed(2), cols));
        }
        line(divider);

        // Optional QR code for verified digital invoice
        if (tx?.receiptUrl || tx?.qrUrl) {
            push(ESC, 0x61, 0x01);
            line('Scan for verified PDF invoice:');
            push(...encodeQrCommands(tx.receiptUrl || tx.qrUrl));
        }

        // Footer
        push(ESC, 0x61, 0x01);
        line('Thank you for shopping with us!');
        line('***System Developed by clinton weisei***');
        push(LF, LF, LF);

        // Optional cash drawer kick (ESC p 0 25 250)
        if (opts.openDrawer) {
            push(ESC, 0x70, 0x00, 0x19, 0xfa);
        }
        // Partial paper cut (GS V 66 0)
        if (opts.cut !== false) {
            push(GS, 0x56, 0x42, 0x00);
        }

        return new Uint8Array(out);
    };

    const encodeCashDrawerKick = () => new Uint8Array([ESC, 0x70, 0x00, 0x19, 0xfa]);

    const encodeTestSlip = (opts = {}) => encodeEscPosReceipt({
        id: 'TEST-80MM',
        date: new Date().toISOString(),
        cashier: opts.cashier || 'Admin',
        paymentMethod: 'TEST PRINT',
        items: [
            { name: 'ESC/POS Thermal Printer Test', quantity: 1, price: 0 },
            { name: `Paper Width: ${opts.paperWidth || '80mm'}`, quantity: 1, price: 0 }
        ],
        total: 0,
        taxAmount: 0
    }, { ...opts, cut: true });

    const sendBytesViaWebSerial = async (bytes, baudRate = 9600) => {
        if (typeof navigator === 'undefined' || !navigator.serial) {
            return { ok: false, error: 'WebSerial is not supported on this browser. Use browser thermal print instead.' };
        }
        let port = null;
        try {
            const ports = await navigator.serial.getPorts();
            port = ports[0] || await navigator.serial.requestPort();
            await port.open({ baudRate: Number(baudRate || 9600) });
            const writer = port.writable.getWriter();
            await writer.write(bytes);
            writer.releaseLock();
            await port.close();
            return { ok: true, mode: 'webserial' };
        } catch (err) {
            try { if (port) await port.close(); } catch {}
            return { ok: false, error: err?.message || 'Printer connection cancelled.' };
        }
    };

    const sendBytesViaWebUsb = async (bytes) => {
        if (typeof navigator === 'undefined' || !navigator.usb) {
            return { ok: false, error: 'WebUSB is not supported on this browser.' };
        }
        try {
            const devs = await navigator.usb.getDevices();
            const dev = devs[0] || await navigator.usb.requestDevice({ filters: [] });
            await dev.open();
            if (!dev.configuration) await dev.selectConfiguration(1);
            const iface = dev.configuration.interfaces[0];
            await dev.claimInterface(iface.interfaceNumber);
            const ep = iface.alternate.endpoints.find(e => e.direction === 'out');
            if (!ep) return { ok: false, error: 'No OUT endpoint found on USB printer.' };
            await dev.transferOut(ep.endpointNumber, bytes);
            await dev.close();
            return { ok: true, mode: 'webusb' };
        } catch (err) {
            return { ok: false, error: err?.message || 'USB printer pairing cancelled.' };
        }
    };

    const printReceiptEscPos = async (tx, opts = {}) => {
        const bytes = encodeEscPosReceipt(tx, opts);
        if (opts.transport === 'usb' && navigator?.usb) {
            return sendBytesViaWebUsb(bytes);
        }
        if (navigator?.serial) {
            const res = await sendBytesViaWebSerial(bytes, opts.baudRate || 9600);
            if (res.ok) return res;
        }
        return { ok: false, fallbackBrowserPrint: true, error: 'Direct ESC/POS printer not paired — falling back to browser print.' };
    };

    const kickCashDrawer = async (transport = 'serial') => {
        const bytes = encodeCashDrawerKick();
        if (transport === 'usb' && navigator?.usb) return sendBytesViaWebUsb(bytes);
        return sendBytesViaWebSerial(bytes, 9600);
    };

    if (typeof window !== 'undefined') {
        window.escPos = {
            encodeEscPosReceipt,
            encodeCashDrawerKick,
            encodeTestSlip,
            sendBytesViaWebSerial,
            sendBytesViaWebUsb,
            printReceiptEscPos,
            kickCashDrawer
        };
    }
})();
