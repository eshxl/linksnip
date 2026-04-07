/**
 * ============================================================
 *  SMART LINK SHORTENER — Cloudflare Workers
 *  Cloud Computing Assignment Project
 * ============================================================
 *
 *  What this Worker does:
 *  - POST /shorten  → creates a short link, stores it in KV
 *  - GET  /:code    → redirects the user to the original URL
 *  - GET  /stats/:code → shows click stats for a short link
 *  - GET  /         → serves the HTML frontend
 * ============================================================
 */

// ── Helpers ──────────────────────────────────────────────────

/**
 * Generate a random short code like "aB3xQ"
 * This becomes the short URL path, e.g. /aB3xQ
 */
function generateCode(length = 6) {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < length; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * Add CORS headers so a browser frontend can call this API
 */
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

/**
 * Return a JSON response with the right headers
 */
function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(),
    },
  });
}

// ── Route handlers ────────────────────────────────────────────

/**
 * POST /shorten
 * Body: { "url": "https://example.com/very/long/link" }
 * Returns: { "short_code": "aB3xQ", "short_url": "https://...", "original_url": "..." }
 */
async function handleShorten(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON in request body" }, 400);
  }

  const originalUrl = body.url;

  // Validate URL
  if (!originalUrl) {
    return jsonResponse({ error: "Missing 'url' field in request body" }, 400);
  }

  try {
    new URL(originalUrl); // throws if invalid
  } catch {
    return jsonResponse({ error: "Invalid URL — must include https://" }, 400);
  }

  // Generate a unique short code
  let code = generateCode();

  // Make sure it's not already taken (collision check)
  let existing = await env.LINKS_KV.get(code);
  let attempts = 0;
  while (existing && attempts < 5) {
    code = generateCode();
    existing = await env.LINKS_KV.get(code);
    attempts++;
  }

  // Build the data object we'll store
  const linkData = {
    original_url: originalUrl,
    created_at: new Date().toISOString(),
    clicks: 0,
  };

  // Save to Cloudflare KV (key = short code, value = JSON string)
  await env.LINKS_KV.put(code, JSON.stringify(linkData));

  // Build the short URL using the Worker's own domain
  const workerHost = new URL(request.url).host;
  const shortUrl = `https://${workerHost}/${code}`;

  return jsonResponse({
    success: true,
    short_code: code,
    short_url: shortUrl,
    original_url: originalUrl,
    created_at: linkData.created_at,
  });
}

/**
 * GET /:code
 * Looks up the code in KV, increments click counter, redirects user
 */
async function handleRedirect(code, env) {
  const raw = await env.LINKS_KV.get(code);

  if (!raw) {
    return new Response(
      `<h1>404 — Link not found</h1><p>The short code "${code}" does not exist.</p>`,
      { status: 404, headers: { "Content-Type": "text/html" } }
    );
  }

  const linkData = JSON.parse(raw);

  // Increment click counter and save back to KV
  linkData.clicks += 1;
  linkData.last_clicked = new Date().toISOString();
  await env.LINKS_KV.put(code, JSON.stringify(linkData));

  // 302 redirect to the original URL
  return Response.redirect(linkData.original_url, 302);
}

/**
 * GET /stats/:code
 * Returns statistics for a short link
 */
async function handleStats(code, env) {
  const raw = await env.LINKS_KV.get(code);

  if (!raw) {
    return jsonResponse({ error: `Short code "${code}" not found` }, 404);
  }

  const linkData = JSON.parse(raw);

  return jsonResponse({
    short_code: code,
    original_url: linkData.original_url,
    clicks: linkData.clicks,
    created_at: linkData.created_at,
    last_clicked: linkData.last_clicked || "Never clicked yet",
  });
}

/**
 * GET /
 * Serves the HTML frontend so users can use the shortener in a browser
 */
