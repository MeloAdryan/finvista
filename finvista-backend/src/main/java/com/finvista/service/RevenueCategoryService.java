package com.finvista.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finvista.model.RevenueCategoryConfiguration;
import com.finvista.repository.RevenueCategoryConfigurationRepository;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;


@Service
public class RevenueCategoryService {
    public enum Grupo { SERVICOS, PRODUTOS, OUTRAS, NAO_CLASSIFICADA }
    public record Config(Long clienteId,Long versao,Map<String,Grupo> grupos) {}
    public record Alteracao(Long clienteId,Long versao,Map<String,Grupo> grupos) {}
    private final RevenueCategoryConfigurationRepository repository;
    private final ClienteContextService context;
    private final ObjectMapper json;
    private final Clock clock;
    public RevenueCategoryService(RevenueCategoryConfigurationRepository repository,ClienteContextService context,ObjectMapper json,Clock clock) {
        this.repository=repository;this.context=context;this.json=json;this.clock=clock;
    }
    public static String chave(String value) {return RevenueIndicatorPolicy.chave(value==null||value.isBlank()?"Sem categoria":value);}
    @Transactional(readOnly=true)
    public Config resolver(Long cliente) {
        var row=repository.findById(cliente).orElse(null);
        if(row==null)return new Config(cliente,null,Map.of());
        try {
            var node=json.readTree(row.gruposJson);
            if(node==null||!node.isObject()||node.size()>1000)throw new IllegalArgumentException();
            Map<String,Grupo> map=new TreeMap<>();var fields=node.fields();
            while(fields.hasNext()){var f=fields.next();if(f.getKey().length()>255||!f.getValue().isTextual())throw new IllegalArgumentException();map.put(chave(f.getKey()),Grupo.valueOf(f.getValue().asText()));}
            return new Config(cliente,row.versao,Map.copyOf(map));
        }catch(Exception e){throw new ResponseStatusException(HttpStatus.CONFLICT,"Classificação de receitas inválida. Confira com o administrador.");}
    }
    @Transactional
    public Config salvar(Alteracao pedido) {
        if(!context.isAdmin())throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Somente administradores podem classificar receitas.");
        Long cliente=context.getClienteAtualId();
        if(pedido==null||!Objects.equals(cliente,pedido.clienteId()))throw new ResponseStatusException(HttpStatus.CONFLICT,"A empresa mudou. Atualize a página.");
        var atual=resolver(cliente);
        if(!Objects.equals(atual.versao(),pedido.versao()))throw new ResponseStatusException(HttpStatus.CONFLICT,"Classificação alterada por outra pessoa. Recarregue antes de salvar.");
        if(pedido.grupos()==null||pedido.grupos().size()>1000)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Informe até 1000 categorias.");
        Map<String,Grupo> map=new TreeMap<>();
        for(var entry:pedido.grupos().entrySet()) {
            if(entry.getKey()==null||entry.getKey().isBlank()||entry.getKey().length()>255||entry.getValue()==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Categoria ou grupo inválido.");
            String key=chave(entry.getKey());
            if(map.put(key,entry.getValue())!=null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Categoria repetida na classificação.");
        }
        map.values().removeIf(v->v==Grupo.NAO_CLASSIFICADA);
        var row=repository.findById(cliente).orElseGet(RevenueCategoryConfiguration::new);
        if(!Objects.equals(row.versao,pedido.versao()))throw new ResponseStatusException(HttpStatus.CONFLICT,"Classificação alterada. Recarregue a página.");
        row.clienteId=cliente;row.alteradoPor=context.getUsuarioAutenticado().getId();row.alteradoEm=clock.instant();
        try{row.gruposJson=json.writeValueAsString(map);}catch(Exception e){throw new IllegalStateException("Falha ao preparar classificação.");}
        var saved=repository.saveAndFlush(row);return new Config(cliente,saved.versao,Map.copyOf(map));
    }
}
