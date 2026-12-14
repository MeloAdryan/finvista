package com.finvista.integration.tributos;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.Flow;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Component
public class TaxCalculatorGateway {
    public record Reply(JsonNode body,String appVersion,String dbVersion) {}
    private static final int LIMIT=1_048_576;
    private final URI regular;
    private final URI simples;
    private final ObjectMapper json;
    private final HttpClient http;
    private final Duration timeout;
    @org.springframework.beans.factory.annotation.Autowired
    public TaxCalculatorGateway(ObjectMapper json,
        @Value("${finvista.tributos.regular-url:http://127.0.0.1:8083}") String regular,
        @Value("${finvista.tributos.simples-url:http://127.0.0.1:8084}") String simples) {
        this(json,regular,simples,Duration.ofSeconds(20));
    }
    TaxCalculatorGateway(ObjectMapper json,String regular,String simples,Duration timeout) {
        this.timeout=timeout;
        this.json=json;this.regular=local(regular);this.simples=local(simples);
        this.http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    }
    private static URI local(String value) {
        URI uri=URI.create(value);
        if(!"http".equals(uri.getScheme()) || !Set.of("127.0.0.1","localhost","[::1]").contains(String.valueOf(uri.getHost()))
            || uri.getUserInfo()!=null || uri.getQuery()!=null || uri.getFragment()!=null
            || !(uri.getPath().isEmpty()||"/".equals(uri.getPath())))
            throw new IllegalArgumentException("Nesta versão local, a calculadora deve usar uma URL HTTP de loopback, sem caminho ou credenciais.");
        return uri;
    }
    public Reply calcular(boolean sn,JsonNode payload) {
        URI uri=(sn?simples:regular).resolve(sn?"/api/calculadora/observabilidade/simples-nacional/nao-assistido"
            :"/api/calculadora/observabilidade/regime-geral");
        CompletableFuture<HttpResponse<byte[]>> pending=null;
        try {
            var request=HttpRequest.newBuilder(uri).timeout(timeout)
                .header("Content-Type","application/json").header("Accept","application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload),StandardCharsets.UTF_8)).build();
            pending=http.sendAsync(request,info->new BoundedBody());
            var response=pending.get(timeout.toMillis(),TimeUnit.MILLISECONDS);
            {
                int status=response.statusCode();
                if(status==429) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"A calculadora está ocupada. Aguarde antes de tentar novamente.");
                if(status>=500) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Calculadora indisponível. Confira os serviços locais.");
                if(status==400 || status==422) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "A calculadora rejeitou a operação (HTTP "+status+"). "+detalheRejeicao(response.body()));
                if(status!=200) throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "O serviço da calculadora respondeu HTTP "+status+". Confira a porta e a versão instalada.");
                byte[] bytes=response.body();
                JsonNode body=json.readTree(bytes);
                if(body==null || !body.isObject()) throw invalid();
                return new Reply(body,response.headers().firstValue("X-CALC-APP-VERSION").orElse("não informada"),
                    response.headers().firstValue("X-CALC-DB-VERSION").orElse("não informada"));
            }
        } catch(InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Consulta interrompida. Tente novamente.");
        } catch(TimeoutException e) {
            throw new ResponseStatusException(HttpStatus.GATEWAY_TIMEOUT,"A calculadora excedeu o tempo de resposta. Tente novamente.");
        } catch(ExecutionException e) {
            for(Throwable cause=e;cause!=null;cause=cause.getCause()) if(cause instanceof TooLarge) throw invalid();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Não foi possível consultar a calculadora. Confira se ela está iniciada nas portas locais configuradas.");
        } catch(com.fasterxml.jackson.core.JsonProcessingException e) {
            throw invalid();
        } catch(IOException e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Não foi possível consultar a calculadora. Confira se ela está iniciada nas portas locais configuradas.");
        } finally {
            if(pending!=null&&!pending.isDone()) pending.cancel(true);
        }
    }

    private String detalheRejeicao(byte[] bytes) {
        try {
            JsonNode body=json.readTree(bytes);
            var messages=new java.util.LinkedHashSet<String>();
            coletarDetalhes(body,messages,0);
            if(!messages.isEmpty()) {
                String result=String.join("; ",messages);
                return result.length()>1200?result.substring(0,1200):result;
            }
        } catch(IOException ignored) { /* HTML e respostas incompatíveis não são expostos. */ }
        return "Confira os dados fiscais e o contrato da versão instalada.";
    }
    private static void coletarDetalhes(JsonNode node,java.util.Set<String> messages,int depth) {
        if(node==null || depth>4 || messages.size()>=6)return;
        if(node.isArray()) {
            for(JsonNode child:node) {coletarDetalhes(child,messages,depth+1);if(messages.size()>=6)break;}
        } else if(node.isObject()) {
            for(String key:java.util.List.of("title","detail","mensagem","message")) {
                JsonNode text=node.get(key);
                if(text!=null && text.isTextual() && messages.size()<6) {
                    String value=text.asText().replaceAll("[\\p{Cntrl}]"," ").strip();
                    if(!value.isEmpty())messages.add(value.substring(0,Math.min(400,value.length())));
                }
            }
            for(String key:java.util.List.of("erros","errors","violations","invalidParams"))
                coletarDetalhes(node.get(key),messages,depth+1);
        }
    }
    private static final class TooLarge extends IOException {}
    private static final class BoundedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final HttpResponse.BodySubscriber<byte[]> delegate=HttpResponse.BodySubscribers.ofByteArray();
        private Flow.Subscription subscription;
        private long bytes;
        private boolean failed;
        public CompletionStage<byte[]> getBody(){return delegate.getBody();}
        public void onSubscribe(Flow.Subscription value){subscription=value;delegate.onSubscribe(value);}
        public void onNext(List<ByteBuffer> chunks){
            if(failed)return;
            for(var chunk:chunks)bytes+=chunk.remaining();
            if(bytes>LIMIT){failed=true;subscription.cancel();delegate.onError(new TooLarge());}
            else delegate.onNext(chunks);
        }
        public void onError(Throwable error){if(!failed)delegate.onError(error);}
        public void onComplete(){if(!failed)delegate.onComplete();}
    }
    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Resposta incompatível da calculadora. Nenhum total foi considerado.");
    }
}
