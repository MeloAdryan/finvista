package com.finvista.service;

import com.finvista.service.FinancialViewService.Linha;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class RevenueIndicatorPolicyTest {

    Linha linha(long id, String tipo, String centro, String valor) {
        var d = LocalDate.of(2026, 10, 1);
        return new Linha(id, "doc" + id, "Teste", tipo, d, d, d, "Servicos", centro,
                new BigDecimal(valor), null, null, null, null, null);
    }

    @Test
    void aceitaSomenteNomeExatoSemDiferencaDeCaixaOuEspacos() {
        assertTrue(RevenueIndicatorPolicy.incluir("RECEITA", " Receita "));
        assertTrue(RevenueIndicatorPolicy.incluir("RECEITA", "receita"));
        for (String centro : List.of("", "Sem centro de custo", "Receitas", "Receitas de Servicos", "Aplicacao")) {
            assertFalse(RevenueIndicatorPolicy.incluir("RECEITA", centro));
        }
        assertFalse(RevenueIndicatorPolicy.incluir("RECEITA", null));
        assertTrue(RevenueIndicatorPolicy.incluir("DESPESA", null));
    }

    @Test
    void rateioParcialNaoContaParcelaInteiraENaoAlteraDespesasOuCaixa() {
        var linhas = List.of(linha(1, "RECEITA", "Receita", "400"),
                linha(1, "RECEITA", "Aplicacao", "600"), linha(2, "RECEITA", null, "80"),
                linha(3, "DESPESA", "Administrativo", "150"));
        var indicador = FinancialViewService.totalIndicadores(linhas);
        assertEquals(new BigDecimal("400"), indicador.receita());
        assertEquals(new BigDecimal("150"), indicador.despesa());
        assertEquals(new BigDecimal("250"), indicador.resultado());
        assertEquals(new BigDecimal("1080"), FinancialViewService.total(linhas).receita());
        assertEquals(4, linhas.size());
    }
}
