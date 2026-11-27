package com.finvista.model;
import jakarta.persistence.*;
import java.time.Instant;
@Entity
@Table(name="receita_centros_config")
public class RevenueCenterConfiguration {
    @Id @Column(name="cliente_id") public Long clienteId;
    @Column(name="centros_json",nullable=false,columnDefinition="text") public String centrosJson;
    @Column(name="alterado_em",nullable=false) public Instant alteradoEm;
    @Column(name="alterado_por") public Long alteradoPor;
    @Version public Long versao;
}
