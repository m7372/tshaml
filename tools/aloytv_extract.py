#!/usr/bin/env python3
"""AlooyTV / aloytv.video stream and server extractor (stdlib only)."""

import argparse
import base64
import concurrent.futures
import datetime
import html as html_mod
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = "https://aloytv.video"
UA = ("Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36")


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


class Client:
    def __init__(self, timeout=20, log_path=None, ua=UA):
        self.timeout = timeout
        self.log_path = log_path
        self.ua = ua

    def log(self, url, status, detail=""):
        if not self.log_path:
            return
        os.makedirs(os.path.dirname(self.log_path) or ".", exist_ok=True)
        with open(self.log_path, "a", encoding="utf-8") as fh:
            fh.write(f"{now()}\t{url}\t{status}\t{detail}\n")

    def request(self, url, method="GET", headers=None, data=None, follow=True):
        hdrs = {"User-Agent": self.ua, "Accept-Language": "ar,en;q=0.8"}
        if headers:
            hdrs.update(headers)
        req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                body = resp.read()
                info = {"url": resp.geturl(), "status": resp.status,
                        "headers": dict(resp.headers.items()), "body": body}
                self.log(url, resp.status, f"{len(body)} bytes")
                return info
        except urllib.error.HTTPError as exc:
            body = exc.read()
            self.log(url, exc.code, f"HTTPError {len(body)} bytes")
            return {"url": url, "status": exc.code,
                    "headers": dict(exc.headers.items()), "body": body}
        except Exception as exc:
            self.log(url, "ERR", str(exc))
            return {"url": url, "status": 0, "headers": {}, "body": b"", "error": str(exc)}

    def text(self, url, **kw):
        info = self.request(url, **kw)
        raw = info.get("body", b"")
        enc = "utf-8"
        ct = info.get("headers", {}).get("Content-Type", "")
        m = re.search(r"charset=([\w-]+)", ct, re.I)
        if m:
            enc = m.group(1)
        return info, raw.decode(enc, errors="replace")


def decode_b64_embed(value):
    if not value:
        return ""
    try:
        raw = base64.b64decode(value).decode("utf-8")
    except Exception:
        try:
            raw = base64.b64decode(value).decode("utf-8", errors="replace")
        except Exception:
            return ""
    return html_mod.unescape(raw)


def iframe_srcs(fragment):
    return re.findall(r"<iframe\b[^>]*\bsrc=[\"']([^\"']+)[\"']", fragment, re.I)


def unescape_url(u):
    return html_mod.unescape(u).replace("&amp;", "&").strip()


def parse_go_link(doc):
    m = re.search(r"data-go-continue\s+href=[\"']([^\"']+)[\"']", doc, re.I)
    if not m:
        m = re.search(r"class=\"[^\"]*ay-go-continue[^\"]*\"[^>]*href=[\"']([^\"']+)[\"']", doc, re.I)
    return unescape_url(m.group(1)) if m else None


def find_post_go(doc):
    m = re.search(r"href=[\"'](https?://[^\"']*/go/[^\"']+/watch/)[\"']", doc, re.I)
    if not m:
        m = re.search(r"href=[\"'](https?://[^\"']*/go/[^\"']+/download/)[\"']", doc, re.I)
    return unescape_url(m.group(1)) if m else None


def parse_watch_servers(doc):
    servers = []
    for m in re.finditer(r"<button\b[^>]*class=\"[^\"]*ay-server-button[^\"]*\"([^>]*)>(.*?)</button>",
                         doc, re.I | re.S):
        attrs, inner = m.group(1), m.group(2)
        url_m = re.search(r"data-server-url=[\"']([^\"']*)[\"']", attrs, re.I)
        emb_m = re.search(r"data-server-embed=[\"']([^\"']*)[\"']", attrs, re.I)
        label_m = re.search(r"<span>(.*?)</span>", inner, re.S)
        label = html_mod.unescape(re.sub(r"<[^>]+>", "", label_m.group(1))).strip() if label_m else ""
        embed_html = decode_b64_embed(emb_m.group(1)) if emb_m else ""
        srcs = iframe_srcs(embed_html)
        servers.append({
            "name": label,
            "url": unescape_url(url_m.group(1)) if url_m else (srcs[0] if srcs else ""),
            "iframe_src": srcs[0] if srcs else "",
            "embed_html": embed_html,
        })
    if not servers:
        m = re.search(r"data-initial-url=[\"']([^\"']+)[\"']", doc, re.I)
        if m:
            servers.append({"name": "سيرفر 1", "url": unescape_url(m.group(1)),
                            "iframe_src": "", "embed_html": ""})
    return servers


