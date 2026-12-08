
// PantryServer.java
// Ito ang Java backend ng Pantry Manager. Dalawa ang trabaho niya:
//   1. REST API sa /api  (list, add, update, delete) -> JSON ang sagot
//   2. Ipakita ang mismong website (index.html, styles.css, effect.js, mga picture)
//
// Gumagamit lang ng built-in na HttpServer ng Java; walang framework na kailangan.
// Ang database ay kinakausap ng IngredientDao (JDBC papunta sa MySQL ng XAMPP).
//
// MGA ACTION:
//   GET  /api?action=list      (puwedeng may &search=...&sort=...&order=asc|desc)
//   POST /api?action=add       body: name, image_url, quantity, unit, min_stock, expiration_date
//   POST /api?action=update    body: id at kahit anong field na babaguhin
//   POST /api?action=delete    body: id
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;

public class PantryServer {

    static final int PORT = Integer.parseInt(System.getenv().getOrDefault("PORT", "8081"));

    // Habang nag-aaral/nagde-debug: true = ipakita ang detalye ng database error.
    // Kapag tapos na ang project, gawing false.
    static final boolean DEBUG = false;

    private final IngredientDao dao;
    private final Path webRoot; // folder ng website (index.html, styles.css, ...)

    public PantryServer(IngredientDao dao, Path webRoot) {
        this.dao = dao;
        this.webRoot = webRoot;
    }

    // Maliit na error na may kasamang HTTP code (hal. 405, 404)
    private static class HttpError extends RuntimeException {
        private static final long serialVersionUID = 1L;
        final int code;

        HttpError(int code, String message) {
            super(message);
            this.code = code;
        }
    }

    // ---------- Pagsisimula ng server ----------
    public HttpServer start(int port) throws IOException {
        // Loopback = ang computer mo lang ang makakaabot (ligtas)
        // Sa laptop: ikaw lang. Sa Render (may PORT variable): bukas sa internet.
        InetSocketAddress address = System.getenv("PORT") == null
                ? new InetSocketAddress(InetAddress.getLoopbackAddress(), port)
                : new InetSocketAddress(port);
        HttpServer server = HttpServer.create(address, 0);

        server.createContext("/api", this::handleApi);
        server.createContext("/", this::handleStatic);
        server.setExecutor(Executors.newFixedThreadPool(8));
        server.start();
        return server;
    }

    public static void main(String[] args) throws IOException {
        // Ang server ay pinapatakbo sa loob ng folder na "backend", kaya ang website ay
        // nasa isang folder paakyat
        Path webRoot = Paths.get("..").toAbsolutePath().normalize();
        IngredientDao dao = new IngredientDao();

        String problem = dao.testConnection();
        if (problem == null) {
            System.out.println("[OK] Nakakonekta sa database pantry_db.");
        } else {
            System.out.println("[ERROR] Hindi maka-connect sa database: " + problem);
            System.out.println("Naka-start ba ang MySQL sa XAMPP? Nasa lib folder ba ang mysql-connector-j .jar?");
        }

        new PantryServer(dao, webRoot).start(PORT);
        System.out.println("[OK] Server tumatakbo. Buksan sa browser:  http://localhost:" + PORT);
        System.out.println("     (Pindutin ang Ctrl + C para ihinto.)");
    }

    // ---------- API ----------
    private void handleApi(HttpExchange exchange) throws IOException {
        addCorsHeaders(exchange);
        String method = exchange.getRequestMethod();

        // Minsan nagtatanong muna ang browser gamit ang OPTIONS. Sagutin lang ng OK.
        if (method.equals("OPTIONS")) {
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
            return;
        }

        try {
            Map<String, String> query = parseForm(exchange.getRequestURI().getRawQuery());
            String action = query.getOrDefault("action", "");

            switch (action) {

                // ===== LIST: kunin lahat =====
                case "list": {
                    requireMethod(method, "GET");
                    List<Ingredient> rows = dao.list(query.get("search"), query.get("sort"), query.get("order"));
                    StringBuilder array = new StringBuilder("[");
                    for (int i = 0; i < rows.size(); i++) {
                        if (i > 0)
                            array.append(",");
                        array.append(rows.get(i).toJson());
                    }
                    array.append("]");
                    sendJson(exchange, 200, Json.response(true, "Ingredients loaded.", array.toString()));
                    break;
                }

                // ===== ADD: magdagdag ng bago =====
                case "add": {
                    requireMethod(method, "POST");
                    Ingredient item = Ingredient.fromInput(readBody(exchange), null);
                    Ingredient saved = dao.add(item);
                    sendJson(exchange, 201, Json.response(true, "Ingredient added.", saved.toJson()));
                    break;
                }

                // ===== UPDATE: mag-edit ng existing =====
                case "update": {
                    requireMethod(method, "POST");
                    Map<String, String> input = readBody(exchange);
                    int id = parseId(input.get("id"));

                    Ingredient existing = dao.find(id);
                    if (existing == null) {
                        throw new HttpError(404, "Ingredient not found.");
                    }
                    // Partial update: ang hindi ipinadala ay kukunin sa dating datos
                    Ingredient merged = Ingredient.fromInput(input, existing);
                    merged.id = id;
                    Ingredient saved = dao.update(merged);
                    sendJson(exchange, 200, Json.response(true, "Ingredient updated.", saved.toJson()));
                    break;
                }

                // ===== DELETE: magbura =====
                case "delete": {
                    requireMethod(method, "POST");
                    int id = parseId(readBody(exchange).get("id"));
                    if (!dao.delete(id)) {
                        throw new HttpError(404, "Ingredient not found.");
                    }
                    sendJson(exchange, 200, Json.response(true, "Ingredient deleted.", "[]"));
                    break;
                }

                default:
                    throw new HttpError(400, "Unknown action. Use list, add, update, or delete.");
            }

        } catch (HttpError e) {
            sendJson(exchange, e.code, Json.response(false, e.getMessage(), "[]"));

        } catch (IllegalArgumentException e) {
            // Maling input ng user (400)
            sendJson(exchange, 400, Json.response(false, e.getMessage(), "[]"));

        } catch (SQLException e) {
            // Problema sa database: ipakita sa console; sa user, detalye lang kung DEBUG
            e.printStackTrace();
            String message = DEBUG ? "Database error: " + e.getMessage() : "Database error. Please try again.";
            sendJson(exchange, 500, Json.response(false, message, "[]"));

        } catch (Exception e) {
            e.printStackTrace();
            sendJson(exchange, 500, Json.response(false, "Something went wrong on the server.", "[]"));
        }
    }

