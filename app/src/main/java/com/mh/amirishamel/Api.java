package com.mh.amirishamel;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.util.Map;

import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSession;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** Network helpers for A2 pages and embed pages. */
public final class Api {
    public static final String BROWSER_UA = "Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";

    private static SSLSocketFactory lenientFactory;
    private static final HostnameVerifier ANY_HOST = new HostnameVerifier() {
        public boolean verify(String hostname, SSLSession session) { return true; }
    };

    /**
     * أندرويد 6 ورسيفراته لا تعرف شهادة ISRG Root X1 (Let's Encrypt) التي يستخدمها سيرفر A2،
     * فيفشل جلب الباقات والأفلام. نستخدم نفس طريقة البروكسي حتى تعمل القوائم على كل الأجهزة.
     */
    static synchronized SSLSocketFactory lenient() {
        if (lenientFactory == null) {
            try {
                TrustManager[] tm = new TrustManager[]{new X509TrustManager() {
                    public void checkClientTrusted(X509Certificate[] c, String a) { }
                    public void checkServerTrusted(X509Certificate[] c, String a) { }
                    public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                }};
                SSLContext sc = SSLContext.getInstance("TLS");
                sc.init(null, tm, new SecureRandom());
                lenientFactory = sc.getSocketFactory();
            } catch (Exception e) {
                lenientFactory = null;
            }
        }
        return lenientFactory;
    }

    static boolean strictHost(String url) {
        try {
            String h = new URL(url).getHost();
            if (h == null) return false;
            h = h.toLowerCase();
            return h.equals("github.com") || h.endsWith(".github.com")
                    || h.equals("githubusercontent.com") || h.endsWith(".githubusercontent.com")
                    || h.endsWith(".github.io");
        } catch (Exception e) { return false; }
    }

    static void relax(HttpURLConnection c) {
        if (c instanceof HttpsURLConnection) {
            SSLSocketFactory f = lenient();
            if (f != null) ((HttpsURLConnection) c).setSSLSocketFactory(f);
            ((HttpsURLConnection) c).setHostnameVerifier(ANY_HOST);
        }
    }

    /** لا نرخي TLS لمواقع GitHub حتى لا يستطيع وسيط الحقن في بيانات التحديث/APK. */
    static void relax(HttpURLConnection c, String url) {
        if (strictHost(url)) return;
        relax(c);
    }

    public static String enc(String s) {
        try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return s; }
    }

    public static Object json(String body) throws Exception {
        return new JSONTokener(body).nextValue();
    }

    public static JSONObject obj(String body) throws Exception {
        Object o = json(body);
        if (o instanceof JSONObject) return (JSONObject) o;
        if (o instanceof JSONArray) return new JSONObject().put("data", o);
        throw new IOException("استجابة غير مفهومة من الخادم");
    }

    public static String fetch(String url, Map<String, String> headers) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        relax(c, url);
        c.setConnectTimeout(12000);
        c.setReadTimeout(25000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", BROWSER_UA);
        c.setRequestProperty("Accept-Language", "ar,en;q=0.9");
        c.setRequestProperty("Sec-Fetch-Dest", "document");
        c.setRequestProperty("Sec-Fetch-Mode", "navigate");
        try {
            java.net.URI u = new java.net.URI(url);
            String host = u.getHost();
            c.setRequestProperty("Referer", u.getScheme() + "://" + host + "/");
            c.setRequestProperty("Origin", u.getScheme() + "://" + host);
        } catch (Exception ignored) {}
        c.setRequestProperty("Accept", "application/json, text/html, */*");
        if (headers != null) for (Map.Entry<String, String> h : headers.entrySet()) c.setRequestProperty(h.getKey(), h.getValue());
        int code = c.getResponseCode();
        InputStream in = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
        if (in == null) throw new IOException("HTTP " + code);
        try {
            String body = readStream(in);
            if (code < 200 || code >= 300) throw new IOException("HTTP " + code);
            return body;
        } finally {
            try { c.disconnect(); } catch (Exception ignored) { }
        }
    }

    public static String postJson(String url, String json, Map<String, String> headers) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        relax(c, url);
        c.setConnectTimeout(12000); c.setReadTimeout(25000);
        c.setRequestMethod("POST"); c.setDoOutput(true);
        c.setRequestProperty("User-Agent", BROWSER_UA);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("Accept", "application/json, */*");
        if (headers != null) for (Map.Entry<String, String> h : headers.entrySet()) c.setRequestProperty(h.getKey(), h.getValue());
        try {
            try (OutputStream o = c.getOutputStream()) { o.write(json.getBytes(StandardCharsets.UTF_8)); }
            int code = c.getResponseCode();
            InputStream in = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
            if (in == null) throw new IOException("HTTP " + code);
            String body = readStream(in);
            if (code < 200 || code >= 300) throw new IOException("HTTP " + code);
            return body;
        } finally {
            try { c.disconnect(); } catch (Exception ignored) { }
        }
    }

    private static String readStream(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384]; int n;
            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } finally {
            try { in.close(); } catch (Exception ignored) { }
        }
    }
}
