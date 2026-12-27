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
    private static final Pattern MP4 = Pattern.compile("https?://[^\"'\\s\\\\<>]+?\\.mp4[^\"'\\s\\\\<>]*");
    private static final Pattern IFRAME = Pattern.compile("<iframe[^>]+src=[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE);

    public static boolean isDirect(String u) {
        String l = u.toLowerCase();
        return l.contains(".m3u8") || l.contains(".mp4") || l.contains(".mpd")
                || l.contains("mono.json") || l.matches(".*\\.ts(\\?.*)?$");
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
        if (url.startsWith("//")) url = "https:" + url;
        if (url.contains("mono.json")) url = url.replace("mono.json", "mono.m3u8");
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
        Matcher f = M3U8.matcher(all);
        if (f.find()) return new Resolved(f.group(), Api.BROWSER_UA, url);
        f = Pattern.compile("https?://[^\"'\\s\\\\<>]+?\\.mpd[^\"'\\s\\\\<>]*").matcher(all);
        if (f.find()) return new Resolved(f.group(), Api.BROWSER_UA, url);
        f = MP4.matcher(all);
        if (f.find()) return new Resolved(f.group(), Api.BROWSER_UA, url);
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
            Matcher fr = IFRAME.matcher(html);
            while (fr.find()) {
                String src = fr.group(1);
                if (src.startsWith("//")) src = "https:" + src;
                else if (src.startsWith("/")) src = uri.getScheme() + "://" + uri.getHost() + src;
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
