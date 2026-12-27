# LedgerLeaf | Invoicing

Issue an invoice with multiple services. Record a partial payment, inspect the remaining balance and print the receipt.

**Node.js 24 · SQLite · JavaScript · No external packages**

## Try it locally

Use Node.js 24 or newer. On Windows, double-click Start.cmd. Alternatively run the following from this directory.

```sh
node server.mjs
```

Visit http://127.0.0.1:4411 and keep the terminal running. Press Ctrl+C to stop. The first launch creates data.sqlite with fictional records. Changes survive restarts.

## How it works

Invoices, line items and payments are stored separately. A SQL view calculates totals and balances in whole PKR. Overpayments are rejected. Due dates use UTC.

- **GET /api** returns the workspace as JSON.
- **POST /api** validates the action and writes inside a transaction. See test.mjs for request examples.
- **PORT** overrides the port and **DB_FILE** sets the database path.

## Verification

Run `node --test test.mjs` for HTTP integration tests against a fresh in-memory database.

## Scope

Local single-user portfolio app by Abubakar Shahid. Use sample data only. There is no login, remote delivery or payment processing. Keep this server on loopback.