def parse_download_servers(doc):
    out = []
    for m in re.finditer(r"<a\b[^>]*class=\"[^\"]*ay-download-server[^\"]*\"([^>]*)>(.*?)</a>",
                         doc, re.I | re.S):
        attrs, inner = m.group(1), m.group(2)
        href = re.search(r"\bhref=[\"']([^\"']+)[\"']", attrs, re.I)
        label = re.search(r"<span>(.*?)</span>", inner, re.S)
        out.append({
            "name": html_mod.unescape(re.sub(r"<[^>]+>", "", label.group(1))).strip() if label else "",
            "url": unescape_url(href.group(1)) if href else "",
            "hidden": bool(re.search(r"\bhidden\b", attrs, re.I)),
        })
    return out


def parse_live_embed(doc):
    proxies = []
    for u in re.findall(r"https?://[^\s\"'<>]+/proxy\.php\?url=[^\s\"'<>]+", doc, re.I):
        u = unescape_url(u).rstrip("\"';&")
        proxies.append(u)
    upstream = []
    for p in proxies:
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(p).query)
        if "url" in qs:
            upstream.append(qs["url"][0].rstrip("\"';&"))
    direct = []
    for u in re.findall(r"https?://[^\s\"'<>]+\.m3u8[^\s\"'<>]*", doc, re.I):
        u = unescape_url(u).rstrip("\"';&")
        if "proxy.php" not in u:
            direct.append(u)
    return {"proxy_urls": list(dict.fromkeys(proxies)),
            "upstream_urls": list(dict.fromkeys(upstream + direct))}


def parse_live_channels(doc):
    out = []
    for m in re.finditer(r"href=[\"'](https?://aloytv\.video/live/[^/\"'?#]+/?)[\"'][^>]*>(.*?)</a>",
                         doc, re.I | re.S):
        url, inner = m.group(1), m.group(2)
        title = re.search(r"ay-card-title[\"'][^>]*>(.*?)</h3>", inner, re.S)
        name = html_mod.unescape(re.sub(r"<[^>]+>", "", title.group(1))).strip() if title else url.rstrip("/").split("/")[-1]
        out.append({"name": name, "url": url})
    return list({c["url"]: c for c in out}.values())


def parse_content_links(doc):
    urls = re.findall(r"href=[\"'](https?://aloytv\.video/(?:series|film)-[a-z0-9-]+/?)[\"']", doc, re.I)
    return list(dict.fromkeys(urls))


def slug_from_post(url):
    m = re.match(r"https?://aloytv\.video/(?:[^/]+/)?((?:series|film)-[^/]+)/?", url, re.I)
    return m.group(1) if m else url.rstrip("/").split("/")[-1]


def check_live(client, url):
    info = client.request(url, method="HEAD")
    code = info["status"]
    ct = info["headers"].get("Content-Type", "")
    length = info["headers"].get("Content-Length", "")
    if code in (405, 403, 0) or not ct:
        info = client.request(url, method="GET", headers={"Range": "bytes=0-0"})
        code = info["status"]
        ct = info["headers"].get("Content-Type", "")
        body = info.get("body", b"")
    else:
        body = b""
    segments = None
    if ".m3u8" in url.lower() or "m3u8" in ct.lower() or b"#EXTM3U" in body[:512]:
        pl = client.request(url, method="GET")
        text = pl.get("body", b"").decode("utf-8", errors="replace")
        segments = len(re.findall(r"^[^#\s].+$", text, re.M))
        if "#EXTM3U" not in text:
            segments = None
    return {"url": url, "status": code, "content_type": ct,
            "content_length": length, "m3u8_segments": segments,
            "alive": code == 200 and (segments is None or segments > 0)}


PACKED_RE = re.compile(r"\}\('(.*?)',\s*(\d+),\s*(\d+),\s*'(.*?)'\.split\('\|'\)", re.S)
DEAD_MARKERS = ("video removed", "file not found", "file was deleted", "not found</title>",
                "video not found", "has been removed", "file is no longer available")


def _unbase(word, base):
    digits = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    n = 0
    for ch in word:
        v = digits.find(ch)
        if v < 0 or v >= base:
            return -1
        n = n * base + v
    return n


def _unpack(p, a, k):
    def sub(m):
        i = _unbase(m.group(), a)
        return k[i] if 0 <= i < len(k) and k[i] else m.group()
    return re.sub(r"\b\w+\b", sub, p)


