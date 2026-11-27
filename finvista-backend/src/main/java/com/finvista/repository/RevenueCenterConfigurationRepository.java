package com.finvista.repository;
import com.finvista.model.RevenueCenterConfiguration;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.List;
public interface RevenueCenterConfigurationRepository extends JpaRepository<RevenueCenterConfiguration,Long> {
    @Query(value="""
        SELECT DISTINCT centro FROM (
          SELECT r.centro_custo AS centro
          FROM rateios_financeiros r JOIN lancamentos_financeiros l ON l.id=r.lancamento_id
          WHERE l.cliente_id=:cliente AND upper(trim(l.tipo))='RECEITA'
          UNION
          SELECT l.centro_custo AS centro FROM lancamentos_financeiros l
          WHERE l.cliente_id=:cliente AND upper(trim(l.tipo))='RECEITA'
          AND NOT EXISTS (SELECT 1 FROM rateios_financeiros r WHERE r.lancamento_id=l.id)
        ) centros WHERE centro IS NOT NULL
        """,nativeQuery=true)
    List<String> centrosDisponiveis(@Param("cliente") Long cliente);
}
