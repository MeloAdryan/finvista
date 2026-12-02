package com.finvista.dto;

import java.time.LocalDateTime;
import com.finvista.model.Cliente;
import com.finvista.model.PlanoAcesso;

public record ClienteResponse(Long id, String nome, Boolean ativo,
        LocalDateTime dataCriacao, LocalDateTime dataModificacao, PlanoAcesso plano) {
    public ClienteResponse(Long id,String nome,Boolean ativo,LocalDateTime dataCriacao,LocalDateTime dataModificacao) {
        this(id,nome,ativo,dataCriacao,dataModificacao,PlanoAcesso.PREMIUM);
    }
    public ClienteResponse(Long id,String nome,Boolean ativo,LocalDateTime dataCriacao) {
        this(id,nome,ativo,dataCriacao,null,PlanoAcesso.PREMIUM);
    }
    public static ClienteResponse de(Cliente c) {
        return new ClienteResponse(c.getId(),c.getNome(),c.getAtivo(),c.getDataCriacao(),c.getDataModificacao(),c.getPlano());
    }
}
