package com.mh.amirishamel;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * مصدر الوي TV (aloytv.video): أفلام ومسلسلات للترفيه + قنوات مباشرة.
 * القوائم من WordPress REST (خفيفة) مع بوسترات 200x300، والسيرفرات من صفحة
 * /watch/&lt;slug&gt;/servers/ مباشرة بطلب واحد بدل سلسلة /go/.
 */
public final class Aloy {
    public static final String ID = "aloytv";
    public static final String NAME = "الوي TV";
    public static final String BASE = "https://aloytv.video";
    private static final String API = BASE + "/wp-json/wp/v2";
    private static final long LIST_MS = 5L * 24 * 3600 * 1000;
    private static final long SHORT_MS = 6L * 3600 * 1000;

    /** سيرفرات تعمل مع Extractor أولًا، والمعروفة بأنها تحتاج JS أو محظورة في الأخير. */
    private static final String[] GOOD_HOSTS = {"1vid", "vidspeed", "uqload", "vidmoly", "smoothpre",
            "vidhide", "byse", "vidara", "mixdrop", "dood", "playmogo", "streamwish", "filemoon"};
    private static final String[] BAD_HOSTS = {"hgcloud", "cybervynx", "voe.", "listeamed", "do7go",
            "veev", "mp4upload"};

    private static File dir;

    private Aloy() { }

    public static void init(Context c) {
        if (dir != null) return;
        dir = new File(c.getCacheDir(), "aloy");
        dir.mkdirs();
    }

    public static boolean isAloyUrl(String u) {
        String h = host(u);
        return h.equals("aloytv.video") || h.endsWith(".aloytv.video");
    }

    /** رابط صفحة عمل (فيلم/حلقة) وليس صفحة مشغل خارجي. */
    public static boolean isPostUrl(String u) {
        if (!isAloyUrl(u)) return false;
        return slugOf(u).matches("(?i)(film|series)-[^/]+");
    }

    // ------------------------------------------------------------------ network + cache

    private static Map<String, String> headers(String referer) {
        Map<String, String> h = new HashMap<>();
        h.put("User-Agent", Api.BROWSER_UA);
        if (referer != null) h.put("Referer", referer);
        return h;
    }

    static String get(String url, long ttl, boolean force) throws Exception {
        File f = (dir == null || ttl <= 0) ? null : new File(dir, md5(url));
        if (!force && f != null && f.exists() && System.currentTimeMillis() - f.lastModified() < ttl) {
            return read(f);
        }
        try {
            String body = Api.fetch(url, headers(BASE + "/"));
            if (f != null && body.length() > 0) {
                try (OutputStream o = new FileOutputStream(f)) {
                    o.write(body.getBytes(StandardCharsets.UTF_8));
                } catch (Exception ignored) { }
            }
            return body;
        } catch (Exception e) {
            if (f != null && f.exists()) return read(f);
            throw e;
        }
    }

    private static String read(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }

    private static String md5(String s) {
        try {
            byte[] d = MessageDigest.getInstance("MD5").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder();
            for (byte x : d) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) { return String.valueOf(s.hashCode()); }
    }

    static String host(String u) {
        try {
            String h = new java.net.URI(u).getHost();
            return h == null ? "" : h.toLowerCase().replaceFirst("^www\\.", "");
        } catch (Exception e) { return ""; }
    }

    static String slugOf(String u) {
        if (u == null) return "";
        String p = u;
        int hash = p.indexOf('#');
        if (hash >= 0) p = p.substring(0, hash);
        int q = p.indexOf('?');
        if (q >= 0) p = p.substring(0, q);
        p = p.replaceFirst("^https?://[^/]+", "");
        String[] parts = p.split("/");
        for (int i = parts.length - 1; i >= 0; i--) if (!parts[i].isEmpty()) return parts[i];
        return "";
    }

    private static String text(JSONObject o, String k) {
        Object v = o.opt(k);
        if (v instanceof JSONObject) return A2.stripTags(((JSONObject) v).optString("rendered"));
        return v == null ? "" : A2.stripTags(String.valueOf(v));
    }

    // ------------------------------------------------------------------ categories

