# Escalo Inventory — Perfume Manufacturing ERP

Starter ERP for a perfume manufacturer. Built with React, Express and PostgreSQL, designed for deployment as one Railway service.

## Included in this starter

- Premium dark dashboard with AED currency display
- User login with administrator and staff roles
- Admin-managed team accounts
- Raw material register (perfume oil, alcohol, bottles, caps, labels, boxes, etc.)
- Opening balances, reorder levels, unit costs and stock adjustments
- 50ml product catalogue
- Per-product bill of materials (recipe)
- Production batches with automatic material deduction and finished-goods increase
- Sales invoices with finished-goods deduction
- Stock movement audit ledger
- PostgreSQL transactions for production and sales, preventing partial stock updates

## Important setup

This is a starter application, not a finished, audited accounting/ERP package. Before live business use, test with sample data and arrange backups. Add your real recipe quantities only after verifying units and yield. The app currently supports one product per sales invoice and does not yet include purchase orders, supplier management, returns, VAT accounting, barcode printing, or invoice PDF generation.

## Run locally

Requirements: Node.js 20+ and PostgreSQL.

1. Copy `.env.example` to `.env`.
2. Set `DATABASE_URL` to your PostgreSQL connection string.
3. Set a long random `JWT_SECRET`.
4. Set a strong `ADMIN_PASSWORD`.
5. Install and run:

```bash
npm install
npm run dev
```

Vite runs the web app on `http://localhost:5173`; Express runs on port `3001`.

## Deploy on Railway

1. Create a PostgreSQL service in your Railway project.
2. In the application service, add variables:
   - `DATABASE_URL` — reference the PostgreSQL service's `DATABASE_URL` variable using Railway's variable picker.
   - `JWT_SECRET` — a long random secret.
   - `ADMIN_NAME` — administrator display name.
   - `ADMIN_EMAIL` — administrator login email.
   - `ADMIN_PASSWORD` — a strong initial password (at least 10 characters).
3. Connect the GitHub repository to a Railway service.
4. Railway detects Node.js and runs `npm install` and `npm run build` where build commands are enabled. Set the start command to `npm start` if it is not detected automatically.
5. Wait for deployment and open the generated public domain.
6. Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` variables.

The app listens on Railway's `PORT` and binds to `0.0.0.0`.

## First-time data setup

1. Sign in as administrator.
2. Add each raw material with its stock unit, opening balance, reorder threshold and unit cost.
3. Add your perfume product (50ml).
4. Open Products & Recipes and add the material quantities needed for ONE sellable 50ml bottle.
5. Record a small test production batch and verify material stock deduction and finished stock increase.
6. Add team members from Users. Give each person an individual login.

## Recipe units — important

Recipe quantities must use the same unit as the material record. For example, if alcohol is tracked in ml, recipe alcohol quantity must be entered in ml per bottle. If oil is tracked in ml, enter oil in ml per bottle. For packaging, use `pcs` and set one bottle, one cap, one box, etc. as appropriate. Do not mix grams and millilitres without a verified conversion.

## Security notes

- Change the initial admin password immediately.
- Use a unique, long `JWT_SECRET`.
- Do not commit `.env` or secrets to GitHub.
- Only administrators can create users.
- Restrict access to your Railway project and database.
- Configure regular database backups before operational use.
