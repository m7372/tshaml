package com.mh.amirishamel;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.net.URLDecoder;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;


public class Engine {
    private static final int MAX_PLAYLIST = 8 * 1024 * 1024;
    private static final int MAX_ASSET = 8 * 1024 * 1024;
    private static final int MAX_UPDATES = 512 * 1024;

    private final Context ctx;
    private final SharedPreferences prefs;

    private static class Upstream {
        HttpURLConnection conn;
        int code;
        String finalUrl;
        String contentType;
        InputStream stream;
    }

    public Engine(Context context) {
        this.ctx = context.getApplicationContext();
        this.prefs = ctx.getSharedPreferences("amirishamel", Context.MODE_PRIVATE);
    }

    public WebResourceResponse asset(String name, String mime) {
        try {
            InputStream in = ctx.getAssets().open(name);
            Map<String, String> h = new HashMap<>();
            h.put("Access-Control-Allow-Origin", "*");
            h.put("Cache-Control", "no-cache");
            String enc = (mime != null && mime.startsWith("image/")) ? null : "utf-8";
            return new WebResourceResponse(mime, enc, 200, "OK", h, in);
        } catch (Exception e) {
            return simple(404, "Not Found", "text/plain", "missing asset");
        }
    }

    public WebResourceResponse json(String body) {
        try {
            byte[] b = (body == null ? "{}" : body).getBytes("UTF-8");
            Map<String, String> h = new HashMap<>();
            h.put("Content-Type", "application/json; charset=utf-8");
            h.put("Content-Length", String.valueOf(b.length));
            h.put("Cache-Control", "no-store");
            h.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse("application/json", "utf-8", 200, "OK", h, new ByteArrayInputStream(b));
        } catch (Exception e) {
            return simple(500, "Internal Server Error", "application/json", Core.errorJson("خطأ داخلي"));
        }
    }

