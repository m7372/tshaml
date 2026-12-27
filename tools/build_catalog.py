#!/usr/bin/env python3
"""Build compact live catalog for الأميري شامل from saved source dumps.

Inputs (not in repo): albasha/catalog-live.json, matchnow/matchnow-all.json
Output: app/src/main/assets/catalog.json  (compact arrays, no logos to stay light)
Channel row: [name, url, groupIndex, headerIndex]
"""
import json, os, re, sys
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALBASHA = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/workspace/projects/albasha/catalog-live.json")
MATCHNOW = sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser("~/workspace/projects/matchnow/matchnow-all.json")
OUT = os.path.join(ROOT, "app/src/main/assets/catalog.json")

sources = [{"id": "basha", "name": "الباشا"}, {"id": "matchnow", "name": "Match NOW"}, {"id": "dax", "name": "DAX"}]
groups, gidx = [], {}
headers, hidx = [{}], {json.dumps({}, sort_keys=True): 0}
channels, seen = [], set()

def group(src, name):
    key = (src, name or "عام")
    if key not in gidx:
        gidx[key] = len(groups)
        groups.append({"s": src, "n": key[1]})
    return gidx[key]

def header(h):
    h = {k: v.strip() for k, v in h.items() if v and v.strip()}
    key = json.dumps(h, sort_keys=True, ensure_ascii=False)
    if key not in hidx:
        hidx[key] = len(headers)
        headers.append(h)
    return hidx[key]

def add(name, url, src, grp, hdr):
    url = (url or "").strip()
    if not url.startswith(("http://", "https://")) or url in seen:
        return
    seen.add(url)
    channels.append([(name or "قناة").strip()[:80], url, group(src, grp), header(hdr)])

d = json.load(open(ALBASHA, encoding="utf-8"))
for c in d["channels"]:
    hdr = {}
    if c.get("user_agent", "").strip():
        hdr["User-Agent"] = c["user_agent"]
    if c.get("refrens"):
        hdr["Referer"] = c["refrens"]
    if c.get("origin"):
        hdr["Origin"] = c["origin"]
    if c.get("cookie"):
        hdr["Cookie"] = c["cookie"]
    add(c.get("name"), c.get("url"), 0, c.get("group_title"), hdr)

m = json.load(open(MATCHNOW, encoding="utf-8"))
for i, c in enumerate(m.get("channels", [])):
    url = c.get("url", "")
    host = urlparse(url).hostname or "matchnow"
    seg = [s for s in urlparse(url).path.split("/") if s and not re.fullmatch(r"[0-9a-fA-F-]{16,}", s)]
    name = "Match NOW " + (seg[-2] if len(seg) > 1 else host.split(".")[0]) + " " + str(i + 1)
    add(name, url, 1, "Match NOW " + ("AE" if c.get("group") == "channelsAE" else "AY"), {})

catalog = {
    "config": {
        "updatesUrl": "https://raw.githubusercontent.com/m7372/tshaml/main/updates.json",
        "defaultUA": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36",
    },
    "sources": sources,
    "groups": groups,
    "headers": headers,
    "channels": channels,
}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(catalog, f, ensure_ascii=False, separators=(",", ":"))
print("channels", len(channels), "groups", len(groups), "headerSets", len(headers), "bytes", os.path.getsize(OUT))