    // Siguraduhing tama ang method (GET o POST) para sa action.
    private static void requireMethod(String actual, String expected) {
        if (!actual.equals(expected)) {
            throw new HttpError(405, "Use " + expected + " for this action.");
        }
    }

    // Ang id ay dapat buong numero na higit sa 0
    private static int parseId(String text) {
        try {
            int id = Integer.parseInt(text == null ? "" : text.trim());
            if (id > 0)
                return id;
        } catch (NumberFormatException e) {
            // babagsak sa error sa ibaba
        }
        throw new IllegalArgumentException("A valid id is required.");
    }

    // Binabasa ang ipinadala ng frontend (form format: name=Rice&quantity=2)
    private static Map<String, String> readBody(HttpExchange exchange) throws IOException {
        String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        return parseForm(body);
    }

    // "a=1&b=maganda%20araw" -> {a: "1", b: "maganda araw"}
    private static Map<String, String> parseForm(String text) {
        Map<String, String> result = new HashMap<>();
        if (text == null || text.isEmpty())
            return result;
        for (String pair : text.split("&")) {
            if (pair.isEmpty())
                continue;
            String[] parts = pair.split("=", 2);
            String key = URLDecoder.decode(parts[0], StandardCharsets.UTF_8);
            String value = parts.length > 1 ? URLDecoder.decode(parts[1], StandardCharsets.UTF_8) : "";
            result.put(key, value);
        }
        return result;
    }

    // Ipinapadala ang JSON na sagot
    private static void sendJson(HttpExchange exchange, int code, String json) throws IOException {
        sendBytes(exchange, code, "application/json; charset=utf-8", json.getBytes(StandardCharsets.UTF_8));
    }

    private static void addCorsHeaders(HttpExchange exchange) {
        exchange.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
    }

    private static void sendBytes(HttpExchange exchange, int code, String contentType, byte[] bytes)
            throws IOException {
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.getResponseHeaders().set("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(code, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    // ---------- Website (static files) ----------
    private void handleStatic(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod();
        if (!method.equals("GET") && !method.equals("HEAD")) {
            sendBytes(exchange, 405, "text/plain; charset=utf-8",
                    "Method not allowed".getBytes(StandardCharsets.UTF_8));
            return;
        }

        String path = exchange.getRequestURI().getPath(); // naka-decode na (may space ang "INGREDIENTS LIST")
        if (path.equals("/"))
            path = "/index.html";

        Path file;
        try {
            file = webRoot.resolve(path.substring(1)).normalize();
        } catch (InvalidPathException e) {
            file = null;
        }

        // Huwag ipakita ang folder na "backend", ang mga .php at .sql (para hindi
        // makita ang code at database)
        String lower = path.toLowerCase();
        boolean blocked = file == null
                || !file.startsWith(webRoot)
                || file.startsWith(webRoot.resolve("backend"))
                || lower.contains("/.")
                || lower.endsWith(".php")
                || lower.endsWith(".sql");

        if (blocked || !Files.isRegularFile(file)) {
            sendBytes(exchange, 404, "text/plain; charset=utf-8", "404 Hindi nahanap".getBytes(StandardCharsets.UTF_8));
            return;
        }

        byte[] bytes = Files.readAllBytes(file);
        if (method.equals("HEAD")) {
            exchange.getResponseHeaders().set("Content-Type", contentTypeOf(lower));
            exchange.sendResponseHeaders(200, -1);
            exchange.close();
            return;
        }
        sendBytes(exchange, 200, contentTypeOf(lower), bytes);
    }

    // Anong uri ng file (para alam ng browser kung paano ito babasahin)
    private static String contentTypeOf(String path) {
        if (path.endsWith(".html"))
            return "text/html; charset=utf-8";
        if (path.endsWith(".css"))
            return "text/css; charset=utf-8";
        if (path.endsWith(".js"))
            return "text/javascript; charset=utf-8";
        if (path.endsWith(".json"))
            return "application/json; charset=utf-8";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg"))
            return "image/jpeg";
        if (path.endsWith(".png"))
            return "image/png";
        if (path.endsWith(".webp"))
            return "image/webp";
        if (path.endsWith(".gif"))
            return "image/gif";
        if (path.endsWith(".svg"))
            return "image/svg+xml";
        if (path.endsWith(".ico"))
            return "image/x-icon";
        return "application/octet-stream";
    }
}