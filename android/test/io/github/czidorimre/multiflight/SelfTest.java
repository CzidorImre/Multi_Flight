package io.github.czidorimre.multiflight;

import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Arrays;
import java.util.List;

/** Checks the parts that need no phone. build.sh runs it before it packs anything. */
public final class SelfTest {
    static int n;

    static void ok(boolean yes, String what) {
        n++;
        if (!yes) throw new AssertionError(what);
    }

    /** answers one request after the other with the same text */
    static ServerSocket server(final String answer) throws Exception {
        final ServerSocket s = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread() {
            @Override
            public void run() {
                try {
                    while (true) {
                        Socket c = s.accept();
                        c.getInputStream().read(new byte[1000]);
                        OutputStream o = c.getOutputStream();
                        o.write(("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n\r\n" + answer).getBytes("UTF-8"));
                        c.close();
                    }
                } catch (Exception e) {
                    // closed
                }
            }
        };
        t.setDaemon(true);
        t.start();
        return s;
    }

    public static void main(String[] a) throws Exception {
        ok(Pages.file("/").equals("index.html") && Pages.file("").equals("index.html") && Pages.file(null).equals("index.html"), "start page");
        ok(Pages.file("/a/game.12ab.js").equals("a/game.12ab.js"), "file");
        ok(Pages.file("/a/../../x").equals("none"), "no way out of the folder");
        ok(Pages.type("a/game.12ab.js").equals("text/javascript") && Pages.type("index.html").equals("text/html") && Pages.type("a/x.webp").equals("image/webp") && Pages.type("a/height.bin").equals("application/octet-stream") && Pages.type("none").equals("application/octet-stream"), "types");
        ok("utf-8".equals(Pages.charset("index.html")) && Pages.charset("a/x.webp") == null, "charset");
        ok(Pages.ours("http", "localhost", -1) && !Pages.ours("http", "localhost", 8480) && !Pages.ours("https", "localhost", -1) && !Pages.ours("http", "192.168.1.5", -1), "whose address");
        ok(Pages.headers().get("Content-Security-Policy").contains("connect-src 'self' http: https: ws: wss:"), "rules");

        List<String> l = Finder.around((Inet4Address) InetAddress.getByName("192.168.7.20"));
        ok(l.size() == 253 && l.get(0).equals("192.168.7.1") && l.get(252).equals("192.168.7.254") && !l.contains("192.168.7.20"), "neighbours");

        ServerSocket game = server("{\"game\":\"multi-flight\",\"v\":3}"), other = server("{\"game\":\"chess\"}");
        ok(Finder.isGame("127.0.0.1", game.getLocalPort()), "the game answers");
        ok(!Finder.isGame("127.0.0.1", other.getLocalPort()), "something else answers");
        String hit = "http://127.0.0.1:" + game.getLocalPort() + "/";
        ok(Finder.ask(Arrays.asList("127.0.0.9", "127.0.0.1", "127.0.0.8"), game.getLocalPort()).equals(hit), "found among others");
        ok(Finder.ask(Arrays.asList("127.0.0.8", "127.0.0.9"), game.getLocalPort()).isEmpty(), "nobody there");
        ok(Finder.ask(Finder.around((Inet4Address) InetAddress.getByName("127.0.0.77")), game.getLocalPort()).equals(hit), "found in a whole network");
        ServerSocket shut = new ServerSocket(0);
        shut.close();
        ok(!Finder.isGame("127.0.0.1", shut.getLocalPort()), "nobody answers");
        for (Inet4Address i : Finder.own()) ok(i.isSiteLocalAddress(), "own address");
        System.out.println(n + " checks passed");
    }
}