    /** أقسام الموقع مصنّفة: أفلام / مسلسلات (بالاسم حتى لا تنكسر عند إضافة أقسام جديدة). */
    private static String catIds(String type, boolean force) throws Exception {
        JSONArray all = new JSONArray();
        for (int page = 1; page <= 3; page++) {
            String body;
            try {
                body = get(API + "/categories?per_page=100&page=" + page + "&_fields=id,name,count", LIST_MS, force);
            } catch (Exception e) { if (page == 1) throw e; break; }
            JSONArray arr = new JSONArray(body);
            for (int i = 0; i < arr.length(); i++) all.put(arr.get(i));
            if (arr.length() < 100) break;
        }
        StringBuilder ids = new StringBuilder();
        for (int i = 0; i < all.length(); i++) {
            JSONObject c = all.getJSONObject(i);
            String n = c.optString("name").replace("أ", "ا").replace("إ", "ا");
            if (c.optInt("count") <= 0) continue;
            boolean movie = n.startsWith("افلام") || n.startsWith("فيلم");
            boolean series = n.startsWith("مسلسلات") || n.startsWith("انمي") || n.contains("TV Shows");
            if (("movies".equals(type) && movie) || ("series".equals(type) && series)) {
                if (ids.length() > 0) ids.append(',');
                ids.append(c.optInt("id"));
            }
        }
        return ids.toString();
    }

