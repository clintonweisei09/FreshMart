When building the POS System:
- Always use Kenyan Shillings (KES / Ksh) for currency formatting, but support USD toggle.
- Ensure the Cart/Selected Items list is on the LEFT side of the screen.
- **Receipt Visibility:** Display a permanent "Thermal Style" Receipt on the RIGHT sidebar (for large screens) to mimic real-time printing.
- **Receipt Style:** Professional supermarket style (Naivas-like): Monospace font, dashed lines, Tax Invoice header, specific tax breakdown (A=16%), Fiscal details at bottom.
- Include logic for Cash payment to calculate balance automatically.
- Simulate M-Pesa STK Push interactions visually (Frontend only).
- Receipt Total must be RED and prominent.
- Header must use Red, Green, and Orange colors.
- Logo must be a Red Trolley.
- Payment buttons must have visible name tags and distinct colors.
- Include Login Screen with PIN/Password/Fingerprint options.
- Support Admin (Edit Products), Manager, and Cashier roles.
- Implement auto-stock deduction on sale.
- Add Customer Profiles with Loyalty Points logic (Earning AND Redemption).
- Include Sales & Analytics Dashboard.
- Support Shift Tracking (Open/Close).
- Receipt sharing via Email/WhatsApp (simulated).

**Strict Receipt Requirements:**
- **Visuals**: Monospace font (Share Tech Mono), dashed separators, thermal paper look.
- **Header**: "FRESHMART", Branch info, PIN, VAT No, "TAX INVOICE".
- **Items**: Description (truncated if needed), Qty, Price, Amount.
- **Taxes**: Tax Code (A), Rate, Net Amount, VAT Amount.
- **Footer**: Loyalty points balance, Fiscal Serial, Hash, "Karibu Tena".

**Enterprise Features (New):**
- **Settings Module**: Allow configuration of software parameters.
- **Multi-Business/Location**: Support switching between different shops/warehouses.
- **Inventory & Accounting**: distinct tracking for each location.
- **Stock Theft Prevention**: Strict daily sales & stock tracking.
- **Reports**: Daily Profit, Stock Reports, Trending Products.
- **CRM & Finance**: Track Debtors, Creditors, Expenses, and Invoicing.
- **User Management**: Granular roles (Admin, Cashier, Manager, etc.) with permissions.
- **Product Features**: Expiry date tracking, Trending products analysis.

**Advanced Operations:**
- **Suppliers**: Manage supplier lists and purchase orders.
- **Stock Transfer**: Move stock between locations.
- **Discounts & Refunds**: Apply percentage/fixed discounts and process refunds.
- **Hardware Integration**: Simulate connection to Printers, Scanners, Cash Drawers.
- **Offline Mode**: Allow sales recording without internet (simulated).
- **Barcode Labels**: Generate and print custom barcodes.
- **Customer Insights**: detailed purchase history and preference notes.