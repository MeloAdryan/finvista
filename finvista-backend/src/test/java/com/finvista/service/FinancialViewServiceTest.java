package com.finvista.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finvista.model.*;
import com.finvista.integration.contaazul.ContaAzulParcelDetail;
import com.finvista.repository.*;
import com.finvista.service.FinancialViewService.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FinancialViewServiceTest {
    @Test void essentialAnalysisKeepsGoalsAndDoesNotReadBudgets() {
        var access=mock(PlanAccessService.class);
        when(access.premiumEmpresa(7L)).thenReturn(false);
        org.springframework.test.util.ReflectionTestUtils.setField(service,"planAccess",access);
        var response=service.consultar(filter(Criterio.COMPETENCIA,Periodo.PERSONALIZADO));
        assertTrue(response.orcamentos().isEmpty());
        verify(goals).listarComSituacao();verifyNoInteractions(budgets);
    }


    @Test
    void originalAndLiquidReceiptComponentsRemainAvailableToOriginalCharts() {
        var t = item();
        t.setTipo("RECEITA");
        t.setData(LocalDate.of(2026, 9, 1));
        t.setDataCompetencia(t.getData());
        t.setValor(new BigDecimal("200.00"));
        t.setValorRealizado(new BigDecimal("150.00"));
        t.setValorAberto(new BigDecimal("50.00"));
        t.setValorTotalRealizado(new BigDecimal("155.00"));
        t.setValorTotalAberto(new BigDecimal("55.00"));
        when(transactions.findByClienteId(7L)).thenReturn(List.of(t));
        var competence = service.consultar(filter(Criterio.COMPETENCIA, Periodo.PERSONALIZADO)).linhas().get(0);
        assertEquals(0, new BigDecimal("150").compareTo(competence.principalRealizado()));
        assertEquals(0, new BigDecimal("50").compareTo(competence.principalAberto()));
        var due = service.consultar(filter(Criterio.VENCIMENTO, Periodo.PERSONALIZADO));
        assertEquals(0, new BigDecimal("210").compareTo(due.totais().receita()));
        assertEquals(0, new BigDecimal("155").compareTo(due.linhas().get(0).liquidoRealizado()));
        assertEquals(0, new BigDecimal("55").compareTo(due.linhas().get(0).liquidoAberto()));
    }

    FinancialTransactionRepository transactions = mock(FinancialTransactionRepository.class);
    ContaAzulApiOperationRepository operations = mock(ContaAzulApiOperationRepository.class);
    ClienteContextService context = mock(ClienteContextService.class);
    ExpenseAllocationService allocations = mock(ExpenseAllocationService.class);
    SpendingGoalService goals = mock(SpendingGoalService.class);
    BudgetPipelineService budgets = mock(BudgetPipelineService.class);
    FinancialViewService service;
    LocalDate today = LocalDate.of(2026, 10, 22);

    @BeforeEach
    void setup() {
        when(context.getClienteAtualId()).thenReturn(7L);
        when(goals.listarComSituacao()).thenReturn(List.of());
        when(budgets.listar()).thenReturn(List.of());
        service = new FinancialViewService(transactions, operations, context, allocations, goals, budgets, new ObjectMapper().findAndRegisterModules(), Clock.fixed(Instant.parse("2026-10-22T15:00:00Z"), ZoneOffset.UTC), mock(StatementMovementRepository.class), mock(StatementImportService.class));
    }

    Filtro filter(Criterio c, Periodo p) {
        return new Filtro(c, p, Situacao.TODAS, today, LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 30), null, null);
    }

    FinancialTransaction item() {
        var t = new FinancialTransaction();
        org.springframework.test.util.ReflectionTestUtils.setField(t, "id", 1L);
        t.setTipo("DESPESA");
        t.setDescricao("Conta");
        t.setData(LocalDate.of(2026, 8, 1));
        t.setDataCompetencia(t.getData());
        t.setDataVencimento(LocalDate.of(2026, 9, 10));
        t.setValor(new BigDecimal("100"));
        t.setValorTotalRealizado(new BigDecimal("40"));
        t.setValorTotalAberto(new BigDecimal("62"));
        when(transactions.findByClienteId(7L)).thenReturn(List.of(t));
        when(allocations.dividirDetalhado(7L, List.of(t))).thenReturn(List.of(new ExpenseAllocationService.ParteDetalhada(t, new ExpenseAllocationService.Parte("Serviços", "Geral", t.getValor()))));
        return t;
    }

    @Test
    void consolidatedDashboardSumsOnlyDistinctAuthorizedCompanies() {
        var clientes = mock(ClienteService.class);
        var first = new com.finvista.dto.ClienteResponse(7L, "Embraseg", true, null);
        var second = new com.finvista.dto.ClienteResponse(8L, "Embrasol", true, null);
        when(clientes.listarEmpresasDoCliente(12L)).thenReturn(List.of(first, second, first));

        var receita = item();
        receita.setTipo("RECEITA");
        receita.setDataCompetencia(LocalDate.of(2026, 9, 2));
        receita.setValor(new BigDecimal("100"));
        var despesa = new FinancialTransaction();
        org.springframework.test.util.ReflectionTestUtils.setField(despesa, "id", 2L);
        despesa.setTipo("DESPESA");
        despesa.setDataCompetencia(LocalDate.of(2026, 9, 3));
        despesa.setValor(new BigDecimal("30"));
        when(transactions.findByClienteId(8L)).thenReturn(List.of(despesa));

        var consolidado = service.consultarConsolidado(filter(Criterio.COMPETENCIA, Periodo.PERSONALIZADO), clientes, 12L);

        assertNull(consolidado.clienteId());
        assertEquals(2, consolidado.linhas().size());
        assertEquals(0, new BigDecimal("100").compareTo(consolidado.totais().receita()));
        assertEquals(0, new BigDecimal("30").compareTo(consolidado.totais().despesa()));
        var resultadoDaSerie = consolidado.serie().stream().map(Serie::resultado)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(0, new BigDecimal("70").compareTo(resultadoDaSerie));
        verify(clientes).listarEmpresasDoCliente(12L);
        verify(transactions).findByClienteId(7L);
        verify(transactions).findByClienteId(8L);
        verifyNoMoreInteractions(transactions);
    }

    @Test
    void weeklyStartsMonday() {
        var f = FinancialViewService.intervalo(filter(Criterio.COMPETENCIA, Periodo.SEMANAL), today, List.of());
        assertEquals(LocalDate.of(2026, 10, 19), f.inicio());
        assertEquals(LocalDate.of(2026, 10, 25), f.fim());
    }

    @Test
    void leapMonth() {
        var f = new Filtro(Criterio.COMPETENCIA, Periodo.MENSAL, Situacao.TODAS, LocalDate.of(2028, 2, 10), null, null, null, null);
        assertEquals(LocalDate.of(2028, 2, 29), FinancialViewService.intervalo(f, today, List.of()).fim());
    }

    @Test
    void annualAndAllIncludeFutureYears() {
        var f = FinancialViewService.intervalo(filter(Criterio.VENCIMENTO, Periodo.TODOS), today, List.of(LocalDate.of(2016, 4, 17), LocalDate.of(2029, 3, 16)));
        assertEquals(LocalDate.of(2029, 3, 16), f.fim());
        assertEquals(LocalDate.of(2016, 4, 17), f.inicio());
        assertEquals(LocalDate.of(2026, 12, 31), FinancialViewService.intervalo(filter(Criterio.VENCIMENTO, Periodo.ANUAL), today, List.of()).fim());
    }

    @Test
    void invalidCustomRejected() {
        var f = new Filtro(Criterio.COMPETENCIA, Periodo.PERSONALIZADO, Situacao.TODAS, today, today, today.minusDays(1), null, null);
        assertThrows(IllegalArgumentException.class, () -> FinancialViewService.intervalo(f, today, List.of()));
    }

    @Test
    void roundingConservesEachCent() {
        var parts = FinancialViewService.distribuir(new BigDecimal("0.01"), new BigDecimal("3"), List.of(BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE));
        assertEquals(new BigDecimal("0.01"), parts.stream().reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    @Test
    void competenceDoesNotBecomeDueDate() {
        item();
        var r = service.consultar(filter(Criterio.COMPETENCIA, Periodo.PERSONALIZADO));
        assertEquals(0, r.totais().despesa().signum());
    }

    @Test
    void dueUsesLiquidAndSeparatesAdjustments() {
        item();
        var r = service.consultar(filter(Criterio.VENCIMENTO, Periodo.PERSONALIZADO));
        assertEquals(0, new BigDecimal("102").compareTo(r.totais().despesa()));
        assertEquals(2, r.linhas().size());
        assertTrue(r.linhas().stream().anyMatch(l -> l.categoria().startsWith("Ajustes financeiros")));
        verify(transactions).findByClienteId(7L);
        verify(transactions, never()).save(any());
    }

    @Test
    void missingLiquidIsExcludedNotEstimated() {
        var t = item();
        t.setValorTotalAberto(null);
        var r = service.consultar(filter(Criterio.VENCIMENTO, Periodo.PERSONALIZADO));
        assertEquals(0, r.totais().despesa().signum());
        assertEquals(1, r.exclusoes().get("Sem líquido pago e aberto informado"));
    }

    @Test
    void paidAndOverdueAreDifferent() {
        var t = item();
        assertFalse(FinancialViewService.correspondeSituacao(t, Situacao.PAGAS, today));
        assertTrue(FinancialViewService.correspondeSituacao(t, Situacao.VENCIDAS, today));
        assertTrue(FinancialViewService.correspondeSituacao(t, Situacao.PARCIAIS, today));
    }

    @Test
    void dueTodayIsNotOverdue() {
        var t = item();
        t.setDataVencimento(today);
        assertFalse(FinancialViewService.correspondeSituacao(t, Situacao.VENCIDAS, today));
    }

    @Test
    void missingSnapshotDoesNotUseLastPaymentDate() {
        var t = item();
        t.setOrigem("CONTA_AZUL_API");
        t.setDataRealizacao(LocalDate.of(2026, 9, 1));
        when(operations.snapshotsAtuais(7L)).thenReturn(List.of());
        var r = service.consultar(filter(Criterio.BAIXA, Periodo.PERSONALIZADO));
        assertTrue(r.linhas().isEmpty());
        assertEquals(1, r.exclusoes().get("Sem baixas auditadas utilizáveis"));
    }

    @Test
    void cashRejectsOpenStatus() {
        var f = new Filtro(Criterio.BAIXA, Periodo.MENSAL, Situacao.VENCIDAS, today, null, null, null, null);
        assertThrows(IllegalArgumentException.class, () -> service.consultar(f));
        verifyNoInteractions(transactions);
    }

    @Test
    void cancelledExcluded() {
        var t = item();
        t.setSituacao("CANCELADO");
        var r = service.consultar(filter(Criterio.VENCIMENTO, Periodo.PERSONALIZADO));
        assertTrue(r.linhas().isEmpty());
        assertEquals(1, r.exclusoes().get("Cancelados"));
    }

    @Test
    void companyChangeAbortsResponse() {
        item();
        when(context.getClienteAtualId()).thenReturn(7L, 8L);
        assertThrows(IllegalStateException.class, () -> service.consultar(filter(Criterio.VENCIMENTO, Periodo.PERSONALIZADO)));
    }

    ContaAzulParcelDetail.Composicao composition(String principal, String interest) {
        var p = new BigDecimal(principal);
        var j = new BigDecimal(interest);
        return new ContaAzulParcelDetail.Composicao(p, p.add(j), j, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
    }

    void snapshotWithTwoPayments(boolean duplicate) throws Exception {
        snapshotWithTwoPayments(duplicate, "DESPESA");
    }

    void snapshotWithTwoPayments(boolean duplicate, String tipo) throws Exception {
        var t = item();
        t.setTipo(tipo);
        t.setOrigem("CONTA_AZUL_API");
        t.setDocumentoReferencia("parcela");
        t.setSituacao("QUITADO");
        t.setValorRealizado(new BigDecimal("100"));
        t.setValorTotalRealizado(new BigDecimal("102"));
        t.setValorTotalAberto(BigDecimal.ZERO);
        var first = new ContaAzulParcelDetail.Baixa("first", "parcela", LocalDate.of(2026, 9, 10), composition("40", "0"));
        var second = new ContaAzulParcelDetail.Baixa("second", "parcela", LocalDate.of(2026, 10, 10), composition("60", "2"));
        var source = new ContaAzulParcelDetail("parcela", "Conta", "QUITADO", LocalDate.of(2027, 1, 5), new BigDecimal("102"), new BigDecimal("102"), BigDecimal.ZERO, composition("100", "2"), new ContaAzulParcelDetail.Evento("evento", tipo, t.getDataCompetencia(), new ContaAzulParcelDetail.Condicao(1), List.of()), null, null, duplicate ? List.of(first, first) : List.of(first, second));
        var op = new ContaAzulApiOperation(UUID.randomUUID(), new Cliente("Teste"), 3L, "parcela", "INCLUIR", 1L, Instant.now(), null, "{}", new ObjectMapper().findAndRegisterModules().writeValueAsString(source));
        when(operations.snapshotsAtuais(7L)).thenReturn(List.of(op));
    }

    @Test
    void cashUsesEachPaymentDate() throws Exception {
        snapshotWithTwoPayments(false);
        var r = service.consultar(filter(Criterio.BAIXA, Periodo.PERSONALIZADO));
        assertEquals(0, new BigDecimal("40").compareTo(r.totais().despesa()));
        assertTrue(r.exclusoes().isEmpty());
        assertTrue(r.linhas().stream().allMatch(l -> l.data().getMonthValue() == 9));
    }

    @Test
    void duplicatedPaymentsExcludeWholeParcel() throws Exception {
        snapshotWithTwoPayments(true);
        var r = service.consultar(filter(Criterio.BAIXA, Periodo.PERSONALIZADO));
        assertTrue(r.linhas().isEmpty());
        assertEquals(1, r.exclusoes().get("Sem baixas auditadas utilizáveis"));
    }

    @Test
    void annualCashAddsPaymentsAndInterestOnce() throws Exception {
        snapshotWithTwoPayments(false);
        var r = service.consultar(filter(Criterio.BAIXA, Periodo.ANUAL));
        assertEquals(0, new BigDecimal("102").compareTo(r.totais().despesa()));
        assertEquals(3, r.linhas().size());
        assertEquals(0, new BigDecimal("2").compareTo(r.linhas().stream().filter(l -> l.categoria().startsWith("Ajustes")).findFirst().orElseThrow().valor()));
    }

    @Test
    void budgetLimitIsNotProratedAndUsesIntersection() {
        item();
        var b = mock(com.finvista.dto.BudgetPipelineResponse.class);
        when(b.id()).thenReturn(8L);
        when(b.nome()).thenReturn("Setembro");
        when(b.dataInicio()).thenReturn(LocalDate.of(2026, 9, 1));
        when(b.dataFim()).thenReturn(LocalDate.of(2026, 9, 30));
        when(b.valorPlanejado()).thenReturn(new BigDecimal("1000"));
        when(budgets.listar()).thenReturn(List.of(b));
        var f = new Filtro(Criterio.VENCIMENTO, Periodo.PERSONALIZADO, Situacao.TODAS, today, LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 15), null, null);
        var r = service.consultar(f);
        assertEquals(new BigDecimal("1000"), r.orcamentos().get(0).planejado());
        assertTrue(r.orcamentos().get(0).recorteParcial());
        assertEquals(0, new BigDecimal("102").compareTo(r.orcamentos().get(0).consumoPeriodo()));
        assertEquals(new BigDecimal("10.20"), r.orcamentos().get(0).percentual());
    }

    @Test
    void categoryFilterKeepsFinancialAdjustmentsSeparate() {
        item();
        var f = new Filtro(Criterio.VENCIMENTO, Periodo.PERSONALIZADO, Situacao.TODAS, today, LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 30), "Serviços", null);
        var r = service.consultar(f);
        assertEquals(0, new BigDecimal("100").compareTo(r.totais().despesa()));
        assertEquals(2, r.categorias().size());
    }

    @Test
    void emptyAllRangeUsesReferenceWithoutInventingRecords() {
        when(transactions.findByClienteId(7L)).thenReturn(List.of());
        when(allocations.dividirDetalhado(7L, List.of())).thenReturn(List.of());
        var r = service.consultar(filter(Criterio.COMPETENCIA, Periodo.TODOS));
        assertEquals(today, r.intervalo().inicio());
        assertTrue(r.linhas().isEmpty());
        assertEquals(0, r.totais().receita().signum());
    }

    @Test
    void recebimentosParciaisUsamCadaDataMesmoComVencimentoEmOutroAno() throws Exception {
        snapshotWithTwoPayments(false, "RECEITA");
        var setembro = service.consultar(filter(Criterio.BAIXA, Periodo.PERSONALIZADO));
        assertEquals(0, new BigDecimal("40").compareTo(setembro.totais().receita()));
        assertEquals(0, setembro.totais().despesa().signum());
        var outubro = service.consultar(new Filtro(Criterio.BAIXA, Periodo.PERSONALIZADO, Situacao.TODAS, today, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 31), null, null));
        assertEquals(0, new BigDecimal("62").compareTo(outubro.totais().receita()));
        var ano = service.consultar(filter(Criterio.BAIXA, Periodo.ANUAL));
        assertEquals(0, new BigDecimal("102").compareTo(ano.totais().receita()));
    }

    @Test
    void baixaFuturaNaoExcluiPagamentoHistoricoDaMesmaParcela() throws Exception {
        snapshotWithTwoPayments(false, "RECEITA");
        var mapper = new ObjectMapper().findAndRegisterModules();
        var node = mapper.readTree(operations.snapshotsAtuais(7L).get(0).getOrigemSnapshot());
        ((com.fasterxml.jackson.databind.node.ObjectNode) node.path("baixas").get(1)).put("data_pagamento", "2026-11-10");
        var op = new ContaAzulApiOperation(UUID.randomUUID(), new Cliente("Teste"), 3L, "parcela", "INCLUIR", 1L, Instant.now(), null, "{}", mapper.writeValueAsString(node));
        when(operations.snapshotsAtuais(7L)).thenReturn(List.of(op));
        var september = service.consultar(filter(Criterio.BAIXA, Periodo.PERSONALIZADO));
        assertEquals(0, new BigDecimal("40").compareTo(september.totais().receita()));
        assertTrue(september.exclusoes().isEmpty());
        var november = service.consultar(new Filtro(Criterio.BAIXA, Periodo.PERSONALIZADO, Situacao.TODAS, today,
            LocalDate.of(2026,11,1), LocalDate.of(2026,11,30), null, null));
        assertEquals(0, november.totais().receita().signum());
    }

    @Test
    void historicoDeBaixasAntesDe2000RespeitaFaixaSuportada() throws Exception {
        snapshotWithTwoPayments(false, "RECEITA");
        var t = transactions.findByClienteId(7L).get(0);
        t.setDataCompetencia(LocalDate.of(1999, 8, 1));
        var mapper = new ObjectMapper().findAndRegisterModules();
        var node = mapper.readTree(operations.snapshotsAtuais(7L).get(0).getOrigemSnapshot());
        ((com.fasterxml.jackson.databind.node.ObjectNode) node.path("evento")).put("data_competencia", "1999-08-01");
        ((com.fasterxml.jackson.databind.node.ObjectNode) node.path("baixas").get(0)).put("data_pagamento", "1999-09-10");
        ((com.fasterxml.jackson.databind.node.ObjectNode) node.path("baixas").get(1)).put("data_pagamento", "1999-10-10");
        var op = new ContaAzulApiOperation(UUID.randomUUID(), new Cliente("Teste"), 3L, "parcela", "INCLUIR", 1L, Instant.now(), null, "{}", mapper.writeValueAsString(node));
        when(operations.snapshotsAtuais(7L)).thenReturn(List.of(op));
        var r = service.consultar(new Filtro(Criterio.BAIXA, Periodo.PERSONALIZADO, Situacao.TODAS, today, LocalDate.of(1999, 9, 1), LocalDate.of(1999, 9, 30), null, null));
        assertEquals(0, new BigDecimal("40").compareTo(r.totais().receita()));
        assertTrue(r.exclusoes().isEmpty());
    }

    @Test
    void classificacaoPendenteMantemTotalFinanceiroIgualASomaDasLinhas() {
        var t = item();
        t.setDataCompetencia(LocalDate.of(2026, 9, 1));
        when(allocations.dividirDetalhado(7L, List.of(t))).thenReturn(List.of(new ExpenseAllocationService.ParteDetalhada(t,
                new ExpenseAllocationService.Parte("Categoria a revisar", "Centro a revisar", t.getValor()))));
        var competencia = service.consultar(filter(Criterio.COMPETENCIA, Periodo.PERSONALIZADO));
        assertEquals(0, new BigDecimal("100").compareTo(competencia.totais().despesa()));
        assertEquals("Categoria a revisar", competencia.linhas().get(0).categoria());
        var vencimento = service.consultar(filter(Criterio.VENCIMENTO, Periodo.PERSONALIZADO));
        assertEquals(0, new BigDecimal("102").compareTo(vencimento.totais().despesa()));
        assertEquals(0, vencimento.totais().despesa().compareTo(vencimento.linhas().stream().map(Linha::valor).reduce(BigDecimal.ZERO, BigDecimal::add)));
    }

    @Test
    void tituloCanceladoNaoApagaPagamentoComprovadoDoCartaoDeCaixa() throws Exception {
        var t = item();t.setOrigem("CONTA_AZUL_API");t.setDocumentoReferencia("parcela");t.setSituacao("CANCELADO");
        t.setValorRealizado(new BigDecimal("40"));t.setValorTotalRealizado(new BigDecimal("40"));t.setValorTotalAberto(BigDecimal.ZERO);
        var b = new ContaAzulParcelDetail.Baixa("b","parcela",LocalDate.of(2026,9,10),composition("40","0"));
        var source = new ContaAzulParcelDetail("parcela","Conta","CANCELADO",t.getDataVencimento(),null,new BigDecimal("40"),BigDecimal.ZERO,composition("100","0"),
                new ContaAzulParcelDetail.Evento("evento","DESPESA",t.getDataCompetencia(),new ContaAzulParcelDetail.Condicao(1),List.of()),null,null,List.of(b));
        var op = new ContaAzulApiOperation(UUID.randomUUID(),new Cliente("Teste"),3L,"parcela","ATUALIZAR",1L,Instant.now(),null,"{}",new ObjectMapper().findAndRegisterModules().writeValueAsString(source));
        when(operations.snapshotsAtuais(7L)).thenReturn(List.of(op));
        when(allocations.dividirDetalhadoParaBaixas(7L,List.of(t))).thenReturn(List.of(new ExpenseAllocationService.ParteDetalhada(t,new ExpenseAllocationService.Parte("Serviços","Geral",t.getValor()))));
        var caixa = service.consultar(filter(Criterio.BAIXA,Periodo.PERSONALIZADO));
        assertEquals(0,new BigDecimal("40").compareTo(caixa.totais().despesa()));assertEquals("Serviços",caixa.linhas().get(0).categoria());
        assertTrue(service.consultar(filter(Criterio.VENCIMENTO,Periodo.PERSONALIZADO)).linhas().isEmpty());
    }

    @Test
    void competenciaRenegociadaFicaSinalizadaSemReconhecerPrincipalDuasVezes() {
        var t = item();t.setSituacao("RENEGOCIADO");t.setDataCompetencia(LocalDate.of(2026,9,1));
        var r = service.consultar(filter(Criterio.COMPETENCIA,Periodo.PERSONALIZADO));
        assertTrue(r.linhas().isEmpty());
        assertEquals(1,r.exclusoes().get("Renegociação: competência depende de vínculo conferido com o novo evento"));
    }

    @Test void baixaDeMilReaisDistribui400EmSetembroE600EmOutubroParaReceitaEDespesa() throws Exception {
        for (String tipo : List.of("RECEITA", "DESPESA")) {
            var t = item(); t.setTipo(tipo); t.setOrigem("CONTA_AZUL_API");
            t.setDocumentoReferencia("parcela"); t.setSituacao("QUITADO");
            t.setValor(new BigDecimal("1000")); t.setValorRealizado(new BigDecimal("1000"));
            t.setValorTotalRealizado(new BigDecimal("1000")); t.setValorTotalAberto(BigDecimal.ZERO);
            t.setDataRealizacao(LocalDate.of(2026, 10, 10)); // Deliberately the last payment date.
            var a = new ContaAzulParcelDetail.Baixa("a", "parcela", LocalDate.of(2026, 9, 10), composition("400", "0"));
            var b = new ContaAzulParcelDetail.Baixa("b", "parcela", LocalDate.of(2026, 10, 10), composition("600", "0"));
            var p = new ContaAzulParcelDetail("parcela", "Conta", "QUITADO", LocalDate.of(2027, 1, 5), new BigDecimal("1000"), new BigDecimal("1000"), BigDecimal.ZERO, composition("1000", "0"), new ContaAzulParcelDetail.Evento("evento", tipo, t.getDataCompetencia(), new ContaAzulParcelDetail.Condicao(1), List.of()), null, null, List.of(a, b));
            var op = new ContaAzulApiOperation(UUID.randomUUID(), new Cliente("Teste"), 3L, "parcela", "INCLUIR", 1L, Instant.now(), null, "{}", new ObjectMapper().findAndRegisterModules().writeValueAsString(p));
            when(operations.snapshotsAtuais(7L)).thenReturn(List.of(op));
            var setembro = service.consultar(filter(Criterio.BAIXA, Periodo.PERSONALIZADO));
            var outubro = service.consultar(new Filtro(Criterio.BAIXA, Periodo.PERSONALIZADO, Situacao.TODAS, today, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 31), null, null));
            assertEquals(0, new BigDecimal("400").compareTo("RECEITA".equals(tipo) ? setembro.totais().receita() : setembro.totais().despesa()));
            assertEquals(0, new BigDecimal("600").compareTo("RECEITA".equals(tipo) ? outubro.totais().receita() : outubro.totais().despesa()));
        }
    }


    private Filtro multi(Criterio criterio,List<Situacao> situacoes,List<String> categorias,List<String> centros) {
        return new Filtro(criterio,Periodo.PERSONALIZADO,Situacao.TODAS,today,
            LocalDate.of(2026,9,1),LocalDate.of(2026,9,30),null,null,situacoes,categorias,centros);
    }
    private FinancialTransaction rateioMulti() {
        var t=item();t.setDataCompetencia(LocalDate.of(2026,9,3));t.setValor(new BigDecimal("1000"));
        t.setValorTotalRealizado(new BigDecimal("400"));t.setValorTotalAberto(new BigDecimal("600"));
        when(allocations.dividirDetalhado(7L,List.of(t))).thenReturn(List.of(
            new ExpenseAllocationService.ParteDetalhada(t,new ExpenseAllocationService.Parte("Aluguel","Administrativo",new BigDecimal("600"))),
            new ExpenseAllocationService.ParteDetalhada(t,new ExpenseAllocationService.Parte("Serviços","Comercial",new BigDecimal("400")))));
        return t;
    }
    @Test void checklistSomaSomenteRateiosSelecionados() {
        rateioMulti();var r=service.consultar(multi(Criterio.COMPETENCIA,null,List.of("Aluguel","Materiais"),null));
        assertEquals(0,new BigDecimal("600").compareTo(r.totais().despesa()));assertEquals(1,r.linhas().size());
        assertEquals(0,new BigDecimal("600").compareTo(r.serie().stream().map(Serie::despesa).reduce(BigDecimal.ZERO,BigDecimal::add)));
    }
    @Test void situacoesSobrepostasNaoDuplicamLancamento() {
        rateioMulti();var r=service.consultar(multi(Criterio.COMPETENCIA,List.of(Situacao.ABERTAS,Situacao.VENCIDAS,Situacao.PARCIAIS),null,null));
        assertEquals(0,new BigDecimal("1000").compareTo(r.totais().despesa()));assertEquals(1,r.linhas().stream().map(Linha::id).distinct().count());
    }
    @Test void categoriasECentrosFormamIntersecao() {
        rateioMulti();var r=service.consultar(multi(Criterio.COMPETENCIA,null,List.of("Aluguel","Serviços"),List.of("Administrativo")));
        assertEquals(0,new BigDecimal("600").compareTo(r.totais().despesa()));
    }
    @Test void selecaoVaziaNuncaAmpliaParaTodas() {
        rateioMulti();assertEquals(0,service.consultar(multi(Criterio.COMPETENCIA,null,List.of(),null)).linhas().size());
        assertEquals(0,service.consultar(multi(Criterio.COMPETENCIA,List.of(),null,null)).linhas().size());
    }
    @Test void todasAsCategoriasPreservamTotalOriginal() {
        rateioMulti();var single=service.consultar(filter(Criterio.COMPETENCIA,Periodo.PERSONALIZADO));
        var multi=service.consultar(multi(Criterio.COMPETENCIA,null,null,null));assertEquals(single.totais(),multi.totais());assertEquals(single.linhas(),multi.linhas());
    }
    @Test void baixaRejeitaSituacoesDeContasAbertas() {
        assertThrows(IllegalArgumentException.class,()->service.consultar(multi(Criterio.BAIXA,List.of(Situacao.PAGAS,Situacao.VENCIDAS),null,null)));
    }
    @Test void selecoesRepetidasSaoNormalizadas() {
        var f=multi(Criterio.COMPETENCIA,List.of(Situacao.ABERTAS,Situacao.ABERTAS),List.of("Aluguel"," aluguel "),null);
        assertEquals(1,f.situacoes().size());assertEquals(1,f.categorias().size());
    }
    @Test void virgulaNoNomeNaoSeparaCategorias() {
        var f=multi(Criterio.COMPETENCIA,null,List.of("Materiais, escritório"),null);
        assertEquals(1,f.categorias().size());assertTrue(FinancialViewService.correspondeSelecao(null,f.categorias(),"Materiais, escritório"));
        assertFalse(FinancialViewService.correspondeSelecao(null,f.categorias(),"Materiais"));
    }
    @Test void centroConfiguradoClassificaSoSeuRateioSemAlterarCaixa() {
        var t=item();t.setTipo("RECEITA");t.setDataCompetencia(LocalDate.of(2026,9,2));
        when(allocations.dividirDetalhado(7L,List.of(t))).thenReturn(List.of(
                new ExpenseAllocationService.ParteDetalhada(t,new ExpenseAllocationService.Parte("Serviços","Receitas de Serviços",new BigDecimal("40"))),
                new ExpenseAllocationService.ParteDetalhada(t,new ExpenseAllocationService.Parte("Serviços","Aplicação",new BigDecimal("60")))));
        var config=mock(RevenueCenterService.class);
        when(config.resolver(7L)).thenReturn(new RevenueCenterService.Resumo(7L,"LR Clinic",true,List.of("Receitas de Serviços"),0L));
        org.springframework.test.util.ReflectionTestUtils.setField(service,"revenueCenters",config);
        var r=service.consultar(filter(Criterio.COMPETENCIA,Periodo.PERSONALIZADO));
        assertEquals(0,new BigDecimal("100").compareTo(r.totais().receita()));
        assertEquals(0,new BigDecimal("40").compareTo(FinancialViewService.totalIndicadores(r.linhas()).receita()));
        assertEquals(1,r.linhas().stream().filter(l->Boolean.TRUE.equals(l.receitaIndicador())).count());
        assertTrue(r.regrasReceita().get(0).configurada());
    }
    @Test void modoAutomaticoMostraReceitasSemExigirConfiguracao() {
        var t=item();t.setTipo("RECEITA");t.setDataCompetencia(LocalDate.of(2026,9,2));
        var config=mock(RevenueCenterService.class);
        when(config.resolver(7L)).thenReturn(new RevenueCenterService.Resumo(7L,"LR Clinic",true,List.of(),null,"AUTOMATICO"));
        org.springframework.test.util.ReflectionTestUtils.setField(service,"revenueCenters",config);
        var r=service.consultar(filter(Criterio.COMPETENCIA,Periodo.PERSONALIZADO));
        assertTrue(r.regrasReceita().get(0).configurada());
        assertEquals("AUTOMATICO",r.regrasReceita().get(0).modo());
        assertEquals(new BigDecimal("100"),r.totais().receita());
        assertEquals(0,new BigDecimal("100").compareTo(FinancialViewService.totalIndicadores(r.linhas()).receita()));
    }
    @Test void consolidadoAplicaRegraDaEmpresaAntesDeUnirCentrosComMesmoNome() {
        var a=item();a.setTipo("RECEITA");a.setDataCompetencia(LocalDate.of(2026,9,2));
        var outro=new FinancialTransaction();
        org.springframework.test.util.ReflectionTestUtils.setField(outro,"id",22L);
        outro.setTipo("RECEITA");outro.setDataCompetencia(LocalDate.of(2026,9,3));outro.setValor(new BigDecimal("80"));
        when(transactions.findByClienteId(8L)).thenReturn(List.of(outro));
        when(allocations.dividirDetalhado(7L,List.of(a))).thenReturn(List.of(new ExpenseAllocationService.ParteDetalhada(a,
                new ExpenseAllocationService.Parte("Serviços","Receitas de Serviços",new BigDecimal("100")))));
        when(allocations.dividirDetalhado(8L,List.of(outro))).thenReturn(List.of(new ExpenseAllocationService.ParteDetalhada(outro,
                new ExpenseAllocationService.Parte("Serviços","Receitas de Serviços",new BigDecimal("80")))));
        var config=mock(RevenueCenterService.class);
        when(config.resolver(7L)).thenReturn(new RevenueCenterService.Resumo(7L,"LR Clinic",true,List.of("Receitas de Serviços"),0L));
        when(config.resolver(8L)).thenReturn(new RevenueCenterService.Resumo(8L,"Outra empresa",true,List.of("Projeto A"),0L));
        org.springframework.test.util.ReflectionTestUtils.setField(service,"revenueCenters",config);
        var clientes=mock(ClienteService.class);
        when(clientes.listarEmpresasDoCliente(12L)).thenReturn(List.of(
                new com.finvista.dto.ClienteResponse(7L,"LR Clinic",true,null),
                new com.finvista.dto.ClienteResponse(8L,"Outra empresa",true,null)));
        var r=service.consultarConsolidado(filter(Criterio.COMPETENCIA,Periodo.PERSONALIZADO),clientes,12L);
        assertEquals(0,new BigDecimal("180").compareTo(r.totais().receita()));
        assertEquals(0,new BigDecimal("100").compareTo(FinancialViewService.totalIndicadores(r.linhas()).receita()));
        assertEquals(2,r.regrasReceita().size());
        assertFalse(r.linhas().stream().filter(l->l.id().equals(22L)).findFirst().orElseThrow().receitaIndicador());
    }
}