def extract_stream(client, url, referer=BASE + "/", depth=0):
    """Open an embed page and pull the real m3u8/mp4 (packed JS, base64, nested iframe)."""
    info, doc = client.text(url, headers={"Referer": referer})
    if info["status"] != 200:
        return None, f"HTTP {info['status']}"
    low = doc[:4000].lower()
    if any(m in low for m in DEAD_MARKERS):
        return None, "removed"
    doc = doc.replace("\\/", "/")
    allt = doc
    for m in PACKED_RE.finditer(doc):
        try:
            allt += "\n" + _unpack(m.group(1), int(m.group(2)), m.group(4).split("|"))
        except Exception:
            pass
    for pat in (r"https?://[^\"'\s\\<>]+?\.m3u8[^\"'\s\\<>]*",
                r"https?://[^\"'\s\\<>]+?\.mpd[^\"'\s\\<>]*",
                r"(?:https?:)?//[^\"'\s\\<>]+?\.mp4(?![a-z])[^\"'\s\\<>]*"):
        f = re.search(pat, allt, re.I)
        if f:
            u = f.group()
            return ("https:" + u if u.startswith("//") else u), "ok"
    if depth < 2:
        for src in iframe_srcs(doc):
            src = urllib.parse.urljoin(url, unescape_url(src))
            if src.startswith("http") and src != url:
                r, why = extract_stream(client, src, url, depth + 1)
                if r:
                    return r, why
    return None, "no-stream"


def probe_server(client, url):
    """Real check: the embed must yield a stream that answers with video data."""
    if not url:
        return {"url": url, "alive": False, "reason": "empty"}
    if re.search(r"\.(m3u8|mp4|mpd)(\?|$)", url, re.I):
        c = check_live(client, url)
        c["reason"] = "direct"
        c["stream"] = url
        return c
    stream, why = extract_stream(client, url)
    if not stream:
        return {"url": url, "alive": False, "reason": why, "stream": None}
    c = check_live(client, stream) if ".m3u8" in stream else None
    if c is None:
        r = client.request(stream, headers={"Range": "bytes=0-1", "Referer": url})
        ok = r["status"] in (200, 206) and "text/html" not in r["headers"].get("Content-Type", "")
        c = {"status": r["status"], "alive": ok, "m3u8_segments": None}
    c.update({"url": url, "stream": stream, "reason": why if c["alive"] else "stream-dead"})
    return c


def probe_download(client, url):
    info, doc = client.text(url)
    low = doc[:6000].lower()
    alive = info["status"] == 200 and not any(m in low for m in DEAD_MARKERS)
    return {"url": url, "status": info["status"], "alive": alive,
            "reason": "ok" if alive else ("removed" if info["status"] == 200 else f"HTTP {info['status']}")}


def resolve_vod(client, url):
    info, doc = client.text(url)
    result = {"source": url, "title": "", "go_link": None,
              "watch_page": None, "watch_servers": [], "download_page": None,
              "download_servers": [], "live": None}
    tm = re.search(r"<title>(.*?)</title>", doc, re.I | re.S)
    if tm:
        result["title"] = html_mod.unescape(tm.group(1)).strip()

    if "/go/" in url:
        cont = parse_go_link(doc)
        result["go_link"] = cont
        if cont:
            _, d2 = client.text(cont)
            result["watch_page"] = cont
            result["watch_servers"] = parse_watch_servers(d2)
        return result

    if "/watch/" in url and "/servers/" in url:
        result["watch_page"] = url
        result["watch_servers"] = parse_watch_servers(doc)
        return result

    if "/download/" in url:
        result["download_page"] = url
        result["download_servers"] = parse_download_servers(doc)
        return result

    if "/live/" in url:
        frames = [unescape_url(u) for u in re.findall(r"<iframe\b[^>]*\bsrc=[\"']([^\"']+)[\"']", doc, re.I)]
        embed_url = next((u for u in frames if "aloytv" in u or "m3u8" in u or "live" in u), "")
        if embed_url:
            _, edoc = client.text(embed_url)
            result["live"] = {"embed": embed_url, **parse_live_embed(edoc)}
        return result

    slug = slug_from_post(url)
    wurl = f"{BASE}/watch/{slug}/servers/"
    wi, wdoc = client.text(wurl)
    if wi["status"] == 200:
        result["watch_page"] = wurl
        result["watch_servers"] = parse_watch_servers(wdoc)
    go = find_post_go(doc) if not result["watch_servers"] else None
    if go:
        result["go_link"] = go
        gi, gdoc = client.text(go)
        cont = parse_go_link(gdoc)
        result["watch_page"] = cont
        if cont:
            _, d2 = client.text(cont)
            result["watch_servers"] = parse_watch_servers(d2)
    if not result["watch_servers"]:
        direct = re.search(r"data-initial-url=[\"']([^\"']+)[\"']", doc, re.I)
        if direct:
            result["watch_servers"] = parse_watch_servers(doc)
    dl_url = f"{BASE}/download/{slug}/"
    di, ddoc = client.text(dl_url)
    if di["status"] == 200:
        result["download_page"] = dl_url
        result["download_servers"] = parse_download_servers(ddoc)
    return result


