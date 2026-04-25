from http.server import HTTPServer, BaseHTTPRequestHandler
import json, threading, requests, re, csv, time, io, socket
from bs4 import BeautifulSoup
from collections import deque
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urljoin, urlparse

EMAIL_REGEX = re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")
CONTACT_HINTS = ["contact","about","team","reach-us","reach_us","get-in-touch","support","info","connect","email","help","service","customer","location","locations","careers","enquiry","inquiry","directory"]
REQUEST_TIMEOUT = 8
DELAY = 1.0
MAX_CONTACT_PAGES = 12
MAX_WORKERS = 4
URL_BLACKLIST = re.compile(r"\.(jpg|jpeg|png|gif|svg|pdf|doc|docx|zip|rar|exe|js|css|xml|rss|json)$", re.I)
EXCLUDE_EMAIL = ["@sentry","@example","@domain","@2x",".png",".jpg",".svg",".gif","noreply","no-reply","wordpress","woocommerce","@facebook.com","@twitter.com","@linkedin.com","@instagram.com"]
results_store = []
log_store = []
is_scraping = False

def search_gmb(query, max_reviews, api_key, log_fn):
    all_results = []
    next_token = None
    page = 0

    total_places = 0
    total_filtered = 0

    while page < 5:
        params = {
            "engine": "google_maps",
            "q": query,
            "type": "search",
            "api_key": api_key,
        }
        if next_token:
            params["next_page_token"] = next_token

        try:
            resp = requests.get("https://serpapi.com/search", params=params, timeout=15)
            data = resp.json()
        except Exception as e:
            log_fn(f"❌ SerpAPI error: {e}")
            break

        places = data.get("local_results", [])
        if not places:
            log_fn(f"   no businesses found on page {page+1}")
            break

        page_places = len(places)
        total_places += page_places
        page_filtered = 0

        for r in places:
            reviews = r.get("reviews", 9999)
            rating = r.get("rating", 0)
            if reviews <= max_reviews:
                page_filtered += 1
                all_results.append({
                    "title":   r.get("title", ""),
                    "website": r.get("website", ""),
                    "phone":   r.get("phone", ""),
                    "address": r.get("address", ""),
                    "reviews": reviews,
                    "rating":  rating,
                    "email":   "",
                    "snippet": r.get("description", ""),
                })

        total_filtered += page_filtered
        log_fn(f"   Page {page+1}: {page_places} places, {page_filtered} under {max_reviews} reviews")

        next_token = data.get("serpapi_pagination", {}).get("next_page_token")
        if not next_token:
            log_fn(f"   stopping: no next page token after page {page+1}")
            break
        page += 1
        time.sleep(0.8)

    if page >= 5:
        log_fn(f"   stopping: reached page limit ({page} pages)")
    log_fn(f"   query returned {total_places} local results across {page+1 if page < 5 else page} page(s), {total_filtered} matched the review filter")
    return all_results

def _fetch_page(page_url, headers):
    try:
        resp = requests.get(page_url, headers=headers, timeout=REQUEST_TIMEOUT)
        content_type = resp.headers.get("Content-Type", "")
        if "html" not in content_type.lower():
            return page_url, None, resp.text, None
        soup = BeautifulSoup(resp.text, "html.parser")
        return page_url, soup, resp.text, None
    except Exception as ex:
        return page_url, None, None, ex


