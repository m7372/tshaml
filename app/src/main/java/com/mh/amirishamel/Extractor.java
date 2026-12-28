package com.mh.amirishamel;

import java.net.URI;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Turns an embed page into a direct HLS/MP4 link (handles packed JS and one nested iframe). */
public final class Extractor {
    public static final class Resolved {
        public final String url, ua, referer;
        Resolved(String url, String ua, String referer) { this.url = url; this.ua = ua; this.referer = referer; }
    }

    private static final Pattern PACKED = Pattern.compile("\\}\\('(.*?)',\\s*(\\d+),\\s*(\\d+),\\s*'(.*?)'\\.split\\('\\|'\\)", Pattern.DOTALL);
    private static final Pattern M3U8 = Pattern.compile("https?://[^\"'\\s\\\\<>]+?\\.m3u8[^\"'\\s\\\\<>]*");
    // (?![a-zA-Z]) حتى لا يُحسب نطاق مثل www.mp4upload.com رابط فيديو
    private static final Pattern MP4 = Pattern.compile("https?://[^\"'\\s\\\\<>]+?\\.mp4(?![a-zA-Z])[^\"'\\s\\\\<>]*");
    /** روابط بدون بروتوكول مثل mixdrop: wurl="//a-delivery.mxcontent.net/v2/x.mp4?s=..." */
    private static final Pattern REL_MEDIA = Pattern.compile("(?<![:\\w/])//[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/[^\"'\\s\\\\<>]+?\\.(?:m3u8|mp4)(?![a-zA-Z])[^\"'\\s\\\\<>]*");
    private static final Pattern IFRAME = Pattern.compile("<iframe[^>]+src=[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern SOURCE = Pattern.compile("<source[^>]+src=[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern WATCH = Pattern.compile("<a[^>]+href=[\"']([^\"']*(?:/watch/|watch\\.php\\?|/watch\\?)[^\"']*)[\"']", Pattern.CASE_INSENSITIVE);

    public static boolean isDirect(String u) {
        String l = u == null ? "" : u.toLowerCase();
        int q = l.indexOf('?');
        if (q >= 0) l = l.substring(0, q);
        return l.contains(".m3u8") || l.contains(".m3u") || hasMp4(l) || l.contains(".mpd")
                || l.contains(".webm") || l.contains(".mkv") || l.contains(".m4v") || l.contains(".mov")
                || l.contains(".flv") || l.contains(".avi") || l.contains(".3gp") || l.contains("mono.json")
                || l.endsWith(".ts") || l.endsWith(".mp3") || l.endsWith(".aac") || l.endsWith(".m4a");
    }

    /** ".mp4" كامتداد فقط، لا كجزء من نطاق مثل mp4upload.com */
    static boolean hasMp4(String l) {
        int i = l.indexOf(".mp4");
        while (i >= 0) {
            int j = i + 4;
            if (j >= l.length() || !Character.isLetter(l.charAt(j))) return true;
            i = l.indexOf(".mp4", j);
        }
        return false;
    }

    private static String cleanUrl(String u) {
        if (u == null) return "";
        return htmlUnescape(u).trim().replace("\\/", "/").replace(" ", "%20").replace("\t", "%20");
    }

    private static String encodeNonAscii(String raw) {
        if (raw == null) return "";
        StringBuilder sb = new StringBuilder(raw.length() + 32);
        for (int i = 0; i < raw.length(); ) {
            int cp = raw.codePointAt(i);
            i += Character.charCount(cp);
            if (cp < 128) sb.append((char) cp);
            else {
                try {
                    byte[] bs = new String(Character.toChars(cp)).getBytes("UTF-8");
                    for (byte b : bs) sb.append(String.format("%%%02X", b & 0xFF));
                } catch (Exception ignored) { }
            }
        }
        return sb.toString();
    }

    /** ترميز الأحرف العربية في روابط الصور/الصفحات حتى تفتح في WebView القديم. */
    public static String encodeUrl(String raw) { return encodeNonAscii(raw); }

    private static String absolute(String base, String u) {
        u = cleanUrl(u);
        try { return Core.resolve(base, u); }
        catch (Exception e) { return u; }
    }

    private static String htmlUnescape(String s) {
        if (s == null) return "";
        return s.replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'")
                .replace("&lt;", "<").replace("&gt;", ">");
    }

    public static Resolved resolve(String url, String ua) throws Exception {
        return resolve(url, ua, null);
    }

    public static Resolved resolve(String url, String ua, String referer) throws Exception {
        if (url == null) return null;
        url = url.trim().replaceFirst("^\\d+<F>", "");
        int bang = url.indexOf("!http");
        if (bang > 0) url = url.substring(0, bang);
        int rr = url.indexOf("<<R>>");
        if (rr > 0) {
            if (referer == null || referer.isEmpty()) referer = url.substring(rr + 5).trim();
            url = url.substring(0, rr).trim();
        }
        url = absolute(url, url);
        // مهم: mono.json في A2 ليس اسمًا خاطئًا؛ هو نفسه قائمة HLS صالحة (mono.m3u8 يعطي 404)
        String useUa = ua == null || ua.isEmpty() ? Api.BROWSER_UA : ua;
        if (isDirect(url)) return new Resolved(url, useUa, referer);
        Resolved v = vidaraApi(url, referer);
        if (v != null) return v;
        return fromPage(url, referer, 0);
    }

    /** vidara/vidaraa/byse*: POST /api/stream {filecode} -> streaming_url */
    private static Resolved vidaraApi(String url, String referer) {
        try {
            URI uri = new URI(url);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
            if (!(host.contains("vidara") || host.startsWith("byse"))) return null;
            String path = uri.getPath() == null ? "" : uri.getPath();
            String code = path.substring(path.lastIndexOf('/') + 1);
            if (code.isEmpty()) return null;
            Map<String, String> h = new HashMap<>();
            h.put("Referer", url);
            h.put("Origin", uri.getScheme() + "://" + uri.getHost());
            String body = Api.postJson(uri.getScheme() + "://" + uri.getHost() + "/api/stream",
                    "{\"filecode\":\"" + code + "\",\"device\":\"desktop\",\"codecs\":[]}", h);
            Matcher m = Pattern.compile("\"streaming_url\"\\s*:\\s*\"([^\"]+)\"").matcher(body);
            if (m.find()) {
                String su = m.group(1).replace("\\/", "/");
                if (su.startsWith("http")) return new Resolved(su, Api.BROWSER_UA, url);
            }
        } catch (Exception ignored) {}
        return null;
    }

    private static Resolved fromPage(String url, String parent, int depth) throws Exception {
        url = encodeNonAscii(url);
        URI uri = new URI(url);
        String origin = uri.getScheme() + "://" + uri.getHost() + "/";
        Map<String, String> h = new HashMap<>();
        h.put("User-Agent", Api.BROWSER_UA);
        h.put("Referer", parent != null ? parent : origin);
        String html = Api.fetch(url, h).replace("\\/", "/");
        StringBuilder text = new StringBuilder(html);
        Matcher m = PACKED.matcher(html);
        while (m.find()) {
            try { text.append('\n').append(unpack(m.group(1), Integer.parseInt(m.group(2)), m.group(4).split("\\|", -1))); }
            catch (Exception ignored) {}
        }
        String all = text.toString().replace("\\/", "/");
        // روابط مشفرة base64 داخل الصفحة
        Matcher b64 = Pattern.compile("[A-Za-z0-9+/=]{60,}").matcher(all);
        StringBuilder decoded = new StringBuilder();
        while (b64.find()) {
            try {
                byte[] d = android.util.Base64.decode(b64.group(), android.util.Base64.DEFAULT);
                String ds = new String(d, "UTF-8");
                if (ds.contains("http")) decoded.append('\n').append(ds);
            } catch (Exception ignored) {}
        }
        all = all + decoded.toString();
        // <source src="..."> قد يحتوي مسافات داخل اسم الملف (مثل: G.O.A.T (2026).mp4)
        Matcher sm = SOURCE.matcher(html);
        while (sm.find()) {
            String su = absolute(url, htmlUnescape(sm.group(1)));
            if (su.startsWith("http") && (isDirect(su) || su.contains(".m3u8") || su.contains(".mpd") || su.contains("/stream"))) {
                return new Resolved(su, Api.BROWSER_UA, url);
            }
        }
        Matcher f = M3U8.matcher(all);
        if (f.find()) return new Resolved(cleanUrl(f.group()), Api.BROWSER_UA, url);
        f = Pattern.compile("https?://[^\"'\\s\\\\<>]+?\\.mpd[^\"'\\s\\\\<>]*").matcher(all);
        if (f.find()) return new Resolved(cleanUrl(f.group()), Api.BROWSER_UA, url);
        f = MP4.matcher(all);
        if (f.find()) return new Resolved(cleanUrl(f.group()), Api.BROWSER_UA, url);
        f = REL_MEDIA.matcher(all);
        if (f.find()) return new Resolved("https:" + cleanUrl(f.group()), Api.BROWSER_UA, url);
        // doodstream/playmogo: /pass_md5/<id>/<token>
        Matcher pm = Pattern.compile("/pass_md5/([^\"'\\s]+)").matcher(all);
        if (pm.find()) {
            try {
                Map<String, String> ph = new HashMap<>();
                ph.put("User-Agent", Api.BROWSER_UA);
                ph.put("Referer", url);
                String base = Api.fetch(origin + "pass_md5/" + pm.group(1), ph).trim();
                Matcher tm = Pattern.compile("token=([A-Za-z0-9]+)").matcher(all);
                if (base.startsWith("http") && tm.find()) {
                    return new Resolved(base + "?token=" + tm.group(1) + "&expiry=" + System.currentTimeMillis(),
                            Api.BROWSER_UA, url);
                }
            } catch (Exception ignored) {}
        }
        if (depth < 3) {
            // صفحات الحلقات (توب سينما/أكوام) تعرض زر مشاهدة وحيدًا بدل iframe مباشر
            Matcher wm = WATCH.matcher(html);
            String watchOnly = null;
            int watchDistinct = 0;
            while (wm.find()) {
                String w = absolute(url, htmlUnescape(wm.group(1)));
                if (!w.startsWith("http") || w.equals(url)) continue;
                if (watchOnly == null) watchOnly = w;
                else if (!watchOnly.equals(w)) { watchDistinct++; break; }
            }
            if (watchOnly != null && watchDistinct == 0) {
                try { Resolved r = fromPage(watchOnly, url, depth + 1); if (r != null) return r; } catch (Exception ignored) { }
            }
            Matcher fr = IFRAME.matcher(html);
            while (fr.find()) {
                String src = absolute(url, htmlUnescape(fr.group(1)));
                if (!src.startsWith("http")) continue;
                try { Resolved r = fromPage(src, url, depth + 1); if (r != null) return r; } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private static String unpack(String p, int a, String[] k) {
        Matcher m = Pattern.compile("\\b\\w+\\b").matcher(p);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            String w = m.group();
            int i = unbase(w, a);
            String r = (i >= 0 && i < k.length && !k[i].isEmpty()) ? k[i] : w;
            m.appendReplacement(sb, Matcher.quoteReplacement(r));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    private static int unbase(String s, int a) {
        String d = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
        long n = 0;
        for (char ch : s.toCharArray()) {
            int v = d.indexOf(ch);
            if (v < 0 || v >= a) return -1;
            n = n * a + v;
            if (n > Integer.MAX_VALUE) return -1;
        }
        return (int) n;
    }
}
