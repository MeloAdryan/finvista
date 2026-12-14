package com.finvista.integration.tributos;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class TaxCalculatorGatewayTest {

    HttpServer server;
    String url;
    ObjectMapper json = new ObjectMapper();

    @BeforeEach
    void setup() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.start();
        url = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    void close() {
        server.stop(0);
    }

    void response(int code, String body) {
        server.createContext("/", exchange -> {
            exchange.getRequestBody().readAllBytes();
            var bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("X-CALC-APP-VERSION", "1.0.2");
            exchange.getResponseHeaders().add("X-CALC-DB-VERSION", "20261125");
            exchange.sendResponseHeaders(code, bytes.length);
            try (var stream = exchange.getResponseBody()) {
                stream.write(bytes);
            }
        });
    }

    @Test
    void usesExactOfficialPathAndDoesNotForwardSessionOrAuthorization() {
        var seen = new AtomicReference<String>();
        server.createContext("/api/calculadora/observabilidade/simples-nacional/nao-assistido", exchange -> {
            seen.set(exchange.getRequestMethod());
            assertNull(exchange.getRequestHeaders().getFirst("Cookie"));
            assertNull(exchange.getRequestHeaders().getFirst("Authorization"));
            exchange.getRequestBody().readAllBytes();
            byte[] bytes = "{}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            try (var stream = exchange.getResponseBody()) {
                stream.write(bytes);
            }
        });
        assertNotNull(new TaxCalculatorGateway(json, url, url).calcular(true, json.createObjectNode()));
        assertEquals("POST", seen.get());
    }

    @Test
    void capturesVersionHeaders() {
        response(200, "{}");
        var reply = new TaxCalculatorGateway(json, url, url).calcular(false, json.createObjectNode());
        assertEquals("1.0.2", reply.appVersion());
        assertEquals("20261125", reply.dbVersion());
    }

    @Test
    void rateLimitIsExplicitAndNotRetried() {
        response(429, "{}");
        assertEquals(429, assertThrows(ResponseStatusException.class, () -> new TaxCalculatorGateway(json, url, url).calcular(false, json.createObjectNode())).getStatusCode().value());
    }

    @Test
    void serviceFailureDoesNotExposeProviderBody() {
        response(500, "secret diagnostic");
        var e = assertThrows(ResponseStatusException.class, () -> new TaxCalculatorGateway(json, url, url).calcular(false, json.createObjectNode()));
        assertEquals(503, e.getStatusCode().value());
        assertFalse(e.getReason().contains("secret"));
    }

    @Test
    void malformedJsonIsNotAZeroResult() {
        response(200, "not-json");
        assertEquals(502, assertThrows(ResponseStatusException.class, () -> new TaxCalculatorGateway(json, url, url).calcular(false, json.createObjectNode())).getStatusCode().value());
    }

    @Test
    void largeResponseIsRejected() {
        response(200, "x".repeat(1_048_577));
        assertEquals(502, assertThrows(ResponseStatusException.class, () -> new TaxCalculatorGateway(json, url, url).calcular(false, json.createObjectNode())).getStatusCode().value());
    }

    @Test
    void redirectIsNotFollowed() {
        response(302, "{}");
        assertEquals(502, assertThrows(ResponseStatusException.class, () -> new TaxCalculatorGateway(json, url, url).calcular(false, json.createObjectNode())).getStatusCode().value());
    }

    @Test
    void deadlineCoversSlowResponseBodyNotOnlyHeaders() {
        server.createContext("/", exchange -> {
            exchange.getRequestBody().readAllBytes();
            exchange.sendResponseHeaders(200, 100);
            try (var stream = exchange.getResponseBody()) {
                stream.write('{');
                stream.flush();
                try {
                    Thread.sleep(500);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            } catch (java.io.IOException ignored) {
            }
        });
        var e = assertThrows(ResponseStatusException.class, () -> new TaxCalculatorGateway(json, url, url, java.time.Duration.ofMillis(150)).calcular(false, json.createObjectNode()));
        assertTrue(e.getStatusCode().value() == 504 || e.getStatusCode().value() == 503);
    }

    @Test
    void nonLoopbackAndCredentialUrlsAreRejected() {
        for (String bad : new String[]{"https://example.com", "http://example.com", "http://user@localhost:8080", "http://localhost:8080/path", "http://localhost:8080?x=1"}) {
            assertThrows(IllegalArgumentException.class, () -> new TaxCalculatorGateway(json, bad, url));

        }}

    @Test
    void rejectionIncludesBoundedFiscalDetail() {
        response(422, "{\"title\":\"Dados inválidos\",\"detail\":\"Tipo de documento incompatível\",\"stackTrace\":\"segredo interno\"}");
        var error = assertThrows(ResponseStatusException.class, () -> new TaxCalculatorGateway(json, url, url).calcular(false, json.createObjectNode()));
        assertEquals(422, error.getStatusCode().value());
        assertTrue(error.getReason().contains("Tipo de documento incompatível"));
        assertFalse(error.getReason().contains("segredo interno"));
    }

    @Test
    void htmlRejectionIsNotExposed() {
        response(400, "<html>segredo interno</html>");
        var error = assertThrows(ResponseStatusException.class, () -> new TaxCalculatorGateway(json, url, url).calcular(false, json.createObjectNode()));
        assertEquals(422, error.getStatusCode().value());
        assertFalse(error.getReason().contains("<html>"));
    }
}
