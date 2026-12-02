package com.finvista.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "clientes")
public class Cliente {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 150)
    private String nome;

    @Column(nullable = false)
    private Boolean ativo = true;

    // Existing companies retain their access; creation through admin sets the chosen plan.
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20, columnDefinition = "varchar(20) default 'PREMIUM'")
    private PlanoAcesso plano = PlanoAcesso.PREMIUM;

    public PlanoAcesso getPlano() { return plano == null ? PlanoAcesso.PREMIUM : plano; }
    public void setPlano(PlanoAcesso plano) { this.plano = java.util.Objects.requireNonNull(plano); }


    @Column(name = "data_criacao", nullable = false)
    private LocalDateTime dataCriacao;

    @Column(name = "data_modificacao")
    private LocalDateTime dataModificacao;

    public LocalDateTime getDataModificacao() {
        return dataModificacao;
    }

    @PreUpdate
    public void registrarModificacao() {
        dataModificacao = LocalDateTime.now();
    }


    protected Cliente() {
    }

    public Cliente(String nome) {
        this.nome = nome;
        this.ativo = true;
        this.dataCriacao = LocalDateTime.now();
    }

    @PrePersist
    public void prePersist() {
        dataModificacao = LocalDateTime.now();
        if (ativo == null) {
            ativo = true;
        }

        if (dataCriacao == null) {
            dataCriacao = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    public String getNome() {
        return nome;
    }

    public void setNome(String nome) {
        this.nome = nome;
    }

    public Boolean getAtivo() {
        return ativo;
    }

    public void setAtivo(Boolean ativo) {
        this.ativo = ativo;
    }

    public LocalDateTime getDataCriacao() {
        return dataCriacao;
    }
}
