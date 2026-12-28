package com.mh.amirishamel;

import android.util.Base64;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class Core {
    public static final String VHOST = "app.amirishamel.local";
    public static final String APP_NAME = "الأميري شامل";
    public static final String APP_VERSION = "1.2.2";
    public static final int APP_VERSION_CODE = 12;
    public static final String DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36";

    private static final Pattern URI_ATTR = Pattern.compile("URI=\"([^\"]*)\"");
    private static final SecureRandom RNG = new SecureRandom();
    private static final char[] HEX = "0123456789abcdef".toCharArray();

    private Core() { }

    public static String enc(String s) {
        try {
            return URLEncoder.encode(s == null ? "" : s, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            return s == null ? "" : s;
        }
    }

    public static String resolve(String base, String ref) {
        try {
            return new java.net.URI(base).resolve(ref).toString();
        } catch (Exception e) {
            try {
                if (ref.startsWith("http://") || ref.startsWith("https://")) return ref;
                if (ref.startsWith("//")) {
                    int i = base.indexOf("://");
                    String scheme = i > 0 ? base.substring(0, i) : "http";
                    return scheme + ":" + ref;
                }
                if (ref.startsWith("/")) {
                    int i = base.indexOf("://");
                    int slash = base.indexOf('/', i + 3);
                    return slash > 0 ? base.substring(0, slash) + ref : base + ref;
                }
                int q = base.indexOf('?');
                String clean = q >= 0 ? base.substring(0, q) : base;
                int slash = clean.lastIndexOf('/');
                return slash > 0 ? clean.substring(0, slash + 1) + ref : clean + "/" + ref;
            } catch (Exception ignored) {
                return ref;
            }
        }
    }

    private static String fixDataUri(String uri) {
        try {
            int pos = uri.toLowerCase(Locale.ROOT).indexOf(";base64,");
            if (pos < 0) return uri;
            byte[] outer = Base64.decode(uri.substring(pos + 8), Base64.DEFAULT);
            if (outer == null || outer.length < 4) return uri;
            if (!"ENC:".equals(new String(outer, 0, 4, "UTF-8"))) return uri;
            byte[] inner = Base64.decode(new String(outer, 4, outer.length - 4, "UTF-8"), Base64.DEFAULT);
            if (inner == null) return uri;
            if (inner.length != 16 && inner.length != 24 && inner.length != 32) return uri;
            return "data:application/octet-stream;base64," + Base64.encodeToString(inner, Base64.NO_WRAP);
        } catch (Exception e) {
            return uri;
        }
    }

    public static String rewriteM3u8(String text, String baseUrl, String suffix) {
        StringBuilder sb = new StringBuilder(text.length() + 512);
        String[] lines = text.split("\n", -1);
        for (int n = 0; n < lines.length; n++) {
            String line = lines[n];
            if (n > 0) sb.append("\n");
            String s = line.trim();
            if (s.isEmpty()) { sb.append(line); continue; }
            if (s.startsWith("#")) {
                if (s.contains("URI=\"")) {
                    Matcher m = URI_ATTR.matcher(line);
                    StringBuffer out = new StringBuffer();
                    while (m.find()) {
                        String raw = m.group(1);
                        String low = raw.toLowerCase(Locale.ROOT);
                        String rep = raw;
                        if (!raw.isEmpty() && low.startsWith("data:")) {
                            rep = fixDataUri(raw);
                        } else if (!raw.isEmpty() && !low.startsWith("skd:") && !low.startsWith("blob:")) {
                            String abs = resolve(baseUrl, raw);
                            if (abs.startsWith("http://") || abs.startsWith("https://")) {
                                rep = "/proxy?u=" + enc(abs) + suffix;
                            }
                        }
                        m.appendReplacement(out, Matcher.quoteReplacement("URI=\"" + rep + "\""));
                    }
                    m.appendTail(out);
                    sb.append(out);
                } else {
                    sb.append(line);
                }
            } else {
                String abs = resolve(baseUrl, s);
                if (abs.startsWith("http://") || abs.startsWith("https://")) {
                    sb.append("/proxy?u=").append(enc(abs)).append(suffix);
                } else {
                    sb.append(line);
                }
            }
        }
        return sb.toString();
    }

    private static String proxyTemplate(String abs, String suffix) {
        // يبقي عناصر قالب DASH مثل $Number$ كما هي حتى يستبدلها المشغل
        StringBuilder out = new StringBuilder("/proxy?u=");
        String[] parts = abs.split("(?=\\$)|(?<=\\$)", -1);
        boolean inVar = false;
        for (String part : parts) {
            if (part.equals("$")) { out.append("$"); inVar = !inVar; }
            else if (inVar) out.append(part);
            else out.append(enc(part));
        }
        return out.append(suffix).toString();
    }

    /** يعيد كتابة روابط مقاطع MPD النسبية لتمر عبر البروكسي بالهيدرز نفسها. */
    public static String rewriteMpd(String text, String baseUrl, String suffix) {
        Pattern attr = Pattern.compile("(media|initialization|sourceURL|href)=\"([^\"]+)\"");
        Matcher m = attr.matcher(text);
        StringBuffer out = new StringBuffer();
        while (m.find()) {
            String raw = m.group(2);
            String rep = raw;
            if (!raw.isEmpty() && !raw.startsWith("data:")) {
                String abs = resolve(baseUrl, raw.replace("$", "%24"));
                abs = abs.replace("%24", "$");
                if (abs.startsWith("http://") || abs.startsWith("https://")) rep = proxyTemplate(abs, suffix);
            }
            m.appendReplacement(out, Matcher.quoteReplacement(m.group(1) + "=\"" + rep + "\""));
        }
        m.appendTail(out);
        String res = out.toString();
        Pattern base = Pattern.compile("<BaseURL>([^<]+)</BaseURL>");
        Matcher bm = base.matcher(res);
        StringBuffer out2 = new StringBuffer();
        while (bm.find()) {
            String abs = resolve(baseUrl, bm.group(1).trim());
            String rep = (abs.startsWith("http://") || abs.startsWith("https://"))
                    ? proxyTemplate(abs, suffix) : bm.group(1);
            bm.appendReplacement(out2, Matcher.quoteReplacement("<BaseURL>" + rep + "</BaseURL>"));
        }
        bm.appendTail(out2);
        return out2.toString();
    }

    public static String jsonStr(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                default:
                    if (c < 0x20) sb.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.toString();
    }

    public static String errorJson(String msg) {
        return "{\"ok\":false,\"error\":\"" + jsonStr(msg == null ? "خطأ" : msg) + "\"}";
    }

    public static String hex(byte[] data) {
        char[] out = new char[data.length * 2];
        for (int i = 0; i < data.length; i++) {
            int v = data[i] & 0xFF;
            out[i * 2] = HEX[v >>> 4];
            out[i * 2 + 1] = HEX[v & 0x0F];
        }
        return new String(out);
    }

    public static String digestHex(String algo, String text) {
        try {
            MessageDigest md = MessageDigest.getInstance(algo);
            return hex(md.digest(text.getBytes("UTF-8")));
        } catch (Exception e) {
            return "";
        }
    }

    public static String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        RNG.nextBytes(b);
        return hex(b);
    }

    public static String b64Url(String text) {
        try {
            return Base64.encodeToString(text.getBytes("UTF-8"),
                    Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
        } catch (Exception e) {
            return "";
        }
    }

    public static String b64UrlDecode(String text) {
        if (text == null) return "";
        try {
            int pad = (4 - (text.length() % 4)) % 4;
            StringBuilder s = new StringBuilder(text);
            for (int i = 0; i < pad; i++) s.append('=');
            return new String(Base64.decode(s.toString(), Base64.URL_SAFE), "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    public static boolean isHttp(String url) {
        return url != null && (url.startsWith("http://") || url.startsWith("https://"));
    }
}
