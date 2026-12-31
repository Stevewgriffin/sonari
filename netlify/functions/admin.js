export default async (req) => {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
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
    .container { max-width: 900px; margin: 0 auto; }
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
    .btn-primary {
      background: #d4af37;
      color: #000;
    }
    .btn-primary:hover {
      background: #e5c158;
    }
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
  </style>
</head>
<body>
  <div class="container">
    <h1>🎵 Sonari Admin [2026-12-30 21:45]</h1>

    <div class="info-box">
      <strong>Order Review & Suno Submission</strong><br>
      Review the generated lyrics and prompt, then click CREATE to submit to Suno.
    </div>

    <div class="order-form">
      <div class="form-group">
        <label>Order Number</label>
        <div style="display: flex; gap: 12px;">
          <input type="text" id="orderNumber" placeholder="Paste order number from email" autocomplete="off" onfocus="this.value=''" style="flex: 1;">
          <button class="btn" onclick="document.getElementById('orderNumber').value=''; document.getElementById('orderNumber').focus();" style="flex: 0;">Clear</button>
          <button class="btn" onclick="loadOrder()" style="flex: 0;">LOAD</button>
        </div>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>Recipient Name</label>
          <input type="text" id="recipient" placeholder="Name" value="">
        </div>
        <div class="form-group">
          <label>Occasion</label>
          <input type="text" id="occasion" placeholder="e.g., Birthday" value="">
        </div>
      </div>

      <div class="form-group">
        <label>Generated Lyrics</label>
        <textarea id="lyrics" placeholder="Lyrics will appear here..."></textarea>
      </div>

      <div class="form-group">
        <label>Suno Style Prompt</label>
        <textarea id="prompt" placeholder="Suno production prompt..."></textarea>
      </div>

      <div class="form-group">
        <label>Song Title</label>
        <input type="text" id="title" placeholder="Song title">
      </div>

      <div style="display: flex; gap: 12px;">
        <button class="btn btn-primary" onclick="submitToSuno()">CREATE → Suno</button>
        <button class="btn" onclick="checkStatus()">Check Status</button>
      </div>

      <div id="status" class="status"></div>
    </div>
  </div>

  <script>
    // Force input to be text type to override browser caching
    document.addEventListener('DOMContentLoaded', () => {
      const field = document.getElementById('orderNumber');
      field.type = 'text';
      field.value = '';
    });

    async function loadOrder() {
      const orderNumber = document.getElementById('orderNumber').value;

      if (!orderNumber) {
        showStatus('Please enter an order number', 'error');
        return;
      }

      showStatus('Loading order...', 'success');

      try {
        const res = await fetch('/api/get-order?orderNumber=' + encodeURIComponent(orderNumber));

        if (!res.ok) {
          showStatus('Order not found', 'error');
          return;
        }

        const order = await res.json();
        document.getElementById('recipient').value = order.recipientName || '';
        document.getElementById('occasion').value = order.occasion || '';
        document.getElementById('lyrics').value = order.lyrics || '';
        document.getElementById('prompt').value = order.style || '';
        document.getElementById('title').value = order.title || order.recipientName + ' Song';

        showStatus('✓ Order loaded', 'success');
      } catch (err) {
        showStatus('Error: ' + err.message, 'error');
      }
    }

    async function submitToSuno() {
      const orderNumber = document.getElementById('orderNumber').value;
      const lyrics = document.getElementById('lyrics').value;
      const prompt = document.getElementById('prompt').value;
      const title = document.getElementById('title').value;

      if (!lyrics || !prompt || !title) {
        showStatus('Please fill in all required fields', 'error');
        return;
      }

      showStatus('Submitting to Suno...', 'success');

      try {
        const res = await fetch('/api/submit-to-suno', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderNumber,
            title,
            lyrics,
            sunoPrompt: prompt
          })
        });

        const data = await res.json();
        if (res.ok) {
          showStatus('✓ Submitted to Suno! Song ID: ' + data.songId, 'success');
        } else {
          showStatus('Error: ' + (data.error || 'Unknown error'), 'error');
        }
      } catch (err) {
        showStatus('Error: ' + err.message, 'error');
      }
    }

    async function checkStatus() {
      const orderNumber = document.getElementById('orderNumber').value;

      try {
        const res = await fetch('/api/check-song-status?orderNumber=' + encodeURIComponent(orderNumber));
        const data = await res.json();

        if (data.status === 'complete') {
          showStatus('✓ Song ready! Download: ' + (data.audioUrl || 'Check Suno'), 'success');
        } else if (data.status === 'generating') {
          showStatus('⏳ Still generating...', 'success');
        } else {
          showStatus('Status: ' + data.status, 'success');
        }
      } catch (err) {
        showStatus('Error: ' + err.message, 'error');
      }
    }

    function showStatus(msg, type) {
      const el = document.getElementById('status');
      el.textContent = msg;
      el.className = 'status ' + type;
    }
  </script>
</body>
</html>`

  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  })
}

export const config = { path: '/api/admin' }