function handleFrontend(workerHost) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>LinkSnip — Cloudflare Workers Demo</title>
  <link href="https://fonts.googleapis.com/css2?family=Syne:wght@400;700;800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet"/>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --bg: #0a0a0f;
      --surface: #12121a;
      --border: rgba(255,255,255,0.08);
      --accent: #f0f;
      --accent2: #0ff;
      --text: #f0eee8;
      --muted: #7a7880;
      --success: #39ff90;
      --error: #ff4545;
    }

    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Syne', sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 3rem 1rem;
    }

    /* animated grid background */
    body::before {
      content: '';
      position: fixed; inset: 0;
      background-image:
        linear-gradient(rgba(255,0,255,0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,0,255,0.03) 1px, transparent 1px);
      background-size: 40px 40px;
      pointer-events: none;
    }

    header { text-align: center; margin-bottom: 3rem; }

    .logo {
      font-size: clamp(2.5rem, 8vw, 4.5rem);
      font-weight: 800;
      letter-spacing: -0.03em;
      background: linear-gradient(135deg, #fff 30%, #f0f 70%, #0ff 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }

    .tagline {
      color: var(--muted);
      font-size: 0.95rem;
      margin-top: 0.5rem;
      font-family: 'DM Mono', monospace;
    }

    .badge {
      display: inline-block;
      margin-top: 1rem;
      padding: 4px 12px;
      border-radius: 20px;
      border: 1px solid rgba(255,0,255,0.3);
      font-size: 11px;
      font-family: 'DM Mono', monospace;
      color: #f0f;
      background: rgba(255,0,255,0.05);
    }

    .card {
      width: 100%;
      max-width: 540px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 1.75rem;
      margin-bottom: 1.25rem;
    }

    .card-title {
      font-size: 0.75rem;
      font-family: 'DM Mono', monospace;
      color: var(--muted);
      letter-spacing: 0.1em;
      text-transform: uppercase;
      margin-bottom: 1rem;
    }

    .input-row {
      display: flex;
      gap: 8px;
    }

    input[type="text"] {
      flex: 1;
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 14px;
      color: var(--text);
      font-family: 'DM Mono', monospace;
      font-size: 13px;
      outline: none;
      transition: border-color 0.2s;
    }
    input[type="text"]:focus { border-color: rgba(255,0,255,0.4); }
    input[type="text"]::placeholder { color: var(--muted); }

    button {
      background: linear-gradient(135deg, #f0f, #a0f);
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      font-family: 'Syne', sans-serif;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      transition: opacity 0.2s, transform 0.1s;
      white-space: nowrap;
    }
    button:hover { opacity: 0.85; }
    button:active { transform: scale(0.97); }
    button.secondary {
      background: rgba(255,255,255,0.06);
      border: 1px solid var(--border);
    }

    .result {
      margin-top: 1rem;
      padding: 12px 14px;
      border-radius: 8px;
      font-family: 'DM Mono', monospace;
      font-size: 13px;
      display: none;
    }
    .result.success {
      background: rgba(57,255,144,0.08);
      border: 1px solid rgba(57,255,144,0.25);
      color: var(--success);
      display: block;
    }
    .result.error {
      background: rgba(255,69,69,0.08);
      border: 1px solid rgba(255,69,69,0.25);
      color: var(--error);
      display: block;
    }

    .short-url {
      font-size: 1.1rem;
      font-weight: 700;
      word-break: break-all;
    }
    .short-url a { color: var(--success); text-decoration: none; }
    .short-url a:hover { text-decoration: underline; }

    .stat-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-top: 0.75rem;
    }
    .stat-box {
      background: rgba(255,255,255,0.03);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 12px;
    }
    .stat-label { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; }
    .stat-val { font-size: 1.1rem; font-weight: 700; margin-top: 2px; font-family: 'DM Mono', monospace; }

    .footer {
      margin-top: 2rem;
      font-size: 11px;
      font-family: 'DM Mono', monospace;
      color: var(--muted);
      text-align: center;
    }
    .footer span { color: #f0f; }
  </style>
</head>
<body>
  <header>
    <div class="logo">LinkSnip</div>
    <p class="tagline">// serverless link shortener</p>
    <span class="badge">⚡ powered by Cloudflare Workers</span>
  </header>

  <!-- Shorten card -->
  <div class="card">
    <div class="card-title">01 — Shorten a URL</div>
    <div class="input-row">
      <input type="text" id="url-input" placeholder="https://example.com/very/long/url" />
      <button onclick="shortenUrl()">Snip →</button>
    </div>
    <div id="shorten-result" class="result"></div>
  </div>

  <!-- Stats card -->
  <div class="card">
    <div class="card-title">02 — Check click stats</div>
    <div class="input-row">
      <input type="text" id="code-input" placeholder="Enter short code (e.g. aB3xQ)" />
      <button class="secondary" onclick="getStats()">Stats</button>
    </div>
    <div id="stats-result" class="result"></div>
  </div>

  <div class="footer">
    Cloud Computing Assignment &nbsp;|&nbsp; Built on <span>Cloudflare Workers</span>
  </div>

  <script>
    const BASE = window.location.origin;

    async function shortenUrl() {
      const urlInput = document.getElementById('url-input');
      const result = document.getElementById('shorten-result');
      const url = urlInput.value.trim();
      if (!url) return;

      result.className = 'result';
      result.textContent = 'Shortening...';
      result.style.display = 'block';

      try {
        const res = await fetch(BASE + '/shorten', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url })
        });
        const data = await res.json();

        if (data.error) {
          result.className = 'result error';
          result.textContent = '✗ ' + data.error;
        } else {
          result.className = 'result success';
          result.innerHTML =
            '<div class="short-url">→ <a href="' + data.short_url + '" target="_blank">' + data.short_url + '</a></div>' +
            '<div style="margin-top:6px; color: #999; font-size:11px">Code: ' + data.short_code + ' &nbsp;|&nbsp; Created: ' + new Date(data.created_at).toLocaleString() + '</div>';
          document.getElementById('code-input').value = data.short_code;
        }
      } catch (e) {
        result.className = 'result error';
        result.textContent = '✗ Network error: ' + e.message;
      }
    }

    async function getStats() {
      const codeInput = document.getElementById('code-input');
      const result = document.getElementById('stats-result');
      const code = codeInput.value.trim();
      if (!code) return;

      result.className = 'result';
      result.textContent = 'Fetching...';
      result.style.display = 'block';

      try {
        const res = await fetch(BASE + '/stats/' + code);
        const data = await res.json();

        if (data.error) {
          result.className = 'result error';
          result.textContent = '✗ ' + data.error;
        } else {
          result.className = 'result success';
          result.innerHTML =
            '<div class="stat-grid">' +
            '<div class="stat-box"><div class="stat-label">Clicks</div><div class="stat-val">' + data.clicks + '</div></div>' +
            '<div class="stat-box"><div class="stat-label">Short code</div><div class="stat-val">' + data.short_code + '</div></div>' +
            '<div class="stat-box" style="grid-column: span 2"><div class="stat-label">Original URL</div><div class="stat-val" style="font-size:.75rem; word-break:break-all">' + data.original_url + '</div></div>' +
            '</div>';
        }
      } catch (e) {
        result.className = 'result error';
        result.textContent = '✗ ' + e.message;
      }
    }

    // Allow Enter key on inputs
    document.getElementById('url-input').addEventListener('keydown', e => { if (e.key === 'Enter') shortenUrl(); });
    document.getElementById('code-input').addEventListener('keydown', e => { if (e.key === 'Enter') getStats(); });
  </script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html;charset=UTF-8" },
  });
}

// ── Main router ───────────────────────────────────────────────

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // Handle CORS preflight
    if (method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders() });
    }

    // Route: POST /shorten
    if (method === "POST" && path === "/shorten") {
      return handleShorten(request, env);
    }

    // Route: GET /stats/:code
    if (method === "GET" && path.startsWith("/stats/")) {
      const code = path.replace("/stats/", "");
      return handleStats(code, env);
    }

    // Route: GET / (serve HTML frontend)
    if (method === "GET" && path === "/") {
      return handleFrontend(url.host);
    }

    // Route: GET /:code (redirect)
    if (method === "GET" && path.length > 1) {
      const code = path.slice(1); // remove leading /
      return handleRedirect(code, env);
    }

    // Fallback 404
    return jsonResponse({ error: "Route not found", path }, 404);
  },
};