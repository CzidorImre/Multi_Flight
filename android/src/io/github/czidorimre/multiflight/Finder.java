package io.github.czidorimre.multiflight;

import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletionService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/** Looks for the game server among the devices on the same network, by asking all of them. Takes about three seconds. */
final class Finder {
    static final int PORT = 8480;
    private static final int WAIT = 700, AT_ONCE = 64;
    /** Wi-Fi, a hotspot, a cable. Never the mobile network, the neighbours there are strangers */
    private static final Pattern HOME = Pattern.compile("^(wlan|swlan|ap|softap|eth|en|rndis|usb|ncm|bt-pan)[0-9]");

    private Finder() { }

    /** the address of a game server like http://192.168.1.20:8480/, or nothing */
    static String find() {
        Set<String> hosts = new LinkedHashSet<>();
        for (Inet4Address own : own()) hosts.addAll(around(own));
        return ask(new ArrayList<>(hosts), PORT);
    }

    /** the addresses of this phone in home networks */
    static List<Inet4Address> own() {
        List<Inet4Address> l = new ArrayList<>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!HOME.matcher(n.getName()).find() || !n.isUp()) continue;
                for (InetAddress i : Collections.list(n.getInetAddresses())) {
                    if (i instanceof Inet4Address && i.isSiteLocalAddress()) l.add((Inet4Address) i);
                }
            }
        } catch (IOException | RuntimeException e) {
            // no network
        }
        return l;
    }

    /** the 253 neighbours in the same block of 256 */
    static List<String> around(Inet4Address own) {
        byte[] b = own.getAddress();
        List<String> l = new ArrayList<>();
        for (int i = 1; i < 255; i++) {
            if (i != (b[3] & 255)) l.add((b[0] & 255) + "." + (b[1] & 255) + "." + (b[2] & 255) + "." + i);
        }
        return l;
    }

    /** asks all of them at once and takes the first that says yes */
    static String ask(List<String> hosts, final int port) {
        if (hosts.isEmpty()) return "";
        ExecutorService pool = Executors.newFixedThreadPool(Math.min(AT_ONCE, hosts.size()));
        try {
            CompletionService<String> done = new ExecutorCompletionService<>(pool);
            for (final String h : hosts) {
                done.submit(new Callable<String>() {
                    @Override
                    public String call() {
                        return isGame(h, port) ? "http://" + h + ":" + port + "/" : "";
                    }
                });
            }
            for (int i = 0; i < hosts.size(); i++) {
                String s = done.take().get();
                if (!s.isEmpty()) return s;
            }
        } catch (InterruptedException | ExecutionException e) {
            // counts as not found
        } finally {
            pool.shutdownNow();
        }
        return "";
    }

    static boolean isGame(String host, int port) {
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(InetAddress.getByName(host), port), WAIT);
            s.setSoTimeout(2000);
            s.getOutputStream().write(("GET /api/info HTTP/1.0\r\nHost: " + host + ":" + port + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            byte[] b = new byte[4096];
            int n = 0;
            InputStream in = s.getInputStream();
            for (int r; n < b.length && (r = in.read(b, n, b.length - n)) > 0; ) n += r;
            return new String(b, 0, n, StandardCharsets.UTF_8).contains("\"game\":\"multi-flight\"");
        } catch (IOException | RuntimeException e) {
            return false;
        }
    }
}
