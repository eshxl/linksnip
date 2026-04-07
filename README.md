# LinkSnip ⚡
### A serverless URL shortener built on Cloudflare Workers

> Cloud Computing Assignment — Cloudflare Workers implementation demo

---

## What it does

Paste a long URL → get a short link → share it. When someone visits the short link, they're redirected to the original. Click counts are tracked automatically.

**Live features:**
- Shorten any URL to a 6-character code (e.g. `/dOI3YM`)
- Click-through redirect with automatic counter
- Stats endpoint showing clicks, timestamps, original URL
- Web UI served directly from the Worker (no separate hosting)
- REST API with JSON responses

---

## Tech stack

| Layer | Technology |
|---|---|
| Runtime | Cloudflare Workers (V8 isolates) |
| Storage | Cloudflare KV (key-value store) |
| Language | JavaScript (ES Modules) |
| Dev & Deploy | Wrangler CLI |
| Frontend | HTML/CSS/JS served from the Worker |

---

## API

| Method | Route | Description |
|---|---|---|
| `GET` | `/` | Web UI |
| `POST` | `/shorten` | Create a short link — body: `{"url": "https://..."}` |
| `GET` | `/:code` | Redirect to original URL |
| `GET` | `/stats/:code` | Get click stats for a short code |

---

## Setup & run locally

### Prerequisites
- Node.js 18+
- A free [Cloudflare account](https://dash.cloudflare.com)

### Steps

```bash
# 1. Clone the repo
git clone https://github.com/YOUR_USERNAME/linksnip.git
cd linksnip

# 2. Install dependencies
npm install

# 3. Login to Cloudflare
npx wrangler login

# 4. Create a KV namespace
npx wrangler kv namespace create LINKS_KV
# → Copy the printed id into wrangler.toml (replace REPLACE_WITH_YOUR_KV_ID)

# 5. Run locally
npx wrangler dev
# Open http://localhost:8787
```

### Deploy to Cloudflare (go live)

```bash
npx wrangler deploy
# → You'll get a live URL: https://linksnip.YOUR-NAME.workers.dev
```

---

## Project structure

```
linksnip/
├── src/
│   └── index.js        # Worker code — routing, KV storage, HTML frontend
├── wrangler.toml       # Cloudflare config (name, KV binding)
└── package.json
```

---

## Cloud computing concepts demonstrated

- **Serverless** — no servers to provision or manage
- **Edge computing** — runs at 300+ global locations near the user
- **Managed storage** — Cloudflare KV handles persistence
- **Auto-scaling** — handles any traffic level automatically
- **REST API** — standard HTTP methods, JSON responses, status codes