def extract_emails(url, log_fn):
    if not url:
        return set()

    headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    }
    emails = set()
    visited = set()
    to_visit = deque([url])
    base_host = urlparse(url).netloc.lower()
    page_number = 0

    while to_visit and page_number < MAX_CONTACT_PAGES:
        batch = []
        while to_visit and len(batch) < MAX_WORKERS and page_number + len(batch) < MAX_CONTACT_PAGES:
            next_page = to_visit.popleft()
            if next_page in visited:
                continue
            visited.add(next_page)
            batch.append(next_page)

        if not batch:
            break

        futures = {}
        with ThreadPoolExecutor(max_workers=len(batch)) as pool:
            for page_url in batch:
                futures[pool.submit(_fetch_page, page_url, headers)] = page_url

            for future in as_completed(futures):
                page_url, soup, text, error = future.result()
                page_number += 1
                log_fn(f"   scanning page {page_number}: {page_url}")

                if error:
                    log_fn(f"   ⚠️  {page_url[:60]} — {error}")
                    continue
                if soup is None:
                    continue

                for a in soup.find_all("a", href=True):
                    href = a["href"].strip()
                    if href.lower().startswith("mailto:"):
                        email = href.split(":", 1)[1].split("?")[0].strip().lower()
                        if EMAIL_REGEX.match(email):
                            emails.add(email)
                            continue

                    if "@" in href and not href.lower().startswith(("javascript:", "tel:")):
                        match = EMAIL_REGEX.search(href)
                        if match:
                            emails.add(match.group(0).lower())

                    if URL_BLACKLIST.search(href):
                        continue

                    next_url = urljoin(page_url, href)
                    parsed_next = urlparse(next_url)
                    if parsed_next.netloc.lower() != base_host:
                        continue
                    normalized = parsed_next._replace(fragment="").geturl()
                    if normalized in visited or normalized in to_visit:
                        continue

                    text_lower = a.get_text(" ", strip=True).lower()
                    path_lower = parsed_next.path.lower()
                    if any(hint in href.lower() for hint in CONTACT_HINTS) or any(hint in path_lower for hint in CONTACT_HINTS) or any(hint in text_lower for hint in CONTACT_HINTS) or len(to_visit) + len(visited) < MAX_CONTACT_PAGES:
                        to_visit.append(normalized)

                for candidate in EMAIL_REGEX.findall(text or ""):
                    email = candidate.lower()
                    if not any(bad in email for bad in EXCLUDE_EMAIL):
                        emails.add(email)

    if not emails:
        log_fn(f"   no emails found after scanning {len(visited)} page(s)")

    return emails

def run_scrape(query, max_reviews, api_key):
    global results_store, log_store, is_scraping
    is_scraping = True
    results_store = []
    log_store = []
    try:
        log_fn = lambda m: log_store.append(m)
        log_fn(f"🗺️  Searching Google Maps: {query}")
        log_fn(f"🔎  Filter: reviews ≤ {max_reviews}")
        rows = search_gmb(query, max_reviews, api_key, log_fn)
        log_fn(f"\n✅ {len(rows)} businesses match filter. Now extracting emails...\n{'─'*45}")

        for i, row in enumerate(rows):
            title = row["title"][:45]
            log_fn(f"[{i+1}/{len(rows)}] {title} | ⭐{row['rating']} | 💬{row['reviews']} reviews")
            if row["website"]:
                emails = extract_emails(row["website"], log_fn)
                row["email"] = ", ".join(sorted(emails))
                if emails:
                    log_fn(f"   📧 {', '.join(emails)}")
                else:
                    log_fn(f"   — no email found")
            else:
                log_fn(f"   — no website listed")
            results_store.append(row)
            time.sleep(DELAY)

        with_email = sum(1 for r in results_store if r["email"])
        with_phone = sum(1 for r in results_store if r["phone"])
        log_fn(f"\n{'─'*45}")
        log_fn(f"✅ Done! {len(results_store)} businesses")
        log_fn(f"📧 Emails found: {with_email}")
        log_fn(f"📞 Phones found: {with_phone}")
    except Exception as e:
        log_store.append(f"❌ Error: {e}")
    is_scraping = False

