import { serve } from "https://deno.land/std@0.220.0/http/server.ts";

// ===== Environment Variable =====
const JSON_URL = Deno.env.get("JSON_URL") || "";

// ===== Caching System =====
let cachedData: unknown = null;
let cacheTime = 0;
const CACHE_TTL = 60_000; // 1 minute

async function fetchKeys(): Promise<unknown> {
  const now = Date.now();
  if (cachedData && (now - cacheTime) < CACHE_TTL) {
    return cachedData;
  }
  const res = await fetch(JSON_URL);
  cachedData = await res.json();
  cacheTime = now;
  return cachedData;
}

// ===== Rate Limiting =====
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT = 60; // requests per minute
const RATE_WINDOW = 60_000;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_WINDOW });
    return false;
  }
  entry.count++;
  return entry.count > RATE_LIMIT;
}

// ===== CORS Headers =====
const corsHeaders: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "Content-Type",
};

serve(async (req: Request) => {
  const url = new URL(req.url);
  const ip = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "unknown";

  // ✅ CORS Preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // ✅ Rate Limiting
  if (isRateLimited(ip)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again later." }), {
      status: 429,
      headers: { "content-type": "application/json", ...corsHeaders },
    });
  }

  // ✅ Health Check
  if (url.pathname === "/health") {
    return new Response(JSON.stringify({ status: "ok", timestamp: new Date().toISOString() }), {
      headers: { "content-type": "application/json", ...corsHeaders },
    });
  }

  // ✅ API Endpoint with Caching
  if (url.pathname === "/api/keys") {
    if (!JSON_URL) {
      return new Response(JSON.stringify({ error: "JSON_URL environment variable not set" }), {
        status: 500,
        headers: { "content-type": "application/json", ...corsHeaders },
      });
    }
    try {
      const data = await fetchKeys();
      return new Response(JSON.stringify(data), {
        headers: {
          "content-type": "application/json",
          "cache-control": "public, max-age=60",
          ...corsHeaders,
        },
      });
    } catch {
      return new Response(JSON.stringify({ error: "Failed to fetch data" }), {
        status: 500,
        headers: { "content-type": "application/json", ...corsHeaders },
      });
    }
  }

  // ✅ Main Page
  if (url.pathname === "/" || url.pathname === "/index.html") {
    const html = generateHTML();
    return new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=300",
      },
    });
  }

  // ✅ Favicon
  if (url.pathname === "/favicon.ico") {
    return new Response(null, { status: 204 });
  }

  return new Response("Not Found", { status: 404 });
}, { port: 8000 });

