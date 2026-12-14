package com.finvista.model;
import jakarta.persistence.*;
import java.time.Instant;
@Entity @Table(name="receita_categorias_config")
public class RevenueCategoryConfiguration {
    @Id @Column(name="cliente_id") public Long clienteId;
    @Column(name="grupos_json",nullable=false,columnDefinition="text") public String gruposJson;
    @Version public Long versao;
    @Column(name="alterado_em",nullable=false) public Instant alteradoEm;
    @Column(name="alterado_por") public Long alteradoPor;
}
