const DIGITAL_CATEGORY_PALETTES = {
    all: { bg1: '#0f172a', bg2: '#064e3b', accent: '#34d399', light: '#ecfdf5', code: 'ALL', tag: 'CATALOG' },
    fruits: { bg1: '#064e3b', bg2: '#059669', accent: '#6ee7b7', light: '#ecfdf5', code: 'FRU', tag: 'FRESH PRODUCE' },
    dairy: { bg1: '#0c4a6e', bg2: '#0284c7', accent: '#7dd3fc', light: '#f0f9ff', code: 'DAI', tag: 'DAIRY & CHILLED' },
    bakery: { bg1: '#78350f', bg2: '#d97706', accent: '#fcd34d', light: '#fffbeb', code: 'BAK', tag: 'FRESH BAKERY' },
    meat: { bg1: '#881337', bg2: '#e11d48', accent: '#fda4af', light: '#fff1f2', code: 'MEA', tag: 'BUTCHERY' },
    beverages: { bg1: '#312e81', bg2: '#4f46e5', accent: '#a5b4fc', light: '#eef2ff', code: 'BEV', tag: 'BEVERAGES' },
    snacks: { bg1: '#7c2d12', bg2: '#ea580c', accent: '#fdba74', light: '#fff7ed', code: 'SNA', tag: 'SNACKS' },
    pantry: { bg1: '#134e4a', bg2: '#0d9488', accent: '#5eead4', light: '#f0fdfa', code: 'PAN', tag: 'DRY PANTRY' },
    household: { bg1: '#164e63', bg2: '#0891b2', accent: '#67e8f9', light: '#ecfeff', code: 'HOU', tag: 'HOME CARE' },
    personal: { bg1: '#4c1d95', bg2: '#7c3aed', accent: '#c4b5fd', light: '#f5f3ff', code: 'PER', tag: 'PERSONAL CARE' }
};