function generateHTML(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>Key Manager</title>
<meta name="description" content="Key Manager - View and manage available keys"/>
<meta name="theme-color" content="#0f0f1a"/>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🔑</text></svg>"/>
<style>
*{margin:0;padding:0;box-sizing:border-box}
:root{
  --bg-primary:#0f0f1a;
  --bg-card:#1a1a2e;
  --bg-card-hover:#22223a;
  --border-card:#2a2a4a;
  --text-primary:#e0e0e0;
  --text-secondary:#aaa;
  --text-muted:#888;
  --accent-blue:#00d2ff;
  --accent-purple:#7b2ff7;
  --accent-green:#00ff88;
  --accent-red:#ff6b6b;
  --accent-orange:#ee5a24;
  --gradient-main:linear-gradient(135deg,var(--accent-blue),var(--accent-purple));
  --gradient-box:linear-gradient(135deg,#1a1a3e,#2d1b69);
  --radius:14px;
  --radius-sm:10px;
  --shadow-card:0 4px 15px rgba(0,0,0,0.3);
  --shadow-hover:0 8px 30px rgba(0,0,0,0.5);
  --transition:all .25s ease;
}
[data-theme="light"]{
  --bg-primary:#f0f2f5;
  --bg-card:#ffffff;
  --bg-card-hover:#f8f8fc;
  --border-card:#e0e0e8;
  --text-primary:#1a1a2e;
  --text-secondary:#555;
  --text-muted:#777;
  --gradient-box:linear-gradient(135deg,#e8e0ff,#f0e8ff);
  --shadow-card:0 4px 15px rgba(0,0,0,0.08);
  --shadow-hover:0 8px 30px rgba(0,0,0,0.12);
}
body{font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background:var(--bg-primary);color:var(--text-primary);min-height:100vh;padding:16px;transition:background .3s,color .3s}

/* ===== Header ===== */
.header{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:12px}
.header h1{font-size:1.5rem;background:var(--gradient-main);-webkit-background-clip:text;-webkit-text-fill-color:transparent;white-space:nowrap}
.header-controls{display:flex;gap:8px;align-items:center;flex-wrap:wrap}

/* ===== Theme Toggle ===== */
.theme-toggle{background:var(--bg-card);border:1px solid var(--border-card);color:var(--text-primary);padding:8px 14px;border-radius:var(--radius-sm);cursor:pointer;font-size:1rem;transition:var(--transition)}
.theme-toggle:hover{border-color:var(--accent-purple)}

/* ===== Search Bar ===== */
.search-bar{width:100%;max-width:500px;padding:12px 18px 12px 42px;border-radius:var(--radius);border:1px solid var(--border-card);background:var(--bg-card);color:var(--text-primary);font-size:.95rem;outline:none;transition:var(--transition)}
.search-bar:focus{border-color:var(--accent-purple);box-shadow:0 0 0 3px rgba(123,47,247,0.15)}
.search-wrap{position:relative;width:100%;max-width:500px}
.search-icon{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--text-muted);font-size:1rem;pointer-events:none}

/* ===== Sort & Filter Bar ===== */
.toolbar{display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap;align-items:center}
.toolbar select,.toolbar button{padding:8px 14px;border-radius:var(--radius-sm);border:1px solid var(--border-card);background:var(--bg-card);color:var(--text-primary);font-size:.85rem;cursor:pointer;transition:var(--transition)}
.toolbar select:hover,.toolbar button:hover{border-color:var(--accent-purple)}
.toolbar .active-filter{border-color:var(--accent-purple);background:rgba(123,47,247,0.1)}
.export-btn{background:linear-gradient(135deg,var(--accent-green),#00b368)!important;color:#000!important;border:none!important;font-weight:700}
.export-btn:hover{opacity:.85}
.refresh-btn{background:linear-gradient(135deg,var(--accent-blue),var(--accent-purple))!important;color:#fff!important;border:none!important;font-weight:700}

/* ===== Stats Bar ===== */
.stats-bar{display:flex;gap:12px;margin-bottom:20px;flex-wrap:wrap}
.stat-item{background:var(--bg-card);border:1px solid var(--border-card);border-radius:var(--radius-sm);padding:12px 18px;flex:1;min-width:120px;text-align:center;transition:var(--transition)}
.stat-item .stat-value{font-size:1.4rem;font-weight:800;background:var(--gradient-main);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.stat-item .stat-label{font-size:.75rem;color:var(--text-muted);margin-top:2px;text-transform:uppercase;letter-spacing:.5px}

/* ===== Best Box ===== */
.best-box{background:var(--gradient-box);border:2px solid var(--accent-purple);border-radius:var(--radius);padding:24px;margin-bottom:24px;text-align:center;box-shadow:0 0 30px rgba(123,47,247,0.2);position:relative;overflow:hidden}
.best-box::before{content:'';position:absolute;top:-50%;left:-50%;width:200%;height:200%;background:conic-gradient(from 0deg,transparent,rgba(123,47,247,0.08),transparent);animation:rotateBg 8s linear infinite}
@keyframes rotateBg{to{transform:rotate(360deg)}}
.best-box>*{position:relative;z-index:1}
.badge{display:inline-block;background:linear-gradient(135deg,var(--accent-red),var(--accent-orange));color:#fff;padding:5px 18px;border-radius:20px;font-size:.72rem;font-weight:700;margin-bottom:12px;letter-spacing:1.5px;text-transform:uppercase}
.best-box .name{font-size:1.3rem;font-weight:700;color:var(--text-primary);margin-bottom:6px}
.best-box .exp{font-size:.9rem;color:var(--text-secondary);margin-bottom:4px}
.days-left{font-size:2rem;font-weight:800;background:var(--gradient-main);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin:8px 0}
.slot-info{font-size:.82rem;color:var(--text-muted);margin-bottom:14px}
.key-hidden{font-size:.95rem;color:var(--text-muted);margin-bottom:10px;font-style:italic}
.key-revealed{font-size:1rem;color:var(--accent-green);font-weight:700;word-break:break-all;margin-bottom:10px;padding:12px;background:rgba(0,255,136,0.06);border-radius:var(--radius-sm);border:1px solid rgba(0,255,136,0.15)}

/* ===== Cards Grid ===== */
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}
.card{background:var(--bg-card);border:1px solid var(--border-card);border-radius:var(--radius);padding:18px;transition:var(--transition);box-shadow:var(--shadow-card);position:relative;overflow:hidden}
.card:hover{transform:translateY(-3px);box-shadow:var(--shadow-hover);background:var(--bg-card-hover)}
.card .card-name{font-size:1.05rem;font-weight:700;color:var(--text-primary);margin-bottom:6px}
.card .card-exp{font-size:.82rem;color:var(--text-secondary);margin-bottom:4px}
.card .card-days{font-size:1.2rem;font-weight:700;margin:6px 0}
.card .card-slot{font-size:.78rem;color:var(--text-muted);margin-bottom:12px}
.key-text{color:var(--accent-green);font-weight:700;word-break:break-all;padding:10px;background:rgba(0,255,136,0.05);border-radius:8px;font-size:.85rem;border:1px solid rgba(0,255,136,0.1)}

/* ===== Expiry Color Coding ===== */
.days-critical{color:var(--accent-red)!important;-webkit-text-fill-color:var(--accent-red)!important;background:none!important}
.days-warning{color:#ffa500!important;-webkit-text-fill-color:#ffa500!important;background:none!important}
.days-good{color:var(--accent-blue)!important;-webkit-text-fill-color:var(--accent-blue)!important;background:none!important}
.days-great{color:var(--accent-green)!important;-webkit-text-fill-color:var(--accent-green)!important;background:none!important}
.expiry-tag{display:inline-block;padding:2px 8px;border-radius:6px;font-size:.7rem;font-weight:700;margin-left:6px;vertical-align:middle}
.tag-critical{background:rgba(255,107,107,0.15);color:var(--accent-red)}
.tag-warning{background:rgba(255,165,0,0.15);color:#ffa500}
.tag-good{background:rgba(0,210,255,0.15);color:var(--accent-blue)}

/* ===== Buttons ===== */
.btn{padding:10px 22px;border:none;border-radius:var(--radius-sm);font-size:.88rem;font-weight:700;cursor:pointer;transition:var(--transition);outline:none}
.btn:focus-visible{box-shadow:0 0 0 3px rgba(123,47,247,0.4)}
.btn-generate{background:var(--gradient-main);color:#fff}
.btn-generate:hover{opacity:.85;transform:scale(1.03)}
.btn-copy{background:var(--bg-card);border:1px solid var(--border-card);color:var(--accent-green);padding:10px 16px}
.btn-copy:hover{background:var(--bg-card-hover)}
.btn-group{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}

/* ===== Toast Notification ===== */
.toast-container{position:fixed;bottom:24px;right:24px;z-index:9999;display:flex;flex-direction:column;gap:8px}
.toast{padding:14px 22px;border-radius:var(--radius-sm);color:#fff;font-size:.9rem;font-weight:600;box-shadow:0 6px 20px rgba(0,0,0,0.3);animation:toastIn .3s ease,toastOut .3s ease forwards;animation-delay:0s,2.7s;opacity:0}
.toast-success{background:linear-gradient(135deg,#00b368,var(--accent-green))}
.toast-error{background:linear-gradient(135deg,#cc0000,var(--accent-red))}
.toast-info{background:linear-gradient(135deg,var(--accent-purple),var(--accent-blue))}
@keyframes toastIn{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
@keyframes toastOut{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(-20px)}}

/* ===== Loading Spinner ===== */
.loading{text-align:center;padding:60px;color:var(--text-muted)}
.spinner{width:40px;height:40px;border:4px solid var(--border-card);border-top-color:var(--accent-purple);border-radius:50%;animation:spin .8s linear infinite;margin:0 auto 16px}
@keyframes spin{to{transform:rotate(360deg)}}
.no-data{text-align:center;padding:60px;color:var(--text-muted);font-size:1rem}
.no-data-icon{font-size:3rem;margin-bottom:12px;display:block}

/* ===== Modal ===== */
.modal-overlay{position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.6);z-index:9998;display:none;align-items:center;justify-content:center;backdrop-filter:blur(4px)}
.modal-overlay.active{display:flex}
.modal{background:var(--bg-card);border:1px solid var(--border-card);border-radius:var(--radius);padding:28px;max-width:500px;width:90%;max-height:80vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,0.5)}
.modal h2{font-size:1.2rem;margin-bottom:16px;color:var(--text-primary)}
.modal-close{float:right;background:none;border:none;color:var(--text-muted);font-size:1.4rem;cursor:pointer;padding:4px 8px;border-radius:6px}
.modal-close:hover{background:var(--border-card)}
.modal-row{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border-card);font-size:.9rem}
.modal-row:last-child{border-bottom:none}
.modal-label{color:var(--text-muted)}
.modal-value{color:var(--text-primary);font-weight:600;text-align:right;word-break:break-all;max-width:60%}

/* ===== Pagination ===== */
.pagination{display:flex;justify-content:center;align-items:center;gap:8px;margin-top:24px;flex-wrap:wrap}
.pagination button{padding:8px 14px;border-radius:var(--radius-sm);border:1px solid var(--border-card);background:var(--bg-card);color:var(--text-primary);cursor:pointer;font-size:.85rem;transition:var(--transition)}
.pagination button:hover{border-color:var(--accent-purple)}
.pagination button.active{background:var(--accent-purple);color:#fff;border-color:var(--accent-purple)}
.pagination button:disabled{opacity:.4;cursor:not-allowed}
.page-info{color:var(--text-muted);font-size:.82rem}

/* ===== Scrollbar ===== */
::-webkit-scrollbar{width:8px}
::-webkit-scrollbar-track{background:var(--bg-primary)}
::-webkit-scrollbar-thumb{background:var(--border-card);border-radius:4px}
::-webkit-scrollbar-thumb:hover{background:var(--accent-purple)}

/* ===== Responsive ===== */
@media(max-width:600px){
  body{padding:10px}
  .header{flex-direction:column;align-items:stretch}
  .header h1{font-size:1.25rem;text-align:center}
  .header-controls{justify-content:center}
  .search-wrap{max-width:100%}
  .search-bar{font-size:.85rem;padding:10px 14px 10px 38px}
  .stats-bar{gap:8px}
  .stat-item{padding:10px 12px;min-width:80px}
  .stat-item .stat-value{font-size:1.1rem}
  .grid{grid-template-columns:1fr}
  .best-box{padding:18px}
  .best-box .name{font-size:1.1rem}
  .days-left{font-size:1.6rem}
  .toolbar{gap:6px}
  .toolbar select,.toolbar button{padding:7px 10px;font-size:.8rem}
  .toast-container{bottom:12px;right:12px;left:12px}
  .modal{padding:20px}
}
@media(max-width:380px){
  .stat-item{min-width:60px;padding:8px}
  .stat-item .stat-value{font-size:.95rem}
  .stat-item .stat-label{font-size:.65rem}
}
</style>
</head>
<body>

<!-- Header -->
<div class="header">
  <h1>🔑 Key Manager</h1>
  <div class="header-controls">
    <button class="theme-toggle" onclick="toggleTheme()" title="Toggle Theme" aria-label="Toggle dark/light theme">🌙</button>
    <div class="search-wrap">
      <span class="search-icon">🔍</span>
      <input type="text" class="search-bar" id="searchInput" placeholder="Search keys by name..." aria-label="Search keys" oninput="handleSearch()"/>
    </div>
  </div>
</div>

<!-- Stats Bar -->
<div class="stats-bar" id="stats-bar"></div>

<!-- Toolbar -->
<div class="toolbar" id="toolbar">
  <select id="sortSelect" onchange="handleSort()" aria-label="Sort keys">
    <option value="days-desc">Days Left (High → Low)</option>
    <option value="days-asc">Days Left (Low → High)</option>
    <option value="name-asc">Name (A → Z)</option>
    <option value="name-desc">Name (Z → A)</option>
    <option value="slots">Available Slots</option>
  </select>
  <button onclick="filterByExpiry('all')" id="filter-all" class="active-filter">All</button>
  <button onclick="filterByExpiry('critical')" id="filter-critical">⚠️ Critical (&lt;3d)</button>
  <button onclick="filterByExpiry('warning')" id="filter-warning">🟡 Warning (&lt;7d)</button>
  <button onclick="filterByExpiry('good')" id="filter-good">🟢 Good (7d+)</button>
  <button class="export-btn" onclick="exportCSV()">📥 Export CSV</button>
  <button class="export-btn" onclick="exportJSON()" style="background:linear-gradient(135deg,#00d2ff,#7b2ff7)!important;color:#fff!important">📥 Export JSON</button>
  <button class="refresh-btn" onclick="refreshData()">🔄 Refresh</button>
</div>

<!-- Best Key -->
<div id="best-container"></div>

<!-- Cards -->
<div id="card-container">
  <div class="loading">
    <div class="spinner"></div>
    <div>Loading keys...</div>
  </div>
</div>

<!-- Pagination -->
<div id="pagination-container"></div>

<!-- Modal -->
<div class="modal-overlay" id="modal-overlay" onclick="closeModal(event)">
  <div class="modal" id="modal-content"></div>
</div>

<!-- Toast Container -->
<div class="toast-container" id="toast-container"></div>

<script>
// ===== Constants =====
const API = "/api/keys";
const ITEMS_PER_PAGE = 12;

// ===== State =====
let allData = [];
let filteredData = [];
let currentPage = 1;
let currentFilter = "all";
let currentSort = "days-desc";
let searchQuery = "";
let autoRefreshTimer = null;

// ===== Utility Functions =====
function getDaysLeft(d) {
  const n = new Date(); n.setHours(0,0,0,0);
  const e = new Date(d); e.setHours(0,0,0,0);
  return Math.ceil((e - n) / 864e5);
}

function hasEmptySlot(i) {
  return (i.android_id_1 || "").trim() === "" || (i.android_id_2 || "").trim() === "";
}

function getSlotText(i) {
  const a = (i.android_id_1 || "").trim();
  const b = (i.android_id_2 || "").trim();
  if (a === "" && b === "") return "Slot 1 & 2 available";
  if (a === "") return "Slot 1 available";
  if (b === "") return "Slot 2 available";
  return "No slot";
}

function getSlotCount(i) {
  let c = 0;
  if ((i.android_id_1 || "").trim() === "") c++;
  if ((i.android_id_2 || "").trim() === "") c++;
  return c;
}

function escHtml(s) {
  const d = document.createElement("div");
  d.textContent = s || "";
  return d.innerHTML;
}

function getDaysClass(days) {
  if (days <= 3) return "days-critical";
  if (days <= 7) return "days-warning";
  if (days <= 30) return "days-good";
  return "days-great";
}

function getExpiryTag(days) {
  if (days <= 3) return '<span class="expiry-tag tag-critical">CRITICAL</span>';
  if (days <= 7) return '<span class="expiry-tag tag-warning">EXPIRING SOON</span>';
  if (days <= 14) return '<span class="expiry-tag tag-good">MODERATE</span>';
  return "";
}

// ===== Toast Notification =====
function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = "toast toast-" + type;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 3200);
}

// ===== Theme Toggle =====
function toggleTheme() {
  const body = document.body;
  const btn = document.querySelector(".theme-toggle");
  if (body.getAttribute("data-theme") === "light") {
    body.removeAttribute("data-theme");
    btn.textContent = "🌙";
    localStorage.setItem("theme", "dark");
  } else {
    body.setAttribute("data-theme", "light");
    btn.textContent = "☀️";
    localStorage.setItem("theme", "light");
  }
}

function loadTheme() {
  const saved = localStorage.getItem("theme");
  if (saved === "light") {
    document.body.setAttribute("data-theme", "light");
    document.querySelector(".theme-toggle").textContent = "☀️";
  }
}

// ===== Clipboard (Secure) =====
function copyToClipboard(text, btnEl) {
  navigator.clipboard.writeText(text).then(() => {
    const original = btnEl.textContent;
    btnEl.textContent = "✅ Copied!";
    showToast("Key copied to clipboard!");
    setTimeout(() => btnEl.textContent = original, 1500);
  }).catch(() => {
    showToast("Failed to copy", "error");
  });
}

// ===== Search =====
function handleSearch() {
  searchQuery = document.getElementById("searchInput").value.toLowerCase().trim();
  currentPage = 1;
  applyFilters();
}

// ===== Sort =====
function handleSort() {
  currentSort = document.getElementById("sortSelect").value;
  applyFilters();
}

// ===== Filter =====
function filterByExpiry(filter) {
  currentFilter = filter;
  currentPage = 1;
  document.querySelectorAll(".toolbar button[id^='filter-']").forEach(b => b.classList.remove("active-filter"));
  const el = document.getElementById("filter-" + filter);
  if (el) el.classList.add("active-filter");
  applyFilters();
}

// ===== Apply Filters & Sort =====
function applyFilters() {
  let data = [...allData];

  // Search
  if (searchQuery) {
    data = data.filter(i => (i.name || "").toLowerCase().includes(searchQuery));
  }

  // Filter
  if (currentFilter === "critical") {
    data = data.filter(i => getDaysLeft(i.expiration_date) <= 3);
  } else if (currentFilter === "warning") {
    data = data.filter(i => { const d = getDaysLeft(i.expiration_date); return d > 3 && d <= 7; });
  } else if (currentFilter === "good") {
    data = data.filter(i => getDaysLeft(i.expiration_date) > 7);
  }

  // Sort
  switch (currentSort) {
    case "days-desc":
      data.sort((a, b) => getDaysLeft(b.expiration_date) - getDaysLeft(a.expiration_date));
      break;
    case "days-asc":
      data.sort((a, b) => getDaysLeft(a.expiration_date) - getDaysLeft(b.expiration_date));
      break;
    case "name-asc":
      data.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      break;
    case "name-desc":
      data.sort((a, b) => (b.name || "").localeCompare(a.name || ""));
      break;
    case "slots":
      data.sort((a, b) => getSlotCount(b) - getSlotCount(a));
      break;
  }

  filteredData = data;
  renderAll();
}

// ===== Stats =====
function renderStats() {
  const total = allData.length;
  const critical = allData.filter(i => getDaysLeft(i.expiration_date) <= 3).length;
  const warning = allData.filter(i => { const d = getDaysLeft(i.expiration_date); return d > 3 && d <= 7; }).length;
  const good = allData.filter(i => getDaysLeft(i.expiration_date) > 7).length;
  const totalSlots = allData.reduce((sum, i) => sum + getSlotCount(i), 0);

  document.getElementById("stats-bar").innerHTML =
    '<div class="stat-item"><div class="stat-value">' + total + '</div><div class="stat-label">Total Keys</div></div>' +
    '<div class="stat-item"><div class="stat-value" style="-webkit-text-fill-color:var(--accent-red)">' + critical + '</div><div class="stat-label">Critical</div></div>' +
    '<div class="stat-item"><div class="stat-value" style="-webkit-text-fill-color:#ffa500">' + warning + '</div><div class="stat-label">Warning</div></div>' +
    '<div class="stat-item"><div class="stat-value" style="-webkit-text-fill-color:var(--accent-green)">' + good + '</div><div class="stat-label">Good</div></div>' +
    '<div class="stat-item"><div class="stat-value">' + totalSlots + '</div><div class="stat-label">Open Slots</div></div>';
}

// ===== Best Key =====
function renderBestKey() {
  const bc = document.getElementById("best-container");
  if (!filteredData.length) { bc.innerHTML = ""; return; }

  const best = filteredData[0];
  const bd = getDaysLeft(best.expiration_date);
  const daysClass = getDaysClass(bd);

  bc.innerHTML =
    '<div class="best-box">' +
      '<div class="badge">✨ Best Available Key</div>' +
      '<div class="name">' + escHtml(best.name) + '</div>' +
      '<div class="days-left ' + daysClass + '">' + bd + ' days left ' + getExpiryTag(bd) + '</div>' +
      '<div class="exp">Expires: ' + escHtml(best.expiration_date) + '</div>' +
      '<div class="slot-info">' + getSlotText(best) + '</div>' +
      '<div id="best-key-area"><div class="key-hidden">🔒 Key is hidden — click Generate to reveal</div></div>' +
      '<div class="btn-group" style="justify-content:center;margin-top:14px">' +
        '<button class="btn btn-generate" onclick="revealBestKey()" aria-label="Reveal best key">⚡ Generate Key</button>' +
        '<button class="btn btn-copy" id="best-copy-btn" style="display:none" onclick="copyBestKey()" aria-label="Copy best key">📋 Copy</button>' +
        '<button class="btn" style="background:var(--border-card);color:var(--text-primary)" onclick="showDetail(0)" aria-label="View details">ℹ️ Details</button>' +
      '</div>' +
    '</div>';

  window.__bestKey = best.key;
  window.__bestItem = best;
}

function revealBestKey() {
  document.getElementById("best-key-area").innerHTML = '<div class="key-revealed">' + escHtml(window.__bestKey) + '</div>';
  document.getElementById("best-copy-btn").style.display = "inline-block";
  showToast("Key revealed!", "info");
}

function copyBestKey() {
  copyToClipboard(window.__bestKey, document.getElementById("best-copy-btn"));
}

// ===== Card Grid with Pagination =====
function renderCards() {
  const cc = document.getElementById("card-container");
  const rest = filteredData.slice(1);

  if (!rest.length) {
    cc.innerHTML = filteredData.length ? "" : '<div class="no-data"><span class="no-data-icon">📭</span>No keys match your criteria.</div>';
    document.getElementById("pagination-container").innerHTML = "";
    return;
  }

  const totalPages = Math.ceil(rest.length / ITEMS_PER_PAGE);
  if (currentPage > totalPages) currentPage = totalPages;
  const start = (currentPage - 1) * ITEMS_PER_PAGE;
  const pageItems = rest.slice(start, start + ITEMS_PER_PAGE);

  let h = '<div class="grid">';
  pageItems.forEach((item, localIdx) => {
    const globalIdx = start + localIdx + 1;
    const d = getDaysLeft(item.expiration_date);
    const daysClass = getDaysClass(d);
    h +=
      '<div class="card" tabindex="0" role="button" aria-label="Key: ' + escHtml(item.name) + '" ondblclick="showDetail(' + globalIdx + ')">' +
        '<div class="card-name">' + escHtml(item.name) + '</div>' +
        '<div class="card-days ' + daysClass + '">' + d + ' days left ' + getExpiryTag(d) + '</div>' +
        '<div class="card-exp">Expires: ' + escHtml(item.expiration_date) + '</div>' +
        '<div class="card-slot">' + getSlotText(item) + ' | Slots open: ' + getSlotCount(item) + '</div>' +
        '<div id="card-key-' + globalIdx + '">' +
          '<div class="btn-group">' +
            '<button class="btn btn-generate" data-idx="' + globalIdx + '" aria-label="Reveal key">⚡ Generate</button>' +
            '<button class="btn" style="background:var(--border-card);color:var(--text-primary)" onclick="showDetail(' + globalIdx + ')" aria-label="View details">ℹ️</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  });
  h += '</div>';
  cc.innerHTML = h;

  // Pagination
  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  const pc = document.getElementById("pagination-container");
  if (totalPages <= 1) { pc.innerHTML = ""; return; }

  let h = '<div class="pagination">';
  h += '<button onclick="goToPage(' + (currentPage - 1) + ')"' + (currentPage === 1 ? " disabled" : "") + '>← Prev</button>';

  const maxVisible = 5;
  let startP = Math.max(1, currentPage - Math.floor(maxVisible / 2));
  let endP = Math.min(totalPages, startP + maxVisible - 1);
  if (endP - startP < maxVisible - 1) startP = Math.max(1, endP - maxVisible + 1);

  if (startP > 1) {
    h += '<button onclick="goToPage(1)">1</button>';
    if (startP > 2) h += '<span class="page-info">...</span>';
  }

  for (let p = startP; p <= endP; p++) {
    h += '<button onclick="goToPage(' + p + ')"' + (p === currentPage ? ' class="active"' : '') + '>' + p + '</button>';
  }

  if (endP < totalPages) {
    if (endP < totalPages - 1) h += '<span class="page-info">...</span>';
    h += '<button onclick="goToPage(' + totalPages + ')">' + totalPages + '</button>';
  }

  h += '<button onclick="goToPage(' + (currentPage + 1) + ')"' + (currentPage === totalPages ? " disabled" : "") + '>Next →</button>';
  h += '<span class="page-info">Page ' + currentPage + ' of ' + totalPages + '</span>';
  h += '</div>';
  pc.innerHTML = h;
}

function goToPage(p) {
  const rest = filteredData.slice(1);
  const totalPages = Math.ceil(rest.length / ITEMS_PER_PAGE);
  if (p < 1 || p > totalPages) return;
  currentPage = p;
  renderCards();
  window.scrollTo({ top: document.getElementById("card-container").offsetTop - 20, behavior: "smooth" });
}

// ===== Event Delegation for Generate Buttons (XSS-safe) =====
document.addEventListener("click", function(e) {
  const btn = e.target.closest("button[data-idx]");
  if (!btn) return;
  const idx = parseInt(btn.dataset.idx);
  if (isNaN(idx) || !filteredData[idx]) return;
  const item = filteredData[idx];
  const area = document.getElementById("card-key-" + idx);
  if (!area) return;
  area.innerHTML =
    '<div class="key-text">' + escHtml(item.key) + '</div>' +
    '<div class="btn-group" style="margin-top:6px"><button class="btn btn-copy" data-copy="' + escHtml(item.key) + '">📋 Copy</button></div>';
  showToast("Key revealed!", "info");
});

// Copy button delegation
document.addEventListener("click", function(e) {
  const btn = e.target.closest("button[data-copy]");
  if (!btn) return;
  copyToClipboard(btn.dataset.copy, btn);
});

// Keyboard accessibility for cards
document.addEventListener("keydown", function(e) {
  if (e.key === "Enter" && e.target.classList.contains("card")) {
    const genBtn = e.target.querySelector("button[data-idx]");
    if (genBtn) genBtn.click();
  }
});

// ===== Modal for Details =====
function showDetail(idx) {
  const item = filteredData[idx];
  if (!item) return;
  const d = getDaysLeft(item.expiration_date);
  const mc = document.getElementById("modal-content");
  mc.innerHTML =
    '<button class="modal-close" onclick="closeModal()" aria-label="Close modal">&times;</button>' +
    '<h2>📋 Key Details</h2>' +
    '<div class="modal-row"><span class="modal-label">Name</span><span class="modal-value">' + escHtml(item.name) + '</span></div>' +
    '<div class="modal-row"><span class="modal-label">Expiration</span><span class="modal-value">' + escHtml(item.expiration_date) + '</span></div>' +
    '<div class="modal-row"><span class="modal-label">Days Left</span><span class="modal-value ' + getDaysClass(d) + '">' + d + '</span></div>' +
    '<div class="modal-row"><span class="modal-label">Slot 1 (Android ID)</span><span class="modal-value">' + (escHtml(item.android_id_1) || '<em style="color:var(--accent-green)">Available</em>') + '</span></div>' +
    '<div class="modal-row"><span class="modal-label">Slot 2 (Android ID)</span><span class="modal-value">' + (escHtml(item.android_id_2) || '<em style="color:var(--accent-green)">Available</em>') + '</span></div>' +
    '<div class="modal-row"><span class="modal-label">Key</span><span class="modal-value">' + escHtml(item.key) + '</span></div>' +
    '<div style="margin-top:16px;text-align:center"><button class="btn btn-generate" data-modal-copy="' + escHtml(item.key) + '">📋 Copy Key</button></div>';
  document.getElementById("modal-overlay").classList.add("active");
  document.body.style.overflow = "hidden";
}

document.addEventListener("click", function(e) {
  const btn = e.target.closest("button[data-modal-copy]");
  if (!btn) return;
  copyToClipboard(btn.dataset.modalCopy, btn);
});

function closeModal(e) {
  if (e && e.target !== document.getElementById("modal-overlay")) return;
  document.getElementById("modal-overlay").classList.remove("active");
  document.body.style.overflow = "";
}

document.addEventListener("keydown", function(e) {
  if (e.key === "Escape") closeModal();
});

// ===== Export =====
function exportCSV() {
  if (!filteredData.length) { showToast("No data to export", "error"); return; }
  let csv = "Name,Expiration Date,Days Left,Slot 1,Slot 2,Key\\n";
  filteredData.forEach(i => {
    csv += '"' + (i.name || "").replace(/"/g, '""') + '","' +
           (i.expiration_date || "") + '",' +
           getDaysLeft(i.expiration_date) + ',"' +
           (i.android_id_1 || "Available").replace(/"/g, '""') + '","' +
           (i.android_id_2 || "Available").replace(/"/g, '""') + '","' +
           (i.key || "").replace(/"/g, '""') + '"\\n';
  });
  downloadFile(csv, "keys_export.csv", "text/csv");
  showToast("CSV exported (" + filteredData.length + " keys)");
}

function exportJSON() {
  if (!filteredData.length) { showToast("No data to export", "error"); return; }
  const json = JSON.stringify(filteredData, null, 2);
  downloadFile(json, "keys_export.json", "application/json");
  showToast("JSON exported (" + filteredData.length + " keys)");
}

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ===== Refresh =====
function refreshData() {
  showToast("Refreshing data...", "info");
  loadData();
}

// ===== Auto Refresh =====
function startAutoRefresh() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => { loadData(true); }, 120000); // 2 min
}

// ===== Render All =====
function renderAll() {
  renderStats();
  renderBestKey();
  renderCards();
}

// ===== Load Data =====
async function loadData(silent) {
  if (!silent) {
    document.getElementById("card-container").innerHTML = '<div class="loading"><div class="spinner"></div><div>Loading keys...</div></div>';
  }
  try {
    const r = await fetch(API);
    if (!r.ok) throw new Error("HTTP " + r.status);
    const raw = await r.json();
    const all = Array.isArray(raw) ? raw : (raw.data || raw.keys || raw.results || []);
    const available = all.filter(i => getDaysLeft(i.expiration_date) > 0 && hasEmptySlot(i));
    available.sort((a, b) => getDaysLeft(b.expiration_date) - getDaysLeft(a.expiration_date));
    allData = available;
    currentPage = 1;
    applyFilters();
    if (silent) showToast("Data refreshed", "info");
  } catch (e) {
    document.getElementById("card-container").innerHTML =
      '<div class="no-data"><span class="no-data-icon">❌</span>Error loading data. Please try again.<br><br>' +
      '<button class="btn btn-generate" onclick="refreshData()">🔄 Retry</button></div>';
    if (!silent) showToast("Failed to load data", "error");
    console.error(e);
  }
}

// ===== Init =====
loadTheme();
loadData();
startAutoRefresh();
</script>
</body>
</html>`;
}
