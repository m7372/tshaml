package com.mh.amirishamel;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * الأميري شامل = محتوى A2 فقط (احمد ال علي TV).
 * يجلب صفحات index.php مباشرة من A2 عند التشغيل مع كاش 10 أيام،
 * حتى تكون الباقات والقنوات والأفلام محدثة من مصدرها.
 */
public final class A2 {
    public static final String BASE = "https://jefytey7556.optikl.ink/A2/index.php";
    public static final long CACHE_MS = 10L * 24 * 3600 * 1000;

    public static final String[][] PACKAGES = {
            {"genral", "جنرال TV"}, {"tod", "TOD"}, {"ostora", "الأسطورة"},
            {"aymane", "ايمن TV"}, {"drama", "دراما لايف"}, {"sham", "الشام TV"}
    };
    public static final String[][] SERVERS = {
            {"myseed", "ماي سيد"}, {"akwam", "أكوام"}, {"ahwak", "أهواك TV"},
            {"topcineema", "توب سينما"}, {"laroza", "لاروزا"}, {"aylol", "أيلول"},
            {"cimaaclub", "سيما كلوب"}, {"mycima", "ماي سيما"}, {"cimalight", "سيما لايت"}
    };
    /** أقسام الأسطورة الخاصة بالترفيه: أفلام/مسلسلات/مسرحيات/أنمي — تظهر في الترفيه لا المباشر. */
    public static final Set<String> OSTORA_ENT_CATS = new HashSet<>();
    static {
        String[] ids = {"18", "31", "19", "20", "28", "21", "30", "23", "6", "24"};
        for (String id : ids) OSTORA_ENT_CATS.add(id);
    }

    private static File dir;

    public static void init(Context c) {
        dir = new File(c.getCacheDir(), "a2");
        dir.mkdirs();
    }

    public static boolean isPackage(String p) {
        for (String[] x : PACKAGES) if (x[0].equals(p)) return true;
        return false;
    }

    public static boolean isServer(String s) {
        for (String[] x : SERVERS) if (x[0].equals(s)) return true;
        return false;
    }

    public static String packageName(String p) {
        for (String[] x : PACKAGES) if (x[0].equals(p)) return x[1];
        return p;
    }