def write_m3u(path, items):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    lines = ["#EXTM3U"]
    for it in items:
        name = it.get("name", it.get("url", "")).replace("\n", " ")
        lines.append(f"#EXTINF:-1,{name}")
        lines.append(it["url"])
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")


def selftest():
    b64 = base64.b64encode(b'<iframe src="https://1vid.xyz/embed-abc.html"></iframe>').decode()
    assert iframe_srcs(decode_b64_embed(b64)) == ["https://1vid.xyz/embed-abc.html"]
    sample = ('<button class="ay-server-button is-active" data-server-url="https://a.test/e/1" '
              f'data-server-embed="{b64}"><span>سيرفر 1</span><b>▶</b></button>')
    srv = parse_watch_servers(sample)
    assert len(srv) == 1 and srv[0]["url"] == "https://a.test/e/1" and srv[0]["name"] == "سيرفر 1"
    assert parse_go_link('<a class="ay-go-continue" href="https://x.test/watch/a/servers/" hidden>') == \
        "https://x.test/watch/a/servers/"
    live_doc = ("<script>file:'https://live.aloytv.com/proxy.php?url="
                "https://cdn.test/live/index.m3u8&amp;token=1'</script>")
    lv = parse_live_embed(live_doc)
    assert lv["upstream_urls"] == ["https://cdn.test/live/index.m3u8"]
    assert slug_from_post("https://aloytv.video/series-dexter-s5-e1/") == "series-dexter-s5-e1"
    assert len(parse_content_links('<a href="https://aloytv.video/series-dexter-s5-e1/">x</a>')) == 1
    assert parse_live_channels('<a href="https://aloytv.video/live/?feed=rss2">x</a>') == []
    packed = "eval(function(p,a,c,k,e,d){}('0 1',2,2,'file|https://h.test/a.m3u8'.split('|'),0,{}))"
    m = PACKED_RE.search(packed)
    assert "https://h.test/a.m3u8" in _unpack(m.group(1), int(m.group(2)), m.group(4).split("|"))
    assert not re.search(r"(?:https?:)?//[^\"'\s\\<>]+?\.mp4(?![a-z])", "https://www.mp4upload.com/x")
    print("SELFTEST PASS")