    /** بوسترات صغيرة 200x300 (≈20KB بدل 250KB) لتوفير البيانات. */
    private static Map<Integer, String> posters(List<Integer> mediaIds, boolean force) {
        Map<Integer, String> out = new HashMap<>();
        if (mediaIds.isEmpty()) return out;
        StringBuilder inc = new StringBuilder();
        for (Integer id : mediaIds) {
            if (id == null || id <= 0) continue;
            if (inc.length() > 0) inc.append(',');
            inc.append(id);
        }
        if (inc.length() == 0) return out;
        try {
            JSONArray arr = new JSONArray(get(API + "/media?per_page=100&include=" + inc
                    + "&_fields=id,source_url,media_details.sizes.medium.source_url", LIST_MS, force));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject m = arr.getJSONObject(i);
                String src = m.optString("source_url");
                JSONObject md = m.optJSONObject("media_details");
                JSONObject sz = md == null ? null : md.optJSONObject("sizes");
                JSONObject med = sz == null ? null : sz.optJSONObject("medium");
                if (med != null && !med.optString("source_url").isEmpty()) src = med.optString("source_url");
                out.put(m.optInt("id"), Extractor.encodeUrl(src));
            }
        } catch (Exception ignored) { }
        return out;
    }

    // ------------------------------------------------------------------ entertainment

    /** كل صفحات قائمة REST (100 لكل صفحة) بالتوازي، 4 طلبات في نفس الوقت. */
    private static List<JSONObject> allPages(final String base, final boolean force) throws Exception {
        final int MAX = 40, PAR = 4;
        List<JSONObject> out = new ArrayList<>();
        JSONArray first = new JSONArray(get(base + "&page=1", LIST_MS, force));
        for (int i = 0; i < first.length(); i++) out.add(first.getJSONObject(i));
        if (first.length() < 100) return out;
        java.util.concurrent.ExecutorService ex = java.util.concurrent.Executors.newFixedThreadPool(PAR);
        try {
            int page = 2;
            boolean done = false;
            while (!done && page <= MAX) {
                List<java.util.concurrent.Future<String>> fs = new ArrayList<>();
                for (int k = 0; k < PAR && page <= MAX; k++, page++) {
                    final int pg = page;
                    fs.add(ex.submit(() -> get(base + "&page=" + pg, LIST_MS, force)));
                }
                for (java.util.concurrent.Future<String> f : fs) {
                    JSONArray arr;
                    try { arr = new JSONArray(f.get()); } catch (Exception e) { done = true; continue; }
                    if (done) continue;
                    for (int i = 0; i < arr.length(); i++) out.add(arr.getJSONObject(i));
                    if (arr.length() < 100) done = true;
                }
            }
        } finally { ex.shutdownNow(); }
        return out;
    }

    private static Map<Integer, String> postersAll(List<Integer> media, final boolean force) {
        Map<Integer, String> img = new java.util.concurrent.ConcurrentHashMap<>();
        java.util.concurrent.ExecutorService ex = java.util.concurrent.Executors.newFixedThreadPool(4);
        try {
            List<java.util.concurrent.Future<?>> fs = new ArrayList<>();
            for (int from = 0; from < media.size(); from += 100) {
                final List<Integer> part = media.subList(from, Math.min(media.size(), from + 100));
                fs.add(ex.submit(() -> img.putAll(posters(part, force))));
            }
            for (java.util.concurrent.Future<?> f : fs) { try { f.get(); } catch (Exception ignored) { } }
        } finally { ex.shutdownNow(); }
        return img;
    }

    private static String seriesTitle(String n) {
        n = n.replaceAll("\\s+اون\\s*لاين$", "").trim();
        return (n.startsWith("مسلسل") || n.startsWith("انمي") || n.startsWith("برنامج")) ? n : ("مسلسل " + n);
    }

    /** قائمة الترفيه بنفس شكل بطاقات A2: {title,img,u}. كل أفلام ومسلسلات الموقع، الأحدث أولًا. */
    public static JSONArray entList(String type, boolean force) throws Exception {
        return "series".equals(type) ? seriesList(force) : movieList(force);
    }

    private static JSONArray movieList(boolean force) throws Exception {
        String cats = catIds("movies", force);
        if (cats.isEmpty()) throw new IOException("تعذر جلب أقسام الوي TV");
        List<JSONObject> posts = allPages(API + "/posts?per_page=100&categories=" + cats
                + "&_fields=id,title,link,featured_media", force);
        LinkedHashMap<Integer, JSONObject> picked = new LinkedHashMap<>();
        for (JSONObject p : posts) {
            if (!slugOf(p.optString("link")).startsWith("film-")) continue;
            picked.putIfAbsent(p.optInt("id"), p);
        }
        List<Integer> media = new ArrayList<>();
        for (JSONObject p : picked.values()) media.add(p.optInt("featured_media"));
        Map<Integer, String> img = postersAll(media, force);
        JSONArray out = new JSONArray();
        for (JSONObject p : picked.values()) {
            String title = text(p, "title").replaceAll("\\s+اون\\s*لاين$", "").trim();
            String link = p.optString("link");
            if (title.isEmpty() || link.isEmpty()) continue;
            JSONObject o = new JSONObject();
            o.put("title", title);
            String im = img.get(p.optInt("featured_media"));
            o.put("img", im == null ? "" : im);
            o.put("u", link);
            out.put(o);
        }
        return out;
    }

    /**
     * كل المسلسلات من تصنيف series (الأحدث أولًا). البوستر من آخر حلقة منزّلة،
     * نجيبه من آخر 500 حلقة؛ الباقي يظهر بالحروف الأولى بدل صورة لتوفير البيانات.
     */
    private static JSONArray seriesList(boolean force) throws Exception {
        List<JSONObject> terms = allPages(API + "/series?per_page=100&orderby=id&order=desc&hide_empty=true"
                + "&_fields=id,name,link", force);
        Map<Integer, Integer> mediaOf = new HashMap<>();
        Map<Integer, String> epLink = new HashMap<>();
        LinkedHashMap<Integer, Boolean> recent = new LinkedHashMap<>();
        try {
            String cats = catIds("series", force);
            if (!cats.isEmpty()) {
                for (int page = 1; page <= 5; page++) {
                    JSONArray arr;
                    try {
                        arr = new JSONArray(get(API + "/posts?per_page=100&page=" + page + "&categories=" + cats
                                + "&_fields=id,link,featured_media,series", LIST_MS, force));
                    } catch (Exception e) { break; }
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject p = arr.getJSONObject(i);
                        JSONArray sr = p.optJSONArray("series");
                        int sid = sr != null && sr.length() > 0 ? sr.optInt(0) : 0;
                        if (sid <= 0 || mediaOf.containsKey(sid)) continue;
                        mediaOf.put(sid, p.optInt("featured_media"));
                        epLink.put(sid, p.optString("link"));
                        recent.put(sid, true);
                    }
                    if (arr.length() < 100) break;
                }
            }
        } catch (Exception ignored) { }
        Map<Integer, String> img = postersAll(new ArrayList<>(mediaOf.values()), force);
        Map<Integer, JSONObject> byId = new LinkedHashMap<>();
        for (JSONObject t : terms) byId.putIfAbsent(t.optInt("id"), t);
        // المسلسلات اللي نزلت لها حلقات مؤخرًا أولًا، ثم الباقي حسب الأحدث إضافة
        List<Integer> order = new ArrayList<>();
        for (Integer sid : recent.keySet()) if (byId.containsKey(sid)) order.add(sid);
        for (Integer sid : byId.keySet()) if (!recent.containsKey(sid)) order.add(sid);
        JSONArray out = new JSONArray();
        for (Integer sid : order) {
            JSONObject t = byId.get(sid);
            String name = A2.stripTags(t.optString("name"));
            String link = epLink.containsKey(sid) ? epLink.get(sid) : t.optString("link");
            if (name.isEmpty() || link.isEmpty()) continue;
            JSONObject o = new JSONObject();
            o.put("title", seriesTitle(name));
            Integer m = mediaOf.get(sid);
            String im = m == null ? null : img.get(m);
            o.put("img", im == null ? "" : im);
            o.put("u", link + "#sid=" + sid);
            out.put(o);
        }
        return out;
    }

    /** تفاصيل عمل بنفس شكل A2.entDetail: direct/watch/episodes/page/referer. */
    public static JSONObject entDetail(String type, String u, boolean force) throws Exception {
        if (!isAloyUrl(u)) throw new IOException("رابط الوي TV غير صالح");
        String link = u;
        int sid = 0;
        int hash = u.indexOf("#sid=");
        if (hash >= 0) {
            link = u.substring(0, hash);
            try { sid = Integer.parseInt(u.substring(hash + 5).trim()); } catch (Exception ignored) { }
        }
        JSONObject out = new JSONObject();
        out.put("title", "");
        out.put("direct", new JSONArray());
        out.put("page", link);
        out.put("referer", BASE + "/");
        JSONArray watch = new JSONArray();
        JSONArray episodes = new JSONArray();
        if ("series".equals(type)) {
            if (sid <= 0) sid = seriesIdOf(link, force);
            if (sid > 0) episodes = episodes(sid, force);
        }
        if (episodes.length() == 0) {
            for (String[] s : servers(link)) watch.put(s[1]);
        }
        out.put("watch", watch);
        out.put("episodes", episodes);
        if (watch.length() == 0 && episodes.length() == 0) out.put("error", "لا توجد سيرفرات لهذا العمل في الوي TV حاليًا");
        return out;
    }

    private static int seriesIdOf(String link, boolean force) {
        try {
            JSONArray arr = new JSONArray(get(API + "/posts?slug=" + Api.enc(slugOf(link)) + "&_fields=series",
                    SHORT_MS, force));
            if (arr.length() > 0) {
                JSONArray s = arr.getJSONObject(0).optJSONArray("series");
                if (s != null && s.length() > 0) return s.optInt(0);
            }
        } catch (Exception ignored) { }
        return 0;
    }

    private static final Pattern EP_SLUG = Pattern.compile("-e(\\d{1,4})(?:-|$)");
    private static final Pattern SEASON_SLUG = Pattern.compile("-s(\\d{1,3})-e\\d");
    private static final Pattern EP_TITLE = Pattern.compile("الحلقة\\s*(\\d{1,4})");

    /** كل حلقات المسلسل مرتبة بالموسم ثم رقم الحلقة. */
    static JSONArray episodes(int sid, boolean force) throws Exception {
        TreeMap<Integer, JSONObject> byKey = new TreeMap<>();
        int extra = 900000;
        for (int page = 1; page <= 4; page++) {
            JSONArray arr;
            try {
                arr = new JSONArray(get(API + "/posts?per_page=100&page=" + page + "&series=" + sid
                        + "&_fields=title,link", SHORT_MS, force));
            } catch (Exception e) { if (page == 1) throw e; break; }
            for (int i = 0; i < arr.length(); i++) {
                JSONObject p = arr.getJSONObject(i);
                String link = p.optString("link");
                String slug = slugOf(link);
                String title = text(p, "title");
                int n = -1;
                Matcher em = EP_SLUG.matcher(slug);
                if (em.find()) n = Integer.parseInt(em.group(1));
                else {
                    Matcher tm = EP_TITLE.matcher(title);
                    if (tm.find()) n = Integer.parseInt(tm.group(1));
                }
                Matcher sm = SEASON_SLUG.matcher(slug);
                int season = sm.find() ? Integer.parseInt(sm.group(1)) : 0;
                int key = n > 0 ? season * 10000 + n : extra++;
                if (byKey.containsKey(key)) continue;
                JSONObject ep = new JSONObject();
                ep.put("n", n > 0 ? n : byKey.size() + 1);
                ep.put("label", n > 0 ? ((season > 0 ? "الموسم " + season + " · " : "") + "الحلقة " + n) : title);
                ep.put("url", link);
                ep.put("direct", false);
                byKey.put(key, ep);
            }
            if (arr.length() < 100) break;
        }
        JSONArray out = new JSONArray();
        for (JSONObject ep : byKey.values()) out.put(ep);
        return out;
    }

    private static final Pattern SERVER_BTN = Pattern.compile(
            "<button\\b[^>]*class=\"[^\"]*ay-server-button[^\"]*\"([^>]*)>(.*?)</button>",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final Pattern ATTR_URL = Pattern.compile("data-server-url=[\"']([^\"']*)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern ATTR_EMBED = Pattern.compile("data-server-embed=[\"']([^\"']*)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern IFRAME = Pattern.compile("<iframe\\b[^>]*\\bsrc=[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern GO_CONTINUE = Pattern.compile("data-go-continue\\s+href=[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE);

    /** سيرفرات المشاهدة لصفحة عمل: [اسم، رابط] مرتبة بالأسرع تشغيلًا. */
    public static List<String[]> servers(String postUrl) throws Exception {
        String slug = slugOf(postUrl);
        String html = "";
        try { html = Api.fetch(BASE + "/watch/" + slug + "/servers/", headers(BASE + "/")); }
        catch (Exception ignored) { }
        List<String[]> list = parseServers(html);
        if (list.isEmpty()) {
            // احتياطي: سلسلة /go/<slug>/watch/ -> زر المتابعة -> صفحة السيرفرات
            try {
                String go = Api.fetch(BASE + "/go/" + slug + "/watch/", headers(postUrl));
                Matcher m = GO_CONTINUE.matcher(go);
                if (m.find()) list = parseServers(Api.fetch(A2.unescape(m.group(1)), headers(postUrl)));
            } catch (Exception ignored) { }
        }
        return rank(list);
    }

    static List<String[]> parseServers(String html) {
        List<String[]> out = new ArrayList<>();
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        Matcher m = SERVER_BTN.matcher(html == null ? "" : html);
        int i = 0;
        while (m.find()) {
            i++;
            String attrs = m.group(1);
            String url = "";
            Matcher um = ATTR_URL.matcher(attrs);
            if (um.find()) url = A2.unescape(um.group(1));
            if (url.isEmpty()) {
                Matcher em = ATTR_EMBED.matcher(attrs);
                if (em.find()) {
                    try {
                        String dec = new String(android.util.Base64.decode(em.group(1), android.util.Base64.DEFAULT), "UTF-8");
                        Matcher fm = IFRAME.matcher(A2.unescape(dec));
                        if (fm.find()) url = A2.unescape(fm.group(1));
                    } catch (Exception ignored) { }
                }
            }
            if (url.startsWith("//")) url = "https:" + url;
            if (!url.startsWith("http") || !seen.add(url)) continue;
            String label = A2.stripTags(m.group(2)).replace("▶", "").trim();
            out.add(new String[]{label.isEmpty() ? ("سيرفر " + i) : label, url});
        }
        return out;
    }

    static int hostRank(String url) {
        String h = host(url);
        for (int i = 0; i < GOOD_HOSTS.length; i++) if (h.contains(GOOD_HOSTS[i])) return i;
        for (String b : BAD_HOSTS) if (h.contains(b)) return 1000;
        return 100;
    }

    static List<String[]> rank(List<String[]> in) {
        List<String[]> out = new ArrayList<>(in);
        java.util.Collections.sort(out, new java.util.Comparator<String[]>() {
            public int compare(String[] a, String[] b) { return hostRank(a[1]) - hostRank(b[1]); }
        });
        return out;
    }

    /** فتح حلقة/فيلم مباشرة: يجرب السيرفرات بالترتيب ويتأكد أن البث يرد فعلًا قبل إرجاعه. */
    public static Extractor.Resolved resolvePost(String postUrl) throws Exception {
        List<String[]> list = servers(postUrl);
        long deadline = System.currentTimeMillis() + 45000;
        int tries = 0;
        for (String[] s : list) {
            if (System.currentTimeMillis() > deadline || tries >= 6) break;
            if (hostRank(s[1]) >= 1000) continue;
            tries++;
            try {
                Extractor.Resolved r = Extractor.resolve(s[1], Api.BROWSER_UA, BASE + "/");
                if (r != null && streamAnswers(r)) return r;
            } catch (Exception ignored) { }
        }
        return null;
    }

    /** فحص سريع: m3u8 يبدأ بـ #EXTM3U، والفيديو يرد 200/206 وليس صفحة HTML. */
    static boolean streamAnswers(Extractor.Resolved r) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(r.url).openConnection();
            Api.relax(c, r.url);
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setRequestProperty("User-Agent", r.ua == null || r.ua.isEmpty() ? Api.BROWSER_UA : r.ua);
            if (r.referer != null && !r.referer.isEmpty()) c.setRequestProperty("Referer", r.referer);
            c.setRequestProperty("Range", "bytes=0-511");
            int code = c.getResponseCode();
            if (code != 200 && code != 206) return false;
            String ct = c.getContentType() == null ? "" : c.getContentType().toLowerCase();
            byte[] buf = new byte[512];
            int n = c.getInputStream().read(buf);
            String head = n > 0 ? new String(buf, 0, n, "ISO-8859-1") : "";
            if (r.url.toLowerCase().contains(".m3u8")) return head.contains("#EXTM3U");
            return !ct.contains("text/html") && !head.trim().toLowerCase().startsWith("<");
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) try { c.disconnect(); } catch (Exception ignored) { }
        }
    }

    // ------------------------------------------------------------------ live

    private static final Pattern CARD = Pattern.compile(
            "<a\\b[^>]*href=[\"'](https?://aloytv\\.video/live/([^/\"'?#]+)/?)[\"'][^>]*>(.*?)</a>",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final Pattern CARD_TITLE = Pattern.compile("ay-card-title[\"'][^>]*>(.*?)</h3>", Pattern.DOTALL);
    private static final Pattern IMG = Pattern.compile("<img[^>]+src=[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern LIVE_CAT = Pattern.compile(
            "href=[\"']https?://aloytv\\.video/live-category/([^/\"'?#]+)/?[\"'][^>]*>(.*?)</a>",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);

    /** أقسام المباشر بنفس شكل A2: {title,c}. */
    public static JSONArray liveCats(boolean force) throws Exception {
        String html = get(BASE + "/live/", SHORT_MS, force);
        LinkedHashMap<String, String> cats = new LinkedHashMap<>();
        Matcher m = LIVE_CAT.matcher(html);
        while (m.find()) {
            String slug = m.group(1);
            String t = A2.stripTags(m.group(2));
            if (!cats.containsKey(slug) || cats.get(slug).isEmpty()) cats.put(slug, t);
        }
        JSONArray out = new JSONArray();
        JSONObject all = new JSONObject();
        all.put("title", "كل القنوات");
        all.put("c", "all");
        out.put(all);
        for (Map.Entry<String, String> e : cats.entrySet()) {
            String t = e.getValue();
            try { if (t.isEmpty()) t = URLDecoder.decode(e.getKey(), "UTF-8").toUpperCase(); }
            catch (Exception ignored) { t = e.getKey(); }
            JSONObject o = new JSONObject();
            o.put("title", t);
            o.put("c", e.getKey());
            out.put(o);
        }
        return out;
    }

    /** قنوات القسم: {title,img,ch}. */
    public static JSONArray liveItems(String cat, boolean force) throws Exception {
        String url = (cat == null || cat.isEmpty() || "all".equals(cat))
                ? BASE + "/live/" : BASE + "/live-category/" + cat + "/";
        String html = get(url, SHORT_MS, force);
        LinkedHashMap<String, JSONObject> out = new LinkedHashMap<>();
        Matcher m = CARD.matcher(html);
        while (m.find()) {
            String slug = m.group(2);
            String inner = m.group(3);
            Matcher tm = CARD_TITLE.matcher(inner);
            String title = tm.find() ? A2.stripTags(tm.group(1)) : "";
            Matcher im = IMG.matcher(inner);
            String img = im.find() ? Extractor.encodeUrl(A2.unescape(im.group(1))) : "";
            JSONObject prev = out.get(slug);
            if (prev != null) {
                if (prev.optString("img").isEmpty() && !img.isEmpty()) prev.put("img", img);
                if (!title.isEmpty() && !title.equals(slug) && prev.optString("title").equals(prettySlug(slug))) prev.put("title", title);
                continue;
            }
            JSONObject o = new JSONObject();
            o.put("title", title.isEmpty() || title.equals(slug) ? prettySlug(slug) : title);
            o.put("img", img);
            o.put("ch", slug);
            o.put("c", cat == null ? "all" : cat);
            out.put(slug, o);
        }
        JSONArray arr = new JSONArray();
        for (JSONObject o : out.values()) arr.put(o);
        return arr;
    }

    private static final Pattern PROXY = Pattern.compile("https?://[^\\s\"'<>]+/proxy\\.php\\?url=[^\\s\"'<>]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern M3U8 = Pattern.compile("https?://[^\\s\"'<>\\\\]+\\.m3u8[^\\s\"'<>\\\\]*", Pattern.CASE_INSENSITIVE);

    private static String trimTail(String s) {
        return s.replaceAll("&(?:quot|amp|#0?39);?.*$", "").replaceAll("[\"';&]+$", "");
    }

    /** قناة: سيرفرات بنفس شكل A2.channelDetail (الأصلي أولًا ثم عبر بروكسي الموقع). */
    public static JSONObject liveChannel(String ch) throws Exception {
        if (ch == null || !ch.matches("[A-Za-z0-9%._-]+")) throw new IOException("قناة غير صالحة");
        String page = BASE + "/live/" + ch + "/";
        String html = Api.fetch(page, headers(BASE + "/live/"));
        JSONObject out = new JSONObject();
        Matcher tt = Pattern.compile("<h1[^>]*>(.*?)</h1>", Pattern.DOTALL).matcher(html);
        String title = tt.find() ? A2.stripTags(tt.group(1)) : "";
        out.put("title", title.isEmpty() ? prettySlug(ch) : title);
        out.put("img", "");
        LinkedHashSet<String> direct = new LinkedHashSet<>();
        LinkedHashSet<String> proxied = new LinkedHashSet<>();
        String embed = "";
        Matcher fm = IFRAME.matcher(html);
        while (fm.find()) {
            String src = A2.unescape(fm.group(1));
            if (src.startsWith("//")) src = "https:" + src;
            if (src.contains("aloytv") || src.contains("m3u8") || src.contains("live")) { embed = src; break; }
        }
        String body = html;
        if (!embed.isEmpty()) {
            try { body = body + "\n" + Api.fetch(embed, headers(page)); } catch (Exception ignored) { }
        }
        Matcher pm = PROXY.matcher(body);
        while (pm.find()) {
            String p = trimTail(A2.unescape(pm.group()));
            proxied.add(p);
            int q = p.indexOf("url=");
            if (q > 0) {
                String up = p.substring(q + 4);
                int amp = up.indexOf('&');
                if (amp > 0 && !up.substring(0, amp).contains("?")) up = up.substring(0, amp);
                try { up = URLDecoder.decode(up, "UTF-8"); } catch (Exception ignored) { }
                if (up.startsWith("http")) direct.add(trimTail(up));
            }
        }
        Matcher mm = M3U8.matcher(body);
        while (mm.find()) {
            String u = trimTail(A2.unescape(mm.group()));
            if (!u.contains("proxy.php")) direct.add(u);
        }
        String ref = embed.isEmpty() ? page : embed;
        JSONArray servers = new JSONArray();
        int i = 0;
        for (String u : direct) servers.put(server("الوي · مباشر " + (++i), u, ref));
        i = 0;
        for (String u : proxied) servers.put(server("الوي · بروكسي " + (++i), u, ref));
        out.put("servers", servers);
        return out;
    }

    /** mbc-masr2 -> MBC MASR 2 */
    static String prettySlug(String slug) {
        String s = slug;
        try { s = URLDecoder.decode(slug, "UTF-8"); } catch (Exception ignored) { }
        return s.replace('-', ' ').replaceAll("([A-Za-z])(\\d)", "$1 $2").toUpperCase().trim();
    }

    private static JSONObject server(String label, String url, String referer) throws Exception {
        JSONObject s = new JSONObject();
        JSONObject h = new JSONObject();
        h.put("User-Agent", Api.BROWSER_UA);
        try {
            java.net.URI u = new java.net.URI(referer);
            h.put("Referer", u.getScheme() + "://" + u.getHost() + "/");
        } catch (Exception ignored) { }
        s.put("label", label);
        s.put("url", url);
        s.put("referer", h.optString("Referer"));
        s.put("direct", true);
        s.put("headers", h);
        return s;
    }
}
