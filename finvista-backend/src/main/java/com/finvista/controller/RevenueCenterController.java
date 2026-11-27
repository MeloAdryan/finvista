package com.finvista.controller;
import com.finvista.service.RevenueCenterService;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.server.ResponseStatusException;
@RestController
@RequestMapping("/api/receita/centros")
public class RevenueCenterController {
    private final RevenueCenterService service;
    public RevenueCenterController(RevenueCenterService service) {this.service=service;}
    @GetMapping public ResponseEntity<RevenueCenterService.Tela> consultar() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.atual());
    }
    @PutMapping public ResponseEntity<RevenueCenterService.Tela> salvar(@RequestBody RevenueCenterService.Alteracao pedido) {
        try {return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.salvar(pedido));}
        catch(ObjectOptimisticLockingFailureException|DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Configuracao alterada por outro usuario. Atualize a pagina.");
        }
    }
}
