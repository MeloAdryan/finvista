package com.finvista.controller;

import com.finvista.service.PlanAccessService;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/acesso/plano")
public class PlanAccessController {
    private final PlanAccessService service;
    public PlanAccessController(PlanAccessService service) { this.service=service; }
    @GetMapping
    public ResponseEntity<PlanAccessService.Acesso> acesso(@RequestParam(defaultValue="false") boolean consolidado) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.acesso(consolidado));
    }
}
