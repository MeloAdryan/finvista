package com.finvista.controller;

import com.finvista.service.ClienteService;
import com.finvista.service.FinancialViewService;
import com.finvista.service.FinancialViewService.*;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/analises/financeira")
public class FinancialViewController {

    private final FinancialViewService service;

    private final ClienteService clientes;

    public FinancialViewController(FinancialViewService service, ClienteService clientes) {
        this.service = service;
        this.clientes = clientes;
    }

    @GetMapping
    public ResponseEntity<Resposta> consultar(
            @RequestParam(defaultValue = "COMPETENCIA") Criterio criterio,
            @RequestParam(defaultValue = "MENSAL") Periodo periodo,
            @RequestParam(defaultValue = "TODAS") Situacao situacao,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate referencia,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate inicio,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fim,
            @RequestParam(required = false) String categoria,
            @RequestParam(required = false) String centro,
            @RequestParam(defaultValue = "false") boolean consolidado,
            @RequestParam(required = false) Long usuarioAtendido,
            @RequestParam(required = false) String situacoesJson,
            @RequestParam(required = false) String categoriasJson,
            @RequestParam(required = false) String centrosJson) {
        try {
            var filtro = new Filtro(criterio, periodo, situacao, referencia, inicio, fim, categoria, centro,
                situacoesJson==null?null:lista(situacoesJson).stream().map(Situacao::valueOf).toList(),lista(categoriasJson),lista(centrosJson));
            var resposta = consolidado ? service.consultarConsolidado(filtro, clientes, usuarioAtendido)
                    : service.consultar(filtro);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(resposta);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }

    static java.util.List<String> lista(String value) {
        if(value==null) return null;
        if(value.length()>8000) throw new IllegalArgumentException("Seleção muito longa.");
        try {
            var node=new com.fasterxml.jackson.databind.ObjectMapper().readTree(value);
            if(node==null || !node.isArray() || node.size()>100) throw new IllegalArgumentException();
            var result=new java.util.ArrayList<String>();
            for(var n:node) {if(!n.isTextual()) throw new IllegalArgumentException();result.add(n.textValue());}
            return result;
        } catch(Exception e) {throw new IllegalArgumentException("Seleção múltipla inválida.");}
    }
}
