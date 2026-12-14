package com.finvista.controller;
import com.finvista.service.*;
import com.finvista.service.FinancialViewService.*;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
@RestController @RequestMapping("/api/receitas")
public class RevenueAnalysisController {
    private final RevenueAnalysisService analysis;private final RevenueCategoryService categories;
    public RevenueAnalysisController(RevenueAnalysisService analysis,RevenueCategoryService categories){this.analysis=analysis;this.categories=categories;}
    @GetMapping("/analise")
    public ResponseEntity<RevenueAnalysisService.Resposta> consultar(
        @RequestParam(defaultValue="COMPETENCIA") Criterio criterio,@RequestParam(defaultValue="MENSAL") Periodo periodo,
        @RequestParam(defaultValue="TODAS") Situacao situacao,
        @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate referencia,
        @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate inicio,
        @RequestParam(required=false) @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate fim,
        @RequestParam(required=false) String situacoesJson,@RequestParam(defaultValue="false") boolean consolidado,
        @RequestParam(required=false) Long usuarioAtendido) {
        var situations=situacoesJson==null?null:FinancialViewController.lista(situacoesJson).stream().map(Situacao::valueOf).toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(analysis.consultar(new Filtro(criterio,periodo,situacao,referencia,inicio,fim,null,null,situations,null,null),consolidado,usuarioAtendido));
    }
    @PutMapping("/classificacao")
    public ResponseEntity<RevenueCategoryService.Config> salvar(@RequestBody RevenueCategoryService.Alteracao pedido) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(categories.salvar(pedido));
    }
    public record Erro(String mensagem) {}
    @ExceptionHandler(ResponseStatusException.class) public ResponseEntity<Erro> falha(ResponseStatusException e){return ResponseEntity.status(e.getStatusCode()).cacheControl(CacheControl.noStore()).body(new Erro(e.getReason()));}
    @ExceptionHandler(IllegalArgumentException.class) public ResponseEntity<Erro> entrada(IllegalArgumentException e){return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(new Erro(e.getMessage()));}
    @ExceptionHandler({org.springframework.dao.DataIntegrityViolationException.class,org.springframework.orm.ObjectOptimisticLockingFailureException.class})
    public ResponseEntity<Erro> conflito(Exception e){return ResponseEntity.status(409).cacheControl(CacheControl.noStore()).body(new Erro("A classificação mudou. Recarregue a página antes de salvar."));}
}
