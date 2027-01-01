import { adminPage } from '../lib/admin-auth.js'
import { deployContext } from '../lib/runtime.js'
import { CARD_CSS, CARD_HTML, CARD_JS, MODE_HTML } from '../lib/card-admin.js'

export default adminPage(async () => {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" type="image/webp" href="/brand/sonari-icon.webp">
  <title>Sonari Admin</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: Georgia, serif;
      background: #0a0a0a;
      color: #fff;
      padding: 40px 20px;
      line-height: 1.6;
    }
    .container { max-width: 1040px; margin: 0 auto; }
    h1 { font-size: 2.2rem; margin-bottom: 30px; color: #d4af37; }
    .order-form {
      background: #1a1a1a;
      border: 1px solid #333;
      border-radius: 8px;
      padding: 40px;
      margin-bottom: 40px;
    }
    .form-group {
      margin-bottom: 24px;
    }
    label {
      display: block;
      margin-bottom: 8px;
      font-size: 0.95rem;
      color: #bbb;
      font-weight: bold;
    }
    input, textarea, select {
      width: 100%;
      padding: 12px;
      border: 1px solid #444;
      border-radius: 4px;
      background: #0a0a0a;
      color: #fff;
      font-family: inherit;
      font-size: 0.95rem;
    }
    textarea {
      resize: vertical;
      min-height: 100px;
      font-family: monospace;
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }
    .btn {
      background: #4169e1;
      color: #fff;
      border: none;
      padding: 14px 32px;
      border-radius: 4px;
      font-weight: bold;
      cursor: pointer;
      font-size: 1rem;
      transition: all 0.2s;
    }
    .btn:hover {
      background: #5a7fff;
    }
    .btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .btn-primary {
      background: #d4af37;
      color: #000;
    }
    .btn-primary:hover {
      background: #e5c158;
    }
    .facts { display: grid; grid-template-columns: max-content 1fr; gap: 4px 20px; }
    .facts dd { color: #fff; overflow-wrap: anywhere; }
    #takes { display: none; margin: 24px 0 0; }
    #takes a { color: #d4af37; }
    .take-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; border: 0; margin: 12px 0 16px; }
    .take { display: flex; flex-direction: column; gap: 10px; min-width: 0; padding: 16px; border: 1px solid #444; border-radius: 6px; background: #111; }
    .take.saved { border-color: #d4af37; }
    .take h4 { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 1.05rem; color: #fff; }
    .take iframe { display: block; width: 100%; height: 140px; border: 0; border-radius: 12px; }
    .take label { display: flex; align-items: center; gap: 10px; margin: auto 0 0; padding: 12px; border: 1px solid #444; border-radius: 4px; color: #fff; cursor: pointer; }
    .take label:has(:checked) { border-color: #d4af37; background: #2a2618; }
    .take label:has(:disabled) { opacity: 0.55; cursor: not-allowed; }
    .take input { width: 20px; height: 20px; flex: none; padding: 0; accent-color: #d4af37; }
    #takeMessage { margin: 12px 0; color: #ddd; }
    #takeMessage.bad { color: #ff9c9c; }
    .state[hidden] { display: none; }
    .state.chosen { background: #d4af37; color: #000; }
    .info-box {
      background: #1a1a1a;
      border: 1px solid #444;
      border-radius: 4px;
      padding: 20px;
      margin-bottom: 30px;
      font-size: 0.9rem;
      color: #aaa;
    }
    .status {
      margin-top: 30px;
      padding: 20px;
      border-radius: 4px;
      display: none;
    }
    .status.success {
      background: #1a3a1a;
      border: 1px solid #4a7a4a;
      color: #7cfc7c;
      display: block;
    }
    .status.error {
      background: #3a1a1a;
      border: 1px solid #7a4a4a;
      color: #ff6b6b;
      display: block;
    }
    h2 { font-size: 1.25rem; color: #d4af37; }
    .panel { background: #1a1a1a; border: 1px solid #333; border-radius: 8px; padding: 28px; margin-bottom: 30px; }
    .panel-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
    .btn-small { padding: 9px 18px; font-size: 0.9rem; }
    .btn-quiet { background: #2b2b2b; }
    .btn-quiet:hover { background: #3a3a3a; }
    .actions { display: flex; flex-wrap: wrap; gap: 12px; }
    .muted { color: #aaa; font-size: 0.9rem; }
    :focus-visible { outline: 2px solid #d4af37; outline-offset: 2px; }
    input, select { color-scheme: dark; }
    .filters { display: grid; grid-template-columns: 2fr 1.3fr 1.3fr 1fr 1fr auto; gap: 12px; align-items: end; margin-bottom: 16px; }
    .filters label { font-size: 0.85rem; margin-bottom: 4px; }
    .filters input, .filters select { padding: 9px 10px; min-width: 0; height: 42px; }
    .filters .btn { height: 42px; }
    .orders { width: 100%; border-collapse: collapse; font-size: 0.93rem; }
    .orders th { text-align: left; color: #aaa; font-size: 0.82rem; padding: 8px 12px; border-bottom: 1px solid #444; }
    .orders td { padding: 11px 12px; border-bottom: 1px solid #2c2c2c; vertical-align: middle; overflow-wrap: anywhere; }
    .orders tbody tr { cursor: pointer; }
    .orders tbody tr:hover { background: #242424; }
    .orders tbody tr.current { background: #2a2618; }
    .orders .open { background: none; border: 0; padding: 0; color: #d4af37; font: inherit; cursor: pointer; white-space: nowrap; text-decoration: underline; text-underline-offset: 3px; }
    .orders .when { color: #aaa; white-space: nowrap; }
    .state { display: inline-block; padding: 2px 10px; border-radius: 10px; font-size: 0.82rem; white-space: nowrap; background: #2d2d2d; color: #ddd; }
    .state.quiet { background: #333; color: #ccc; }
    #paymentBox a { color: #d4af37; }
    .state.act { background: #4a3c10; color: #ffd966; }
    .state.busy { background: #1c2f52; color: #a9c5ff; }
    .state.good { background: #1a3a1a; color: #7cfc7c; }
    .state.bad { background: #4a1f1f; color: #ff9c9c; }
    .pager { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 16px; }
    @media (max-width: 900px) {
      body { padding: 24px 12px; }
      h1 { font-size: 1.7rem; margin-bottom: 20px; }
      .panel, .order-form { padding: 18px; }
      .form-row, .take-grid { grid-template-columns: minmax(0, 1fr); }
      .form-row { gap: 0; }
      .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .filters .wide { grid-column: 1 / -1; }
      .orders, .orders tbody { display: block; }
      .orders thead { display: none; }
      .orders tr { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; padding: 12px 4px; border-bottom: 1px solid #333; }
      .orders td { display: block; padding: 0; border: 0; }
      .orders td.name { flex-basis: 100%; font-size: 1rem; }
      .orders td:first-child { order: -2; }
      .orders td.state-cell { order: -1; }
    }
${CARD_CSS}  </style>
</head>
<body>
  <div class="container">
    <h1>🎵 Sonari Admin</h1>

    <section class="panel" aria-labelledby="ordersHeading">
      <div class="panel-head">
        <h2 id="ordersHeading">Orders</h2>
        <button class="btn btn-small btn-quiet" id="refresh" onclick="syncOrders()">Refresh</button>
      </div>
      <form class="filters" id="filters" onsubmit="event.preventDefault(); showOrders(1)">
        <div class="wide">
          <label for="search">Search</label>
          <input type="search" id="search" maxlength="200" placeholder="Reference, title, name or ID" autocomplete="off">
        </div>
        <div class="wide">
          <label for="state">Status</label>
          <select id="state"><option value="">All</option></select>
        </div>
        <div class="wide">
          <label for="payment">Payment</label>
          <select id="payment"><option value="">All</option></select>
        </div>
        <div>
          <label for="from">From</label>
          <input type="date" id="from">
        </div>
        <div>
          <label for="to">To</label>
          <input type="date" id="to">
        </div>
        <button type="button" class="btn btn-small btn-quiet wide" onclick="clearFilters()">Clear</button>
      </form>
      <p id="ordersMessage" class="muted" role="status">Loading orders...</p>
      <table class="orders" id="ordersTable" style="display: none;">
        <thead><tr><th>Reference</th><th>Song</th><th>Recipient</th><th>Received</th><th>Payment</th><th>Status</th></tr></thead>
        <tbody id="ordersRows"></tbody>
      </table>
      <div class="pager" id="pager" style="display: none;">
        <button class="btn btn-small btn-quiet" id="previous" onclick="showOrders(orderPage - 1)">Previous</button>
        <span class="muted" id="pageLabel"></span>
        <button class="btn btn-small btn-quiet" id="next" onclick="showOrders(orderPage + 1)">Next</button>
      </div>
    </section>

    <details class="info-box" id="money">
      <summary style="cursor: pointer;"><strong>Payments and costs</strong> <span id="moneyMode"></span></summary>
      <dl class="facts" id="moneyFacts" style="margin-top: 16px;"></dl>
      <p id="moneyNote" style="margin-top: 12px;"></p>
    </details>

    ${['deploy-preview', 'branch-deploy'].includes(deployContext()) ? `<section class="panel" aria-labelledby="checkoutPreviewHeading">
      <h2 id="checkoutPreviewHeading">Test the customer checkout</h2>
      <p class="muted">Review the customer experience without creating an order, song or sending email. A Stripe sandbox key is needed to open Stripe's actual payment page.</p>
      <div class="actions" style="margin-top: 12px;">
        <a href="/order/example" target="_blank" rel="noopener">View example order</a>
        <button class="btn" id="checkoutPreviewButton" onclick="openCheckoutPreview()">Open Stripe test checkout</button>
      </div>
      <p id="checkoutPreviewMessage" role="status" style="margin-top: 12px;"></p>
    </section>` : ''}
    <section class="order-form" id="review" aria-labelledby="reviewHeading">
      <h2 id="reviewHeading" tabindex="-1">Order Review</h2>
      <p class="muted" id="reviewNote" style="margin-bottom: 24px;">Choose an order above, or enter its number. CREATE asks you to confirm before anything is sent to Suno.</p>
      <div class="form-group">
        <label for="orderNumber">Order Number</label>
        <div class="actions">
          <input type="text" id="orderNumber" placeholder="Paste order number from email" autocomplete="off" onfocus="this.value=''" style="flex: 1 1 260px;">
          <button class="btn" onclick="document.getElementById('orderNumber').value=''; document.getElementById('orderNumber').focus();" style="flex: 0;">Clear</button>
          <button class="btn" onclick="if (!cardUnsaved() || confirm('The Song Card has unsaved changes. Load anyway and lose them?')) loadOrder()" style="flex: 0;">LOAD</button>
        </div>
      </div>

      <div id="paymentBox" class="info-box" style="display: none;"></div>

      <div class="form-row">
        <div class="form-group">
          <label for="recipient">Recipient Name</label>
          <input type="text" id="recipient" placeholder="Name" value="">
        </div>
        <div class="form-group">
          <label for="occasion">Occasion</label>
          <input type="text" id="occasion" placeholder="e.g., Birthday" value="">
        </div>
      </div>

      <div class="form-group">
        <label for="lyrics">Generated Lyrics</label>
        <textarea id="lyrics" placeholder="Lyrics will appear here..."></textarea>
      </div>

      <div class="form-group">
        <label for="prompt">Suno Style Prompt</label>
        <textarea id="prompt" placeholder="Suno production prompt..."></textarea>
      </div>

      <div class="form-group">
        <label for="title">Song Title</label>
        <input type="text" id="title" placeholder="Song title">
      </div>

      <div class="actions">
        <button class="btn btn-primary" id="create" onclick="submitToSuno()">CREATE → Suno</button>
        <button class="btn" id="resend" onclick="settleSong()" style="display: none;"></button>
        <button class="btn" id="retry" onclick="retryGeneration()" style="display: none;">RETRY GENERATION</button>
        <button class="btn" onclick="checkStatus()">Check Status</button>
      </div>

      <div id="status" class="status" role="status"></div>
      <div id="takes" class="info-box">
        <h3>Compare versions</h3>
        <p>Listen to both, choose one, then save. This is the version the Song Card will use. Nothing is changed, published or downloaded in Suno.</p>
        <fieldset class="take-grid" id="takeGrid" aria-label="Versions of this song"></fieldset>
        <p id="takeMessage" role="status"></p>
        <button class="btn btn-primary" id="saveTake" onclick="saveTake()">SAVE SELECTION</button>
        <div id="takeNotes" style="margin-top: 20px;"></div>
      </div>
${CARD_HTML}    </section>

    <div class="info-box">
      <strong>Suno Account</strong><br>
      <span id="sunoStatus" role="status">Checking connection...</span>
      <div style="display: flex; flex-wrap: wrap; gap: 12px; margin-top: 16px;">
        <button class="btn" id="sunoConnect" onclick="connectSuno()" style="display: none;">Connect Suno Account</button>
        <button class="btn" id="sunoCheck" onclick="checkSuno()" style="display: none;">Check Connection</button>
        <button class="btn" id="sunoDisconnect" onclick="disconnectSuno()" style="display: none;">Disconnect</button>
      </div>
      <div id="sunoDetails" style="display: none; margin-top: 16px;">
        <dl id="sunoAccount" class="facts"></dl>
        <p id="sunoReady" style="margin-top: 12px;"></p>
        <details style="margin-top: 12px;">
          <summary style="cursor: pointer;">Suno tools (for debugging)</summary>
          <p id="sunoTools" style="overflow-wrap: anywhere;"></p>
        </details>
      </div>
    </div>
${MODE_HTML}  </div>

  <script>
    // Force input to be text type to override browser caching
    document.addEventListener('DOMContentLoaded', () => {
      const field = document.getElementById('orderNumber');
      field.type = 'text';
      field.value = '';
      loadSuno();
      loadMode();
      loadMoney();
      loadList();
      const previewMessage = document.getElementById('checkoutPreviewMessage');
      const outcome = new URLSearchParams(location.search).get('checkoutPreview');
      if (previewMessage && outcome === 'returned') previewMessage.textContent = 'Returned from Stripe test checkout. No real payment or Sonari order was made.';
      if (previewMessage && outcome === 'canceled') previewMessage.textContent = 'Stripe test checkout was canceled. No Sonari order was made.';
    });

    async function openCheckoutPreview() {
      const button = document.getElementById('checkoutPreviewButton');
      const message = document.getElementById('checkoutPreviewMessage');
      button.disabled = true;
      message.textContent = 'Opening Stripe sandbox…';
      try {
        const res = await fetch('/api/checkout-preview', { method: 'POST' });
        const data = await res.json();
        if (!res.ok || !data.url) throw new Error(data.error || 'Stripe test checkout is unavailable.');
        window.location.assign(data.url);
      } catch (err) {
        message.textContent = err.message;
        button.disabled = false;
      }
    }

    const STATE_LABELS = {
      'unpaid': ['Waiting for payment', 'quiet'],
      'received': ['Writing lyrics', 'busy'],
      'lyrics-failed': ['Lyrics failed', 'bad'],
      'awaiting-approval': ['Awaiting approval', 'act'],
      'submitting': ['Sending to Suno', 'busy'],
      'generating': ['Generating at Suno', 'busy'],
      'ready': ['Song ready', 'good'],
      'selected': ['Version selected', 'chosen'],
      'card-draft': ['Card draft', 'act'],
      'card-approved': ['Card approved', 'good'],
      'card-review': ['Card needs review', 'bad'],
      'failed': ['Song failed', 'bad'],
      'uncertain': ['Needs checking', 'bad']
    };
    // Where the money is. Separate from how far the song is.
    const PAYMENT_LABELS = {
      'beta': ['Free beta', 'quiet'],
      'pending': ['Not paid', 'act'],
      'paid': ['Paid', 'good'],
      'failed': ['Payment failed', 'bad'],
      'part-refunded': ['Partly refunded', 'act'],
      'refunded': ['Refunded', 'bad'],
      'disputed': ['Disputed', 'bad']
    };
    const paymentBadge = (state) => element('span', 'state ' + PAYMENT_LABELS[state][1], PAYMENT_LABELS[state][0]);
    const dollars = (cents) => '$' + (cents / 100).toFixed(2);
    const central = (time) => new Date(time).toLocaleString('en-US', { timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short' }) + ' Central';
    const MODES = {
      beta: 'Free beta. No payment is asked for.',
      test: 'Stripe test mode. No real money.',
      live: 'Live. Real payments.',
      closed: 'Closed. New orders are refused until payment is set up.'
    };

    async function loadMoney() {
      const mode = document.getElementById('moneyMode');
      let data;
      try {
        const res = await fetch('/api/payments');
        data = await res.json();
        if (!res.ok) throw new Error(data.error);
      } catch (err) {
        mode.textContent = err.message || 'Payment totals are unavailable.';
        return;
      }
      mode.textContent = MODES[data.mode];
      // The live site only takes live payments and previews only test ones
      const live = data.environment === 'production';
      const money = live ? data.live : data.test;
      const facts = [
        [live ? 'Paid orders' : 'Test orders paid (not revenue)', String(money.orders)],
        [live ? 'Received (actual)' : 'Test money received (not real)', dollars(money.received)],
        [live ? 'Refunded (actual)' : 'Test money refunded (not real)', dollars(money.refunded)],
        [live ? 'Stripe fees (actual)' : 'Test Stripe fees (not real)', dollars(money.fees) + (money.feesMissing ? ', not yet known for ' + money.feesMissing : '')],
        ['ChatGPT cards (estimate)', 'About ' + dollars(data.estimate.cents) + ' for ' + data.estimate.text + ' greetings or ideas and ' + data.estimate.art + ' photos']
      ];
      document.getElementById('moneyFacts').replaceChildren(...facts.flatMap(([name, value]) => [element('dt', '', name), element('dd', '', value)]));
      document.getElementById('moneyNote').textContent = 'Figures marked estimate use list prices and are not what you were billed. Lyrics, Suno credits, storage, hosting and tax are not counted, so this is not profit. Stripe and your Netlify bill are the record.';
    }

    function showPayment(payment) {
      const box = document.getElementById('paymentBox');
      box.style.display = payment && payment.state !== 'beta' ? 'block' : 'none';
      if (!payment || payment.state === 'beta') return box.replaceChildren();
      const head = element('p', '', 'Payment ');
      head.append(paymentBadge(payment.state));
      if (payment.mode === 'test') head.append(' ', element('span', 'state quiet', 'TEST, no real money'));
      const facts = element('dl', 'facts', '');
      facts.style.marginTop = '12px';
      const rows = [['Price', dollars(payment.amount) + ' USD'], ['Confirmed by Stripe', payment.paidAt ? central(payment.paidAt) : 'Not yet'],
        ['Refunded', payment.refunded ? dollars(payment.refunded) : null], ['Dispute', payment.disputeStatus && payment.disputeStatus.replaceAll('_', ' ')],
        ['Stripe fee', payment.fee === null ? null : dollars(payment.fee)], ['Stripe reference', payment.reference], ['Problem', payment.problem]];
      for (const [name, value] of rows) if (value) facts.append(element('dt', '', name), element('dd', '', value));
      box.replaceChildren(head, facts);
      if (payment.link) {
        const link = element('a', '', 'Open in Stripe');
        link.href = payment.link;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const line = element('p', '', '');
        line.style.marginTop = '12px';
        line.append(link, '. Refunds are made there, and show here afterwards.');
        box.append(line);
      }
    }

    let orderPage = 1;
    let listRequest = 0;
    let searchTimer = null;

    function loadList() {
      for (const [value, [label]] of Object.entries(STATE_LABELS)) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        document.getElementById('state').append(option);
      }
      for (const [value, [label]] of Object.entries(PAYMENT_LABELS)) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        document.getElementById('payment').append(option);
      }
      document.getElementById('search').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => showOrders(1), 300);
      });
      for (const id of ['state', 'payment', 'from', 'to']) document.getElementById(id).addEventListener('change', () => showOrders(1));
      syncOrders();
    }

    function clearFilters() {
      document.getElementById('filters').reset();
      showOrders(1);
    }

    async function orderRequest(query, init) {
      const res = await fetch('/api/orders' + query, init);
      if (res.status === 401) throw new Error('You are signed out. Reload this page to sign in again.');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'The order list is unavailable. Please try again.');
      return data;
    }

    function listMessage(text, isError) {
      const el = document.getElementById('ordersMessage');
      el.textContent = text;
      el.style.color = isError ? '#ff9c9c' : '';
    }

    // Show the list, then add any orders it is missing and show it again
    async function syncOrders() {
      const button = document.getElementById('refresh');
      button.disabled = true;
      await showOrders(orderPage);
      try {
        let result;
        do {
          result = await orderRequest('', { method: 'POST' });
          if (result.added || result.remaining) await showOrders(orderPage);
        } while (result.remaining);
      } catch (err) {
        listMessage('Some orders may be missing from this list. ' + err.message, true);
      } finally {
        button.disabled = false;
      }
    }

    async function showOrders(page, quiet) {
      const request = ++listRequest;
      const query = new URLSearchParams({ page });
      for (const id of ['search', 'state', 'payment', 'from', 'to']) {
        const value = document.getElementById(id).value.trim();
        if (value) query.set(id, value);
      }
      const filtered = [...query.keys()].length > 1;
      if (!quiet) listMessage('Loading orders...');
      const table = document.getElementById('ordersTable');
      const pager = document.getElementById('pager');
      let data;
      try {
        data = await orderRequest('?' + query);
      } catch (err) {
        if (request !== listRequest) return;
        table.style.display = pager.style.display = 'none';
        listMessage(err.message, true);
        return;
      }
      // A newer search has started
      if (request !== listRequest) return;

      orderPage = data.page;
      for (const option of document.getElementById('state').options) {
        option.textContent = option.value ? STATE_LABELS[option.value][0] + ' (' + data.counts[option.value] + ')' : 'All (' + data.all + ')';
      }
      for (const option of document.getElementById('payment').options) {
        option.textContent = option.value ? PAYMENT_LABELS[option.value][0] + ' (' + data.payments[option.value] + ')' : 'All (' + data.allPayments + ')';
      }
      const rows = document.getElementById('ordersRows');
      rows.replaceChildren(...data.orders.map(orderRow));
      markCurrent();
      table.style.display = data.orders.length ? '' : 'none';
      pager.style.display = data.pages > 1 ? '' : 'none';
      document.getElementById('previous').disabled = data.page <= 1;
      document.getElementById('next').disabled = data.page >= data.pages;
      document.getElementById('pageLabel').textContent = 'Page ' + data.page + ' of ' + data.pages;
      listMessage(data.total ? data.total.toLocaleString() + (data.total === 1 ? ' order' : ' orders') + '. Dates are US Central.'
        : filtered ? 'No orders match. Try clearing the filters.' : 'No orders yet. New orders from the form appear here.');
    }

    function orderRow(order) {
      const row = document.createElement('tr');
      row.dataset.order = order.orderNumber;
      const cell = (className, content) => {
        const td = document.createElement('td');
        td.className = className;
        td.append(content);
        row.append(td);
      };
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'open';
      open.textContent = order.reference;
      cell('', open);
      cell('name', order.title || 'No title yet');
      cell('', order.recipient);
      cell('when', new Date(order.createdAt).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }));
      cell('', paymentBadge(order.payment));
      if (order.test) row.lastChild.append(' ', element('span', 'state quiet', 'TEST'));
      const state = document.createElement('span');
      const [label, tone] = STATE_LABELS[order.state];
      state.className = 'state ' + tone;
      state.textContent = label;
      cell('state-cell', state);
      if (order.mp3) row.lastChild.append(' ', element('span', 'state good', 'MP3 ready'));
      row.addEventListener('click', () => openOrder(order.orderNumber));
      return row;
    }

    function markCurrent() {
      for (const row of document.getElementById('ordersRows').children) {
        row.classList.toggle('current', row.dataset.order === loadedOrder);
      }
    }

    async function openOrder(orderNumber) {
      if (loadedOrder && loadedOrder !== orderNumber && (screenText() !== loadedText || takeUnsaved() || cardUnsaved()) &&
        !confirm('The open order has changes you have not saved or sent. Leave it and lose those changes?')) return;
      document.getElementById('orderNumber').value = orderNumber;
      document.getElementById('review').scrollIntoView();
      document.getElementById('reviewHeading').focus({ preventScroll: true });
      await loadOrder();
    }

    const SUNO_RESULTS = {
            denied: 'Access was not approved in Suno. Nothing was connected.',
      invalid_state: 'That Suno sign-in had expired or was already used. Please start again.',
      no_key: 'This deploy cannot store a Suno sign-in yet.',
      exchange_failed: 'Suno did not complete the sign-in. Please try again.'
    };

    function showSuno(message, buttons) {
      if (message) document.getElementById('sunoStatus').textContent = message;
      for (const id of ['sunoConnect', 'sunoCheck', 'sunoDisconnect']) {
        document.getElementById(id).style.display = buttons.includes(id) ? '' : 'none';
      }
    }

    async function sunoRequest(action) {
      const res = await fetch('/api/suno-connection', action && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      return data;
    }

    async function loadSuno() {
      const params = new URLSearchParams(location.search);
      const result = SUNO_RESULTS[params.get('suno')];
      if (params.has('suno')) history.replaceState(null, '', location.pathname);
      try {
        const status = await sunoRequest();
        if (status.connected) {
          await checkSuno(status.canRefresh ? '' : ' Suno gave no renewal token, so this will expire.');
        } else {
          showSuno((result ? result + ' ' : '') + status.message, status.code === 'no_key' ? [] : ['sunoConnect']);
        }
      } catch (err) {
        showSuno(err.message, ['sunoDisconnect']);
      }
    }

    async function connectSuno() {
      showSuno('Opening Suno sign-in...', []);
      try {
        location.assign((await sunoRequest('connect')).url);
      } catch (err) {
        showSuno(err.message, ['sunoConnect']);
      }
    }

    // Reads the account and tool list only. Never creates a song.
    // Returns the result, or null if Suno could not be checked.
    async function checkSuno(note) {
      const details = document.getElementById('sunoDetails');
      details.style.display = 'none';
      showSuno('Checking with Suno...', []);
      try {
        const result = await sunoRequest('check');
        showSuno('✓ Connected. Suno answered.' + (note || ''), ['sunoCheck', 'sunoDisconnect']);
        showAccount(result);
        details.style.display = '';
        return result;
      } catch (err) {
        showSuno(err.message, ['sunoConnect', 'sunoCheck', 'sunoDisconnect']);
        return null;
      }
    }

    const PERIODS = { year: 'annual', month: 'monthly' };
    const known = (value) => value === null || value === undefined ? 'Not reported by Suno' : value.toLocaleString();

    function showAccount(result) {
      const account = result.account;
      const facts = account ? {
        'Subscription': known(account.plan) + (account.period ? ' (' + (PERIODS[account.period] || account.period) + ')' : ''),
        'Song credits left': known(account.credits) + (account.monthlyLimit === null ? '' : ' of ' + known(account.monthlyLimit) + ' a month'),
        'Renews': account.renewsOn ? new Date(account.renewsOn).toLocaleDateString() : known(null),
        'Models allowed': account.models.join(', ') || known(null),
        'Model used here': result.songModel,
        'Download credits left': known(account.downloadCredits),
        'Artwork and video credits left': known(account.visualsCredits)
      } : { 'Account': known(null) };
      const list = document.getElementById('sunoAccount');
      list.replaceChildren();
      for (const [label, value] of Object.entries(facts)) {
        for (const [tag, text] of [['dt', label], ['dd', value]]) {
          const el = document.createElement(tag);
          el.textContent = text;
          list.append(el);
        }
      }
      document.getElementById('sunoReady').textContent = result.problem ? '⚠️ Songs cannot be created: ' + result.problem : '✓ Ready to create songs.';
      document.getElementById('sunoTools').textContent = result.tools.join(', ');
    }

    async function disconnectSuno() {
      if (!confirm('Disconnect Suno? You will need to sign in to Suno again to reconnect.')) return;
      document.getElementById('sunoDetails').style.display = 'none';
      try {
        const { revoked } = await sunoRequest('disconnect');
        showSuno(revoked ? 'Suno disconnected.' : 'Disconnected here, but Suno did not confirm. You can also remove access in your Suno account.', ['sunoConnect']);
      } catch (err) {
        showSuno(err.message, ['sunoDisconnect']);
      }
    }

    // The order whose lyrics are on screen
    let loadedOrder = null;
    let loadedText = '';
    let recovery = null;
    let pollTimer = null;
    let loadRequest = 0;
    let reference = null;
    const screenText = () => ['lyrics', 'prompt', 'title'].map((id) => document.getElementById(id).value).join('\\n');

    // Only shown for a failed order whose brief is stored
    function showRetry(visible) {
      document.getElementById('retry').style.display = visible ? '' : 'none';
    }

    async function loadOrder() {
      const orderNumber = document.getElementById('orderNumber').value.trim();

      if (!orderNumber) {
        showStatus('Please enter an order number', 'error');
        return;
      }

      const request = ++loadRequest;
      loadedOrder = null;
      reference = null;
      clearTimeout(pollTimer);
      document.getElementById('reviewHeading').textContent = 'Order Review';
      document.getElementById('reviewNote').textContent = '';
      clearTakes();
      clearCard();
      showPayment(null);
      document.getElementById('resend').style.display = 'none';
      // Never leave another order's lyrics next to this order number
      for (const id of ['recipient', 'occasion', 'lyrics', 'prompt', 'title']) {
        document.getElementById(id).value = '';
      }
      showRetry(false);
      showStatus('Loading order...', 'success');

      try {
        const res = await fetch('/api/get-order?orderNumber=' + encodeURIComponent(orderNumber));
        // Another order was opened meanwhile
        if (request !== loadRequest) return;

        if (!res.ok) {
          showStatus(res.status === 404 ? 'Order not found' : res.status === 401 ? 'You are signed out. Reload this page to sign in again.' : 'Could not load the order. Please try again.', 'error');
          return;
        }

        const order = await res.json();
        if (request !== loadRequest) return;
        loadedOrder = orderNumber;
        reference = order.reference || null;
        markCurrent();
        if (reference) document.getElementById('reviewHeading').textContent = 'Order ' + reference;
        document.getElementById('recipient').value = order.recipientName || '';
        document.getElementById('occasion').value = order.occasion || '';
        document.getElementById('lyrics').value = order.lyrics || '';
        document.getElementById('prompt').value = order.style || '';
        const hasSong = Boolean(order.lyrics && order.style);
        document.getElementById('title').value = order.title || (hasSong ? order.recipientName + ' Song' : '');

        loadedText = screenText();
        showPayment(order.payment);

        if (order.status === 'awaiting-payment') {
          showStatus('This order is saved but not paid. Nothing is written or sent to Suno until Stripe confirms the payment.', 'success');
        } else if (order.status === 'generation-failed') {
          showRetry(order.canRetry);
          showStatus('Not ready for approval. Generation failed: ' + order.generationError, 'error');
        } else if (order.status === 'generating') {
          showStatus('⏳ Lyrics are still being generated. Load this order again in a minute.', 'success');
        } else {
          showStatus('✓ Order loaded, awaiting your approval', 'success');
        }
        showSong(order);
        if (order.songStatus === 'generating') await checkStatus();
      } catch (err) {
        showStatus('Error: ' + err.message, 'error');
      }
    }

    // Rewrites the lyrics for this same order. Does not contact Suno.
    async function retryGeneration() {
      const orderNumber = loadedOrder;
      const button = document.getElementById('retry');
      button.disabled = true;
      showStatus('⏳ Generating lyrics again. This can take up to a minute...', 'success');

      try {
        const res = await fetch('/api/retry-generation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderNumber })
        });
        const data = await res.json();
        showOrders(orderPage, true);
        if (loadedOrder !== orderNumber) return;
        if (res.ok) {
          document.getElementById('orderNumber').value = orderNumber;
          await loadOrder();
        } else {
          showStatus('Retry failed: ' + data.error, 'error');
        }
      } catch (err) {
        if (loadedOrder === orderNumber) showStatus('The retry response was lost. Load the order again to see its status.', 'error');
      } finally {
        button.disabled = false;
      }
    }

    const TAKE_STATUS = {
      streaming: 'playable now, still finishing',
      complete: 'finished',
      error: 'failed at Suno'
    };

    let shownTakes = [];
    let savedTake = null;
    let takesKey = null;
    let savingTake = false;
    const takeName = (id) => 'Take ' + (shownTakes.findIndex((take) => take.id === id) + 1);
    const chosenTake = () => document.querySelector('#takeGrid input:checked')?.value || null;
    const takeUnsaved = () => Boolean(chosenTake()) && chosenTake() !== (savedTake && savedTake.id);

    // Also stops any player from the order shown before
    function clearTakes() {
      takesKey = null;
      shownTakes = [];
      savedTake = null;
      document.getElementById('takeGrid').replaceChildren();
      document.getElementById('takes').style.display = 'none';
    }

    function element(tag, className, text) {
      const el = document.createElement(tag);
      el.className = className;
      el.textContent = text;
      return el;
    }

    function showTakes(order) {
      // Orders not sent yet, and older ones, have no takes
      const takes = order.takes || [];
      if (!takes.length) return clearTakes();
      document.getElementById('takes').style.display = 'block';
      const before = savedTake && savedTake.id;
      savedTake = order.selectedTake || null;
      let keepChoice = before === (savedTake && savedTake.id);

      // Rebuilding would interrupt a song that is playing, so only do it for news
      const key = JSON.stringify([loadedOrder, order.songStatus, takes]);
      if (key !== takesKey) {
        takesKey = key;
        keepChoice = false;
        shownTakes = takes;
        const ready = order.songStatus === 'complete';
        document.getElementById('takeGrid').replaceChildren(...takes.map((take, i) => takeCard(take, i, ready)));
        if (takes.some((take) => take.status === 'complete')) loadPlayers();
      }
      const notes = document.getElementById('takeNotes');
      notes.replaceChildren();
      if (order.sunoTitle) notes.append(element('p', '', 'Title in Suno: ' + order.sunoTitle));
      if (Number.isFinite(order.creditsBefore)) notes.append(element('p', '', 'Account balance just before this request: ' + order.creditsBefore.toLocaleString() + ' credits. Anything else made on this Suno account also changes the balance, so the difference is not the price of this song.'));
      showSelection(keepChoice);
    }

    function takeCard(take, i, ready) {
      const card = element('div', 'take', '');
      card.dataset.take = take.id;
      const heading = element('h4', '', 'Take ' + (i + 1));
      const badge = element('span', 'state chosen', 'Selected');
      badge.hidden = true;
      heading.append(badge);
      card.append(heading, element('p', '', 'Status: ' + (take.status ? TAKE_STATUS[take.status] || take.status : 'accepted') + (take.model ? '. Model ' + take.model + '.' : '')));
      for (const note of [take.error, take.warning]) if (note) card.append(element('p', '', note));
      if (take.status === 'complete') card.append(element('div', 'player', 'Loading player...'));
      if (take.url) {
        const link = element('a', '', 'Open Take ' + (i + 1) + ' in Suno');
        link.href = take.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        card.append(link);
      } else {
        card.append(element('p', '', 'No link from Suno yet. ID ' + take.id));
      }
      const label = element('label', '', '');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'take';
      input.value = take.id;
      input.disabled = !ready || take.status !== 'complete' || !take.url;
      input.addEventListener('change', () => showSelection(true));
      label.append(input, input.disabled ? 'Not available to select' : 'Choose Take ' + (i + 1));
      card.append(label);
      return card;
    }

    // Suno's own player. It never starts by itself: the page doesn't allow autoplay.
    async function loadPlayers() {
      const key = takesKey;
      let players = [];
      try {
        const res = await fetch('/api/take-players?orderNumber=' + encodeURIComponent(loadedOrder));
        if (res.ok) players = (await res.json()).players;
      } catch (err) { /* the links still work */ }
      if (key !== takesKey) return;
      for (const card of document.getElementById('takeGrid').children) {
        const box = card.querySelector('.player');
        if (!box) continue;
        const found = players.find((item) => item.id === card.dataset.take);
        if (!found || !found.player) {
          box.textContent = 'The player is not available here. Listen in Suno with the link below.';
          continue;
        }
        const frame = document.createElement('iframe');
        frame.title = 'Suno player for ' + takeName(card.dataset.take);
        frame.allow = 'encrypted-media';
        frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
        frame.src = found.player;
        box.replaceChildren(frame, element('p', '', 'If this player does not work, listen in Suno with the link below.'));
      }
    }

    // Marks the saved version. An unsaved choice stays only when choosing is true.
    function showSelection(choosing) {
      const saved = savedTake && savedTake.id;
      for (const card of document.getElementById('takeGrid').children) {
        const isSaved = card.dataset.take === saved;
        card.classList.toggle('saved', isSaved);
        card.querySelector('h4 .state').hidden = !isSaved;
        const input = card.querySelector('input');
        if (!choosing) input.checked = isSaved;
      }
      const choices = [...document.querySelectorAll('#takeGrid input')].some((input) => !input.disabled);
      document.getElementById('saveTake').disabled = savingTake || !takeUnsaved();
      document.getElementById('saveTake').style.display = choices ? '' : 'none';
      const when = saved && new Date(savedTake.selectedAt).toLocaleString('en-US', { timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short' });
      takeMessage(!choices ? 'A version can be selected once Suno has finished the song.'
        : takeUnsaved() ? takeName(chosenTake()) + ' is chosen but not saved yet.' + (saved ? ' ' + takeName(saved) + ' is still the saved version.' : '')
        : saved ? '✓ ' + takeName(saved) + ' is saved as the preferred version (' + when + ' Central).'
        : 'No version selected yet.');
    }

    function takeMessage(text, bad) {
      const el = document.getElementById('takeMessage');
      el.textContent = text;
      el.className = bad ? 'bad' : '';
    }

    async function saveTake() {
      const takeId = chosenTake();
      if (savingTake || !takeUnsaved()) return;
      if (savedTake && !confirm('Change the preferred version from ' + takeName(savedTake.id) + ' to ' + takeName(takeId) + '? Both stay in Suno.')) return;

      const request = loadRequest;
      const inputs = [...document.querySelectorAll('#takeGrid input')].filter((input) => !input.disabled);
      savingTake = true;
      document.getElementById('saveTake').disabled = true;
      for (const input of inputs) input.disabled = true;
      takeMessage('Saving ' + takeName(takeId) + '...');
      let res, data;
      try {
        res = await fetch('/api/select-take', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderNumber: loadedOrder, takeId, current: savedTake && savedTake.id })
        });
        data = await res.json();
      } catch (err) {
        data = null;
      }
      savingTake = false;
      for (const input of inputs) input.disabled = false;
      showOrders(orderPage, true);
      // Another order was opened meanwhile. The list shows this one's result.
      if (request !== loadRequest) return showSelection(true);

      if (data && data.songStatus) showSong(data);
      else showSelection(true);
      if (!data) takeMessage('The answer was lost, so this may or may not be saved. Load the order again to see.', true);
      else if (!res.ok) takeMessage(data.error, true);
    }

    // CREATE is off whenever Suno has, or may have, a song for this order
    function showSong(order) {
      const status = order.songStatus;
      recovery = order.recovery || null;
      document.getElementById('create').disabled = (Boolean(status) && status !== 'failed') || Boolean(order.payment && order.payment.blocked);
      const settle = document.getElementById('resend');
      settle.style.display = recovery ? '' : 'none';
      settle.textContent = recovery === 'repeat' ? 'ASK SUNO AGAIN (SAME REQUEST)' : 'NOT IN SUNO, SEND AGAIN';
      showTakes(order);
      showCard(order);
      if (status === 'submitting') showStatus('⏳ This order is being sent to Suno.', 'success');
      if (status === 'generating') showStatus('⏳ Suno accepted this song and is making it.', 'success');
      if (status === 'complete') showStatus('✓ Song ready! ' + (savedTake ? takeName(savedTake.id) + ' is selected.' : 'Listen to the versions below and choose one.'), 'success');
      if (['failed', 'unknown', 'takes-failed'].includes(status)) showStatus(order.songError, 'error');
    }

    async function submitToSuno() {
      const orderNumber = document.getElementById('orderNumber').value.trim();
      const lyrics = document.getElementById('lyrics').value;
      const prompt = document.getElementById('prompt').value;
      const title = document.getElementById('title').value;

      if (!loadedOrder || orderNumber !== loadedOrder) {
        showStatus('Load this order before creating its song.', 'error');
        return;
      }
      if (!lyrics || !prompt || !title) {
        showStatus('Please fill in all required fields', 'error');
        return;
      }

      const button = document.getElementById('create');
      button.disabled = true;
      showStatus('Checking the Suno account...', 'success');
      const suno = await checkSuno();
      if (loadedOrder !== orderNumber) return;
      if (!suno || suno.problem) {
        button.disabled = false;
        showStatus((suno ? suno.problem : 'Suno could not be checked. See the Suno Account panel.') + ' Nothing was sent.', 'error');
        return;
      }
      const question = 'Create "' + title + '" in Suno?\\n\\n' +
        'Title in Suno: ' + title + ' [' + (reference || 'order reference') + ']\\n' +
        'Account: ' + known(suno.account.plan) + ', ' + known(suno.account.credits) + ' credits left\\n' +
        'Model: ' + suno.songModel + '\\n' +
        'Suno normally makes 2 takes and charges this account. It does not publish the price through this connection.\\n\\n' +
        (screenText() === loadedText ? 'The text is exactly as saved with the order.' : 'You have changed the text since loading this order. The changed text will be sent.');
      if (!confirm(question)) {
        button.disabled = false;
        showStatus('Not sent. No credits were used.', 'success');
        return;
      }
      await sendSong({ orderNumber, title, lyrics, sunoPrompt: prompt });
    }

    async function sendSong(body) {
      const button = document.getElementById('create');
      button.disabled = true;
      document.getElementById('resend').style.display = 'none';
      showStatus('Submitting to Suno...', 'success');

      let res, data;
      try {
        res = await fetch('/api/submit-to-suno', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        data = await res.json();
      } catch (err) {
        data = null;
      }
      showOrders(orderPage, true);
      // Another order is on screen now. The list shows this one's result.
      if (loadedOrder !== body.orderNumber) return;

      // CREATE stays off here until the order is loaded again
      if (!data || (!res.ok && !data.error)) {
        showStatus('No clear answer from the server' + (res ? ' (HTTP ' + res.status + ')' : '') +
          '. The song may have been sent. Load this order again to see its status.', 'error');
        return;
      }
      if (data.songStatus) {
        showSong(data);
      } else {
        // Nothing was sent, except when a job could not be recorded
        button.disabled = data.code === 'not_recorded' || data.code === 'in_progress';
      }
      if (!res.ok) showStatus('Error: ' + data.error, 'error');
      if (data.songStatus === 'generating') {
        checkSuno();
        pollLater(40);
      }
    }

    // Settle a request that may or may not have reached Suno
    function settleSong() {
      if (!loadedOrder || document.getElementById('orderNumber').value.trim() !== loadedOrder) {
        showStatus('Load this order first.', 'error');
        return;
      }
      if (recovery === 'repeat') {
        if (confirm('This repeats the identical request with its original key. If Suno already has it, Suno says it returns the same song without charging again. If it never arrived, Suno makes the song now and charges for it once.')) {
          sendSong({ orderNumber: loadedOrder, repeat: true });
        }
      } else if (confirm('Only continue if you checked your Suno library and this song is not there. Sending it again can use credits twice.')) {
        sendSong({
          orderNumber: loadedOrder,
          title: document.getElementById('title').value,
          lyrics: document.getElementById('lyrics').value,
          sunoPrompt: document.getElementById('prompt').value,
          checkedSuno: true
        });
      }
    }

    // Read-only checks every 15 seconds while Suno is working, for about 10 minutes
    function pollLater(left) {
      clearTimeout(pollTimer);
      const order = loadedOrder;
      if (left > 0) pollTimer = setTimeout(() => { if (order && order === loadedOrder) checkStatus(left - 1); }, 15000);
    }

    async function checkStatus(left) {
      const request = loadRequest;
      const typed = document.getElementById('orderNumber').value.trim();
      // Automatic checks follow the open order, whatever is typed meanwhile
      const orderNumber = left === undefined ? typed || loadedOrder : loadedOrder;
      if (!orderNumber) {
        showStatus('Please enter an order number', 'error');
        return;
      }

      try {
        const res = await fetch('/api/check-song-status?orderNumber=' + encodeURIComponent(orderNumber));
        const data = await res.json();
        if (request !== loadRequest) return;
        if (!res.ok) {
          showStatus('Error: ' + data.error, 'error');
        } else if (data.songStatus && orderNumber === loadedOrder) {
          if (data.songStatus !== 'generating') showOrders(orderPage, true);
          showSong(data);
          if (data.notice) showStatus(data.notice, 'error');
          if (data.songStatus === 'generating') pollLater(left === undefined ? 40 : left);
        } else {
          showStatus(data.message, 'success');
        }
      } catch (err) {
        showStatus('Could not check the status. Please try again.', 'error');
      }
    }

    function showStatus(msg, type) {
      const el = document.getElementById('status');
      el.textContent = msg;
      el.className = 'status ' + type;
    }
${CARD_JS}  </script>
</body>
</html>`

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
    },
  })
})

// Without the /admin paths, the catch-all redirect serves the customer app there,
// which has no such page and renders blank.
export const config = { path: ['/admin', '/admin/', '/api/admin'] }
