package com.finvista.controller;

import com.finvista.dto.TaxSimulationRequest;
import com.finvista.service.*;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/simulacao-tributaria")
public class TaxSimulationController {

    public record Status(boolean habilitada, Long empresaId) {}

    public record Falha(String codigo, String mensagem) {}
    private final TaxSimulationAccessService access;
    private final TaxSimulationService service;

    public TaxSimulationController(TaxSimulationAccessService access, TaxSimulationService service) {
        this.access = access;
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<Status> status() {
        Long id = access.autorizar();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Status(service.habilitada(), id));
    }

    @PostMapping
    public ResponseEntity<TaxSimulationService.Result> calcular(@Valid @RequestBody TaxSimulationRequest pedido) {
        Long id = access.autorizar();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.simular(id, pedido));
    }

    /**
     * Resposta de erro restrita ao simulador; não altera os handlers globais
     * nem a proteção CSRF.
     */
    @ExceptionHandler(org.springframework.web.server.ResponseStatusException.class)
    public ResponseEntity<Falha> falha(org.springframework.web.server.ResponseStatusException erro) {
        String motivo = erro.getReason();
        if (motivo == null || motivo.isBlank()) {
            motivo = "Não foi possível concluir a simulação.";
        }
        return ResponseEntity.status(erro.getStatusCode()).cacheControl(CacheControl.noStore())
                .body(new Falha("SIMULACAO_TRIBUTARIA_ERRO", motivo));
    }

    @ExceptionHandler(org.springframework.web.bind.MethodArgumentNotValidException.class)
    public ResponseEntity<Falha> camposInvalidos(org.springframework.web.bind.MethodArgumentNotValidException erro) {
        String campos = erro.getBindingResult().getFieldErrors().stream().limit(5)
                .map(e -> e.getField() + ": " + e.getDefaultMessage()).collect(java.util.stream.Collectors.joining("; "));
        return ResponseEntity.badRequest().cacheControl(CacheControl.noStore())
                .body(new Falha("SIMULACAO_DADOS_INVALIDOS", "Confira os campos: " + campos));
    }
}
