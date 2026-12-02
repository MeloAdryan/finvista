package com.finvista.dto.admin;

import jakarta.validation.constraints.*;


public record AdminClientUpdateRequest(
        @NotBlank
        @Size(max = 150)
        String nome,
        @NotNull
        Boolean ativo,
        @NotBlank
        @Size(max = 150)
        String nomeAnterior,
        @NotNull
        Boolean ativoAnterior,
        com.finvista.model.PlanoAcesso plano,
        com.finvista.model.PlanoAcesso planoAnterior) {
    public AdminClientUpdateRequest(String nome,Boolean ativo,String nomeAnterior,Boolean ativoAnterior) {
        this(nome,ativo,nomeAnterior,ativoAnterior,null,null);
    }
}
