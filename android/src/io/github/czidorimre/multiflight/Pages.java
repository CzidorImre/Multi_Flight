package io.github.czidorimre.multiflight;

import java.util.LinkedHashMap;
import java.util.Map;

/** Which address of http://localhost/ is which file of the game, and what the browser gets told about it. */
final class Pages {
    static final String HOME = "http://localhost/";

    private Pages() { }

    static boolean ours(String scheme, String host, int port) {
        return "http".equals(scheme) && "localhost".equals(host) && port == -1;
    }

    static String file(String path) {
        String f = path == null ? "" : path.substring(path.startsWith("/") ? 1 : 0);
        if (f.isEmpty()) return "index.html";
        return f.contains("..") ? "none" : f;
    }

    static String type(String f) {
        String e = f.substring(f.lastIndexOf('.') + 1);
        switch (e) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "txt": return "text/plain";
            case "json": return "application/json";
            case "webp": return "image/webp";
            default: return "application/octet-stream";
        }
    }

    static String charset(String f) {
        String t = type(f);
        return t.startsWith("text/") || t.equals("application/json") ? "utf-8" : null;
    }

    /** same rules as on the server, except that the game may talk to a server at another address */
    static Map<String, String> headers() {
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Cache-Control", "no-cache");
        h.put("X-Content-Type-Options", "nosniff");
        h.put("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; worker-src blob: 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self' http: https: ws: wss:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'");
        return h;
    }
}
