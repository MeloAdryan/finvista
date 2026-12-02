package com.finvista.dto.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import com.finvista.model.PlanoAcesso;

public record AdminClientRequest(@NotBlank @Size(max=150) String nome, PlanoAcesso plano) {
    public AdminClientRequest(String nome) { this(nome, PlanoAcesso.ESSENCIAL); }
}