    public WebResourceResponse simple(int code, String reason, String mime, String body) {
        try {
            byte[] b = body == null ? new byte[0] : body.getBytes("UTF-8");
            Map<String, String> h = new HashMap<>();
            h.put("Content-Type", mime + "; charset=utf-8");
            h.put("Content-Length", String.valueOf(b.length));
            h.put("Access-Control-Allow-Origin", "*");
            h.put("Cache-Control", "no-store");
            return new WebResourceResponse(mime, "utf-8", code, reason, h, new ByteArrayInputStream(b));
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 500, "Error", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private String readAsset(String name, int max) throws Exception {
        InputStream in = ctx.getAssets().open(name);
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            int total = 0;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > max) break;
                bos.write(buf, 0, n);
            }
            return new String(bos.toByteArray(), "UTF-8");
        } finally {
            try { in.close(); } catch (Exception ignored) { }
        }
    }

    private JSONObject localUpdates() throws Exception {
        return new JSONObject(readAsset("updates.json", MAX_UPDATES));
    }

    public WebResourceResponse handleApi(String path, Uri u) {
        try {
            if (path.equals("/api/ping")) {
                return json("{\"ok\":true,\"app\":\"amirishamel\",\"version\":\"" + Core.APP_VERSION + "\"}");
            }
            if (path.equals("/api/updates")) return json(apiUpdates(u).toString());
            if (path.equals("/api/a2/cats")) return json(apiA2Cats(u).toString());
            if (path.equals("/api/a2/items")) return json(apiA2Items(u).toString());
            if (path.equals("/api/a2/channel")) return json(apiA2Channel(u).toString());
            if (path.equals("/api/a2/ent")) return json(apiA2Ent(u).toString());
            if (path.equals("/api/a2/ent/detail")) return json(apiA2EntDetail(u).toString());
            if (path.equals("/api/resolve-url")) return json(apiResolveUrl(u).toString());
            return json(Core.errorJson("مسار غير معروف"));
        } catch (Exception e) {
            String msg = e.getMessage();
            if (msg == null || msg.isEmpty()) msg = e.getClass().getSimpleName();
            return json(Core.errorJson(msg));
        }
    }

    private static String sanitizeUpstreamUrl(String raw) {
        if (raw == null) return "";
        String s = raw.trim().replace(" ", "%20");
        s = s.replace("|", "%7C");
        return s;
    }

    private static String q(Uri u, String k) {
        String v = u.getQueryParameter(k);
        return v == null ? "" : v;
    }

    private JSONObject apiA2Cats(Uri u) throws Exception {
        A2.init(ctx);
        String p = q(u, "p");
        if (Aloy.ID.equals(p)) {
            Aloy.init(ctx);
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("package", p);
            // الوي TV ليس فيه أقسام ترفيه داخل المباشر؛ أفلامه ومسلسلاته في قسم الترفيه
            o.put("cats", "ent".equals(q(u, "for")) ? new JSONArray() : Aloy.liveCats("1".equals(q(u, "force"))));
            o.put("error", "");
            return o;
        }
        if (!A2.isPackage(p)) throw new IOException("باقة غير صالحة");
        String html = A2.page("t=live&p=" + p, "1".equals(q(u, "force")));
        JSONArray cats = A2.cards(html);
        boolean ent = "ent".equals(q(u, "for"));
        JSONArray out = new JSONArray();
        for (int i = 0; i < cats.length(); i++) {
            JSONObject c = cats.getJSONObject(i);
            boolean isEntCat = "ostora".equals(p) && A2.OSTORA_ENT_CATS.contains(c.optString("c"));
            if (ent == isEntCat) out.put(c);
        }
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("package", p);
        o.put("cats", out);
        o.put("error", A2.errorText(html));
        return o;
    }

    private JSONObject apiA2Items(Uri u) throws Exception {
        A2.init(ctx);
        String p = q(u, "p");
        String c = q(u, "c");
        String sub = q(u, "sub");
        if (Aloy.ID.equals(p)) {
            Aloy.init(ctx);
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("items", Aloy.liveItems(c, "1".equals(q(u, "force"))));
            o.put("error", "");
            return o;
        }
        if (!A2.isPackage(p) || c.isEmpty()) throw new IOException("قسم غير صالح");
        String query = "t=live&p=" + p + "&c=" + Api.enc(c)
                + (sub.isEmpty() ? "" : "&sub=" + Api.enc(sub));
        String html = A2.page(query, "1".equals(q(u, "force")));
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("items", A2.cards(html));
        o.put("error", A2.errorText(html));
        return o;
    }

    private JSONObject apiA2Channel(Uri u) throws Exception {
        A2.init(ctx);
        String p = q(u, "p");
        String c = q(u, "c");
        String sub = q(u, "sub");
        String ch = q(u, "ch");
        JSONObject o;
        if (Aloy.ID.equals(p)) {
            if (ch.isEmpty()) throw new IOException("قناة غير صالحة");
            o = Aloy.liveChannel(ch);
        } else {
            if (!A2.isPackage(p) || ch.isEmpty()) throw new IOException("قناة غير صالحة");
            String query = "t=live&p=" + p + "&c=" + Api.enc(c)
                    + (sub.isEmpty() ? "" : "&sub=" + Api.enc(sub)) + "&ch=" + Api.enc(ch);
            // روابط القنوات فيها توكنات مرتبطة بالوقت/العنوان: تُجلب طازجة دائمًا
            String html = A2.page(query, true);
            o = A2.channelDetail(html);
        }
        JSONArray servers = o.optJSONArray("servers");
        if (servers != null) {
            for (int i = 0; i < servers.length(); i++) {
                JSONObject s = servers.getJSONObject(i);
                JSONObject headers = s.optJSONObject("headers");
                if (headers == null) headers = new JSONObject();
                if (headers.optString("User-Agent", "").isEmpty()) {
                    headers.put("User-Agent", Core.DEFAULT_UA);
                }
                s.put("headers", headers);
                s.put("h", Core.b64Url(headers.toString()));
            }
        }
        o.put("ok", true);
        return o;
    }

    private JSONObject apiA2Ent(Uri u) throws Exception {
        A2.init(ctx);
        String t = q(u, "t");
        String s = q(u, "s");
        if (!"movies".equals(t) && !"series".equals(t)) throw new IOException("نوع غير صالح");
        if (Aloy.ID.equals(s)) {
            Aloy.init(ctx);
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("items", Aloy.entList(t, "1".equals(q(u, "force"))));
            o.put("error", "");
            return o;
        }
        if (!A2.isServer(s)) throw new IOException("سيرفر غير صالح");
        String html = A2.page("t=" + t + "&s=" + s, "1".equals(q(u, "force")));
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("items", A2.cards(html));
        o.put("error", A2.errorText(html));
        return o;
    }

    private JSONObject apiA2EntDetail(Uri u) throws Exception {
        A2.init(ctx);
        String t = q(u, "t");
        String s = q(u, "s");
        String uu = q(u, "u");
        if (Aloy.ID.equals(s) && ("movies".equals(t) || "series".equals(t)) && !uu.isEmpty()) {
            Aloy.init(ctx);
            JSONObject o = Aloy.entDetail(t, uu, "1".equals(q(u, "force")));
            JSONObject headers = new JSONObject();
            headers.put("User-Agent", Api.BROWSER_UA);
            headers.put("Referer", Aloy.BASE + "/");
            o.put("h", Core.b64Url(headers.toString()));
            o.put("ok", true);
            return o;
        }
        if ((!"movies".equals(t) && !"series".equals(t)) || !A2.isServer(s) || uu.isEmpty()) {
            throw new IOException("عمل غير صالح");
        }
        String html = A2.page("t=" + t + "&s=" + s + "&u=" + Api.enc(uu), "1".equals(q(u, "force")));
        JSONObject o = A2.entDetail(html);
        String err = A2.errorText(html);
        // أكوام يفشل من وسيط A2 لأن رابط صفحته يحتوي عربيًا غير مشفّر؛ نجلب الصفحة مباشرة بترميز صحيح
        boolean empty = o.optJSONArray("direct") == null || o.optJSONArray("direct").length() == 0;
        empty = empty && (o.optJSONArray("watch") == null || o.optJSONArray("watch").length() == 0);
        if ("akwam".equals(s) && (!err.isEmpty() || empty)) {
            try {
                JSONObject fb = akwamSourceDetail(uu);
                if (fb != null) { o = fb; err = ""; }
            } catch (Exception ignored) { }
        }
        // هيدرز البث المباشر: Referer من أصل صفحة العمل (بدونه mp4 ماي سيد = 403)
        JSONObject headers = new JSONObject();
        headers.put("User-Agent", Api.BROWSER_UA);
        String ref = o.optString("referer", "");
        if (!ref.isEmpty()) headers.put("Referer", ref);
        o.put("h", Core.b64Url(headers.toString()));
        // حلقات كاملة من صفحة العمل الأصلية للمسلسلات
        if ("series".equals(t)) {
            try {
                JSONArray eps = sourceEpisodes(o.optString("page", ""), o.optString("title", ""));
                JSONArray have = o.optJSONArray("episodes");
                if (eps.length() > (have == null ? 0 : have.length())) o.put("episodes", eps);
            } catch (Exception ignored) { }
        }
        if (!err.isEmpty()) o.put("error", err);
        o.put("ok", true);
        return o;
    }

    private static String hostOfUrl(String u) {
        try {
            String h = new URI(u).getHost();
            return h == null ? "" : h.toLowerCase(Locale.ROOT);
        } catch (Exception e) { return ""; }
    }

    private static String decodeU(String uu) {
        if (uu == null || uu.isEmpty()) return "";
        try {
            int pad = (4 - (uu.length() % 4)) % 4;
            StringBuilder b = new StringBuilder(uu);
            for (int i = 0; i < pad; i++) b.append('=');
            return new String(Base64.decode(b.toString(), Base64.URL_SAFE), "UTF-8");
        } catch (Exception e) {
            try { return new String(Base64.decode(uu, Base64.DEFAULT), "UTF-8"); } catch (Exception e2) { return ""; }
        }
    }

    /** يرمّز غير ASCII (العربي) في روابط الصفحات التي يرفضها المصدر إن وصلت خامًا. */
    private static String encodeNonAscii(String raw) {
        if (raw == null) return "";
        StringBuilder sb = new StringBuilder(raw.length() + 32);
        for (int i = 0; i < raw.length(); ) {
            int cp = raw.codePointAt(i);
            i += Character.charCount(cp);
            if (cp == ' ') sb.append("%20");
            else if (cp < 128) sb.append((char) cp);
            else {
                try {
                    byte[] bs = new String(Character.toChars(cp)).getBytes("UTF-8");
                    for (byte b : bs) sb.append(String.format(Locale.ROOT, "%%%02X", b & 0xFF));
                } catch (Exception ignored) { }
            }
        }
        return sb.toString();
    }

    private static String fetchSourcePage(String url) throws Exception {
        Map<String, String> h = new HashMap<>();
        h.put("User-Agent", Api.BROWSER_UA);
        h.put("Accept", "text/html,application/xhtml+xml,*/*");
        return Api.fetch(encodeNonAscii(url), h);
    }

    private static String originOf(String url) {
        try {
            URI x = new URI(url);
            if (x.getHost() != null) return x.getScheme() + "://" + x.getHost() + "/";
        } catch (Exception ignored) { }
        return "";
    }

    private static String sourceTitle(String html, String fallback) {
        String tt = "";
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("<title[^>]*>(.*?)</title>", java.util.regex.Pattern.DOTALL | java.util.regex.Pattern.CASE_INSENSITIVE).matcher(html);
        if (m.find()) tt = A2.stripTags(m.group(1));
        if (tt.contains("|")) tt = tt.substring(0, tt.indexOf('|')).trim();
        if (tt.isEmpty()) {
            m = java.util.regex.Pattern.compile("<h1[^>]*>(.*?)</h1>", java.util.regex.Pattern.DOTALL | java.util.regex.Pattern.CASE_INSENSITIVE).matcher(html);
            if (m.find()) tt = A2.stripTags(m.group(1));
        }
        return tt.isEmpty() ? fallback : tt;
    }

    private static JSONObject episodeObj(int n, String label, String url) throws Exception {
        JSONObject ep = new JSONObject();
        ep.put("n", n);
        ep.put("label", label);
        ep.put("url", url);
        ep.put("direct", false);
        return ep;
    }

    private static int arabicOrdinal(String text) {
        String[][] ord = {
                {"الأولى", "1"}, {"الاولى", "1"}, {"الأولي", "1"}, {"الاولي", "1"},
                {"الثانية", "2"}, {"الثالثة", "3"}, {"الرابعة", "4"}, {"الخامسة", "5"},
                {"السادسة", "6"}, {"السابعة", "7"}, {"الثامنة", "8"}, {"التاسعة", "9"},
                {"العاشرة", "10"}, {"الحادية عشرة", "11"}, {"الحادية عشر", "11"},
                {"الثانية عشرة", "12"}, {"الثالثة عشرة", "13"}, {"الرابعة عشرة", "14"},
                {"الخامسة عشرة", "15"}, {"السادسة عشرة", "16"}, {"السابعة عشرة", "17"},
                {"الثامنة عشرة", "18"}, {"التاسعة عشرة", "19"}, {"العشرون", "20"}, {"العشرين", "20"},
                {"الحادية والعشرون", "21"}, {"الحادية والعشرين", "21"},
                {"الثانية والعشرون", "22"}, {"الثانية والعشرين", "22"},
                {"الثالثة والعشرون", "23"}, {"الثالثة والعشرين", "23"},
                {"الرابعة والعشرون", "24"}, {"الرابعة والعشرين", "24"},
                {"الخامسة والعشرون", "25"}, {"الخامسة والعشرين", "25"},
                {"السادسة والعشرون", "26"}, {"السادسة والعشرين", "26"},
                {"السابعة والعشرون", "27"}, {"السابعة والعشرين", "27"},
                {"الثامنة والعشرون", "28"}, {"الثامنة والعشرين", "28"},
                {"التاسعة والعشرون", "29"}, {"التاسعة والعشرين", "29"},
                {"الثلاثون", "30"}, {"الثلاثين", "30"}
        };
        for (String[] o : ord) if (text.contains(o[0])) return Integer.parseInt(o[1]);
        return 0;
    }

    private static int parseEpisodeNumber(String text, String decodedHref) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("الحلقة\\s*(\\d+)").matcher(text);
        if (m.find()) try { return Integer.parseInt(m.group(1)); } catch (Exception ignored) { }
        m = java.util.regex.Pattern.compile("(\\d+)\\s*الحلقة").matcher(text);
        if (m.find()) try { return Integer.parseInt(m.group(1)); } catch (Exception ignored) { }
        if (decodedHref != null) {
            m = java.util.regex.Pattern.compile("/(?:الحلقة|episode|حلقة)-?(\\d+)").matcher(decodedHref);
            if (m.find()) try { return Integer.parseInt(m.group(1)); } catch (Exception ignored) { }
        }
        return arabicOrdinal(text);
    }

    private static int parseSeasonNumber(String text) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("الموسم\\s*(\\d+)").matcher(text);
        if (m.find()) try { return Integer.parseInt(m.group(1)); } catch (Exception ignored) { }
        return 0;
    }

    /** صفحة عمل أكوام مباشرة (بديل وسيط A2 الذي ينكسر بسبب رابط عربي غير مشفّر). */
    private JSONObject akwamSourceDetail(String uu) throws Exception {
        String raw = decodeU(uu);
        if (!Core.isHttp(raw)) return null;
        String url = encodeNonAscii(raw);
        String html = fetchSourcePage(url);
        JSONObject out = new JSONObject();
        out.put("title", sourceTitle(html, ""));
        JSONArray direct = new JSONArray();
        JSONArray watch = new JSONArray();
        JSONArray episodes = akwamEpisodesFromHtml(html, url);
        if (episodes.length() > 0) {
            out.put("episodes", episodes);
        } else {
            java.util.LinkedHashSet<String> ws = new java.util.LinkedHashSet<>();
            java.util.regex.Matcher am = java.util.regex.Pattern
                    .compile("<a[^>]+href=[\"']([^\"']+)[\"'][^>]*>", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(html);
            while (am.find()) {
                String href = Core.resolve(url, A2.unescape(am.group(1)));
                String dec = href;
                try { dec = URLDecoder.decode(href, "UTF-8"); } catch (Exception ignored) { }
                if (dec.contains("/watch/") || dec.contains("watch.php?")) ws.add(encodeNonAscii(href));
            }
            for (String w : ws) watch.put(w);
            out.put("episodes", new JSONArray());
        }
        out.put("direct", direct);
        out.put("watch", watch);
        out.put("page", url);
        out.put("referer", originOf(url));
        return out;
    }

    private JSONArray akwamEpisodesFromHtml(String html, String baseUrl) throws Exception {
        java.util.TreeMap<Integer, String> byEp = new java.util.TreeMap<>();
        java.util.regex.Matcher am = java.util.regex.Pattern
                .compile("<a[^>]+href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", java.util.regex.Pattern.DOTALL | java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(html);
        while (am.find()) {
            String href = Core.resolve(baseUrl, A2.unescape(am.group(1)));
            String dec = href;
            try { dec = URLDecoder.decode(href, "UTF-8"); } catch (Exception ignored) { }
            if (!dec.contains("/episode/")) continue;
            String txt = A2.stripTags(am.group(2));
            int n = parseEpisodeNumber(txt, dec);
            if (n < 1 || n > 2000 || byEp.containsKey(n)) continue;
            byEp.put(n, encodeNonAscii(href));
        }
        JSONArray out = new JSONArray();
        for (java.util.Map.Entry<Integer, String> e : byEp.entrySet()) {
            out.put(episodeObj(e.getKey(), "الحلقة " + e.getKey(), e.getValue()));
        }
        return out;
    }

    private JSONArray myseedEpisodes(String pageUrl, String title) throws Exception {
        java.util.Map<String, String> h = new HashMap<>();
        h.put("User-Agent", Api.BROWSER_UA);
        String html = Api.fetch(encodeNonAscii(pageUrl), h);
        java.util.List<String> tokens = new java.util.ArrayList<>();
        for (String w : title.replaceAll("[^\\p{L}\\s]", " ").split("\\s+")) {
            if (w.length() > 1 && !w.equals("مسلسل") && !w.equals("الموسم")
                    && !w.equals("الأول") && !w.equals("الاول") && !w.equals("الثاني")
                    && !w.equals("الثالث") && !w.equals("الرابع") && !w.equals("الخامس")) tokens.add(w);
        }
        java.util.TreeMap<Integer, String> byEp = new java.util.TreeMap<>();
        java.util.regex.Matcher am = java.util.regex.Pattern
                .compile("<a[^>]+href=\"([^\"]+)\"", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(html);
        while (am.find()) {
            String href = A2.unescape(am.group(1));
            String dec;
            try { dec = URLDecoder.decode(href, "UTF-8"); } catch (Exception e) { dec = href; }
            java.util.regex.Matcher em = java.util.regex.Pattern.compile("eps(\\d+)").matcher(dec);
            if (!em.find()) continue;
            boolean match = tokens.isEmpty();
            for (String tok : tokens) if (dec.contains(tok)) { match = true; break; }
            if (!match) continue;
            int n = Integer.parseInt(em.group(1));
            if (n < 1 || n > 2000) continue;
            String abs = href.startsWith("http") ? href : Core.resolve(pageUrl, href);
            if (!byEp.containsKey(n)) byEp.put(n, abs);
        }
        JSONArray out = new JSONArray();
        for (java.util.Map.Entry<Integer, String> e : byEp.entrySet()) {
            out.put(episodeObj(e.getKey(), "الحلقة " + e.getKey(), e.getValue()));
        }
        return out;
    }

    /** توب سينما: صفحة المسلسل -> صفحات المواسم -> صفحات الحلقات (ثم زر /watch/ في Extractor). */
    private JSONArray topcineemaEpisodes(String pageUrl, String title) throws Exception {
        String html = fetchSourcePage(pageUrl);
        java.util.LinkedHashMap<String, String> seasons = new java.util.LinkedHashMap<>();
        java.util.regex.Matcher am = java.util.regex.Pattern
                .compile("<a[^>]+href=\"([^\"]+)\"[^>]*>(.*?)</a>", java.util.regex.Pattern.DOTALL | java.util.regex.Pattern.CASE_INSENSITIVE).matcher(html);
        while (am.find()) {
            String href = Core.resolve(pageUrl, A2.unescape(am.group(1)));
            if (!href.startsWith("http")) continue;
            String dec = href;
            try { dec = URLDecoder.decode(href, "UTF-8"); } catch (Exception ignored) { }
            String txt = A2.stripTags(am.group(2));
            if (!dec.contains("/series/") || dec.contains("/list/") || href.equals(pageUrl)) continue;
            if (!(dec.contains("الموسم") || txt.contains("الموسم"))) continue;
            if (!seasons.containsKey(href)) seasons.put(href, txt);
        }
        if (seasons.isEmpty()) {
            // بعض المسلسلات تعرض رابط صفحة المواسم فقط (/list/)
            try {
                String listUrl = pageUrl.endsWith("/") ? (pageUrl + "list/") : (pageUrl + "/list/");
                String lhtml = fetchSourcePage(listUrl);
                java.util.regex.Matcher lm = java.util.regex.Pattern
                        .compile("<a[^>]+href=\"([^\"]+)\"[^>]*>(.*?)</a>", java.util.regex.Pattern.DOTALL | java.util.regex.Pattern.CASE_INSENSITIVE).matcher(lhtml);
                while (lm.find()) {
                    String href = Core.resolve(listUrl, A2.unescape(lm.group(1)));
                    if (!href.startsWith("http")) continue;
                    String dec = href;
                    try { dec = URLDecoder.decode(href, "UTF-8"); } catch (Exception ignored) { }
                    String txt = A2.stripTags(lm.group(2));
                    if (!dec.contains("/series/") || dec.contains("/list/") || href.equals(pageUrl)) continue;
                    if (!(dec.contains("الموسم") || txt.contains("الموسم"))) continue;
                    if (!seasons.containsKey(href)) seasons.put(href, txt);
                }
            } catch (Exception ignored) { }
        }
        if (seasons.isEmpty()) seasons.put(pageUrl, title);
        boolean multi = seasons.size() > 1;
        java.util.LinkedHashMap<Integer, JSONObject> outMap = new java.util.LinkedHashMap<>();
        int idx = 0;
        for (java.util.Map.Entry<String, String> se : seasons.entrySet()) {
            idx++;
            String seasonUrl = se.getKey();
            int seasonNo = parseSeasonNumber(se.getValue());
            if (seasonNo <= 0) seasonNo = idx;
            String shtml;
            try { shtml = fetchSourcePage(seasonUrl); } catch (Exception e) { continue; }
            String baseHost = hostOfUrl(seasonUrl);
            java.util.regex.Matcher em = java.util.regex.Pattern
                    .compile("<a[^>]+href=\"([^\"]+)\"[^>]*>(.*?)</a>", java.util.regex.Pattern.DOTALL | java.util.regex.Pattern.CASE_INSENSITIVE).matcher(shtml);
            while (em.find()) {
                String href = Core.resolve(seasonUrl, A2.unescape(em.group(1)));
                if (!href.startsWith("http") || !hostOfUrl(href).equals(baseHost)) continue;
                String dec = href;
                try { dec = URLDecoder.decode(href, "UTF-8"); } catch (Exception ignored) { }
                if (dec.contains("/series/")) continue;
                String txt = A2.stripTags(em.group(2));
                java.util.regex.Matcher nm = java.util.regex.Pattern.compile("الحلقة\\s*(\\d+)").matcher(txt);
                boolean found = nm.find();
                if (!found) { nm = java.util.regex.Pattern.compile("/الحلقة-(\\d+)").matcher(dec); found = nm.find(); }
                if (!found) continue;
                int n;
                try { n = Integer.parseInt(nm.group(1)); } catch (Exception e) { continue; }
                if (n < 1 || n > 2000) continue;
                int key = seasonNo * 10000 + n;
                if (outMap.containsKey(key)) continue;
                String label = (multi || seasonNo > 1) ? ("الموسم " + seasonNo + " · الحلقة " + n) : ("الحلقة " + n);
                outMap.put(key, episodeObj(n, label, encodeNonAscii(href)));
            }
        }
        JSONArray out = new JSONArray();
        for (JSONObject ep : outMap.values()) out.put(ep);
        return out;
    }

    /** لاروزا: صفحة المسلسل -> روابط video.php?vid= للحلقات؛ نحوّلها إلى play.php حيث يوجد المشغّل. */
    private JSONArray larozaEpisodes(String pageUrl) throws Exception {
        String html = fetchSourcePage(pageUrl);
        java.util.TreeMap<Integer, JSONObject> outMap = new java.util.TreeMap<>();
        Map<String, Integer> urlKey = new HashMap<>();
        java.util.regex.Matcher am = java.util.regex.Pattern
                .compile("<a[^>]+href=\"([^\"]+)\"[^>]*>(.*?)</a>", java.util.regex.Pattern.DOTALL | java.util.regex.Pattern.CASE_INSENSITIVE).matcher(html);
        while (am.find()) {
            String href = Core.resolve(pageUrl, A2.unescape(am.group(1)));
            if (!href.startsWith("http")) continue;
            String dec = href;
            try { dec = URLDecoder.decode(href, "UTF-8"); } catch (Exception ignored) { }
            if (!dec.contains("video.php?vid=") && !dec.contains("play.php?vid=")) continue;
            String txt = A2.stripTags(am.group(2));
            if (!txt.contains("الحلقة") && !txt.contains("حلقة")) continue;
            int n = parseEpisodeNumber(txt, dec);
            if (n < 1 || n > 2000) continue;
            int season = parseSeasonNumber(txt);
            boolean explicitSeason = season > 0;
            if (!explicitSeason) season = 1;
            int key = season * 10000 + n;
            String play = encodeNonAscii(href.replace("video.php?", "play.php?"));
            Integer prevKey = urlKey.get(play);
            if (prevKey != null) {
                // صفحة لاروزا تكرر الحلقة الأولى في الهيدر بدون موسم؛ نُبقي النسخة التي تحمل رقم الموسم.
                if (!explicitSeason || prevKey.intValue() == key) continue;
                outMap.remove(prevKey);
            }
            if (outMap.containsKey(key)) continue;
            String label = season > 1 ? ("الموسم " + season + " · الحلقة " + n) : ("الحلقة " + n);
            outMap.put(key, episodeObj(n, label, play));
            urlKey.put(play, key);
        }
        JSONArray out = new JSONArray();
        for (JSONObject ep : outMap.values()) out.put(ep);
        return out;
    }

    /** حلقات مسلسل من صفحة العمل الأصلية (ماي سيد/توب سينما/لاروزا/أكوام). */
    private JSONArray sourceEpisodes(String pageUrl, String title) throws Exception {
        JSONArray out = new JSONArray();
        if (pageUrl == null || pageUrl.isEmpty()) return out;
        Object cached = cacheGet(EPS_CACHE, pageUrl, EPS_TTL);
        if (cached != null) return new JSONArray(cached.toString());
        String host = hostOfUrl(pageUrl);
        if (host.contains("topcineema")) out = topcineemaEpisodes(pageUrl, title);
        else if (host.contains("laroza")) out = larozaEpisodes(pageUrl);
        else if (host.contains("akwam")) out = akwamEpisodesFromHtml(fetchSourcePage(pageUrl), pageUrl);
        else out = myseedEpisodes(pageUrl, title);
        cachePut(EPS_CACHE, pageUrl, out.toString());
        return out;
    }

    /** كاش قصير للروابط المستخرجة: فتح نفس العمل مرة ثانية يبدأ فورًا بدون استخراج جديد. */
    private static final long RESOLVE_TTL = 8L * 60 * 1000;
    private static final Map<String, Object[]> RESOLVE_CACHE = new HashMap<>();
    private static final long EPS_TTL = 6L * 3600 * 1000;
    private static final Map<String, Object[]> EPS_CACHE = new HashMap<>();

    private static Object cacheGet(Map<String, Object[]> m, String k, long ttl) {
        synchronized (m) {
            Object[] v = m.get(k);
            if (v == null) return null;
            if (System.currentTimeMillis() - (Long) v[0] > ttl) { m.remove(k); return null; }
            return v[1];
        }
    }

    private static void cachePut(Map<String, Object[]> m, String k, Object v) {
        synchronized (m) {
            if (m.size() > 300) m.clear();
            m.put(k, new Object[]{System.currentTimeMillis(), v});
        }
    }

    private JSONObject apiResolveUrl(Uri u) throws Exception {
        String url = q(u, "url");
        String referer = q(u, "referer");
        if (!Core.isHttp(url)) throw new IOException("رابط غير صالح");
        String ck = url + "\n" + referer;
        boolean fresh = "1".equals(q(u, "fresh"));
        Extractor.Resolved r = fresh ? null : (Extractor.Resolved) cacheGet(RESOLVE_CACHE, ck, RESOLVE_TTL);
        if (r == null) {
            // صفحة فيلم/حلقة من الوي TV: نجرب سيرفراتها بالترتيب ونرجع أول بث يرد فعلًا
            r = Aloy.isPostUrl(url) ? Aloy.resolvePost(url) : Extractor.resolve(url, Api.BROWSER_UA, referer);
            if (r != null) cachePut(RESOLVE_CACHE, ck, r);
        }
        if (r == null) throw new IOException("تعذر استخراج البث من هذا الرابط");
        JSONObject headers = new JSONObject();
        headers.put("User-Agent", r.ua == null || r.ua.isEmpty() ? Api.BROWSER_UA : r.ua);
        String ref = r.referer != null && !r.referer.isEmpty() ? r.referer : referer;
        if (ref != null && !ref.isEmpty()) headers.put("Referer", ref);
        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("url", r.url);
        out.put("headers", headers);
        out.put("h", Core.b64Url(headers.toString()));
        return out;
    }

    private JSONObject cloneHeaders(JSONObject src) {
        JSONObject out = new JSONObject();
        if (src == null) return out;
        Iterator<String> it = src.keys();
        while (it.hasNext()) {
            String k = it.next();
            try { out.put(k, src.optString(k, "")); } catch (Exception ignored) { }
        }
        return out;
    }

    private JSONObject fetchRemoteUpdates(boolean force) {
        try {
            String url = "https://raw.githubusercontent.com/m7372/tshaml/main/updates.json";
            if (url.isEmpty()) return null;
            if (force) url = url + (url.indexOf('?') >= 0 ? "&" : "?") + "t=" + System.currentTimeMillis();
            Map<String, String> h = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            h.put("User-Agent", Core.DEFAULT_UA);
            h.put("Accept", "application/json,text/plain,*/*");
            h.put("Cache-Control", "no-cache");
            Upstream up = fetch(url, h, null);
            try {
                if (up.code >= 400) return null;
                String text = readAllText(up.stream, MAX_UPDATES);
                String t = text == null ? "" : text.trim();
                if (t.isEmpty() || t.charAt(0) != '{') return null;
                JSONObject obj = new JSONObject(t);
                if (!obj.has("version") && !obj.has("upcoming")) return null;
                prefs.edit().putString("updates_cache", obj.toString()).apply();
                return obj;
            } finally {
                closeUpstream(up);
            }
        } catch (Exception e) {
            return null;
        }
    }

    private JSONObject apiUpdates(Uri u) throws Exception {
        boolean check = "1".equals(u.getQueryParameter("check"));
        JSONObject local = localUpdates();
        JSONObject remote = fetchRemoteUpdates(check);
        boolean fresh = remote != null;
        boolean fromCache = false;
        if (remote == null) {
            String cached = prefs.getString("updates_cache", "");
            if (!cached.isEmpty()) {
                try {
                    remote = new JSONObject(cached);
                    fromCache = true;
                } catch (Exception ignored) { }
            }
        }
        int localCode = local.optInt("versionCode", Core.APP_VERSION_CODE);
        int remoteCode = remote != null ? remote.optInt("versionCode", -1) : -1;
        // لا نسمح لملف تحديث قديم (أو كاش قديم) أن يخفي الإصدار الأحدث المدمج في التطبيق
        boolean useRemote = remote != null && remoteCode >= localCode;
        JSONObject base = useRemote ? remote : local;
        JSONObject alt = useRemote ? local : remote;
        JSONObject out = new JSONObject(base.toString());
        if (alt != null) {
            if (!out.has("upcoming") && alt.has("upcoming")) out.put("upcoming", alt.get("upcoming"));
            if (!out.has("releaseNotes") && alt.has("releaseNotes")) out.put("releaseNotes", alt.get("releaseNotes"));
            if (!out.has("apkUrl") || out.optString("apkUrl", "").isEmpty()) out.put("apkUrl", alt.optString("apkUrl", ""));
            if (!out.has("repoUrl") || out.optString("repoUrl", "").isEmpty()) out.put("repoUrl", alt.optString("repoUrl", ""));
        }
        int curCode = Core.APP_VERSION_CODE;
        int latestCode = out.optInt("versionCode", curCode);
        out.put("currentVersion", Core.APP_VERSION);
        out.put("currentVersionCode", curCode);
        out.put("hasUpdate", latestCode > curCode);
        out.put("remote", remote != null);
        out.put("fresh", fresh);
        out.put("fromCache", fromCache);
        if (!out.has("version") || out.optString("version", "").isEmpty()) out.put("version", local.optString("version", Core.APP_VERSION));
        if (!out.has("versionCode")) out.put("versionCode", curCode);
        out.put("checkedAt", System.currentTimeMillis() / 1000L);
        return out;
    }

    private static String safeHeaderValue(String v) {
        if (v == null) return "";
        return v.replace("\r", " ").replace("\n", " ");
    }

    private static Upstream fetch(String target, Map<String, String> headers, String range) throws Exception {
        String cur = target;
        Exception lastErr = null;
        for (int hop = 0; hop < 7; hop++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(cur).openConnection();
                Api.relax(c, cur);
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(7000);
                c.setReadTimeout(13000);
                c.setUseCaches(false);
                if (headers != null) {
                    for (Map.Entry<String, String> e : headers.entrySet()) {
                        String k = e.getKey();
                        if (k == null || e.getValue() == null) continue;
                        if (k.equalsIgnoreCase("Host") || k.equalsIgnoreCase("Content-Length")
                                || k.equalsIgnoreCase("Connection") || k.equalsIgnoreCase("Accept-Encoding")) continue;
                        try { c.setRequestProperty(k, safeHeaderValue(e.getValue())); } catch (Exception ignored) { }
                    }
                }
                c.setRequestProperty("Accept-Encoding", "identity");
                if (range != null && !range.isEmpty()) c.setRequestProperty("Range", range);
                int code = c.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = c.getHeaderField("Location");
                    if (loc != null && !loc.isEmpty()) {
                        String next = Core.resolve(cur, loc);
                        c.disconnect();
                        cur = next;
                        continue;
                    }
                }
                Upstream up = new Upstream();
                up.conn = c;
                up.code = code;
                up.finalUrl = cur;
                String ct = c.getContentType();
                up.contentType = ct == null ? "" : ct;
                InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                if (in == null) in = new ByteArrayInputStream(new byte[0]);
                up.stream = in;
                return up;
            } catch (Exception e) {
                lastErr = e;
                if (c != null) {
                    try { c.disconnect(); } catch (Exception ignored) { }
                }
                break;
            }
        }
        throw lastErr == null ? new IOException("فشل الاتصال") : lastErr;
    }

    private static void closeUpstream(Upstream up) {
        if (up == null) return;
        try { if (up.stream != null) up.stream.close(); } catch (Exception ignored) { }
    }

    private static Upstream fetchWithFallback(String url, Map<String, String> headers, String range) throws Exception {
        Set<String> uas = new LinkedHashSet<>();
        String primary = headers.get("User-Agent");
        if (primary != null && !primary.isEmpty()) uas.add(primary);
        uas.add("okhttp/5.4.0");
        uas.add(Core.DEFAULT_UA);
        uas.add("Lavf/60.16.100");
        java.util.List<String> list = new java.util.ArrayList<>(uas);
        Upstream lastUp = null;
        for (int i = 0; i < list.size(); i++) {
            Map<String, String> h = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            if (headers != null) h.putAll(headers);
            h.put("User-Agent", list.get(i));
            Upstream up;
            try {
                up = fetch(url, h, range);
            } catch (Exception ex) {
                if (lastUp != null) return lastUp;
                throw ex;
            }
            if (up.code < 400) {
                closeUpstream(lastUp);
                return up;
            }
            if (up.code != 401 && up.code != 403 && up.code != 406 && up.code != 451 && up.code != 500 && up.code != 502 && up.code != 503) {
                closeUpstream(lastUp);
                return up;
            }
            closeUpstream(lastUp);
            lastUp = up;
        }
        if (lastUp != null) return lastUp;
        throw new IOException("فشل الاتصال");
    }

    private static String readAllText(InputStream in, int max) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        int total = 0;
        while ((n = in.read(buf)) != -1) {
            total += n;
            if (total > max) break;
            bos.write(buf, 0, n);
        }
        return new String(bos.toByteArray(), "UTF-8");
    }

    private static int readHead(InputStream in, byte[] buf) throws IOException {
        int total = 0;
        while (total < buf.length) {
            int n = in.read(buf, total, buf.length - total);
            if (n < 0) break;
            total += n;
        }
        return total;
    }

    private static String reason(int code) {
        switch (code) {
            case 200: return "OK";
            case 206: return "Partial Content";
            case 301: return "Moved Permanently";
            case 302: return "Found";
            case 304: return "Not Modified";
            case 400: return "Bad Request";
            case 401: return "Unauthorized";
            case 403: return "Forbidden";
            case 404: return "Not Found";
            case 405: return "Method Not Allowed";
            case 416: return "Range Not Satisfiable";
            case 429: return "Too Many Requests";
            case 500: return "Internal Server Error";
            case 502: return "Bad Gateway";
            case 503: return "Service Unavailable";
            case 504: return "Gateway Timeout";
            default: return "Status " + code;
        }
    }

    private static boolean looksLikeM3u8(byte[] head, int n) {
        if (n <= 0) return false;
        try {
            String s = new String(head, 0, n, "UTF-8");
            int i = 0;
            while (i < s.length() && (s.charAt(i) == '\uFEFF' || s.charAt(i) == ' ' || s.charAt(i) == '\n'
                    || s.charAt(i) == '\r' || s.charAt(i) == '\t')) i++;
            String rest = s.substring(i);
            return rest.startsWith("#EXTM3U") || rest.startsWith("#EXT-X");
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean looksLikeMpd(byte[] head, int n) {
        if (n <= 0) return false;
        try {
            String s = new String(head, 0, n, "UTF-8");
            int i = 0;
            while (i < s.length() && (s.charAt(i) == '\uFEFF' || s.charAt(i) == ' ' || s.charAt(i) == '\n'
                    || s.charAt(i) == '\r' || s.charAt(i) == '\t')) i++;
            String rest = s.substring(i);
            return rest.startsWith("<?xml") && rest.contains("<MPD") || rest.startsWith("<MPD");
        } catch (Exception e) { return false; }
    }

    private static final Set<String> FORWARD_HEADERS = new LinkedHashSet<>();
    static {
        FORWARD_HEADERS.add("user-agent");
        FORWARD_HEADERS.add("referer");
        FORWARD_HEADERS.add("origin");
        FORWARD_HEADERS.add("cookie");
        FORWARD_HEADERS.add("accept");
        FORWARD_HEADERS.add("accept-language");
    }

    private Map<String, String> headersFromToken(String token) {
        Map<String, String> out = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        if (token == null || token.isEmpty()) return out;
        try {
            JSONObject h = new JSONObject(Core.b64UrlDecode(token));
            Iterator<String> it = h.keys();
            while (it.hasNext()) {
                String k = it.next();
                String lk = k.toLowerCase(Locale.ROOT);
                if (!FORWARD_HEADERS.contains(lk)) continue;
                String v = safeHeaderValue(h.optString(k, ""));
                if (!v.isEmpty()) out.put(k, v);
            }
        } catch (Exception ignored) { }
        return out;
    }

    public WebResourceResponse handleProxy(WebResourceRequest request, Uri u) {
        String uParam = u.getQueryParameter("u");
        if (!Core.isHttp(uParam)) return simple(400, "Bad Request", "text/plain", "رابط غير صالح");
        uParam = sanitizeUpstreamUrl(uParam);
        String token = u.getQueryParameter("h");
        Map<String, String> headers = headersFromToken(token);
        if (!headers.containsKey("User-Agent")) headers.put("User-Agent", Core.DEFAULT_UA);
        headers.put("Accept", "*/*");
        String suffix = "&h=" + Core.enc(token == null ? "" : token);

        String range = null;
        Map<String, String> reqH = request == null ? null : request.getRequestHeaders();
        if (reqH != null) {
            for (Map.Entry<String, String> e : reqH.entrySet()) {
                if (e.getKey() != null && e.getKey().equalsIgnoreCase("range")) { range = e.getValue(); break; }
            }
        }

        Upstream up = null;
        try {
            up = fetchWithFallback(uParam, headers, range);
            String lowType = up.contentType.toLowerCase(Locale.ROOT);
            BufferedInputStream bin = new BufferedInputStream(up.stream, 32768);
            bin.mark(2048);
            byte[] head = new byte[512];
            int hn = readHead(bin, head);
            bin.reset();
            boolean hls = up.code < 400 && (lowType.contains("mpegurl") || lowType.contains("m3u8") || looksLikeM3u8(head, hn));
            boolean mpd = up.code < 400 && !hls && (lowType.contains("dash+xml") || uParam.toLowerCase(Locale.ROOT).contains(".mpd") || looksLikeMpd(head, hn));
            if (mpd) {
                String text = readAllText(bin, MAX_PLAYLIST);
                try { bin.close(); } catch (Exception ignored) { }
                if (text.contains("<MPD")) {
                    String rewritten = Core.rewriteMpd(text, up.finalUrl, suffix);
                    byte[] b = rewritten.getBytes("UTF-8");
                    Map<String, String> h = new HashMap<>();
                    h.put("Content-Type", "application/dash+xml; charset=utf-8");
                    h.put("Content-Length", String.valueOf(b.length));
                    h.put("Cache-Control", "no-store");
                    h.put("Access-Control-Allow-Origin", "*");
                    return new WebResourceResponse("application/dash+xml", "utf-8", 200, "OK", h, new ByteArrayInputStream(b));
                }
                return simple(502, "Bad Gateway", "text/plain", "تعذر قراءة قائمة DASH من المصدر");
            }

            if (hls) {
                String text = readAllText(bin, MAX_PLAYLIST);
                try { bin.close(); } catch (Exception ignored) { }
                String rewritten = Core.rewriteM3u8(text, up.finalUrl, suffix);
                byte[] b = rewritten.getBytes("UTF-8");
                Map<String, String> h = new HashMap<>();
                h.put("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
                h.put("Content-Length", String.valueOf(b.length));
                h.put("Cache-Control", "no-store");
                h.put("Access-Control-Allow-Origin", "*");
                return new WebResourceResponse("application/vnd.apple.mpegurl", "utf-8", 200, "OK", h, new ByteArrayInputStream(b));
            }

            String mime = up.contentType;
            if (mime == null || mime.isEmpty() || mime.contains(";")) {
                String baseMime = mime == null ? "" : mime;
                int semi = baseMime.indexOf(';');
                if (semi >= 0) baseMime = baseMime.substring(0, semi);
                mime = baseMime.trim();
            }
            if (hn > 0 && (head[0] & 0xFF) == 0x47) {
                mime = "video/mp2t";
            } else if (hn >= 8 && head[4] == 'f' && head[5] == 't' && head[6] == 'y' && head[7] == 'p') {
                mime = "video/mp4";
            } else if (hn >= 3 && (head[0] & 0xFF) == 0x49 && (head[1] & 0xFF) == 0x44 && (head[2] & 0xFF) == 0x33) {
                mime = "audio/mpeg";
            } else if (hn >= 2 && (head[0] & 0xFF) == 0xFF && ((head[1] & 0xE0) == 0xE0)) {
                mime = "audio/mpeg";
            } else if (mime.toLowerCase(Locale.ROOT).startsWith("text/html") || mime.toLowerCase(Locale.ROOT).startsWith("image/")) {
                closeUpstream(up);
                return simple(502, "Bad Gateway", "text/plain", "المصدر أرجع صفحة أو صورة وليس بث فيديو");
            } else if (mime.isEmpty() || "application/octet-stream".equalsIgnoreCase(mime)) {
                mime = guessMime(uParam);
            }
            Map<String, String> h = new HashMap<>();
            h.put("Content-Type", mime);
            String len = up.conn.getHeaderField("Content-Length");
            if (len != null) h.put("Content-Length", len);
            String cr = up.conn.getHeaderField("Content-Range");
            if (cr != null) h.put("Content-Range", cr);
            String ar = up.conn.getHeaderField("Accept-Ranges");
            h.put("Accept-Ranges", ar != null ? ar : "bytes");
            String etag = up.conn.getHeaderField("ETag");
            if (etag != null) h.put("ETag", etag);
            String lm = up.conn.getHeaderField("Last-Modified");
            if (lm != null) h.put("Last-Modified", lm);
            h.put("Access-Control-Allow-Origin", "*");
            if (up.code == 200 || up.code == 206) h.put("Cache-Control", "no-store");
            // نغلق التدفق فقط بدون disconnect حتى يُعاد استخدام نفس الاتصال (keep-alive) للمقطع التالي
            InputStream wrapped = new FilterInputStream(bin) {
                public void close() throws IOException {
                    try { super.close(); } catch (Exception ignored) { }
                }
            };
            return new WebResourceResponse(mime, null, up.code, reason(up.code), h, wrapped);
        } catch (Exception e) {
            closeUpstream(up);
            String msg = e.getMessage();
            if (msg == null) msg = e.getClass().getSimpleName();
            return simple(502, "Bad Gateway", "text/plain", "تعذر الوصول إلى المصدر: " + msg);
        }
    }

    private static String guessMime(String url) {
        String p = url == null ? "" : url.toLowerCase(Locale.ROOT);
        int q = p.indexOf('?');
        if (q >= 0) p = p.substring(0, q);
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".aac")) return "audio/aac";
        if (p.endsWith(".m4a")) return "audio/mp4";
        if (p.endsWith(".3gp")) return "video/3gpp";
        if (p.endsWith(".mp4") || p.endsWith(".m4v")) return "video/mp4";
        if (p.endsWith(".webm")) return "video/webm";
        if (p.endsWith(".mkv")) return "video/x-matroska";
        if (p.endsWith(".mov")) return "video/quicktime";
        if (p.endsWith(".flv")) return "video/x-flv";
        if (p.endsWith(".avi")) return "video/x-msvideo";
        if (p.endsWith(".ts")) return "video/mp2t";
        if (p.endsWith(".m4s")) return "video/iso.segment";
        if (p.endsWith(".m3u8")) return "application/vnd.apple.mpegurl";
        if (p.endsWith(".vtt")) return "text/vtt";
        if (p.endsWith(".key")) return "application/octet-stream";
        return "application/octet-stream";
    }

    private static int parseInt(String s, int d) {
        if (s == null) return d;
        try { return Integer.parseInt(s.trim()); } catch (Exception e) { return d; }
    }
}
