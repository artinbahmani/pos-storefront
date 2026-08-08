**Live demo: https://artinbahmani.github.io/pos-storefront/**

# Aurora Market POS

A self-contained mini storefront and point-of-sale demo for a small retail shop. Browse a product catalogue, fill a cart, run a mock checkout, then flip to the admin console to manage inventory and review sales. No backend, no build step, no network calls: everything runs in the browser and persists to localStorage.

Payments are mock only. No card is ever charged and nothing ships. Figures shown are illustrative, not financial advice.

## Two views

**Storefront**
- Catalogue grid of 16 seeded products across 5 categories, each with a generated SVG thumbnail, price, and live stock badge.
- Category filter chips, instant search, and sort by featured, price, name, or stock.
- Add to cart with a slide-in cart drawer, quantity steppers, and remove.
- Subtotal, VAT at 5 percent, and total, computed in whole cents to avoid rounding drift.
- Mock checkout that issues an order number, decrements stock, and shows an itemised confirmation.

**Admin / POS**
- Stat tiles: revenue, order count, top product, and low-stock count, with an animated count-up.
- Inventory table to add, edit, and delete products (name, price, stock, category, icon).
- Sales log of past mock orders, expandable to line items.
- One-click "reset demo data" to restore the original catalogue and clear history.

## Features

- Fully offline and static. Works on GitHub Pages as-is.
- Dark retail UI, responsive down to 380px, keyboard support (Escape closes the cart and modals).
- State saved under the `pos-storefront:v1` localStorage key, with corrupt or missing data tolerated by falling back to seed defaults.
- Cent-accurate money math and pure logic isolated in `pos-core.js` for testability.

## How to use

1. Open the storefront, search or filter, and add items to the cart.
2. Open the cart (top-right), adjust quantities, and press the demo pay button.
3. Read the order confirmation, then switch to Admin / POS to see the sale logged and stock reduced.
4. In Admin, add or edit products, or reset the demo data at any time.

## Run locally

No dependencies. Serve the folder with any static server, for example:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 in a browser. Opening `index.html` directly also works.

## Files

- `index.html` markup and view scaffolding
- `style.css` dark retail theme and layout
- `pos-core.js` seed data plus pure money, cart, filter, and stats logic
- `app.js` rendering, cart, checkout, and admin wiring

## License

MIT. See [LICENSE](LICENSE).
