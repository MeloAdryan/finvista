package com.finvista.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TaxSimulationAccessService {
    private final PlanAccessService plans;
    private final ClienteContextService context;
    public TaxSimulationAccessService(PlanAccessService plans,ClienteContextService context) {
        this.plans=plans;this.context=context;
    }

    @Transactional
    public Long autorizar() {
        if(!plans.acesso(false).premium()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Recurso disponível no plano Premium.");
        return context.getClienteAtualId();
    }
}
