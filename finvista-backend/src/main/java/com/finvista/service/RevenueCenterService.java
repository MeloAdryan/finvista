package com.finvista.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finvista.model.RevenueCenterConfiguration;
import com.finvista.repository.*;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
@Service
public class RevenueCenterService {
    public record Resumo(Long clienteId,String empresa,boolean configurada,List<String> centros,Long versao,String modo) {
        public Resumo(Long clienteId,String empresa,boolean configurada,List<String> centros,Long versao) {
            this(clienteId,empresa,configurada,centros,versao,"PERSONALIZADO");
        }
    }
    public record Tela(Resumo regra,List<String> disponiveis,boolean podeEditar) {}
    public record Alteracao(Long clienteId,Long versao,List<String> centros,boolean automatico) {
        public Alteracao(Long clienteId,Long versao,List<String> centros) {this(clienteId,versao,centros,false);}
    }
    private final RevenueCenterConfigurationRepository repository;
    private final ClienteRepository clientes;
    private final ClienteContextService context;
    private final ObjectMapper json;
    private final Clock clock;
    public RevenueCenterService(RevenueCenterConfigurationRepository repository,ClienteRepository clientes,
            ClienteContextService context,ObjectMapper json,Clock clock) {
        this.repository=repository;this.clientes=clientes;this.context=context;this.json=json;this.clock=clock;
    }
    @Transactional(readOnly=true)
    public Resumo resolver(Long cliente) {
        var nome=clientes.findById(cliente).map(c->c.getNome()).orElse("Empresa");
        var row=repository.findById(cliente).orElse(null);
        if(row==null) return new Resumo(cliente,nome,true,List.of(),null,"AUTOMATICO");
        try {
            var node=json.readTree(row.centrosJson);
            if(node==null || !node.isArray() || node.isEmpty() || node.size()>200) throw new IllegalArgumentException();
            List<String> nomes=new ArrayList<>();
            for(var n:node) {
                if(!n.isTextual() || n.asText().length()>255 || !RevenueIndicatorPolicy.permitido(n.asText())) throw new IllegalArgumentException();
                nomes.add(n.asText());
            }
            return new Resumo(cliente,nome,true,List.copyOf(nomes),row.versao);
        } catch(Exception e) { throw new ResponseStatusException(HttpStatus.CONFLICT,"Configuracao de receita invalida. Revise com o administrador."); }
    }
    @Transactional(readOnly=true)
    public Tela atual() {
        var cliente=context.getClienteAtualId();
        var regra=resolver(cliente);
        return new Tela(regra,opcoes(cliente,regra),context.isAdmin());
    }
    private List<String> opcoes(Long cliente,Resumo regra) {
        var unicos=new TreeMap<String,String>();
        for(var centro:repository.centrosDisponiveis(cliente))
            if(RevenueIndicatorPolicy.permitido(centro)) unicos.putIfAbsent(RevenueIndicatorPolicy.chave(centro),centro.strip());
        for(var centro:regra.centros()) unicos.putIfAbsent(RevenueIndicatorPolicy.chave(centro),centro);
        return List.copyOf(unicos.values());
    }
    @Transactional
    public Tela salvar(Alteracao pedido) {
        if(!context.isAdmin()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Somente administradores podem configurar receitas.");
        var cliente=context.getClienteAtualId();
        if(pedido==null || !Objects.equals(cliente,pedido.clienteId()))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"A empresa selecionada mudou. Atualize a pagina.");
        var regra=resolver(cliente);
        if(!Objects.equals(regra.versao(),pedido.versao()))
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Configuracao alterada por outro usuario. Atualize a pagina.");
        if(pedido.automatico()) {
            var atual=repository.findById(cliente).orElse(null);
            if(atual!=null) {
                if(!Objects.equals(atual.versao,pedido.versao())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Configuracao alterada. Atualize a pagina.");
                repository.delete(atual);
                repository.flush();
            }
            return atual();
        }
        if(pedido.centros()==null || pedido.centros().isEmpty() || pedido.centros().size()>200)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Selecione pelo menos um centro operacional e no maximo 200.");
        Map<String,String> disponiveis=new HashMap<>();
        opcoes(cliente,regra).forEach(c->disponiveis.put(RevenueIndicatorPolicy.chave(c),c));
        Map<String,String> escolhidos=new TreeMap<>();
        for(var centro:pedido.centros()) {
            if(centro==null || centro.length()>255 || !RevenueIndicatorPolicy.permitido(centro)
                    || !disponiveis.containsKey(RevenueIndicatorPolicy.chave(centro)))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Centro invalido ou indisponivel nesta empresa.");
            escolhidos.put(RevenueIndicatorPolicy.chave(centro),disponiveis.get(RevenueIndicatorPolicy.chave(centro)));
        }
        var row=repository.findById(cliente).orElseGet(RevenueCenterConfiguration::new);
        if(!Objects.equals(row.versao,pedido.versao())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Configuracao alterada. Atualize a pagina.");
        row.clienteId=cliente;row.alteradoPor=context.getUsuarioAutenticado().getId();row.alteradoEm=clock.instant();
        try {row.centrosJson=json.writeValueAsString(escolhidos.values());}
        catch(Exception e) {throw new IllegalStateException(e);}
        repository.saveAndFlush(row);
        return atual();
    }
}
