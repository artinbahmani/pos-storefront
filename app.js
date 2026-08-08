/*
 * app.js: UI, rendering, and event wiring for the Aurora Market POS.
 * Pure math and seed data live in pos-core.js (window.POSCore).
 */
(function () {
  'use strict';

  var C = window.POSCore;
  var STORAGE_KEY = 'pos-storefront:v1';

  // ---------------- State ----------------
  var state = load();
  var ui = { view: 'shop', q: '', category: 'all', sort: 'featured' };

  function defaultState() {
    return {
      products: C.freshProducts(),
      cart: {},
      orders: [],
      nextOrder: 1001,
      nextPid: 17
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var s = JSON.parse(raw);
      if (!s || !Array.isArray(s.products) || !Array.isArray(s.orders)) return defaultState();
      if (typeof s.cart !== 'object' || s.cart === null) s.cart = {};
      if (typeof s.nextOrder !== 'number') s.nextOrder = 1001;
      if (typeof s.nextPid !== 'number') s.nextPid = s.products.length + 1;
      // sanitise products
      s.products = s.products.filter(function (p) { return p && p.id && p.name; })
        .map(function (p) {
          return {
            id: String(p.id), name: String(p.name),
            category: p.category || 'snacks',
            price: C.clampMoney(p.price),
            stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
            emoji: p.emoji || C.categoryById(p.category).emoji
          };
        });
      return s;
    } catch (e) {
      return defaultState();
    }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function productById(id) {
    for (var i = 0; i < state.products.length; i++) {
      if (state.products[i].id === id) return state.products[i];
    }
    return null;
  }

  // ---------------- Small helpers ----------------
  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return C.formatMoney(n); }

  // Generated SVG thumbnail: soft gradient tile in the category colour + emoji.
  function thumbSVG(emoji, color, size) {
    var uid = 'g' + Math.random().toString(36).slice(2, 8);
    var fs = size ? 20 : 46;
    return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">' +
      '<defs><radialGradient id="' + uid + '" cx="30%" cy="26%" r="90%">' +
      '<stop offset="0%" stop-color="' + color + '" stop-opacity="0.42"/>' +
      '<stop offset="60%" stop-color="' + color + '" stop-opacity="0.14"/>' +
      '<stop offset="100%" stop-color="#1a1a19" stop-opacity="0"/>' +
      '</radialGradient></defs>' +
      '<rect width="100" height="100" fill="#161615"/>' +
      '<rect width="100" height="100" fill="url(#' + uid + ')"/>' +
      '<circle cx="80" cy="82" r="26" fill="' + color + '" opacity="0.08"/>' +
      '<text x="50" y="50" font-size="' + fs + '" text-anchor="middle" dominant-baseline="central">' + esc(emoji) + '</text>' +
      '</svg>';
  }

  function toast(msg, ico) {
    var host = $('#toastHost');
    var t = el('div', 'toast', '<span class="t-ico">' + (ico || '✓') + '</span>' + esc(msg));
    host.appendChild(t);
    setTimeout(function () {
      t.classList.add('out');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 320);
    }, 1800);
  }

  // Smooth count-up using requestAnimationFrame with delta-time.
  function animateValue(node, to, fmt) {
    var from = 0, dur = 550, start = null;
    fmt = fmt || function (v) { return String(Math.round(v)); };
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = fmt(from + (to - from) * eased);
      if (p < 1) requestAnimationFrame(step);
      else node.textContent = fmt(to);
    }
    requestAnimationFrame(step);
  }

  // ---------------- Storefront ----------------
  function renderChips() {
    var host = $('#catChips');
    host.innerHTML = '';
    var mk = function (id, name, color) {
      var chip = el('button', 'chip' + (ui.category === id ? ' active' : ''));
      chip.dataset.cat = id;
      if (color) { chip.innerHTML = '<span class="dot"></span>' + esc(name); }
      else { chip.textContent = name; }
      if (ui.category === id && color) chip.style.background = color;
      else if (color) chip.style.color = color;
      host.appendChild(chip);
    };
    mk('all', 'All', null);
    C.CATEGORIES.forEach(function (c) { mk(c.id, c.name, c.color); });
  }

  function renderGrid() {
    var grid = $('#grid');
    var list = C.filterSortProducts(state.products, ui);
    $('#resultCount').textContent = list.length;
    grid.innerHTML = '';
    $('#gridEmpty').hidden = list.length > 0;
    grid.hidden = list.length === 0;

    list.forEach(function (p) {
      var cat = C.categoryById(p.category);
      var out = p.stock <= 0;
      var low = !out && p.stock <= C.LOW_STOCK_AT;
      var card = el('article', 'card' + (out ? ' out' : ''));
      card.dataset.id = p.id;
      var stockCls = out ? 'out' : (low ? 'low' : 'in');
      var stockTxt = out ? 'Sold out' : (p.stock + ' in stock');
      card.innerHTML =
        '<div class="thumb">' + thumbSVG(p.emoji, cat.color) + '</div>' +
        '<div class="card-body">' +
          '<div class="card-cat" style="color:' + cat.color + '">' + esc(cat.name) + '</div>' +
          '<h3 class="card-name">' + esc(p.name) + '</h3>' +
          '<div class="card-foot">' +
            '<span class="price">' + money(p.price) + '</span>' +
            '<span class="stock ' + stockCls + '">' + stockTxt + '</span>' +
          '</div>' +
          '<button class="btn add primary" data-add="' + p.id + '"' + (out ? ' disabled' : '') + '>' +
            (out ? 'Unavailable' : 'Add to cart') + '</button>' +
        '</div>';
      grid.appendChild(card);
    });
  }

  function cartQty(id) { return state.cart[id] || 0; }

  function addToCart(id) {
    var p = productById(id);
    if (!p || p.stock <= 0) return;
    var have = cartQty(id);
    if (have >= p.stock) { toast('Only ' + p.stock + ' in stock', '!'); return; }
    state.cart[id] = have + 1;
    save();
    renderCart(true);
    toast('Added ' + p.name);
    var btn = document.querySelector('[data-add="' + id + '"]');
    if (btn) { btn.classList.add('added'); setTimeout(function () { btn.classList.remove('added'); }, 500); }
  }

  function setQty(id, qty) {
    var p = productById(id);
    if (!p) return;
    qty = Math.max(0, Math.floor(qty));
    if (p && qty > p.stock) qty = p.stock;
    if (qty <= 0) delete state.cart[id];
    else state.cart[id] = qty;
    save();
    renderCart();
  }

  function renderCart(popBadge) {
    var t = C.computeTotals(state.cart, state.products);
    var count = $('#cartCount');
    count.textContent = t.count;
    if (popBadge) { count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); }

    var body = $('#cartBody');
    var foot = $('#cartFoot');
    if (t.count === 0) {
      body.innerHTML = '<div class="cart-empty"><div class="empty-emoji">🛍️</div>' +
        '<p>Your cart is empty.<br>Add products from the storefront.</p></div>';
      foot.innerHTML = '';
      return;
    }
    body.innerHTML = '';
    t.lines.forEach(function (l) {
      var cat = C.categoryById(l.category);
      var line = el('div', 'cart-line');
      var atMax = l.qty >= l.stock;
      line.innerHTML =
        '<div class="cl-thumb">' + thumbSVG(l.emoji, cat.color, true) + '</div>' +
        '<div class="cl-main">' +
          '<div class="cl-name">' + esc(l.name) + '</div>' +
          '<div class="cl-price">' + money(l.price) + ' each</div>' +
          '<div class="stepper" data-id="' + l.id + '">' +
            '<button data-step="-1" aria-label="Decrease">−</button>' +
            '<span class="qty">' + l.qty + '</span>' +
            '<button data-step="1" aria-label="Increase"' + (atMax ? ' disabled' : '') + '>+</button>' +
          '</div>' +
        '</div>' +
        '<div class="cl-right">' +
          '<div class="cl-total">' + money(l.lineTotal) + '</div>' +
          '<button class="cl-remove" data-remove="' + l.id + '">Remove</button>' +
        '</div>';
      body.appendChild(line);
    });

    foot.innerHTML =
      '<div class="totrow"><span>Subtotal</span><span>' + money(t.subtotal) + '</span></div>' +
      '<div class="totrow"><span>VAT (5%)</span><span>' + money(t.vat) + '</span></div>' +
      '<div class="totrow grand"><span>Total</span><span>' + money(t.total) + '</span></div>' +
      '<div class="demo-note">Demo checkout. No real payment is processed.</div>' +
      '<button class="btn primary checkout-btn" id="checkoutBtn">Pay ' + money(t.total) + ' (demo)</button>';
    $('#checkoutBtn').addEventListener('click', checkout);
  }

  function openCart() {
    $('#drawer').classList.add('open');
    $('#drawer').setAttribute('aria-hidden', 'false');
    var scrim = $('#scrim'); scrim.hidden = false;
    requestAnimationFrame(function () { scrim.classList.add('show'); });
  }
  function closeCart() {
    $('#drawer').classList.remove('open');
    $('#drawer').setAttribute('aria-hidden', 'true');
    var scrim = $('#scrim'); scrim.classList.remove('show');
    setTimeout(function () { scrim.hidden = true; }, 220);
  }

  // ---------------- Checkout ----------------
  function checkout() {
    var t = C.computeTotals(state.cart, state.products);
    if (t.count === 0) return;
    var order = C.buildOrder(state.cart, state.products, C.VAT_RATE, state.nextOrder, Date.now());
    state.nextOrder += 1;
    state.orders.unshift(order);
    // decrement stock
    order.items.forEach(function (it) {
      var p = productById(it.id);
      if (p) p.stock = Math.max(0, p.stock - it.qty);
    });
    state.cart = {};
    save();
    closeCart();
    renderCart();
    renderGrid();
    showConfirmation(order);
  }

  function showConfirmation(order) {
    var linesHtml = order.items.map(function (it) {
      return '<div class="order-line"><span class="ol-name">' + it.qty + ' × ' + esc(it.name) + '</span>' +
        '<span>' + money(it.price * it.qty) + '</span></div>';
    }).join('');
    var body =
      '<div class="confirm">' +
        '<div class="confirm-badge">✓</div>' +
        '<h3>Order placed</h3>' +
        '<div class="confirm-no">Order <b>#' + order.number + '</b></div>' +
        '<div class="confirm-lines">' + linesHtml +
          '<div class="order-line"><span>Subtotal</span><span>' + money(order.subtotal) + '</span></div>' +
          '<div class="order-line"><span>VAT (5%)</span><span>' + money(order.vat) + '</span></div>' +
          '<div class="order-line tot"><span>Total paid</span><span>' + money(order.total) + '</span></div>' +
        '</div>' +
        '<div class="demo-note">This is a demo. No card was charged and no goods will ship.</div>' +
        '<div class="modal-actions"><button class="btn primary" id="confirmDone">Done</button></div>' +
      '</div>';
    openModal('Thank you', body);
    $('#confirmDone').addEventListener('click', closeModal);
  }

  // ---------------- Admin ----------------
  function renderStats() {
    var s = C.computeStats(state.orders, state.products);
    var host = $('#stats');
    host.innerHTML = '';
    var cards = [
      { label: 'Revenue', accent: '#199e70', val: s.revenue, fmt: money, sub: s.unitsSold + ' units sold' },
      { label: 'Orders', accent: '#3987e5', val: s.orders, fmt: function (v) { return String(Math.round(v)); }, sub: s.orders === 0 ? 'No sales yet' : 'across the session' },
      { label: 'Top product', accent: '#f5c243', text: s.topProduct || 'None yet', sub: s.topProduct ? (s.topQty + ' sold') : 'Sell something' },
      { label: 'Low stock', accent: '#d55181', val: s.lowStock, fmt: function (v) { return String(Math.round(v)); }, sub: 'at or below ' + C.LOW_STOCK_AT + ' units' }
    ];
    cards.forEach(function (c) {
      var card = el('div', 'stat');
      card.style.setProperty('--accent', c.accent);
      var valHtml = c.text != null ? esc(c.text) : '0';
      card.innerHTML = '<div class="stat-label">' + c.label + '</div>' +
        '<div class="stat-val">' + valHtml + '</div>' +
        '<div class="stat-sub">' + esc(c.sub) + '</div>';
      host.appendChild(card);
      if (c.text == null) animateValue(card.querySelector('.stat-val'), c.val, c.fmt);
    });
  }

  function renderInventory() {
    var body = $('#invBody');
    body.innerHTML = '';
    if (state.products.length === 0) {
      body.innerHTML = '<tr><td colspan="5" style="color:var(--muted);text-align:center;padding:20px">No products. Add one to begin.</td></tr>';
      return;
    }
    state.products.forEach(function (p) {
      var cat = C.categoryById(p.category);
      var out = p.stock <= 0, low = !out && p.stock <= C.LOW_STOCK_AT;
      var stockCls = out ? 'out' : (low ? 'low' : '');
      var tr = el('tr');
      tr.innerHTML =
        '<td><div class="cell-item"><span class="mini-thumb">' + thumbSVG(p.emoji, cat.color, true) + '</span>' +
          '<span>' + esc(p.name) + '</span></div></td>' +
        '<td><span class="cat-tag" style="color:' + cat.color + ';background:' + cat.color + '22">' + esc(cat.name) + '</span></td>' +
        '<td class="num">' + money(p.price) + '</td>' +
        '<td class="num"><span class="stock-pill ' + stockCls + '">' + p.stock + '</span></td>' +
        '<td class="right"><span class="row-actions">' +
          '<button class="icon-btn" data-edit="' + p.id + '" aria-label="Edit ' + esc(p.name) + '">✎</button>' +
          '<button class="icon-btn danger" data-del="' + p.id + '" aria-label="Delete ' + esc(p.name) + '">🗑</button>' +
        '</span></td>';
      body.appendChild(tr);
    });
  }

  function renderSalesLog() {
    var host = $('#salesLog');
    if (state.orders.length === 0) {
      host.innerHTML = '<div class="empty"><div class="empty-emoji">🧾</div>' +
        '<p>No sales yet. Complete a demo checkout in the storefront to see orders here.</p></div>';
      return;
    }
    host.innerHTML = '';
    state.orders.forEach(function (o) {
      var d = new Date(o.ts);
      var when = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' +
        d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      var det = el('details', 'order-row');
      var lines = o.items.map(function (it) {
        return '<div class="order-line"><span class="ol-name">' + it.qty + ' × ' + esc(it.name) + '</span>' +
          '<span>' + money(it.price * it.qty) + '</span></div>';
      }).join('');
      det.innerHTML =
        '<summary class="order-summary">' +
          '<span class="order-caret">▸</span>' +
          '<span class="order-no">#' + o.number + '</span>' +
          '<span class="order-when">' + when + '</span>' +
          '<span class="order-items-count">' + o.count + ' item' + (o.count === 1 ? '' : 's') + '</span>' +
          '<span class="order-total">' + money(o.total) + '</span>' +
        '</summary>' +
        '<div class="order-detail">' + lines +
          '<div class="order-line"><span>Subtotal</span><span>' + money(o.subtotal) + '</span></div>' +
          '<div class="order-line"><span>VAT (5%)</span><span>' + money(o.vat) + '</span></div>' +
          '<div class="order-line tot"><span>Total</span><span>' + money(o.total) + '</span></div>' +
        '</div>';
      host.appendChild(det);
    });
  }

  function renderAdmin() {
    renderStats();
    renderInventory();
    renderSalesLog();
  }

  // ---------------- Product form modal ----------------
  function productForm(existing) {
    var catOptions = C.CATEGORIES.map(function (c) {
      var sel = existing && existing.category === c.id ? ' selected' : '';
      return '<option value="' + c.id + '"' + sel + '>' + esc(c.name) + '</option>';
    }).join('');
    var p = existing || { name: '', price: '', stock: '', category: 'coffee', emoji: '' };
    return '<div class="field"><label for="fName">Product name</label>' +
      '<input id="fName" type="text" maxlength="40" value="' + esc(p.name) + '" placeholder="e.g. House Blend">' +
      '<div class="err" id="eName"></div></div>' +
      '<div class="field-row">' +
        '<div class="field"><label for="fPrice">Price ($)</label>' +
          '<input id="fPrice" type="number" min="0" step="0.01" value="' + (p.price === '' ? '' : p.price) + '" placeholder="0.00">' +
          '<div class="err" id="ePrice"></div></div>' +
        '<div class="field"><label for="fStock">Stock</label>' +
          '<input id="fStock" type="number" min="0" step="1" value="' + (p.stock === '' ? '' : p.stock) + '" placeholder="0">' +
          '<div class="err" id="eStock"></div></div>' +
      '</div>' +
      '<div class="field-row">' +
        '<div class="field"><label for="fCat">Category</label><select id="fCat">' + catOptions + '</select></div>' +
        '<div class="field" style="max-width:110px"><label for="fEmoji">Icon</label>' +
          '<input id="fEmoji" type="text" maxlength="2" value="' + esc(p.emoji || '') + '" placeholder="📦"></div>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button class="btn ghost" id="fCancel">Cancel</button>' +
        '<button class="btn primary" id="fSave">' + (existing ? 'Save changes' : 'Add product') + '</button>' +
      '</div>';
  }

  function openProductModal(existing) {
    openModal(existing ? 'Edit product' : 'Add product', productForm(existing));
    $('#fCancel').addEventListener('click', closeModal);
    $('#fSave').addEventListener('click', function () { saveProduct(existing); });
    setTimeout(function () { var n = $('#fName'); if (n) n.focus(); }, 30);
  }

  function saveProduct(existing) {
    var name = $('#fName').value.trim();
    var price = parseFloat($('#fPrice').value);
    var stock = parseInt($('#fStock').value, 10);
    var cat = $('#fCat').value;
    var emoji = $('#fEmoji').value.trim();
    var ok = true;
    $('#eName').textContent = ''; $('#ePrice').textContent = ''; $('#eStock').textContent = '';
    if (!name) { $('#eName').textContent = 'Name is required.'; ok = false; }
    if (!isFinite(price) || price < 0) { $('#ePrice').textContent = 'Enter a valid price.'; ok = false; }
    if (!isFinite(stock) || stock < 0) { $('#eStock').textContent = 'Enter a valid stock count.'; ok = false; }
    if (!ok) return;
    if (!emoji) emoji = C.categoryById(cat).emoji;
    if (existing) {
      var newStock = Math.floor(stock);
      existing.name = name; existing.price = C.clampMoney(price);
      existing.stock = newStock; existing.category = cat; existing.emoji = emoji;
      // Reconcile the cart if this edit dropped stock below the quantity already held.
      if (state.cart[existing.id] && state.cart[existing.id] > newStock) {
        if (newStock <= 0) delete state.cart[existing.id];
        else state.cart[existing.id] = newStock;
      }
      toast('Updated ' + name);
    } else {
      state.products.push({
        id: 'p' + state.nextPid, name: name, category: cat,
        price: C.clampMoney(price), stock: Math.floor(stock), emoji: emoji
      });
      state.nextPid += 1;
      toast('Added ' + name);
    }
    save();
    closeModal();
    renderAdmin();
    renderCart();
    if (ui.view === 'shop') { renderChips(); renderGrid(); }
  }

  function deleteProduct(id) {
    var p = productById(id);
    if (!p) return;
    var body = '<p style="color:var(--text-2);margin:0 0 16px">Delete <b>' + esc(p.name) +
      '</b>? Past orders keep their record. This cannot be undone.</p>' +
      '<div class="modal-actions"><button class="btn ghost" id="dCancel">Cancel</button>' +
      '<button class="btn danger" id="dConfirm">Delete</button></div>';
    openModal('Delete product', body);
    $('#dCancel').addEventListener('click', closeModal);
    $('#dConfirm').addEventListener('click', function () {
      state.products = state.products.filter(function (x) { return x.id !== id; });
      delete state.cart[id];
      save(); closeModal(); renderAdmin(); renderCart();
      if (ui.view === 'shop') { renderChips(); renderGrid(); }
      toast('Deleted ' + p.name, '🗑');
    });
  }

  function resetData() {
    var body = '<p style="color:var(--text-2);margin:0 0 16px">Restore the original catalogue, clear the cart, and wipe the sales log. This resets everything to the demo defaults.</p>' +
      '<div class="modal-actions"><button class="btn ghost" id="rCancel">Cancel</button>' +
      '<button class="btn danger" id="rConfirm">Reset everything</button></div>';
    openModal('Reset demo data', body);
    $('#rCancel').addEventListener('click', closeModal);
    $('#rConfirm').addEventListener('click', function () {
      state = defaultState();
      ui.q = ''; ui.category = 'all'; ui.sort = 'featured';
      $('#search').value = ''; $('#sort').value = 'featured';
      save(); closeModal();
      renderChips(); renderGrid(); renderCart(); renderAdmin();
      toast('Demo data reset', '↺');
    });
  }

  // ---------------- Modal host ----------------
  function openModal(title, html) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    var s = $('#modalScrim');
    s.hidden = false;
    requestAnimationFrame(function () { s.classList.add('show'); });
  }
  function closeModal() {
    var s = $('#modalScrim');
    s.classList.remove('show');
    setTimeout(function () { s.hidden = true; $('#modalBody').innerHTML = ''; }, 200);
  }

  // ---------------- View switch ----------------
  function switchView(view) {
    ui.view = view;
    $('#view-shop').hidden = view !== 'shop';
    $('#view-admin').hidden = view !== 'admin';
    $('#cartBtn').style.display = view === 'shop' ? '' : 'none';
    $('#tab-shop').classList.toggle('active', view === 'shop');
    $('#tab-admin').classList.toggle('active', view === 'admin');
    $('#tab-shop').setAttribute('aria-selected', String(view === 'shop'));
    $('#tab-admin').setAttribute('aria-selected', String(view === 'admin'));
    if (view === 'admin') renderAdmin();
    else { renderChips(); renderGrid(); }
  }

  // ---------------- Wire events ----------------
  function wire() {
    document.querySelectorAll('.tab').forEach(function (t) {
      t.addEventListener('click', function () { switchView(t.dataset.view); });
    });

    $('#search').addEventListener('input', function (e) { ui.q = e.target.value; renderGrid(); });
    $('#sort').addEventListener('change', function (e) { ui.sort = e.target.value; renderGrid(); });
    $('#catChips').addEventListener('click', function (e) {
      var chip = e.target.closest('.chip'); if (!chip) return;
      ui.category = chip.dataset.cat; renderChips(); renderGrid();
    });
    $('#clearFilters').addEventListener('click', function () {
      ui.q = ''; ui.category = 'all'; $('#search').value = '';
      renderChips(); renderGrid();
    });

    // Grid add-to-cart (delegated)
    $('#grid').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-add]'); if (!btn) return;
      addToCart(btn.dataset.add);
    });

    // Cart controls (delegated)
    $('#cartBody').addEventListener('click', function (e) {
      var rem = e.target.closest('[data-remove]');
      if (rem) { setQty(rem.dataset.remove, 0); return; }
      var stepBtn = e.target.closest('[data-step]');
      if (stepBtn) {
        var stepper = stepBtn.closest('.stepper');
        var id = stepper.dataset.id;
        setQty(id, cartQty(id) + parseInt(stepBtn.dataset.step, 10));
      }
    });

    $('#cartBtn').addEventListener('click', openCart);
    $('#closeCart').addEventListener('click', closeCart);
    $('#scrim').addEventListener('click', closeCart);

    // Admin
    $('#addProduct').addEventListener('click', function () { openProductModal(null); });
    $('#resetData').addEventListener('click', resetData);
    $('#invBody').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-edit]');
      if (ed) { openProductModal(productById(ed.dataset.edit)); return; }
      var dl = e.target.closest('[data-del]');
      if (dl) { deleteProduct(dl.dataset.del); }
    });

    // Modal
    $('#modalClose').addEventListener('click', closeModal);
    $('#modalScrim').addEventListener('click', function (e) {
      if (e.target === $('#modalScrim')) closeModal();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('#modalScrim').hidden) closeModal();
        else if ($('#drawer').classList.contains('open')) closeCart();
      }
    });
  }

  // ---------------- Boot ----------------
  function boot() {
    renderChips();
    renderGrid();
    renderCart();
    wire();
    switchView('shop');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