const buildDigitalProductArtworkSvg = (product = {}) => {
    const cat = String(product.category || 'pantry').toLowerCase();
    const pal = DIGITAL_CATEGORY_PALETTES[cat] || DIGITAL_CATEGORY_PALETTES.pantry;
    const rawName = String(product.name || 'Item').replace(/[<>&"']/g, '').trim();
    const words = rawName.split(/\s+/).filter(Boolean);
    const initials = (words.length >= 2
        ? words[0][0] + words[1][0]
        : rawName.slice(0, 2)
    ).toUpperCase() || 'SM';
    const skuText = String(product.sku || `${pal.code}-${String(product.id || '01').padStart(3, '0')}`).replace(/[<>&"']/g, '').slice(0, 10);
    const uomText = String(product.uom || 'Pcs').replace(/[<>&"']/g, '').toUpperCase().slice(0, 5);
    const taxCode = String(product.taxClass || 'A').replace(/[<>&"']/g, '').slice(0, 1);

    let motif = '';
    if (cat === 'fruits') {
        motif = `<circle cx="76" cy="54" r="22" fill="${pal.accent}" fill-opacity="0.22"/><path d="M76 34 C82 28 90 30 88 38 C82 40 77 38 76 34 Z" fill="${pal.accent}"/><circle cx="76" cy="57" r="14" fill="${pal.accent}" fill-opacity="0.88"/>`;
    } else if (cat === 'dairy') {
        motif = `<rect x="61" y="34" width="30" height="40" rx="5" fill="${pal.accent}" fill-opacity="0.25" stroke="${pal.accent}" stroke-width="2"/><path d="M65 34 L76 26 L87 34 Z" fill="${pal.accent}" fill-opacity="0.85"/><rect x="67" y="47" width="18" height="12" rx="3" fill="${pal.light}" fill-opacity="0.9"/>`;
    } else if (cat === 'bakery') {
        motif = `<ellipse cx="76" cy="56" rx="22" ry="13" fill="${pal.accent}" fill-opacity="0.88"/><path d="M62 50 Q70 43 74 53 M76 47 Q82 41 86 52" stroke="${pal.bg1}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    } else if (cat === 'meat') {
        motif = `<path d="M56 54 C56 40 72 34 86 40 C98 46 98 64 84 70 C68 74 56 66 56 54 Z" fill="${pal.accent}" fill-opacity="0.85"/><circle cx="71" cy="53" r="5" fill="${pal.light}"/>`;
    } else if (cat === 'beverages') {
        motif = `<rect x="65" y="36" width="22" height="38" rx="6" fill="${pal.accent}" fill-opacity="0.28" stroke="${pal.accent}" stroke-width="2"/><rect x="69" y="28" width="14" height="8" rx="2" fill="${pal.accent}"/><path d="M66 52 Q76 47 86 52 L86 70 Q76 74 66 70 Z" fill="${pal.accent}" fill-opacity="0.82"/>`;
    } else if (cat === 'snacks') {
        motif = `<rect x="59" y="34" width="34" height="40" rx="7" fill="${pal.accent}" fill-opacity="0.25" stroke="${pal.accent}" stroke-width="2"/><circle cx="76" cy="54" r="10" fill="${pal.accent}" fill-opacity="0.9"/><circle cx="72" cy="51" r="2" fill="${pal.bg1}"/><circle cx="80" cy="56" r="2" fill="${pal.bg1}"/>`;
    } else if (cat === 'household') {
        motif = `<path d="M60 52 L76 34 L92 52 L88 52 L88 72 L64 72 L64 52 Z" fill="${pal.accent}" fill-opacity="0.85"/><rect x="72" y="57" width="8" height="15" rx="2" fill="${pal.bg1}"/>`;
    } else if (cat === 'personal') {
        motif = `<circle cx="76" cy="54" r="20" fill="${pal.accent}" fill-opacity="0.24"/><path d="M76 42 V66 M64 54 H88" stroke="${pal.accent}" stroke-width="5" stroke-linecap="round"/>`;
    } else {
        motif = `<rect x="57" y="38" width="38" height="34" rx="5" fill="${pal.accent}" fill-opacity="0.25" stroke="${pal.accent}" stroke-width="2"/><path d="M57 48 H95 M76 38 V72" stroke="${pal.accent}" stroke-width="2"/>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
        <defs>
            <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="${pal.bg1}"/>
                <stop offset="100%" stop-color="${pal.bg2}"/>
            </linearGradient>
        </defs>
        <rect width="120" height="120" rx="20" fill="url(#g)"/>
        <circle cx="98" cy="22" r="26" fill="${pal.accent}" fill-opacity="0.12"/>
        <rect x="8" y="8" width="104" height="104" rx="14" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1"/>
        ${motif}
        <text x="14" y="32" fill="#ffffff" font-family="system-ui,-apple-system,sans-serif" font-size="22" font-weight="900" letter-spacing="-0.5">${initials}</text>
        <rect x="12" y="86" width="96" height="22" rx="6" fill="#000000" fill-opacity="0.32"/>
        <text x="18" y="101" fill="${pal.accent}" font-family="ui-monospace,monospace" font-size="9.5" font-weight="700">${skuText}</text>
        <text x="102" y="101" text-anchor="end" fill="#ffffff" font-family="ui-monospace,monospace" font-size="9" font-weight="700">${uomText}·${taxCode}</text>
    </svg>`;

    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const CATEGORIES = [
    { id: 'all', name: 'All Items', icon: 'layout-grid', color: 'bg-slate-800' },
    { id: 'fruits', name: 'Fruits', icon: 'apple', color: 'bg-emerald-700' },
    { id: 'dairy', name: 'Dairy', icon: 'milk', color: 'bg-sky-600' },
    { id: 'bakery', name: 'Bakery', icon: 'croissant', color: 'bg-amber-600' },
    { id: 'meat', name: 'Meat', icon: 'beef', color: 'bg-rose-700' },
    { id: 'beverages', name: 'Drinks', icon: 'cup-soda', color: 'bg-indigo-600' },
    { id: 'snacks', name: 'Snacks', icon: 'cookie', color: 'bg-orange-600' },
    { id: 'pantry', name: 'Pantry', icon: 'package', color: 'bg-teal-700' },
    { id: 'household', name: 'Home', icon: 'house', color: 'bg-cyan-700' },
    { id: 'personal', name: 'Care', icon: 'heart-pulse', color: 'bg-violet-700' },
];

const getStock = () => Math.floor(Math.random() * 100) + 10;
const getExpiry = () => {
    const d = new Date();
    d.setDate(d.getDate() + Math.floor(Math.random() * 30) + 5); 
    return d.toISOString().split('T')[0];
};

const generateSKU = (category, id) => {
    const prefix = category.substring(0, 3).toUpperCase();
    return `${prefix}-${String(id).padStart(4, '0')}`;
};

const USERS = [
    { id: 'ADM01', name: 'Marion Handa', role: 'admin', gender: 'female', fingerPrintId: 'fp_admin' },
    { id: 'MGR01', name: 'James Mwangi', role: 'manager', gender: 'male', fingerPrintId: 'fp_mgr' },
    { id: 'CSH01', name: 'Alice Wambui', role: 'cashier', gender: 'female', fingerPrintId: 'fp_01', signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M40,50 C50,20 70,30 80,70 C100,100 120,80 130,40 C140,10 160,20 170,60 C180,80 200,70 210,30 C220,10 240,40 260,60' fill='none' stroke='%230f172a' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")` },
    { id: 'CSH02', name: 'Brian Ochieng', role: 'cashier', gender: 'male', fingerPrintId: 'fp_02', signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M20,80 C40,40 50,40 70,80 C90,110 110,90 120,50 C140,10 160,20 170,80 C180,110 200,90 210,60 C220,30 250,50 270,80' fill='none' stroke='%230f172a' stroke-width='4' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")` },
    { id: 'CSH03', name: 'Charity Njoroge', role: 'cashier', gender: 'female', fingerPrintId: 'fp_03', signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M30,40 C60,10 80,30 90,70 C100,90 120,80 130,50 C150,10 170,20 180,70 C190,100 210,80 220,40 C240,10 260,50 290,60' fill='none' stroke='%230f172a' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")` },
    { id: 'CSH04', name: 'David Kamau', role: 'cashier', gender: 'male', fingerPrintId: 'fp_04', signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M10,70 C30,30 50,20 70,60 C80,80 100,90 120,50 C140,10 160,20 170,70 C180,100 200,80 210,40 C230,10 260,40 280,70' fill='none' stroke='%230f172a' stroke-width='4' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")` },
    { id: 'CSH05', name: 'Esther Kiplagat', role: 'cashier', gender: 'female', fingerPrintId: 'fp_05', signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M25,65 C45,15 65,15 85,65 C95,85 115,95 125,45 C135,15 155,15 165,65 C175,95 195,85 205,45 C215,15 245,45 265,65' fill='none' stroke='%230f172a' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' opacity='0.8'/%3E%3C/svg%3E")` },
    { id: 'CSH06', name: 'Clinton Weisei', role: 'admin', gender: 'male', fingerPrintId: 'fp_dev', signature: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Cpath d='M40,30 C60,0 80,10 90,60 C100,100 120,80 130,30 C140,0 160,10 170,60 C180,90 210,80 220,30 C240,0 260,40 280,60' fill='none' stroke='%230f172a' stroke-width='5' stroke-linecap='round' stroke-linejoin='round' opacity='0.9'/%3E%3Cpath d='M60,50 L100,50 M140,50 L180,50' fill='none' stroke='%230f172a' stroke-width='3' stroke-linecap='round' opacity='0.7'/%3E%3C/svg%3E")` },
];

const STORE_DETAILS = {
    brand: 'FreshMart Supermarket & Wholesale',
    shortName: 'FreshMart',
    terminalName: 'SmartShop POS · CBD',
    poBox: 'P.O. Box 100200-00100, Nairobi',
    phone: '+254792505624',
    email: 'info@freshmart.co.ke',
    kraPin: 'P051234567Z',
    vatNo: '0123456K',
    tillNo: '1878889',
    paybillNote: 'Lipa na M-Pesa Buy Goods Till 1878889',
    hours: 'Mon-Sun 07:00 - 22:00',
    website: 'freshmart.co.ke'
};

const BRANCHES = [
    { id: 'L1', name: 'Main Store (CBD)', code: 'CBD-01', type: 'Storefront', address: 'Kimathi Street, Nairobi CBD', phone: '+254792505624' },
    { id: 'L2', name: 'Warehouse A', code: 'WHS-01', type: 'Warehouse', address: 'Enterprise Rd, Industrial Area', phone: '+254792505624' },
    { id: 'L3', name: 'Westlands Branch', code: 'WST-01', type: 'Wholesale & Retail', address: 'Ring Rd Westlands, Nairobi', phone: '+254792505624' }
];

const CUSTOMERS = [
    { id: 'CUST001', name: 'John Doe', phone: '0711000000', points: 150, tier: 'Silver', email: 'john@example.com', accountType: 'Retail', creditLimit: 15000, creditBalance: 5000, taxPin: 'A001234567B' },
    { id: 'CUST002', name: 'Jane Smith', phone: '0722000000', points: 450, tier: 'Gold', email: 'jane@example.com', accountType: 'Retail', creditLimit: 25000, creditBalance: 0, taxPin: 'A002345678C' },
    { id: 'CUST003', name: 'Michael Johnson', phone: '0733000000', points: 20, tier: 'Bronze', email: 'mike@example.com', accountType: 'Retail', creditLimit: 5000, creditBalance: 0, taxPin: '' },
    { id: 'CUST004', name: 'Savanna Mini-Mart Ltd', phone: '0720889900', points: 1240, tier: 'Gold', email: 'orders@savannamart.co.ke', accountType: 'Wholesale B2B', creditLimit: 150000, creditBalance: 18500, taxPin: 'P051987654K' },
];

const DEFAULT_EXPENSES = [
    { id: 1, desc: 'Kenya Power Utility Bill', category: 'Utilities', amount: 8500, date: new Date(Date.now() - 86400000 * 2).toISOString().split('T')[0], channel: 'Bank / M-Pesa' },
    { id: 2, desc: 'Fiber Internet & Backup SIM', category: 'Utilities', amount: 4200, date: new Date(Date.now() - 86400000 * 4).toISOString().split('T')[0], channel: 'Bank' },
    { id: 3, desc: 'Shop Floor Lease Installment', category: 'Rent', amount: 25000, date: new Date(Date.now() - 86400000 * 5).toISOString().split('T')[0], channel: 'Bank' },
    { id: 4, desc: 'Cold Room Servicing & Maintenance', category: 'Maintenance', amount: 6500, date: new Date(Date.now() - 86400000).toISOString().split('T')[0], channel: 'Cash Drawer' }
];

const DEFAULT_DEBTORS = [
    { id: 1, customerId: 'CUST004', name: 'Savanna Mini-Mart Ltd', amount: 18500, originalAmount: 18500, due: new Date(Date.now() + 86400000 * 10).toISOString().split('T')[0], phone: '0720889900', status: 'active', ref: 'INV-B2B-104' },
    { id: 2, customerId: 'CUST001', name: 'John Doe', amount: 5000, originalAmount: 5000, due: new Date(Date.now() - 86400000 * 3).toISOString().split('T')[0], phone: '0711000000', status: 'overdue', ref: 'INV-ACC-089' }
];

const RAW_PRODUCTS = [
    // --- FRUITS & FRESH PRODUCE ---
    { id: 1, name: 'Fresh Apples', price: 45, category: 'fruits', icon: 'apple' },
    { id: 2, name: 'Bananas (Kg)', price: 120, category: 'fruits', icon: 'banana' },
    { id: 13, name: 'Carrots (Kg)', price: 80, category: 'fruits', icon: 'carrot' },
    { id: 14, name: 'Spinach Bunch', price: 30, category: 'fruits', icon: 'leaf' },
    { id: 101, name: 'Red Onions (Kg)', price: 140, category: 'fruits', icon: 'apple' },
    { id: 102, name: 'Ripe Tomatoes (Kg)', price: 120, category: 'fruits', icon: 'cherry' },
    { id: 103, name: 'Hass Avocados (4 Pack)', price: 160, category: 'fruits', icon: 'leaf' },
    { id: 104, name: 'Sweet Mangoes (Kg)', price: 150, category: 'fruits', icon: 'citrus' },
    { id: 105, name: 'Valencia Oranges (Kg)', price: 180, category: 'fruits', icon: 'citrus' },
    { id: 106, name: 'Whole Pineapple', price: 130, category: 'fruits', icon: 'apple' },
    { id: 107, name: 'Watermelon Whole', price: 280, category: 'fruits', icon: 'apple' },
    { id: 108, name: 'Sukuma Wiki Bunch', price: 25, category: 'fruits', icon: 'leaf' },
    { id: 109, name: 'Fresh Coriander (Dhania)', price: 20, category: 'fruits', icon: 'leaf' },
    { id: 110, name: 'Green Capsicum (Kg)', price: 190, category: 'fruits', icon: 'leaf' },
    { id: 111, name: 'Irish Potatoes (2Kg)', price: 210, category: 'fruits', icon: 'carrot' },
    { id: 112, name: 'Red Grapes (500g)', price: 320, category: 'fruits', icon: 'grape' },
    { id: 113, name: 'Fresh Lemons (500g)', price: 90, category: 'fruits', icon: 'citrus' },
    { id: 114, name: 'Ripe Pawpaw (Papaya)', price: 140, category: 'fruits', icon: 'apple' },
    { id: 115, name: 'Passion Fruit (500g)', price: 165, category: 'fruits', icon: 'cherry' },
    { id: 236, name: 'Strawberries Punnet 250g', price: 240, category: 'fruits', icon: 'cherry' },
    { id: 237, name: 'Fresh Broccoli Head', price: 95, category: 'fruits', icon: 'leaf' },
    { id: 238, name: 'Cauliflower Florets 500g', price: 120, category: 'fruits', icon: 'leaf' },
    { id: 239, name: 'French Green Beans 500g', price: 110, category: 'fruits', icon: 'leaf' },
    { id: 240, name: 'Red Cabbage Head', price: 130, category: 'fruits', icon: 'leaf' },
    { id: 241, name: 'Sweet Butternut Squash', price: 145, category: 'fruits', icon: 'carrot' },
    { id: 242, name: 'Fresh Beetroot (Kg)', price: 160, category: 'fruits', icon: 'cherry' },
    { id: 243, name: 'English Cucumber', price: 75, category: 'fruits', icon: 'leaf' },
    { id: 244, name: 'Garlic Bulbs (250g Pack)', price: 115, category: 'fruits', icon: 'leaf' },
    { id: 245, name: 'Fresh Ginger Root (250g)', price: 105, category: 'fruits', icon: 'carrot' },

    // --- DAIRY & EGGS ---
    { id: 3, name: 'Whole Milk 1L', price: 95, category: 'dairy', icon: 'milk' },
    { id: 4, name: 'Farm Eggs (Tray)', price: 450, category: 'dairy', icon: 'egg' },
    { id: 12, name: 'Yogurt Cup', price: 55, category: 'dairy', icon: 'ice-cream-bowl' },
    { id: 116, name: 'Mala Cultured Milk 500ml', price: 85, category: 'dairy', icon: 'milk' },
    { id: 117, name: 'Salted Butter 250g', price: 340, category: 'dairy', icon: 'package' },
    { id: 118, name: 'Cheddar Cheese 250g', price: 420, category: 'dairy', icon: 'package' },
    { id: 119, name: 'Mozzarella Cheese 250g', price: 450, category: 'dairy', icon: 'package' },
    { id: 120, name: 'Whipping Cream 250ml', price: 280, category: 'dairy', icon: 'milk' },
    { id: 121, name: 'Strawberry Yogurt 500ml', price: 140, category: 'dairy', icon: 'ice-cream-bowl' },
    { id: 122, name: 'Vanilla Yogurt 500ml', price: 140, category: 'dairy', icon: 'ice-cream-bowl' },
    { id: 123, name: 'Skimmed Milk 1L', price: 115, category: 'dairy', icon: 'milk' },
    { id: 124, name: 'Long Life UHT Milk 500ml', price: 68, category: 'dairy', icon: 'milk' },
    { id: 125, name: 'Kienyeji Eggs (6 Pack)', price: 190, category: 'dairy', icon: 'egg' },
    { id: 126, name: 'Greek Yogurt 400g', price: 290, category: 'dairy', icon: 'ice-cream-bowl' },
    { id: 127, name: 'Paneer Cottage Cheese 200g', price: 320, category: 'dairy', icon: 'package' },
    { id: 128, name: 'Margarine Spread 500g', price: 275, category: 'dairy', icon: 'package' },
    { id: 129, name: 'Chocolate Milk 250ml', price: 65, category: 'dairy', icon: 'milk' },
    { id: 130, name: 'Sour Cream 250ml', price: 240, category: 'dairy', icon: 'milk' },
    { id: 246, name: 'Gouda Cheese Slices 200g', price: 460, category: 'dairy', icon: 'package' },
    { id: 247, name: 'Unsalted Cooking Butter 250g', price: 360, category: 'dairy', icon: 'package' },
    { id: 248, name: 'Condensed Milk Tin 397g', price: 265, category: 'dairy', icon: 'milk' },
    { id: 249, name: 'Evaporated Milk Can 410g', price: 220, category: 'dairy', icon: 'milk' },
    { id: 250, name: 'Pure Cow Ghee 500g', price: 690, category: 'dairy', icon: 'package' },
    { id: 251, name: 'Halloumi Grill Cheese 225g', price: 540, category: 'dairy', icon: 'package' },
    { id: 252, name: 'Feta Cheese Brine 200g', price: 430, category: 'dairy', icon: 'package' },
    { id: 253, name: 'Mango Drinking Yogurt 500ml', price: 135, category: 'dairy', icon: 'ice-cream-bowl' },
    { id: 254, name: 'Natural Buttermilk 500ml', price: 90, category: 'dairy', icon: 'milk' },
    { id: 255, name: 'Cream Cheese Spread 200g', price: 350, category: 'dairy', icon: 'package' },

    // --- BAKERY & PASTRIES ---
    { id: 5, name: 'Sliced Bread', price: 65, category: 'bakery', icon: 'croissant' },
    { id: 18, name: 'Chocolate Cake', price: 1200, category: 'bakery', icon: 'cake-slice' },
    { id: 131, name: 'Wholemeal Brown Bread', price: 70, category: 'bakery', icon: 'sandwich' },
    { id: 132, name: 'Butter Croissants (2 Pack)', price: 180, category: 'bakery', icon: 'croissant' },
    { id: 133, name: 'Burger Buns (6 Pack)', price: 120, category: 'bakery', icon: 'sandwich' },
    { id: 134, name: 'Cinnamon Rolls (4 Pack)', price: 260, category: 'bakery', icon: 'croissant' },
    { id: 135, name: 'Fresh Mandazi (6 Pack)', price: 100, category: 'bakery', icon: 'croissant' },
    { id: 136, name: 'Swahili Chapati (5 Pack)', price: 150, category: 'bakery', icon: 'wheat' },
    { id: 137, name: 'Garlic Baguette', price: 140, category: 'bakery', icon: 'croissant' },
    { id: 138, name: 'Glazed Donuts (4 Pack)', price: 240, category: 'bakery', icon: 'cake-slice' },
    { id: 139, name: 'Blueberry Muffins (4 Pack)', price: 280, category: 'bakery', icon: 'cake-slice' },
    { id: 140, name: 'Vanilla Sponge Cake', price: 750, category: 'bakery', icon: 'cake-slice' },
    { id: 141, name: 'Black Forest Cake Slice', price: 220, category: 'bakery', icon: 'cake-slice' },
    { id: 142, name: 'Raisin Scones (4 Pack)', price: 160, category: 'bakery', icon: 'croissant' },
    { id: 143, name: 'Pita Flatbread (6 Pack)', price: 190, category: 'bakery', icon: 'wheat' },
    { id: 144, name: 'Multigrain Seeded Loaf', price: 145, category: 'bakery', icon: 'wheat' },
    { id: 145, name: 'Rich Fruit Cake 500g', price: 420, category: 'bakery', icon: 'cake-slice' },
    { id: 256, name: 'Hot Dog Rolls (6 Pack)', price: 125, category: 'bakery', icon: 'sandwich' },
    { id: 257, name: 'Artisan Sourdough Loaf', price: 290, category: 'bakery', icon: 'wheat' },
    { id: 258, name: 'Focaccia Herb Flatbread', price: 230, category: 'bakery', icon: 'wheat' },
    { id: 259, name: 'Sesame Bagels (4 Pack)', price: 250, category: 'bakery', icon: 'croissant' },
    { id: 260, name: 'Pain au Chocolat (2 Pack)', price: 220, category: 'bakery', icon: 'croissant' },
    { id: 261, name: 'Red Velvet Cupcakes (4 Pack)', price: 320, category: 'bakery', icon: 'cake-slice' },
    { id: 262, name: 'Lemon Drizzle Cake 400g', price: 380, category: 'bakery', icon: 'cake-slice' },
    { id: 263, name: 'Cheese Straws Savory Pack', price: 175, category: 'bakery', icon: 'croissant' },
    { id: 264, name: 'Bran Digestive Loaf 400g', price: 95, category: 'bakery', icon: 'sandwich' },
    { id: 265, name: 'Apple Danish Pastry (2 Pack)', price: 210, category: 'bakery', icon: 'croissant' },

    // --- MEAT, POULTRY & SEAFOOD ---
    { id: 21, name: 'Beef Steak (kg)', price: 850, category: 'meat', icon: 'beef' },
    { id: 22, name: 'Chicken Whole', price: 600, category: 'meat', icon: 'drumstick' },
    { id: 146, name: 'Minced Beef 500g', price: 430, category: 'meat', icon: 'beef' },
    { id: 147, name: 'Beef Sausages 500g', price: 380, category: 'meat', icon: 'beef' },
    { id: 148, name: 'Chicken Breast Fillet 500g', price: 490, category: 'meat', icon: 'drumstick' },
    { id: 149, name: 'Chicken Drumsticks 1kg', price: 560, category: 'meat', icon: 'drumstick' },
    { id: 150, name: 'Pork Chops 500g', price: 460, category: 'meat', icon: 'beef' },
    { id: 151, name: 'Streaky Pork Bacon 200g', price: 360, category: 'meat', icon: 'beef' },
    { id: 152, name: 'Goat Meat (Mbuzi) 1kg', price: 880, category: 'meat', icon: 'beef' },
    { id: 153, name: 'Lamb Chops 500g', price: 650, category: 'meat', icon: 'beef' },
    { id: 154, name: 'Tilapia Fish Fillet 500g', price: 580, category: 'meat', icon: 'fish' },
    { id: 155, name: 'Whole Nile Perch 1kg', price: 720, category: 'meat', icon: 'fish' },
    { id: 156, name: 'Beef Smokies (10 Pack)', price: 220, category: 'meat', icon: 'beef' },
    { id: 157, name: 'Chicken Wings 500g', price: 420, category: 'meat', icon: 'drumstick' },
    { id: 158, name: 'Beef Burger Patties (4 Pack)', price: 440, category: 'meat', icon: 'beef' },
    { id: 159, name: 'Boerewors Sausage 500g', price: 480, category: 'meat', icon: 'beef' },
    { id: 160, name: 'Fresh Beef Liver 500g', price: 320, category: 'meat', icon: 'beef' },
    { id: 266, name: 'Beef Short Ribs (Kg)', price: 790, category: 'meat', icon: 'beef' },
    { id: 267, name: 'Oxtail Cut (Kg)', price: 820, category: 'meat', icon: 'beef' },
    { id: 268, name: 'Boneless Pork Belly 500g', price: 490, category: 'meat', icon: 'beef' },
    { id: 269, name: 'Pork Sausages 500g', price: 410, category: 'meat', icon: 'beef' },
    { id: 270, name: 'Chicken Thighs 1kg', price: 580, category: 'meat', icon: 'drumstick' },
    { id: 271, name: 'Whole Fresh Tilapia (Kg)', price: 520, category: 'meat', icon: 'fish' },
    { id: 272, name: 'King Prawns Peeled 400g', price: 1150, category: 'meat', icon: 'fish' },
    { id: 273, name: 'Tuna Loin Steaks 400g', price: 890, category: 'meat', icon: 'fish' },
    { id: 274, name: 'Marinated BBQ Beef Kebabs (6 Pack)', price: 540, category: 'meat', icon: 'beef' },
    { id: 275, name: 'Chicken Franks (10 Pack)', price: 260, category: 'meat', icon: 'drumstick' },

    // --- DRINKS & BEVERAGES ---
    { id: 6, name: 'Soda 500ml', price: 70, category: 'beverages', icon: 'cup-soda' },
    { id: 7, name: 'Bottled Water', price: 40, category: 'beverages', icon: 'droplet' },
    { id: 11, name: 'Coffee Beans', price: 890, category: 'beverages', icon: 'coffee' },
    { id: 161, name: 'Tropical Mango Juice 1L', price: 230, category: 'beverages', icon: 'cup-soda' },
    { id: 162, name: 'Pressed Orange Juice 1L', price: 240, category: 'beverages', icon: 'cup-soda' },
    { id: 163, name: 'Pure Apple Juice 1L', price: 245, category: 'beverages', icon: 'cup-soda' },
    { id: 164, name: 'Kenyan Tea Bags (100 Pack)', price: 290, category: 'beverages', icon: 'coffee' },
    { id: 165, name: 'Green Tea Bags (25 Pack)', price: 220, category: 'beverages', icon: 'coffee' },
    { id: 166, name: 'Drinking Chocolate 400g', price: 380, category: 'beverages', icon: 'coffee' },
    { id: 167, name: 'Sparkling Mineral Water 1L', price: 110, category: 'beverages', icon: 'droplet' },
    { id: 168, name: 'Energy Drink 250ml', price: 180, category: 'beverages', icon: 'cup-soda' },
    { id: 169, name: 'Ginger Beer 330ml', price: 120, category: 'beverages', icon: 'cup-soda' },
    { id: 170, name: 'Instant Coffee Jar 100g', price: 620, category: 'beverages', icon: 'coffee' },
    { id: 171, name: 'Passion Fruit Squash 700ml', price: 260, category: 'beverages', icon: 'droplet' },
    { id: 172, name: 'Lemon Iced Tea 500ml', price: 115, category: 'beverages', icon: 'cup-soda' },
    { id: 173, name: 'Almond Milk 1L', price: 460, category: 'beverages', icon: 'droplet' },
    { id: 174, name: 'Tonic Water 500ml', price: 95, category: 'beverages', icon: 'cup-soda' },
    { id: 175, name: 'Coconut Water 330ml', price: 190, category: 'beverages', icon: 'droplet' },
    { id: 276, name: 'Cola Zero Sugar 500ml', price: 70, category: 'beverages', icon: 'cup-soda' },
    { id: 277, name: 'Cranberry Juice Drink 1L', price: 340, category: 'beverages', icon: 'cup-soda' },
    { id: 278, name: 'Pineapple Mint Juice 1L', price: 250, category: 'beverages', icon: 'cup-soda' },
    { id: 279, name: 'Oat Milk Barista Edition 1L', price: 480, category: 'beverages', icon: 'droplet' },
    { id: 280, name: 'Peppermint Herbal Tea (20 Pack)', price: 240, category: 'beverages', icon: 'coffee' },
    { id: 281, name: 'Masala Chai Spice Blend 100g', price: 210, category: 'beverages', icon: 'coffee' },
    { id: 282, name: 'Cold Brew Arabica Coffee 250ml', price: 260, category: 'beverages', icon: 'coffee' },
    { id: 283, name: 'Lemonade Sparkling 1.25L', price: 150, category: 'beverages', icon: 'cup-soda' },
    { id: 284, name: 'Isotonic Sports Drink 500ml', price: 140, category: 'beverages', icon: 'droplet' },
    { id: 285, name: 'Soya Bean Milk Original 1L', price: 390, category: 'beverages', icon: 'droplet' },

    // --- SNACKS & CONFECTIONERY ---
    { id: 8, name: 'Potato Chips', price: 150, category: 'snacks', icon: 'cookie' },
    { id: 28, name: 'Popcorn', price: 80, category: 'snacks', icon: 'popcorn' },
    { id: 176, name: 'Roasted Cashew Nuts 150g', price: 350, category: 'snacks', icon: 'cookie' },
    { id: 177, name: 'Salted Peanuts 200g', price: 160, category: 'snacks', icon: 'cookie' },
    { id: 178, name: 'Milk Chocolate Bar 100g', price: 240, category: 'snacks', icon: 'candy' },
    { id: 179, name: 'Dark Chocolate 70% 100g', price: 290, category: 'snacks', icon: 'candy' },
    { id: 180, name: 'Digestive Biscuits 400g', price: 210, category: 'snacks', icon: 'cookie' },
    { id: 181, name: 'Cream Crackers 200g', price: 135, category: 'snacks', icon: 'cookie' },
    { id: 182, name: 'Cheesy Corn Puffs 80g', price: 90, category: 'snacks', icon: 'popcorn' },
    { id: 183, name: 'Spiced Beef Biltong 100g', price: 390, category: 'snacks', icon: 'cookie' },
    { id: 184, name: 'Trail Mix Nuts & Raisins 200g', price: 310, category: 'snacks', icon: 'cookie' },
    { id: 185, name: 'Butter Cookies Tin 400g', price: 480, category: 'snacks', icon: 'cookie' },
    { id: 186, name: 'Pretzel Twists 150g', price: 175, category: 'snacks', icon: 'cookie' },
    { id: 187, name: 'Plantain Crisps 100g', price: 130, category: 'snacks', icon: 'cookie' },
    { id: 188, name: 'Oat Granola Bars (5 Pack)', price: 320, category: 'snacks', icon: 'candy' },
    { id: 189, name: 'Mint Chewing Gum Pack', price: 75, category: 'snacks', icon: 'candy' },
    { id: 190, name: 'Gummy Fruit Bears 150g', price: 160, category: 'snacks', icon: 'candy' },
    { id: 286, name: 'Salted Tortilla Nachos 200g', price: 230, category: 'snacks', icon: 'cookie' },
    { id: 287, name: 'Spicy Biltong Sticks 100g', price: 410, category: 'snacks', icon: 'cookie' },
    { id: 288, name: 'Chocolate Wafer Rolls 150g', price: 195, category: 'snacks', icon: 'candy' },
    { id: 289, name: 'Honey Roasted Almonds 150g', price: 420, category: 'snacks', icon: 'cookie' },
    { id: 290, name: 'Macadamia Nuts Pouch 120g', price: 390, category: 'snacks', icon: 'cookie' },
    { id: 291, name: 'Shortbread Finger Biscuits 200g', price: 260, category: 'snacks', icon: 'cookie' },
    { id: 292, name: 'Caramel Popcorn Tub 150g', price: 145, category: 'snacks', icon: 'popcorn' },
    { id: 293, name: 'Dark Chocolate Mint Thins 125g', price: 280, category: 'snacks', icon: 'candy' },
    { id: 294, name: 'Cheese Rice Crackers 100g', price: 140, category: 'snacks', icon: 'cookie' },
    { id: 295, name: 'Peanut Brittle Bites 150g', price: 165, category: 'snacks', icon: 'candy' },

    // --- PANTRY & DRY GOODS ---
    { id: 32, name: 'Rice 1kg', price: 220, category: 'pantry', icon: 'package' },
    { id: 34, name: 'Cooking Oil 1L', price: 350, category: 'pantry', icon: 'droplet' },
    { id: 191, name: 'Maize Meal (Unga) 2kg', price: 195, category: 'pantry', icon: 'wheat' },
    { id: 192, name: 'All-Purpose Wheat Flour 2kg', price: 215, category: 'pantry', icon: 'wheat' },
    { id: 193, name: 'Brown Cane Sugar 2kg', price: 310, category: 'pantry', icon: 'package' },
    { id: 194, name: 'Iodized Table Salt 1kg', price: 65, category: 'pantry', icon: 'package' },
    { id: 195, name: 'Tomato Paste Tin 400g', price: 165, category: 'pantry', icon: 'utensils' },
    { id: 196, name: 'Baked Beans in Sauce 400g', price: 145, category: 'pantry', icon: 'utensils' },
    { id: 197, name: 'Spaghetti Pasta 500g', price: 130, category: 'pantry', icon: 'utensils' },
    { id: 198, name: 'Penne Pasta 500g', price: 145, category: 'pantry', icon: 'utensils' },
    { id: 199, name: 'Red Kidney Beans 1kg', price: 240, category: 'pantry', icon: 'package' },
    { id: 200, name: 'Green Grams (Ndengu) 1kg', price: 260, category: 'pantry', icon: 'package' },
    { id: 201, name: 'Yellow Lentils (Kamande) 1kg', price: 290, category: 'pantry', icon: 'package' },
    { id: 202, name: 'Smooth Peanut Butter 400g', price: 340, category: 'pantry', icon: 'package' },
    { id: 203, name: 'Pure Acacia Honey 500g', price: 590, category: 'pantry', icon: 'droplet' },
    { id: 204, name: 'Rolled Breakfast Oats 1kg', price: 330, category: 'pantry', icon: 'wheat' },
    { id: 205, name: 'Spiced Curry Powder 100g', price: 125, category: 'pantry', icon: 'flame' },
    { id: 296, name: 'Basmati Aromatic Rice 2kg', price: 540, category: 'pantry', icon: 'package' },
    { id: 297, name: 'Sunflower Cooking Oil 2L', price: 690, category: 'pantry', icon: 'droplet' },
    { id: 298, name: 'Extra Virgin Olive Oil 500ml', price: 920, category: 'pantry', icon: 'droplet' },
    { id: 299, name: 'Strawberry Fruit Jam 500g', price: 280, category: 'pantry', icon: 'utensils' },
    { id: 300, name: 'Cornflakes Breakfast Cereal 500g', price: 360, category: 'pantry', icon: 'wheat' },
    { id: 301, name: 'Red Split Lentils 1kg', price: 310, category: 'pantry', icon: 'package' },
    { id: 302, name: 'Soy Sauce Dark Bottle 300ml', price: 190, category: 'pantry', icon: 'droplet' },
    { id: 303, name: 'Tomato Ketchup Squeeze 400g', price: 185, category: 'pantry', icon: 'utensils' },
    { id: 304, name: 'Coconut Milk Cream Can 400ml', price: 210, category: 'pantry', icon: 'utensils' },
    { id: 305, name: 'Beef Stock Cubes (12 Pack)', price: 120, category: 'pantry', icon: 'utensils' },

    // --- HOUSEHOLD & CLEANING ---
    { id: 9, name: 'Dish Soap', price: 250, category: 'household', icon: 'droplets' },
    { id: 10, name: 'Toilet Paper', price: 180, category: 'household', icon: 'scroll' },
    { id: 206, name: 'Laundry Detergent Powder 1kg', price: 340, category: 'household', icon: 'sparkles' },
    { id: 207, name: 'Fabric Softener Lavender 1L', price: 380, category: 'household', icon: 'droplets' },
    { id: 208, name: 'Bleach Disinfectant 750ml', price: 190, category: 'household', icon: 'droplets' },
    { id: 209, name: 'Multi-Surface Cleaner 500ml', price: 260, category: 'household', icon: 'sparkles' },
    { id: 210, name: 'Glass & Window Spray 500ml', price: 240, category: 'household', icon: 'sparkles' },
    { id: 211, name: 'Kitchen Paper Towels (2 Rolls)', price: 230, category: 'household', icon: 'scroll' },
    { id: 212, name: 'Trash Garbage Bags (20 Pack)', price: 180, category: 'household', icon: 'shopping-bag' },
    { id: 213, name: 'Heavy Aluminum Foil 10m', price: 290, category: 'household', icon: 'scroll' },
    { id: 214, name: 'Cling Film Wrap 30m', price: 210, category: 'household', icon: 'scroll' },
    { id: 215, name: 'Scouring Sponges (4 Pack)', price: 130, category: 'household', icon: 'sparkles' },
    { id: 216, name: 'Citrus Air Freshener 300ml', price: 310, category: 'household', icon: 'sparkles' },
    { id: 217, name: 'Toilet Bowl Cleaner 500ml', price: 250, category: 'household', icon: 'droplets' },
    { id: 218, name: 'Insecticide Spray 300ml', price: 390, category: 'household', icon: 'house' },
    { id: 219, name: 'AA Alkaline Batteries (4 Pack)', price: 320, category: 'household', icon: 'house' },
    { id: 220, name: 'Microfiber Cloths (3 Pack)', price: 260, category: 'household', icon: 'sparkles' },
    { id: 306, name: 'Liquid Laundry Wash 2L', price: 640, category: 'household', icon: 'droplets' },
    { id: 307, name: 'Dishwasher Tablets (20 Pack)', price: 720, category: 'household', icon: 'sparkles' },
    { id: 308, name: 'Pine Floor Disinfectant 1L', price: 295, category: 'household', icon: 'droplets' },
    { id: 309, name: 'Steel Wool Soap Pads (6 Pack)', price: 110, category: 'household', icon: 'sparkles' },
    { id: 310, name: 'Facial Tissue Box (150 Sheets)', price: 165, category: 'household', icon: 'scroll' },
    { id: 311, name: 'LED Warm Light Bulb 9W', price: 240, category: 'household', icon: 'house' },
    { id: 312, name: 'Scented Pillar Candle', price: 280, category: 'household', icon: 'house' },
    { id: 313, name: 'Zip-Lock Storage Bags (20 Pack)', price: 250, category: 'household', icon: 'shopping-bag' },
    { id: 314, name: 'Stain Remover Trigger Spray 500ml', price: 370, category: 'household', icon: 'sparkles' },
    { id: 315, name: 'Oven & Grill Degreaser 500ml', price: 340, category: 'household', icon: 'droplets' },

    // --- CARE & PERSONAL HYGIENE ---
    { id: 40, name: 'Toothpaste', price: 150, category: 'personal', icon: 'smile' },
    { id: 41, name: 'Body Lotion', price: 350, category: 'personal', icon: 'user' },
    { id: 221, name: 'Antibacterial Bar Soap (3 Pack)', price: 240, category: 'personal', icon: 'sparkles' },
    { id: 222, name: 'Moisturizing Shower Gel 500ml', price: 420, category: 'personal', icon: 'droplets' },
    { id: 223, name: 'Anti-Dandruff Shampoo 400ml', price: 480, category: 'personal', icon: 'droplets' },
    { id: 224, name: 'Hair Conditioner 400ml', price: 490, category: 'personal', icon: 'sparkles' },
    { id: 225, name: 'Roll-On Deodorant 50ml', price: 320, category: 'personal', icon: 'user' },
    { id: 226, name: 'Soft Toothbrushes (2 Pack)', price: 210, category: 'personal', icon: 'smile' },
    { id: 227, name: 'Antiseptic Mouthwash 250ml', price: 360, category: 'personal', icon: 'smile' },
    { id: 228, name: 'Hand Sanitizer Gel 250ml', price: 220, category: 'personal', icon: 'heart-pulse' },
    { id: 229, name: 'Petroleum Jelly 250ml', price: 240, category: 'personal', icon: 'user' },
    { id: 230, name: 'Facial Cleansing Wipes (25 Pack)', price: 260, category: 'personal', icon: 'sparkles' },
    { id: 231, name: 'Disposable Razors (5 Pack)', price: 290, category: 'personal', icon: 'user' },
    { id: 232, name: 'Cotton Buds (200 Pack)', price: 110, category: 'personal', icon: 'heart-pulse' },
    { id: 233, name: 'SPF 50 Sunscreen 150ml', price: 780, category: 'personal', icon: 'user' },
    { id: 234, name: 'Moisturizing Lip Balm', price: 150, category: 'personal', icon: 'smile' },
    { id: 235, name: 'Ultra Sanitary Pads (8 Pack)', price: 170, category: 'personal', icon: 'heart-pulse' },
    { id: 316, name: 'Sensitive Baby Wipes (72 Pack)', price: 290, category: 'personal', icon: 'sparkles' },
    { id: 317, name: 'Cocoa Butter Hand Cream 100ml', price: 230, category: 'personal', icon: 'user' },
    { id: 318, name: 'Antiseptic Bath Liquid 500ml', price: 410, category: 'personal', icon: 'heart-pulse' },
    { id: 319, name: 'Silky Hair Serum 100ml', price: 460, category: 'personal', icon: 'sparkles' },
    { id: 320, name: 'Dental Floss Picks (50 Pack)', price: 185, category: 'personal', icon: 'smile' },
    { id: 321, name: 'Shaving Foam Sensitive 200ml', price: 340, category: 'personal', icon: 'user' },
    { id: 322, name: 'Exfoliating Facial Scrub 150ml', price: 390, category: 'personal', icon: 'sparkles' },
    { id: 323, name: 'Men Body Mist Spray 150ml', price: 450, category: 'personal', icon: 'user' },
    { id: 324, name: 'Baby Diapers Value Pack (24 Pack)', price: 780, category: 'personal', icon: 'heart-pulse' },
    { id: 325, name: 'Micellar Makeup Remover 200ml', price: 430, category: 'personal', icon: 'droplets' },
];

const inferTaxClass = (p) => {
    const nameLower = String(p.name || '').toLowerCase();
    if (p.category === 'fruits') return 'E';
    if (
        nameLower.includes('milk 1l') ||
        nameLower.includes('uht milk') ||
        nameLower.includes('mala') ||
        nameLower.includes('farm eggs') ||
        nameLower.includes('kienyeji eggs') ||
        nameLower.includes('sliced bread') ||
        nameLower.includes('brown bread') ||
        nameLower.includes('unga') ||
        nameLower.includes('wheat flour') ||
        nameLower.includes('rice 1kg') ||
        nameLower.includes('kidney beans') ||
        nameLower.includes('ndengu') ||
        nameLower.includes('lentils')
    ) return 'E';
    if (nameLower.includes('sanitary') || nameLower.includes('sanitizer')) return 'Z';
    return 'A';
};

const inferUomAndPack = (p) => {
    const nameLower = String(p.name || '').toLowerCase();
    const isWeighed = (p.category === 'fruits' || p.category === 'meat') &&
        (nameLower.includes('(kg)') || nameLower.includes('1kg') || nameLower.includes('500g'));
    let uom = 'Pcs';
    if (isWeighed) uom = 'Kg';
    else if (nameLower.includes('tray')) uom = 'Tray';
    else if (nameLower.includes('bunch')) uom = 'Bunch';
    else if (nameLower.includes('pack') || nameLower.includes('rolls') || nameLower.includes('bag')) uom = 'Pack';

    let packSize = 1;
    if (!isWeighed) {
        if (p.category === 'beverages' || p.category === 'snacks') packSize = 12;
        else if (p.category === 'dairy' || p.category === 'household' || p.category === 'pantry') packSize = 6;
    }

    return { uom, packSize, isWeighed };
};

const enrichProductFields = (p) => {
    const retailPrice = Number(p.price) || 0;
    const { uom, packSize, isWeighed } = inferUomAndPack(p);
    const baseStock = typeof p.stock === 'number' && !isNaN(p.stock) ? p.stock : getStock();
    const costRatio = p.category === 'fruits' || p.category === 'bakery' ? 0.68 : p.category === 'dairy' || p.category === 'pantry' ? 0.76 : 0.72;
    const costPrice = p.costPrice != null ? Number(p.costPrice) : Math.max(1, Math.round(retailPrice * costRatio));
    const wholesalePrice = p.wholesalePrice != null
        ? Number(p.wholesalePrice)
        : Math.max(costPrice + 1, Math.round(retailPrice * 0.85));
    const wholesaleMinQty = p.wholesaleMinQty != null
        ? Number(p.wholesaleMinQty)
        : (retailPrice >= 350 ? 4 : p.category === 'beverages' || p.category === 'snacks' ? 12 : 6);

    const existingBranches = p.branchStock && typeof p.branchStock === 'object' ? p.branchStock : null;
    const branchStock = existingBranches || {
        L1: baseStock,
        L2: Math.max(15, Math.round(baseStock * 1.5)),
        L3: Math.max(8, Math.round(baseStock * 0.75))
    };

    const sku = p.sku || generateSKU(p.category, p.id);
    const taxClass = p.taxClass || inferTaxClass(p);
    const finalUom = p.uom || uom;
    const barcode = p.barcode || `6164000000${String(p.id).padStart(2, '0')}`;
    const marginPercent = retailPrice > 0 ? Math.round(((retailPrice - costPrice) / retailPrice) * 100) : 0;

    // Preserve valid non-Unsplash, non-generated product photos; otherwise let components render crisp category icons
    const existingImg = typeof p.image === 'string' ? p.image.trim() : '';
    const cleanImage = (existingImg && !existingImg.includes('unsplash.com') && !existingImg.startsWith('data:image/svg+xml'))
        ? existingImg
        : '';

    return {
        ...p,
        image: cleanImage,
        description: p.description || `FreshMart ${p.category} SKU (${sku}) · VAT Class ${taxClass} · Unit ${finalUom}.`,
        stock: branchStock.L1 ?? baseStock,
        branchStock,
        expiry: p.expiry || getExpiry(),
        sku,
        barcode,
        costPrice,
        wholesalePrice,
        wholesaleMinQty,
        marginPercent,
        uom: finalUom,
        packSize: p.packSize != null ? Number(p.packSize) : packSize,
        isWeighed: typeof p.isWeighed === 'boolean' ? p.isWeighed : isWeighed,
        taxClass,
        color: 'bg-white',
        textColor: 'text-gray-900',
        iconColor: 'text-gray-600'
    };
};

// Enrich products with wholesale, cost, UOM, scale weight, branch stock, VAT tax class, expiry, SKU and EAN-13 Barcode
const PRODUCTS = RAW_PRODUCTS.map(enrichProductFields);

const PAYMENT_METHODS = [
    { id: 'cash', name: 'Cash', icon: 'banknote', color: 'bg-red-600 hover:bg-red-700 text-white' },
    { id: 'mpesa', name: 'M-Pesa', icon: 'smartphone', color: 'bg-[#39B54A] hover:bg-[#2e9e3e] text-white' },
    { id: 'card', name: 'Card', icon: 'credit-card', color: 'bg-indigo-600 hover:bg-indigo-700 text-white' },
    { id: 'bank', name: 'Bank', icon: 'landmark', color: 'bg-sky-700 hover:bg-sky-800 text-white' },
];

const SUPPLIERS_LIST = [
    { id: 1, name: 'Fresh Farms Ltd', contact: 'Alice M.', phone: '0722111222', email: 'orders@freshfarms.co.ke', category: 'Fruits & Veg' },
    { id: 2, name: 'Dairy Best Wholesalers', contact: 'John K.', phone: '0733444555', email: 'sales@dairybest.com', category: 'Dairy' },
    { id: 3, name: 'Metro Bakery Supplies', contact: 'Sarah J.', phone: '0711999888', email: 'info@metrobakery.co.ke', category: 'Bakery' },
    { id: 4, name: 'KenMeat Processors', contact: 'Peter W.', phone: '0722333444', email: 'sales@kenmeat.co.ke', category: 'Meat' },
    { id: 5, name: 'BevCo Distributors', contact: 'Mary O.', phone: '0733555666', email: 'mary@bevco.com', category: 'Drinks' },
    { id: 6, name: 'SnackAttack Kenya', contact: 'Tom L.', phone: '0711222333', email: 'orders@snackattack.co.ke', category: 'Snacks' },
    { id: 7, name: 'Global Household Goods', contact: 'Jane D.', phone: '0722777888', email: 'jane@ghg.co.ke', category: 'Household' },
    { id: 8, name: 'Prime Pantry Supplies', contact: 'David K.', phone: '0733888999', email: 'david@primepantry.com', category: 'Pantry' },
];