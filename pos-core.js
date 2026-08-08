/*
 * pos-core.js
 * Pure, DOM-free logic for the POS Storefront: seed data, money math,
 * cart totals, product filter/sort, order building, and sales stats.
 * Loaded in the browser (attaches window.POSCore) and requireable in node.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.POSCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VAT_RATE = 0.05;

  // Category metadata: display order, on-palette color, default emoji.
  var CATEGORIES = [
    { id: 'coffee', name: 'Coffee', color: '#c98500', emoji: '☕' },
    { id: 'bakery', name: 'Bakery', color: '#d95926', emoji: '🥐' },
    { id: 'produce', name: 'Produce', color: '#199e70', emoji: '🥑' },
    { id: 'beverages', name: 'Beverages', color: '#3987e5', emoji: '🧃' },
    { id: 'snacks', name: 'Snacks', color: '#d55181', emoji: '🍫' }
  ];

  // Seeded catalogue: ~16 products spread across the categories above.
  var SEED_PRODUCTS = [
    { name: 'Espresso Blend', category: 'coffee', price: 12.00, stock: 24, emoji: '☕' },
    { name: 'Cold Brew Kit', category: 'coffee', price: 15.50, stock: 12, emoji: '🧊' },
    { name: 'Chai Latte Mix', category: 'coffee', price: 8.75, stock: 18, emoji: '🍵' },
    { name: 'Butter Croissant', category: 'bakery', price: 3.25, stock: 40, emoji: '🥐' },
    { name: 'Sourdough Loaf', category: 'bakery', price: 6.00, stock: 20, emoji: '🍞' },
    { name: 'Cinnamon Roll', category: 'bakery', price: 4.50, stock: 0, emoji: '🥨' },
    { name: 'Blueberry Muffin', category: 'bakery', price: 3.75, stock: 26, emoji: '🧁' },
    { name: 'Hass Avocado', category: 'produce', price: 1.80, stock: 60, emoji: '🥑' },
    { name: 'Strawberry Pack', category: 'produce', price: 5.25, stock: 22, emoji: '🍓' },
    { name: 'Cherry Tomatoes', category: 'produce', price: 3.40, stock: 35, emoji: '🍅' },
    { name: 'Sparkling Water', category: 'beverages', price: 2.20, stock: 48, emoji: '🥤' },
    { name: 'Orange Juice', category: 'beverages', price: 4.00, stock: 30, emoji: '🧃' },
    { name: 'Kombucha Bottle', category: 'beverages', price: 5.75, stock: 16, emoji: '🍶' },
    { name: 'Dark Chocolate', category: 'snacks', price: 4.25, stock: 33, emoji: '🍫' },
    { name: 'Trail Mix', category: 'snacks', price: 6.50, stock: 19, emoji: '🥜' },
    { name: 'Sea Salt Chips', category: 'snacks', price: 3.10, stock: 44, emoji: '🥔' }
  ];

  var LOW_STOCK_AT = 5;

  function toCents(x) { return Math.round(Number(x) * 100); }

  function clampMoney(x) {
    var n = Number(x);
    if (!isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
  }

  function formatMoney(dollars) {
    var n = Number(dollars);
    if (!isFinite(n)) n = 0;
    return '$' + n.toFixed(2);
  }

  function categoryById(id) {
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === id) return CATEGORIES[i];
    }
    return { id: id, name: 'Other', color: '#898781', emoji: '📦' };
  }

  // cart: { productId: qty }. Returns dollar-denominated totals computed in cents.
  function computeTotals(cart, products, vatRate) {
    if (vatRate == null) vatRate = VAT_RATE;
    var byId = {};
    (products || []).forEach(function (p) { byId[p.id] = p; });
    var subC = 0, count = 0, lines = [];
    Object.keys(cart || {}).forEach(function (id) {
      var qty = Math.max(0, Math.floor(Number(cart[id]) || 0));
      var p = byId[id];
      if (!p || qty <= 0) return;
      var lineC = toCents(p.price) * qty;
      subC += lineC;
      count += qty;
      lines.push({
        id: p.id, name: p.name, price: p.price, qty: qty,
        lineTotal: lineC / 100, emoji: p.emoji, category: p.category,
        stock: p.stock
      });
    });
    var vatC = Math.round(subC * vatRate);
    var totC = subC + vatC;
    return {
      lines: lines, count: count,
      subtotal: subC / 100, vat: vatC / 100, total: totC / 100
    };
  }

  function filterSortProducts(products, opts) {
    opts = opts || {};
    var q = (opts.q || '').trim().toLowerCase();
    var cat = opts.category || 'all';
    var sort = opts.sort || 'featured';
    var out = (products || []).filter(function (p) {
      if (cat !== 'all' && p.category !== cat) return false;
      if (q) {
        var hay = (p.name + ' ' + categoryById(p.category).name).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var idx = {};
    (products || []).forEach(function (p, i) { idx[p.id] = i; });
    out.sort(function (a, b) {
      switch (sort) {
        case 'price-asc': return a.price - b.price;
        case 'price-desc': return b.price - a.price;
        case 'name': return a.name.localeCompare(b.name);
        case 'stock-desc': return b.stock - a.stock;
        default: return idx[a.id] - idx[b.id];
      }
    });
    return out;
  }

  function buildOrder(cart, products, vatRate, orderNumber, ts) {
    var t = computeTotals(cart, products, vatRate);
    return {
      id: 'o' + orderNumber + '-' + (ts || 0),
      number: orderNumber,
      ts: ts || Date.now(),
      items: t.lines.map(function (l) {
        return { id: l.id, name: l.name, price: l.price, qty: l.qty, emoji: l.emoji };
      }),
      count: t.count,
      subtotal: t.subtotal,
      vat: t.vat,
      total: t.total
    };
  }

  function computeStats(orders, products) {
    orders = orders || [];
    var revenueC = 0, unitsSold = 0, byName = {};
    orders.forEach(function (o) {
      revenueC += toCents(o.total);
      (o.items || []).forEach(function (it) {
        unitsSold += it.qty;
        byName[it.name] = (byName[it.name] || 0) + it.qty;
      });
    });
    var topProduct = null, topQty = 0;
    Object.keys(byName).forEach(function (name) {
      if (byName[name] > topQty) { topQty = byName[name]; topProduct = name; }
    });
    var lowStock = (products || []).filter(function (p) {
      return p.stock <= LOW_STOCK_AT;
    }).length;
    return {
      revenue: revenueC / 100,
      orders: orders.length,
      unitsSold: unitsSold,
      topProduct: topProduct,
      topQty: topQty,
      lowStock: lowStock
    };
  }

  function freshProducts() {
    return SEED_PRODUCTS.map(function (p, i) {
      return {
        id: 'p' + (i + 1),
        name: p.name, category: p.category,
        price: clampMoney(p.price),
        stock: Math.max(0, Math.floor(p.stock)),
        emoji: p.emoji
      };
    });
  }

  return {
    VAT_RATE: VAT_RATE,
    LOW_STOCK_AT: LOW_STOCK_AT,
    CATEGORIES: CATEGORIES,
    SEED_PRODUCTS: SEED_PRODUCTS,
    toCents: toCents,
    clampMoney: clampMoney,
    formatMoney: formatMoney,
    categoryById: categoryById,
    computeTotals: computeTotals,
    filterSortProducts: filterSortProducts,
    buildOrder: buildOrder,
    computeStats: computeStats,
    freshProducts: freshProducts
  };
});