    /** جلب صفحة A2 مع كاش 10 أيام؛ عند فشل الشبكة يرجع للكاش القديم إن وجد. */
    public static String page(String query, boolean force) throws Exception {
        String url = BASE + "?" + query;
        File f = dir == null ? null : new File(dir, md5(url));
        if (!force && f != null && f.exists()
                && System.currentTimeMillis() - f.lastModified() < CACHE_MS) {
            return read(f);
        }
        try {
            String body = Api.fetch(url, null);
            // صفحات الخطأ (تعذّر جلب الأقسام) لا تُخزّن حتى تُعاد المحاولة لاحقًا
            if (f != null && !body.contains("class=\"err\"")) {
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
        FileInputStream in = new FileInputStream(f);
        try {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } finally { in.close(); }
    }

    private static String md5(String s) {
        try {
            byte[] d = MessageDigest.getInstance("MD5").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder();
            for (byte x : d) b.append(String.format("%02x", x));
            return b.toString();
        } catch (Exception e) { return String.valueOf(s.hashCode()); }
    }

    public static String unescape(String s) {
        if (s == null) return "";
        return s.replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'")
                .replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ").trim();
    }

    public static String stripTags(String s) {
        return unescape(s == null ? "" : s.replaceAll("<[^>]+>", " ")).replaceAll("\\s+", " ").trim();
    }

    private static final Pattern CARD = Pattern.compile(
            "<a class=\"(?:card|chrow)\" href=\"([^\"]+)\">(.*?)</a>", Pattern.DOTALL);
    private static final Pattern IMG = Pattern.compile("<img[^>]+src=\"([^\"]+)\"");
    private static final Pattern TT = Pattern.compile("<div class=\"tt\">(.*?)</div>", Pattern.DOTALL);

    /** بطاقات الصفحة: عنوان + صورة + باراميترات الرابط (p/c/sub/ch أو s/u). */
    public static JSONArray cards(String html) throws Exception {
        JSONArray out = new JSONArray();
        Matcher m = CARD.matcher(html == null ? "" : html);
        while (m.find()) {
            String href = unescape(m.group(1));
            String inner = m.group(2);
            JSONObject o = new JSONObject();
            Matcher tm = TT.matcher(inner);
            String title = tm.find() ? stripTags(tm.group(1)) : "";
            if (title.isEmpty()) { // قنوات جنرال/TOD/ايمن تأتي صفوف chrow بعنوان chn
                Matcher cm = Pattern.compile("<span class=\"chn\">(.*?)</span>", Pattern.DOTALL).matcher(inner);
                if (cm.find()) title = stripTags(cm.group(1));
            }
            o.put("title", title);
            Matcher im = IMG.matcher(inner);
            o.put("img", im.find() ? unescape(im.group(1)) : "");
            int q = href.indexOf('?');
            if (q >= 0) {
                for (String pair : href.substring(q + 1).split("&")) {
                    int eq = pair.indexOf('=');
                    if (eq > 0) {
                        String k = pair.substring(0, eq);
                        String v = pair.substring(eq + 1);
                        try { v = URLDecoder.decode(v, "UTF-8"); } catch (Exception ignored) { }
                        o.put(k, v);
                    }
                }
            }
            if (!o.optString("title").isEmpty()) out.put(o);
        }
        return out;
    }

    public static String errorText(String html) {
        if (html == null) return "";
        Matcher m = Pattern.compile("<div class=\"err\">(.*?)</div>", Pattern.DOTALL).matcher(html);
        return m.find() ? stripTags(m.group(1)) : "";
    }

    private static final Pattern KV = Pattern.compile(
            "<span class=\"k\">(.*?)</span><div class=\"v\"[^>]*><code>(.*?)</code>", Pattern.DOTALL);

    /** صفحة قناة: اسم + صورة + سيرفرات بجودات وروابط وهيدرز. */
    public static JSONObject channelDetail(String html) throws Exception {
        JSONObject out = new JSONObject();
        Matcher nm = Pattern.compile("<div class=\"chnm\">(.*?)</div>", Pattern.DOTALL).matcher(html);
        out.put("title", nm.find() ? stripTags(nm.group(1)) : "");
        Matcher im = Pattern.compile("<div class=\"chhead\"><img[^>]+src=\"([^\"]+)\"").matcher(html);
        out.put("img", im.find() ? unescape(im.group(1)) : "");

        java.util.List<String> labels = new java.util.ArrayList<>();
        Matcher lm = Pattern.compile("<button class=\"srvchip[^\"]*\"[^>]*>(.*?)</button>", Pattern.DOTALL).matcher(html);
        while (lm.find()) labels.add(stripTags(lm.group(1)));

        JSONArray servers = new JSONArray();
        String[] parts = html.split("<div class=\"srvp\"");
        for (int i = 1; i < parts.length; i++) {
            JSONObject s = new JSONObject();
            s.put("label", i - 1 < labels.size() ? labels.get(i - 1) : ("سيرفر " + i));
            JSONObject headers = new JSONObject();
            Matcher kv = KV.matcher(parts[i]);
            while (kv.find()) {
                String k = stripTags(kv.group(1));
                String v = unescape(kv.group(2));
                if (k.contains("رابط التشغيل")) s.put("url", v);
                else if (k.equalsIgnoreCase("User-Agent")) headers.put("User-Agent", v);
                else if (k.equalsIgnoreCase("Referer")) headers.put("Referer", v);
                else if (k.equalsIgnoreCase("Origin")) headers.put("Origin", v);
                else if (k.equalsIgnoreCase("Headers")) {
                    for (String line : v.split("\n")) {
                        int c = line.indexOf(':');
                        if (c > 0) {
                            String hk = line.substring(0, c).trim();
                            String hv = line.substring(c + 1).trim();
                            if (hk.equalsIgnoreCase("user-agent")) headers.put("User-Agent", hv);
                            else if (hk.equalsIgnoreCase("referer")) headers.put("Referer", hv);
                            else if (hk.equalsIgnoreCase("origin")) headers.put("Origin", hv);
                            else if (hk.equalsIgnoreCase("cookie")) headers.put("Cookie", hv);
                        }
                    }
                }
            }
            if (!s.optString("url").isEmpty()) {
                s.put("headers", headers);
                servers.put(s);
            }
        }
        out.put("servers", servers);
        return out;
    }

    /** صفحة عمل ترفيه: روابط تشغيل مباشرة + روابط مشغّلات/مشاهدة (حلقات). */
    public static JSONObject entDetail(String html) throws Exception {
        JSONObject out = new JSONObject();
        Matcher tm = Pattern.compile("<div class=\"box\"><div style=\"[^\"]*\">(.*?)</div>", Pattern.DOTALL).matcher(html);
        out.put("title", tm.find() ? stripTags(tm.group(1)) : "");
        JSONArray direct = new JSONArray();
        JSONArray watch = new JSONArray();
        String pageUrl = "";
        Matcher kv = KV.matcher(html);
        while (kv.find()) {
            String k = stripTags(kv.group(1));
            String v = unescape(kv.group(2));
            if (k.contains("روابط التشغيل المباشرة")) direct.put(v);
            else if (k.contains("روابط مشغّلات") || k.contains("مشاهدة")) watch.put(v);
            else if (k.contains("صفحة العمل")) pageUrl = v;
        }
        out.put("direct", direct);
        out.put("watch", watch);
        out.put("page", pageUrl);
        return out;
    }
}
