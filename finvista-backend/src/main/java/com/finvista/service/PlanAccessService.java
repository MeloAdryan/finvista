package com.finvista.service;

import com.finvista.model.PlanoAcesso;
import com.finvista.repository.ClienteRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PlanAccessService {
    public record Acesso(String versao, boolean administrador, PlanoAcesso plano,
            boolean premium, List<Long> empresas) {}
    private final ClienteContextService context;
    private final ClienteService clients;
    private final ClienteRepository repository;

    public PlanAccessService(ClienteContextService context,ClienteService clients,ClienteRepository repository) {
        this.context=context; this.clients=clients; this.repository=repository;
    }

    // Writes may lock the user/company in ClienteContextService: do not use a read-only transaction here.
    @Transactional
    public Acesso acesso(boolean consolidado) {
        if (context.isAdmin()) return new Acesso("2.4",true,PlanoAcesso.PREMIUM,true,List.of());
        var ids = consolidado ? clients.listarEmpresasVinculadas().stream().map(c->c.id()).distinct().sorted().toList()
                : List.of(context.getClienteAtualId());
        if (ids.isEmpty()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Nenhuma empresa ativa vinculada.");
        boolean premium = true;
        for (Long id : ids) {
            var c=repository.findByIdAndAtivoTrue(id).orElseThrow(()->new ResponseStatusException(HttpStatus.FORBIDDEN));
            premium &= c.getPlano() == PlanoAcesso.PREMIUM;
        }
        return new Acesso("2.4",false,premium?PlanoAcesso.PREMIUM:PlanoAcesso.ESSENCIAL,premium,ids);
    }

    @Transactional
    public boolean premiumEmpresa(Long id) {
        if (context.isAdmin()) return true;
        if (clients.listarEmpresasVinculadas().stream().noneMatch(c->id.equals(c.id())))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return repository.findByIdAndAtivoTrue(id).map(c->c.getPlano()==PlanoAcesso.PREMIUM).orElse(false);
    }
}
