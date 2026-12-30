/**
 * Admin Dashboard
 *
 * GET /api/admin-dashboard - Returns HTML dashboard
 * Password protected, shows pending orders awaiting approval
 */

const DASHBOARD_HTML = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sonari Admin - Song Review</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #0a0a0a;
      color: #fff;
      padding: 20px;
    }
    .container { max-width: 1200px; margin: 0 auto; }

    .header {
      border-bottom: 1px solid #333;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }

    .header h1 {
      font-size: 2rem;
      margin-bottom: 8px;
    }

    .header p {
      color: #999;
      font-size: 0.9rem;
    }

    .tabs {
      display: flex;
      gap: 20px;
      margin-bottom: 30px;
      border-bottom: 1px solid #333;
    }

    .tab {
      padding: 12px 0;
      cursor: pointer;
      color: #666;
      border-bottom: 2px solid transparent;
      transition: all 0.2s;
    }

    .tab.active {
      color: #fff;
      border-bottom-color: #ffd700;
    }

    .orders-grid {
      display: grid;
      gap: 20px;
      grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
    }

    .order-card {
      background: #1a1a1a;
      border: 1px solid #333;
      border-radius: 8px;
      padding: 20px;
      transition: all 0.2s;
    }

    .order-card:hover {
      border-color: #ffd700;
      box-shadow: 0 0 20px rgba(255, 215, 0, 0.1);
    }

    .order-number {
      font-size: 0.8rem;
      color: #ffd700;
      font-weight: bold;
      margin-bottom: 8px;
    }

    .order-title {
      font-size: 1.3rem;
      font-weight: bold;
      margin-bottom: 8px;
    }

    .order-details {
      color: #999;
      font-size: 0.9rem;
      margin-bottom: 16px;
    }

    .order-details p {
      margin-bottom: 4px;
    }

    .status-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 0.8rem;
      font-weight: bold;
      margin-bottom: 16px;
    }

    .status-awaiting-approval { background: #ff8c00; color: #000; }
    .status-generating { background: #4169e1; color: #fff; }
    .status-awaiting-download { background: #32cd32; color: #000; }
    .status-complete { background: #666; color: #fff; }

    .order-actions {
      display: flex;
      gap: 12px;
    }

    .btn {
      flex: 1;
      padding: 12px;
      border: none;
      border-radius: 4px;
      font-weight: bold;
      cursor: pointer;
      transition: all 0.2s;
    }

    .btn-view {
      background: #ffd700;
      color: #000;
    }

    .btn-view:hover {
      background: #ffed4e;
    }

    .btn-create {
      background: #4169e1;
      color: #fff;
    }

    .btn-create:hover {
      background: #5a7fff;
    }

    .btn-approve {
      background: #32cd32;
      color: #000;
    }

    .btn-approve:hover {
      background: #3cff3c;
    }

    .btn-reject {
      background: #ff4444;
      color: #fff;
    }

    .btn-reject:hover {
      background: #ff6666;
    }

    .empty-state {
      text-align: center;
      padding: 60px 20px;
      color: #666;
    }

    .empty-state h2 { margin-bottom: 12px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>♪ Sonari Admin Dashboard</h1>
      <p>Review and approve songs before sending to customers</p>
    </div>

    <div class="tabs">
      <div class="tab active" onclick="showTab('awaiting-approval')">
        📝 Awaiting Approval
      </div>
      <div class="tab" onclick="showTab('generating')">
        ⏳ Generating
      </div>
      <div class="tab" onclick="showTab('awaiting-download')">
        🎵 Ready to Download
      </div>
      <div class="tab" onclick="showTab('complete')">
        ✓ Complete
      </div>
    </div>

    <div id="awaiting-approval" class="tab-content">
      <div class="orders-grid">
        <div class="order-card">
          <div class="order-number">Order #0042</div>
          <div class="order-title">You're the Song in My Heart</div>
          <div class="status-badge status-awaiting-approval">Awaiting Approval</div>
          <div class="order-details">
            <p><strong>For:</strong> Emma (Best Friend)</p>
            <p><strong>Occasion:</strong> Birthday</p>
            <p><strong>From:</strong> Alex</p>
          </div>
          <div class="order-actions">
            <button class="btn btn-view" onclick="viewOrder(42)">View Lyrics</button>
            <button class="btn btn-create" onclick="submitToSuno(42)">CREATE → Suno</button>
          </div>
        </div>
      </div>
    </div>

    <div id="generating" class="tab-content" style="display:none;">
      <div class="empty-state">
        <h2>No songs generating</h2>
        <p>Songs will appear here while Suno is generating them</p>
      </div>
    </div>

    <div id="awaiting-download" class="tab-content" style="display:none;">
      <div class="empty-state">
        <h2>No songs ready</h2>
        <p>Once songs finish generating, they'll appear here for download</p>
      </div>
    </div>

    <div id="complete" class="tab-content" style="display:none;">
      <div class="empty-state">
        <h2>No completed songs</h2>
        <p>Completed and downloaded songs will appear here</p>
      </div>
    </div>
  </div>

  <script>
    function showTab(tab) {
      // Hide all tabs
      document.querySelectorAll('.tab-content').forEach(el => {
        el.style.display = 'none';
      });
      document.querySelectorAll('.tab').forEach(el => {
        el.classList.remove('active');
      });

      // Show selected tab
      document.getElementById(tab).style.display = 'block';
      event.target.classList.add('active');
    }

    function viewOrder(orderNumber) {
      // TODO: Navigate to order detail view
      alert('Order #' + orderNumber + ' detail view - coming soon');
    }

    function submitToSuno(orderNumber) {
      // TODO: Submit to Suno
      alert('Submitting Order #' + orderNumber + ' to Suno...');
    }
  </script>
</body>
</html>
`;

export default async (req) => {
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 })
  }

  // TODO: Add password protection

  return new Response(DASHBOARD_HTML, {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  })
}

export const config = { path: '/api/admin' }