HTML = '''<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>GMB Lead Scraper</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f5f5f7;color:#1d1d1f}
.header{background:#fff;border-bottom:1px solid #e0e0e0;padding:18px 32px;display:flex;align-items:center;gap:12px}
.header h1{font-size:20px;font-weight:700}
.badge{font-size:11px;background:#e8f4ff;color:#0070f3;padding:3px 10px;border-radius:20px;font-weight:500}
.container{max-width:1100px;margin:0 auto;padding:24px 32px}
.card{background:#fff;border-radius:12px;border:1px solid #e0e0e0;padding:20px;margin-bottom:16px}
.card-title{font-size:11px;font-weight:700;color:#999;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:12px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
input[type=text],input[type=password]{flex:1;min-width:200px;padding:9px 14px;border:1px solid #d0d0d0;border-radius:8px;font-size:14px;outline:none;transition:border 0.2s}
input[type=number]{width:75px;padding:9px 10px;border:1px solid #d0d0d0;border-radius:8px;font-size:14px;outline:none}
input:focus{border-color:#0070f3;box-shadow:0 0 0 3px rgba(0,112,243,0.1)}
button{padding:9px 18px;border-radius:8px;border:none;font-size:14px;font-weight:500;cursor:pointer;transition:all 0.15s}
.btn-blue{background:#0070f3;color:#fff}.btn-blue:hover{background:#005bb5}.btn-blue:disabled{background:#aaa;cursor:not-allowed}
.btn-gray{background:#f0f0f0;color:#333}.btn-gray:hover{background:#e0e0e0}
.btn-green{background:#00a65a;color:#fff}.btn-green:hover{background:#007a42}
.toggle{font-size:13px;color:#0070f3;cursor:pointer;text-decoration:underline;white-space:nowrap}
#log{background:#0d1117;color:#58c8ff;font-family:Menlo,monospace;font-size:12px;padding:14px;border-radius:8px;height:170px;overflow-y:auto;white-space:pre-wrap;line-height:1.7}
table{width:100%;border-collapse:collapse;font-size:13px}
th{background:#f8f8f8;text-align:left;padding:10px 12px;font-weight:600;color:#555;border-bottom:2px solid #e0e0e0;white-space:nowrap}
td{padding:9px 12px;border-bottom:1px solid #f0f0f0;vertical-align:middle;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
tr:hover td{background:#fafafa}
.email{color:#0070f3;font-size:12px}
.phone{color:#00a65a;font-weight:500}
.stars{color:#f5a623}
.pill{display:inline-block;font-size:11px;padding:2px 8px;border-radius:20px;background:#f0f0f0;color:#555}
.stat{display:flex;flex-direction:column;align-items:center;padding:12px 20px;background:#f8f8f8;border-radius:10px;min-width:90px}
.stat-num{font-size:22px;font-weight:700;color:#1d1d1f}
.stat-label{font-size:11px;color:#888;margin-top:2px}
.spinner{display:inline-block;width:13px;height:13px;border:2px solid #ccc;border-top-color:#0070f3;border-radius:50%;animation:spin 0.7s linear infinite;vertical-align:middle;margin-right:5px}
@keyframes spin{to{transform:rotate(360deg)}}
</style>
</head>
<body>
<div class="header">
  <h1>🗺️ GMB Lead Scraper</h1>
  <span class="badge">Google Maps + Email Extractor</span>
</div>
<div class="container">

  <div class="card">
    <div class="card-title">SerpAPI Key</div>
    <div class="row">
      <input type="password" id="apiKey" placeholder="Paste your SerpAPI key..." style="max-width:420px"/>
      <span class="toggle" onclick="document.getElementById('apiKey').type=document.getElementById('apiKey').type==='password'?'text':'password'">Show / Hide</span>
      <a href="https://serpapi.com" target="_blank" style="font-size:13px;color:#0070f3;text-decoration:none;">Get free key →</a>
    </div>
  </div>

  <div class="card">
    <div class="card-title">Search</div>
    <div class="row">
      <input type="text" id="query" placeholder="e.g. casual dining bars Toronto Ontario" style="max-width:460px" onkeydown="if(event.key==='Enter')go()"/>
      <label style="font-size:13px;color:#555;display:flex;align-items:center;gap:6px;white-space:nowrap">
        Max reviews <input type="number" id="maxReviews" value="9999" min="1" max="99999"/>
      </label>
      <button class="btn-blue" id="btn" onclick="go()">Scrape ▶</button>
    </div>
    <div style="margin-top:10px;font-size:12px;color:#aaa">Tip: Higher max reviews returns broader results; lower it for newer/smaller businesses.</div>
  </div>

  <div class="card">
    <div class="card-title">Activity Log</div>
    <div id="log">Waiting to start...</div>
  </div>

  <div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px">
      <div style="display:flex;gap:10px">
        <div class="stat"><span class="stat-num" id="statTotal">0</span><span class="stat-label">Total</span></div>
        <div class="stat"><span class="stat-num" id="statEmail" style="color:#0070f3">0</span><span class="stat-label">Emails</span></div>
        <div class="stat"><span class="stat-num" id="statPhone" style="color:#00a65a">0</span><span class="stat-label">Phones</span></div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn-gray" onclick="clearAll()">Clear</button>
        <button class="btn-green" onclick="exportCSV()">⬇ Export CSV</button>
      </div>
    </div>
    <div style="overflow-x:auto">
      <table>
        <thead><tr><th>Business</th><th>📧 Email</th><th>📞 Phone</th><th>⭐ Rating</th><th>💬 Reviews</th><th>Address</th><th>Website</th></tr></thead>
        <tbody id="tbody"><tr><td colspan="7" style="text-align:center;color:#bbb;padding:28px">No results yet — run a search above</td></tr></tbody>
      </table>
    </div>
  </div>
</div>

<script>
let poll = null;
function go(){
  const key=document.getElementById("apiKey").value.trim();
  const q=document.getElementById("query").value.trim();
  const mr=parseInt(document.getElementById("maxReviews").value)||100;
  if(!key){alert("Enter your SerpAPI key.");return}
  if(!q){alert("Enter a search query.");return}
  document.getElementById("btn").disabled=true;
  document.getElementById("btn").textContent="Scraping…";
  fetch("/scrape",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:q,max_reviews:mr,api_key:key})});
  poll=setInterval(refresh,1800);
}
async function refresh(){
  const d=await(await fetch("/status")).json();
  document.getElementById("log").textContent=d.log.join("\\n");
  document.getElementById("log").scrollTop=99999;
  render(d.results);
  const we=d.results.filter(r=>r.email).length;
  const wp=d.results.filter(r=>r.phone).length;
  document.getElementById("statTotal").textContent=d.results.length;
  document.getElementById("statEmail").textContent=we;
  document.getElementById("statPhone").textContent=wp;
  if(!d.scraping){
    clearInterval(poll);
    document.getElementById("btn").disabled=false;
    document.getElementById("btn").textContent="Scrape ▶";
  }
}
function render(rows){
  const tb=document.getElementById("tbody");
  if(!rows.length){tb.innerHTML='<tr><td colspan="7" style="text-align:center;color:#bbb;padding:28px">No results yet</td></tr>';return}
  tb.innerHTML=rows.map(r=>`<tr>
    <td title="${r.title}"><b>${r.title||"-"}</b></td>
    <td class="email" title="${r.email}">${r.email||'<span style="color:#ccc">—</span>'}</td>
    <td class="phone">${r.phone||'<span style="color:#ccc">—</span>'}</td>
    <td><span class="stars">${"★".repeat(Math.round(r.rating||0))}</span> ${r.rating||"—"}</td>
    <td><span class="pill">${r.reviews??'—'}</span></td>
    <td title="${r.address||''}">${r.address||"—"}</td>
    <td>${r.website?`<a href="${r.website}" target="_blank" style="color:#0070f3;font-size:12px">Open ↗</a>`:'<span style="color:#ccc">—</span>'}</td>
  </tr>`).join("");
}
function clearAll(){
  fetch("/clear",{method:"POST"});
  document.getElementById("tbody").innerHTML='<tr><td colspan="7" style="text-align:center;color:#bbb;padding:28px">No results yet</td></tr>';
  document.getElementById("log").textContent="Waiting to start...";
  ["statTotal","statEmail","statPhone"].forEach(id=>document.getElementById(id).textContent="0");
}
async function exportCSV(){
  const r=await fetch("/export");
  if(r.status===204){alert("No data to export.");return}
  const a=document.createElement("a");
  a.href=URL.createObjectURL(await r.blob());
  a.download="gmb_leads.csv";a.click();
}
</script>
</body>
</html>'''

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        if self.path=="/":
            self._html(HTML)
        elif self.path=="/status":
            self._json({"results":results_store,"log":log_store,"scraping":is_scraping})
        elif self.path=="/export":
            if not results_store:
                self.send_response(204);self.end_headers();return
            self.send_response(200)
            self.send_header("Content-Type","text/csv")
            self.send_header("Content-Disposition","attachment; filename=gmb_leads.csv")
            self.end_headers()
            buf=io.StringIO()
            w=csv.DictWriter(buf,fieldnames=["title","email","phone","rating","reviews","address","website","snippet"],extrasaction="ignore")
            w.writeheader();w.writerows(results_store)
            self.wfile.write(buf.getvalue().encode())
    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers.get("Content-Length",0))))
        if self.path=="/scrape":
            threading.Thread(target=run_scrape,args=(body["query"],body["max_reviews"],body["api_key"]),daemon=True).start()
            self.send_response(200);self.end_headers()
        elif self.path=="/clear":
            global results_store,log_store
            results_store=[];log_store=[]
            self.send_response(200);self.end_headers()
    def _html(self,h):
        self.send_response(200);self.send_header("Content-Type","text/html");self.end_headers();self.wfile.write(h.encode())
    def _json(self,d):
        self.send_response(200);self.send_header("Content-Type","application/json");self.end_headers();self.wfile.write(json.dumps(d).encode())

if __name__=="__main__":
    import webbrowser

    def find_free_port(start=5555, end=5599):
        for port in range(start, end + 1):
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                try:
                    sock.bind(("localhost", port))
                    return port
                except OSError:
                    continue
        raise RuntimeError("No free port available between 5555 and 5599")

    port = find_free_port()
    print(f"✅ Running at http://localhost:{port}")
    threading.Timer(0.6, lambda: webbrowser.open(f"http://localhost:{port}")).start()
    HTTPServer(("localhost", port), Handler).serve_forever()
