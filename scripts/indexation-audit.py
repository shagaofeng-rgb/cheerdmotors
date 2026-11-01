"""Read-only public indexability inventory; does not request Google indexing."""
import concurrent.futures
import csv
import hashlib
import json
import re
import subprocess
from collections import Counter
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
import xml.etree.ElementTree as ET

BASE = "https://cheerdmotors.com"
OUT = Path("output/indexation-2026-11-01")
OUT.mkdir(parents=True, exist_ok=True)


def fetch(url):
    result = subprocess.run(["curl", "-L", "--max-time", "35", "--retry", "1", "-sS", "-w", "\n%{http_code}\n%{url_effective}", url], capture_output=True, text=True)
    if result.returncode:
        return 0, url, "", result.stderr
    body, status, effective = result.stdout.rsplit("\n", 2)
    return int(status), effective, body, ""


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = []
        self.h1 = []
        self.links = []
        self.body = []
        self.canonical = ""
        self.robots = []
        self.stack = []
        self.body_depth = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonical = attrs.get("href", "")
        if tag == "meta" and attrs.get("name") in ("robots", "googlebot"):
            self.robots.append(attrs.get("content", ""))
        if tag == "a":
            self.links.append(attrs.get("href", ""))
        if tag not in ("meta", "link", "img", "input", "br", "hr", "source", "wbr", "area", "base", "embed", "param", "track", "col"):
            self.stack.append(tag)
            if "article-body" in attrs.get("class", "").split():
                self.body_depth = len(self.stack)

    def handle_endtag(self, tag):
        if tag in self.stack:
            index = len(self.stack) - 1 - self.stack[::-1].index(tag)
            self.stack = self.stack[:index]
        if self.body_depth and len(self.stack) < self.body_depth:
            self.body_depth = None

    def handle_data(self, data):
        if self.stack and self.stack[-1] == "title":
            self.title.append(data)
        if "h1" in self.stack:
            self.h1.append(data)
        if self.body_depth and not any(t in self.stack for t in ("script", "style")):
            self.body.append(data)


def inspect(entry):
    status, effective, html, error = fetch(entry["url"])
    page = Page()
    page.feed(html)
    text = re.sub(r"\s+", " ", " ".join(page.body)).strip()
    row = dict(entry, status=status, effective=effective, title=" ".join(page.title), h1=" ".join(page.h1), canonical=page.canonical, robots="; ".join(page.robots), article_words=len(text.split()), body_hash=hashlib.sha256(text.encode()).hexdigest() if text else "", body_sample=text[:1800], links=page.links, error=error, checked_at=datetime.now(timezone.utc).isoformat())
    return row


entries = []
for sitemap in ("sitemap.xml", "sitemap-news.xml", "sitemap-blog.xml"):
    status, effective, xml, error = fetch(f"{BASE}/{sitemap}")
    if status != 200:
        raise RuntimeError(f"Sitemap {sitemap}: HTTP {status}: {error}")
    (OUT / sitemap).write_text(xml)
    root = ET.fromstring(xml)
    for item in root:
        values = {node.tag.split("}")[-1]: node.text for node in item}
        entries.append({"url": values["loc"], "sitemap": sitemap, "lastmod": values.get("lastmod", ""), "template": "news" if "/news/" in values["loc"] else "blog" if "/blog/" in values["loc"] else "product" if "/products/" in values["loc"] else "static"})
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    rows = list(pool.map(inspect, entries))
for url in ("https://cheerdmotos.com/", "https://www.cheerdmotos.com/sitemap.xml"):
    status, effective, body, error = fetch(url)
    (OUT / ("comparison-home.html" if url.endswith(".com/") else "comparison-sitemap.xml")).write_text(body)
    print(json.dumps({"comparison_url": url, "status": status, "effective": effective, "error": error}))
body_counts = Counter(row["body_hash"] for row in rows if row["body_hash"])
title_counts = Counter(row["title"] for row in rows if row["title"])
incoming = Counter(BASE + link if link.startswith("/") else link for row in rows for link in row["links"])
for row in rows:
    row["exact_body_copies"] = body_counts[row["body_hash"]] if row["body_hash"] else 0
    row["same_title_copies"] = title_counts[row["title"]]
    row["incoming_from_sitemap_pages"] = incoming[row["url"]]
    row["gsc_category"] = "证据不足：未取得该 URL 的 GSC 明细"
    row["last_google_crawl"] = "未取得"
    row["validation"] = "未提交验证"
    row["disposition"] = "证据不足"
    row["recommendation"] = "保留可访问；根据 GSC 明细和内容审核决定处置"
    if row["status"] == 200 and "noindex" in row["robots"]:
        row["disposition"] = "有意排除（待核对 GSC 对应 URL）"
    if row["template"] == "news":
        row["recommendation"] = "编辑复核原创事实、与轻型电动车产品的关联及重复段落；不伪造更新时间"
(OUT / "public-inventory.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2))
fields = [key for key in rows[0] if key not in ("links", "body_sample")]
with (OUT / "url-dispositions.csv").open("w", newline="", encoding="utf-8-sig") as file:
    writer = csv.DictWriter(file, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    writer.writerows(rows)
print(json.dumps({"urls": len(rows), "templates": dict(Counter(r["template"] for r in rows)), "status": dict(Counter(r["status"] for r in rows)), "duplicate_bodies": sum(r["exact_body_copies"] > 1 for r in rows), "duplicate_titles": sum(r["same_title_copies"] > 1 for r in rows)}, ensure_ascii=False))