def main():
    ap = argparse.ArgumentParser(description="Extract AlooyTV watch/download/live streams")
    ap.add_argument("url", nargs="?", help="aloytv.video URL (post, /go/, /watch/, /download/, /live/)")
    ap.add_argument("--crawl-live", action="store_true", help="Enumerate all live channels + m3u8")
    ap.add_argument("--crawl-content", action="store_true", help="Enumerate posts and extract all server URLs")
    ap.add_argument("--check", action="store_true", help="Liveness-check every discovered URL")
    ap.add_argument("--pages", type=int, default=3, help="Archive pages to read with --crawl-content")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--out", default="findings")
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args()

    if args.selftest:
        selftest()
        return 0
    if not args.url and not args.crawl_live and not args.crawl_content:
        ap.error("provide a URL or --crawl-live / --crawl-content")

    os.makedirs(args.out, exist_ok=True)
    client = Client(log_path=os.path.join(args.out, "requests.log"))
    result = {}

    if args.url:
        result["target"] = resolve_vod(client, args.url)
        if args.check:
            links = [s["url"] for s in result["target"]["watch_servers"] if s["url"]]
            links += [d["url"] for d in result["target"]["download_servers"] if d["url"]]
            if result["target"]["live"]:
                links += result["target"]["live"]["upstream_urls"]
            t = result["target"]
            with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
                checks = list(ex.map(lambda s: probe_server(client, s["url"]), t["watch_servers"]))
                checks += list(ex.map(lambda d: probe_download(client, d["url"]),
                                      [d for d in t["download_servers"] if d["url"]]))
                if t["live"]:
                    checks += list(ex.map(lambda u: check_live(client, u), t["live"]["upstream_urls"]))
            t["checks"] = checks

    if args.crawl_live:
        _, doc = client.text(f"{BASE}/live/")
        channels = parse_live_channels(doc)
        cats = sorted(set(re.findall(r"href=[\"'](https?://aloytv\.video/live-category/[^/\"'?#]+/)[\"']", doc, re.I)))
        for cu in cats:
            channels += parse_live_channels(client.text(cu)[1])
        channels = list({c["url"]: c for c in channels}.values())
        def do_ch(ch):
            _, cdoc = client.text(ch["url"])
            frames = [unescape_url(u) for u in re.findall(r"<iframe\b[^>]*\bsrc=[\"']([^\"']+)[\"']", cdoc, re.I)]
            embed = next((u for u in frames if "aloytv" in u or "m3u8" in u), "")
            lv = parse_live_embed(client.text(embed)[1]) if embed else {"proxy_urls": [], "upstream_urls": []}
            out = {**ch, "embed": embed, **lv}
            if args.check:
                out["checks"] = [check_live(client, u) for u in lv["upstream_urls"]]
            return out
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            result["live_channels"] = list(ex.map(do_ch, channels))
        m3u = []
        for ch in result["live_channels"]:
            for u in ch["upstream_urls"]:
                m3u.append({"name": ch["name"], "url": u})
        write_m3u(os.path.join(args.out, "live.m3u8"), m3u)

    if args.crawl_content:
        start = (args.url or f"{BASE}/all-content/").rstrip("/") + "/"
        posts = []
        for pg in range(1, max(1, args.pages) + 1):
            pinfo, doc = client.text(start if pg == 1 else f"{start}page/{pg}/")
            if pinfo["status"] != 200:
                break
            new = [p for p in parse_content_links(doc) if p not in posts]
            if not new:
                break
            posts += new
        def do_post(u):
            item = resolve_vod(client, u)
            if args.check:
                item["checks"] = [probe_server(client, s["url"]) for s in item["watch_servers"][:4]]
            return item
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            result["content"] = list(ex.map(do_post, posts))
        m3u = []
        for item in result["content"]:
            dead = {c["url"] for c in item.get("checks", []) if not c["alive"]}
            for s in item["watch_servers"]:
                if s["url"] and s["url"] not in dead:
                    m3u.append({"name": f"{item['title']} | {s['name']}", "url": s["url"]})
        write_m3u(os.path.join(args.out, "vod.m3u8"), m3u)

    out_json = os.path.join(args.out, "result.json")
    with open(out_json, "w", encoding="utf-8") as fh:
        json.dump(result, fh, ensure_ascii=False, indent=2)

    if args.url:
        t = result["target"]
        print(f"TITLE: {t['title']}")
        print("WATCH SERVERS:")
        for s in t["watch_servers"]:
            print(f"  [{s['name']}] {s['iframe_src'] or s['url']}")
        print("DOWNLOAD SERVERS:")
        for d in t["download_servers"]:
            print(f"  [{d['name']}] {d['url']}")
        if t["live"]:
            for u in t["live"]["upstream_urls"]:
                print(f"  LIVE: {u}")
        if "checks" in t:
            ok = sum(1 for c in t["checks"] if c["alive"])
            print(f"CHECKS: {ok}/{len(t['checks'])} alive")
            for c in t["checks"]:
                print(f"  {'OK  ' if c['alive'] else 'DEAD'} {c.get('reason', '')[:12]:12} {c['url']}")
    if args.crawl_live:
        print(f"LIVE CHANNELS: {len(result['live_channels'])} -> {args.out}/live.m3u8")
        for ch in result["live_channels"]:
            st = ""
            if "checks" in ch:
                st = " alive=" + ",".join(str(c["alive"]) for c in ch["checks"])
            print(f"  {ch['name']}: {len(ch['upstream_urls'])} stream(s){st}")
    if args.crawl_content:
        print(f"CONTENT ITEMS: {len(result['content'])} -> {args.out}/vod.m3u8")
        if args.check:
            alive = sum(1 for i in result["content"] for c in i.get("checks", []) if c["alive"])
            total = sum(len(i.get("checks", [])) for i in result["content"])
            print(f"CHECKED (first 4 servers per item): {alive}/{total} alive")
    print(f"JSON: {out_json} | LOG: {os.path.join(args.out, 'requests.log')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())