package com.finvista.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.finvista.integration.contaazul.*;
import com.finvista.model.*;
import com.finvista.repository.*;
import java.math.*;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FinancialViewService {
    @org.springframework.beans.factory.annotation.Autowired
    private PlanAccessService planAccess;


    public enum Criterio {
        COMPETENCIA, VENCIMENTO, BAIXA, BAIXA_EXTRATO
    }

    public enum Periodo {
        SEMANAL, MENSAL, ANUAL, TODOS, PERSONALIZADO
    }

    public enum Situacao {
        TODAS, PAGAS, ABERTAS, VENCIDAS, PARCIAIS
    }

    public record Filtro(Criterio criterio, Periodo periodo, Situacao situacao,
            LocalDate referencia, LocalDate inicio, LocalDate fim, String categoria, String centro,
            List<Situacao> situacoes, List<String> categorias, List<String> centros) {
        public Filtro(Criterio criterio, Periodo periodo, Situacao situacao,
                LocalDate referencia, LocalDate inicio, LocalDate fim, String categoria, String centro) {
            this(criterio,periodo,situacao,referencia,inicio,fim,categoria,centro,null,null,null);
        }
        public Filtro {
            categorias=normalizarSelecao(categorias); centros=normalizarSelecao(centros);
            if(situacoes!=null) {
                if(situacoes.size()>5 || situacoes.stream().anyMatch(Objects::isNull)) throw new IllegalArgumentException("Situações inválidas.");
                situacoes=situacoes.stream().distinct().sorted().toList();
                if(situacoes.contains(Situacao.TODAS)) {
                    if(situacoes.size()!=1) throw new IllegalArgumentException("Todas não pode ser combinada com outras situações.");
                    situacoes=null;
                }
            }
        }
    }
    static List<String> normalizarSelecao(List<String> values) {
        if(values==null) return null;
        if(values.size()>100) throw new IllegalArgumentException("Selecione até 100 opções.");
        var unicos=new TreeSet<String>(String.CASE_INSENSITIVE_ORDER);
        for(String v:values) {
            if(v==null || v.isBlank() || v.length()>255) throw new IllegalArgumentException("Seleção inválida.");
            unicos.add(v.trim());
        }
        return List.copyOf(unicos);
    }
    static boolean correspondeSelecao(String unico,List<String> varios,String valor) {
        return filtro(unico,valor) && (varios==null || varios.stream().anyMatch(v->v.equalsIgnoreCase(valor)));
    }
    static boolean correspondeSituacoes(FinancialTransaction t,Filtro f,LocalDate hoje) {
        return f.situacoes()==null ? correspondeSituacao(t,f.situacao(),hoje)
            : f.situacoes().stream().anyMatch(s->correspondeSituacao(t,s,hoje));
    }

    public record Faixa(LocalDate inicio, LocalDate fim) {}

    public record Linha(Long id, String documento, String descricao, String tipo, LocalDate data,
            LocalDate competencia, LocalDate vencimento, String categoria, String centro, BigDecimal valor,
            BigDecimal principalOriginal, BigDecimal principalRealizado, BigDecimal principalAberto,
            BigDecimal liquidoRealizado, BigDecimal liquidoAberto, String movimentoId, String contaId, Boolean receitaIndicador, boolean ajusteFinanceiro) {

        public Linha(Long id,String documento,String descricao,String tipo,LocalDate data,LocalDate competencia,
                LocalDate vencimento,String categoria,String centro,BigDecimal valor,BigDecimal principalOriginal,
                BigDecimal principalRealizado,BigDecimal principalAberto,BigDecimal liquidoRealizado,
                BigDecimal liquidoAberto,String movimentoId,String contaId,Boolean receitaIndicador) {
            this(id,documento,descricao,tipo,data,competencia,vencimento,categoria,centro,valor,principalOriginal,
                principalRealizado,principalAberto,liquidoRealizado,liquidoAberto,movimentoId,contaId,receitaIndicador,false);
        }

        public Linha(Long id,String documento,String descricao,String tipo,LocalDate data,LocalDate competencia,
                LocalDate vencimento,String categoria,String centro,BigDecimal valor,BigDecimal principalOriginal,
                BigDecimal principalRealizado,BigDecimal principalAberto,BigDecimal liquidoRealizado,
                BigDecimal liquidoAberto,String movimentoId,String contaId) {
            this(id,documento,descricao,tipo,data,competencia,vencimento,categoria,centro,valor,
                    principalOriginal,principalRealizado,principalAberto,liquidoRealizado,liquidoAberto,movimentoId,contaId,null);
        }

        public Linha(Long id, String documento, String descricao, String tipo, LocalDate data, LocalDate competencia,
                LocalDate vencimento, String categoria, String centro, BigDecimal valor, BigDecimal principalOriginal,
                BigDecimal principalRealizado, BigDecimal principalAberto, BigDecimal liquidoRealizado, BigDecimal liquidoAberto, String movimentoId) {
            this(id, documento, descricao, tipo, data, competencia, vencimento, categoria, centro, valor, principalOriginal,
                    principalRealizado, principalAberto, liquidoRealizado, liquidoAberto, movimentoId, null);
        }

        public Linha(Long id, String documento, String descricao, String tipo, LocalDate data, LocalDate competencia, LocalDate vencimento, String categoria, String centro, BigDecimal valor, BigDecimal principalOriginal, BigDecimal principalRealizado, BigDecimal principalAberto, BigDecimal liquidoRealizado, BigDecimal liquidoAberto) {
            this(id, documento, descricao, tipo, data, competencia, vencimento, categoria, centro, valor, principalOriginal, principalRealizado, principalAberto, liquidoRealizado, liquidoAberto, null);
        }

        public Linha(Long id, String documento, String descricao, String tipo, LocalDate data,
                LocalDate competencia, LocalDate vencimento, String categoria, String centro, BigDecimal valor) {
            this(id, documento, descricao, tipo, data, competencia, vencimento, categoria, centro, valor,
                    null, null, null, null, null);
        }
    }

    public record Total(BigDecimal receita, BigDecimal despesa, BigDecimal resultado) {}

    public record Serie(String periodo, BigDecimal receita, BigDecimal despesa, BigDecimal resultado) {}

    public record Limite(Long id, String nome, LocalDate inicio, LocalDate fim, BigDecimal planejado,
            BigDecimal consumoPeriodo, BigDecimal percentual, boolean recorteParcial) {}

    public record Resposta(Long clienteId, Filtro filtro, Faixa intervalo, LocalDate hoje,
            Total totais, List<Serie> serie, List<Linha> linhas, Map<String, Integer> exclusoes,
            List<String> categorias, List<String> centros, List<Limite> metas, List<Limite> orcamentos,
            String baseValor, String aviso,List<RevenueCenterService.Resumo> regrasReceita) {
        public Resposta(Long clienteId,Filtro filtro,Faixa intervalo,LocalDate hoje,Total totais,List<Serie> serie,
                List<Linha> linhas,Map<String,Integer> exclusoes,List<String> categorias,List<String> centros,
                List<Limite> metas,List<Limite> orcamentos,String baseValor,String aviso) {
            this(clienteId,filtro,intervalo,hoje,totais,serie,linhas,exclusoes,categorias,centros,metas,orcamentos,baseValor,aviso,List.of());
        }
    }

    private record Movimento(FinancialTransaction origem, LocalDate data, BigDecimal principal, BigDecimal valor, String movimentoId, String contaId) {

        Movimento(FinancialTransaction origem, LocalDate data, BigDecimal principal, BigDecimal valor) {
            this(origem, data, principal, valor, null, null);
        }
    }

    @org.springframework.beans.factory.annotation.Autowired
    private RevenueCenterService revenueCenters;

    private RevenueCenterService.Resumo regraReceita(Long cliente) {
        // Construtores unitarios antigos nao utilizam injecao Spring.
        return revenueCenters==null ? new RevenueCenterService.Resumo(cliente,"Empresa",true,List.of("Receita"),null)
                : revenueCenters.resolver(cliente);
    }
    private Resposta classificarReceitas(Resposta r,Long cliente) {
        var regra=regraReceita(cliente);
        var linhas=r.linhas().stream().map(l->new Linha(l.id(),l.documento(),l.descricao(),l.tipo(),l.data(),
                l.competencia(),l.vencimento(),l.categoria(),l.centro(),l.valor(),l.principalOriginal(),l.principalRealizado(),
                l.principalAberto(),l.liquidoRealizado(),l.liquidoAberto(),l.movimentoId(),l.contaId(),
                RevenueIndicatorPolicy.incluir(l.tipo(),l.centro(),regra),l.ajusteFinanceiro())).toList();
        return new Resposta(r.clienteId(),r.filtro(),r.intervalo(),r.hoje(),r.totais(),r.serie(),linhas,r.exclusoes(),
                r.categorias(),r.centros(),r.metas(),r.orcamentos(),r.baseValor(),r.aviso(),List.of(regra));
    }

    private final FinancialTransactionRepository transactions;
    private final ContaAzulApiOperationRepository operations;
    private final ClienteContextService context;
    private final ExpenseAllocationService allocations;
    private final SpendingGoalService goals;
    private final BudgetPipelineService budgets;
    private final ObjectMapper json;
    private final Clock clock;
    private final StatementMovementRepository statements;
    private final StatementImportService statementImport;

    public FinancialViewService(FinancialTransactionRepository transactions, ContaAzulApiOperationRepository operations,
            ClienteContextService context, ExpenseAllocationService allocations, SpendingGoalService goals,
            BudgetPipelineService budgets, ObjectMapper json, Clock clock,
            StatementMovementRepository statements, StatementImportService statementImport) {
        this.transactions = transactions;
        this.operations = operations;
        this.context = context;
        this.allocations = allocations;
        this.goals = goals;
        this.budgets = budgets;
        this.json = json;
        this.clock = clock;
        this.statements = statements;
        this.statementImport = statementImport;
    }

    public static Faixa intervalo(Filtro f, LocalDate hoje, List<LocalDate> datas) {
        LocalDate ref = f.referencia() == null ? hoje : f.referencia();
        if (ref.getYear() < 1900 || ref.getYear() > 2200) {
            throw new IllegalArgumentException("Referência fora do intervalo 1900–2200.");
        }
        return switch (f.periodo()) {
            case SEMANAL -> {
                LocalDate de = ref.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                yield new Faixa(de, de.plusDays(6));
            }
            case MENSAL ->
                new Faixa(ref.withDayOfMonth(1), YearMonth.from(ref).atEndOfMonth());
            case ANUAL ->
                new Faixa(LocalDate.of(ref.getYear(), 1, 1), LocalDate.of(ref.getYear(), 12, 31));
            case TODOS ->
                new Faixa(datas.stream().min(LocalDate::compareTo).orElse(ref),
                datas.stream().max(LocalDate::compareTo).orElse(ref));
            case PERSONALIZADO -> {
                if (f.inicio() == null || f.fim() == null || f.fim().isBefore(f.inicio())
                        || f.inicio().getYear() < 1900 || f.fim().getYear() > 2200) {
                    throw new IllegalArgumentException("Informe datas válidas entre 1900 e 2200, em ordem crescente.");
                }
                yield new Faixa(f.inicio(), f.fim());
            }
        };
    }

    @Transactional(readOnly = true)
    public Resposta consultar(Filtro f) {
        return consultarEmpresa(f, context.getClienteAtualId(), true);
    }

    public record EmpresaTotal(Long id, String nome, Total totais) {}

    public record Consolidado(Faixa intervalo, Total totais, List<EmpresaTotal> empresas,List<RevenueCenterService.Resumo> regrasReceita) {
        public Consolidado(Faixa intervalo,Total totais,List<EmpresaTotal> empresas) {this(intervalo,totais,empresas,List.of());}
    }

    @Transactional(readOnly = true)
    public Consolidado consolidar(Filtro filtro, com.finvista.service.ClienteService clientes) {
        return consolidar(filtro, clientes, null);
    }

    @Transactional(readOnly = true)
    public Consolidado consolidar(Filtro filtro, ClienteService clientes, Long usuarioId) {
        var vinculadas = usuarioId == null ? clientes.listarEmpresasVinculadas()
                : clientes.listarEmpresasDoCliente(usuarioId);
        var empresas = vinculadas.stream()
                .map(c -> new EmpresaTotal(c.id(), c.nome(), totalIndicadores(consultarEmpresa(filtro, c.id(), false).linhas())))
                .toList();
        var receitas = empresas.stream().map(e -> e.totais().receita()).reduce(BigDecimal.ZERO, BigDecimal::add);
        var despesas = empresas.stream().map(e -> e.totais().despesa()).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Consolidado(new Faixa(filtro.inicio(), filtro.fim()),
                new Total(receitas, despesas, receitas.subtract(despesas)), empresas,empresas.stream().map(e->regraReceita(e.id())).toList());
    }

    @Transactional(readOnly = true)
    public Resposta consultarConsolidado(Filtro filtro, ClienteService clientes, Long usuarioId) {
        var empresas = usuarioId == null ? clientes.listarEmpresasVinculadas()
                : clientes.listarEmpresasDoCliente(usuarioId);
        var respostas = empresas.stream().map(c -> c.id()).distinct()
                .map(id -> consultarEmpresa(filtro, id, false)).toList();
        if (respostas.isEmpty()) {
            throw new IllegalArgumentException("Nenhuma empresa ativa vinculada para consolidar.");
        }

        var primeira = respostas.get(0);
        var faixa = primeira.intervalo();
        if (filtro.periodo() == Periodo.TODOS) {
            var datas = respostas.stream().filter(r -> !r.categorias().isEmpty())
                    .flatMap(r -> java.util.stream.Stream.of(r.intervalo().inicio(), r.intervalo().fim())).toList();
            faixa = intervalo(filtro, primeira.hoje(), datas);
        }

        var linhas = respostas.stream().flatMap(r -> r.linhas().stream())
                .sorted(Comparator.comparing(Linha::data)
                        .thenComparing(Linha::id, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        var categorias = respostas.stream().flatMap(r -> r.categorias().stream()).distinct().sorted().toList();
        var centros = respostas.stream().flatMap(r -> r.centros().stream()).distinct().sorted().toList();
        Map<String, Integer> exclusoes = new TreeMap<>();
        respostas.forEach(r -> r.exclusoes().forEach((motivo, count) -> exclusoes.merge(motivo, count, Integer::sum)));
        return new Resposta(null, filtro, faixa, primeira.hoje(), total(linhas),
                series(linhas, faixa, filtro.periodo()), linhas, exclusoes, categorias, centros,
                List.of(), List.of(), primeira.baseValor(),
                "Soma dos registros das empresas vinculadas, sem eliminar operações entre empresas. " + primeira.aviso(),respostas.stream().flatMap(r->r.regrasReceita().stream()).toList());
    }

    Resposta consultarEmpresa(Filtro f, Long cliente, boolean incluirLimites) {
        Objects.requireNonNull(f.criterio());
        Objects.requireNonNull(f.periodo());
        Objects.requireNonNull(f.situacao());
        if ((f.criterio() == Criterio.BAIXA || f.criterio() == Criterio.BAIXA_EXTRATO) && (f.situacoes()==null ? f.situacao()!=Situacao.TODAS && f.situacao()!=Situacao.PAGAS
                : f.situacoes().stream().anyMatch(s->s!=Situacao.TODAS && s!=Situacao.PAGAS))) {
            throw new IllegalArgumentException("Baixa consulta valores pagos/recebidos. Para contas abertas ou vencidas, use vencimento.");
        }
        if ((f.categoria() != null && f.categoria().length() > 255) || (f.centro() != null && f.centro().length() > 255)) {
            throw new IllegalArgumentException("Filtro muito longo.");
        }
        LocalDate hoje = LocalDate.now(clock.withZone(ZoneId.of("America/Sao_Paulo")));
        if (f.criterio() == Criterio.BAIXA_EXTRATO) {
            return consultarExtrato(cliente, f, hoje, incluirLimites);
        }
        var registros = transactions.findByClienteId(cliente);
        Map<String, Integer> excluidos = new TreeMap<>();
        Map<Long, ContaAzulApiOperation> snapshots = new HashMap<>();
        Set<Long> ambiguos = new HashSet<>();
        if (f.criterio() == Criterio.BAIXA) {
            for (var op : operations.snapshotsAtuais(cliente)) {
                var anterior = snapshots.putIfAbsent(op.getLancamentoId(), op);
                if (anterior != null && !Objects.equals(anterior.getOrigemSnapshot(), op.getOrigemSnapshot())) {
                    ambiguos.add(op.getLancamentoId());
                }
            }
        }
        List<Movimento> movimentos = new ArrayList<>();
        for (var t : registros) {
            if (!Set.of("RECEITA", "DESPESA").contains(tipo(t))) {
                continue;
            }
            if (!FinancialStatusPolicy.ativo(t) && f.criterio() != Criterio.BAIXA) {
                contar(excluidos, "Cancelados");
                continue;
            }
            if (f.criterio() == Criterio.BAIXA) {
                try {
                    var audited = AuditedSettlementReader.read(t, snapshots.get(t.getId()), ambiguos.contains(t.getId()), json, hoje);
                    for (var b : audited.pagamentos()) {
                        movimentos.add(new Movimento(t, b.data(), b.principal(), b.liquido(), b.id(), b.contaId()));
                    }
                } catch (Exception e) {
                    contar(excluidos, "Sem baixas auditadas utilizáveis");
                }
                continue;
            }
            if (!correspondeSituacoes(t, f, hoje)) {
                if ((f.situacao() != Situacao.TODAS || f.situacoes()!=null) && (t.getValorTotalAberto() == null || t.getValorTotalRealizado() == null)) {
                    contar(excluidos, "Sem valores suficientes para a situação");
                }
                continue;
            }
            LocalDate data = f.criterio() == Criterio.COMPETENCIA ? (t.getDataCompetencia() == null ? t.getData() : t.getDataCompetencia()) : t.getDataVencimento();
            if (data == null) {
                contar(excluidos, "Sem data para o critério");
                continue;
            }
            if (data.getYear() < 1900 || data.getYear() > 2200) {
                contar(excluidos, "Data fora de 1900–2200");
                continue;
            }
            if (f.criterio() == Criterio.COMPETENCIA && "RENEGOCIADO".equals(t.getSituacao())) {
                contar(excluidos, "Renegociação: competência depende de vínculo conferido com o novo evento");
                continue;
            }
            BigDecimal valor = t.getValor();
            if (f.criterio() == Criterio.VENCIMENTO) {
                if (t.getValorTotalRealizado() == null || t.getValorTotalAberto() == null) {
                    contar(excluidos, "Sem líquido pago e aberto informado");
                    continue;
                }
                valor = t.getValorTotalRealizado().add(t.getValorTotalAberto());
            }
            if (valor == null || t.getValor() == null) {
                contar(excluidos, "Sem valor principal");
                continue;
            }
            movimentos.add(new Movimento(t, data, t.getValor(), valor));
        }
        Faixa faixa = intervalo(f, hoje, movimentos.stream().map(Movimento::data).toList());
        Map<Long, List<ExpenseAllocationService.Parte>> partes = new HashMap<>();
        var partesConferidas = f.criterio() == Criterio.BAIXA && registros.stream().anyMatch(t -> FinancialStatusPolicy.cancelado(t.getSituacao()))
                ? allocations.dividirDetalhadoParaBaixas(cliente, registros) : allocations.dividirDetalhado(cliente, registros);
        for (var p : partesConferidas) {
            partes.computeIfAbsent(p.lancamento().getId(), k -> new ArrayList<>()).add(p.parte());
        }
        List<Linha> todas = new ArrayList<>();
        for (var m : movimentos) {
            if (m.data().isBefore(faixa.inicio()) || m.data().isAfter(faixa.fim())) {
                continue;
            }
            var t = m.origem();
            var ps = partes.getOrDefault(t.getId(), List.of(new ExpenseAllocationService.Parte(FinancialStatusPolicy.cancelado(t.getSituacao()) ? "Categoria a revisar" : "Sem categoria", FinancialStatusPolicy.cancelado(t.getSituacao()) ? "Centro a revisar" : "Sem centro de custo", t.getValor())));
            var valores = distribuir(m.principal(), t.getValor(), ps.stream().map(ExpenseAllocationService.Parte::valor).toList());
            for (int i = 0; i < ps.size(); i++) {
                todas.add(linha(m, ps.get(i).categoria(), ps.get(i).centroCusto(), valores.get(i)));
            }
            BigDecimal ajuste = m.valor().subtract(m.principal());
            if (ajuste.signum() != 0) {
                todas.add(linha(m, "Ajustes financeiros (juros, multa, desconto e taxa)", "Sem centro de custo", ajuste, true));
            }
        }
        var categorias = todas.stream().map(Linha::categoria).distinct().sorted().toList();
        var centros = todas.stream().map(Linha::centro).distinct().sorted().toList();
        var linhas = todas.stream().filter(l -> (f.situacoes()==null || !f.situacoes().isEmpty()) && correspondeSelecao(f.categoria(), f.categorias(), l.categoria()) && correspondeSelecao(f.centro(), f.centros(), l.centro()))
                .sorted(Comparator.comparing(Linha::data).thenComparing(Linha::id, Comparator.nullsLast(Comparator.naturalOrder()))).toList();
        List<Limite> metas = new ArrayList<>(), orcamentos = new ArrayList<>();
        if (incluirLimites) {
            for (var g : goals.listarComSituacao()) {
                if (cruza(g.dataInicio(), g.dataFim(), faixa)) {
                    metas.add(limite(g.id(), g.serie() == null ? "Meta #" + g.id() : g.serie().nome(), g.dataInicio(), g.dataFim(), g.valorLimite(), linhas, g.categoria(), g.centroCusto(), faixa));
                }
            }
            if (planAccess == null || planAccess.premiumEmpresa(cliente)) for (var b : budgets.listar()) {
                if (cruza(b.dataInicio(), b.dataFim(), faixa)) {
                    orcamentos.add(limite(b.id(), b.nome(), b.dataInicio(), b.dataFim(), b.valorPlanejado(), linhas, b.categoria(), b.centroCusto(), faixa));
                }
            }
            if (!cliente.equals(context.getClienteAtualId())) {
                throw new IllegalStateException("A empresa selecionada mudou.");
            }
        }
        return classificarReceitas(new Resposta(cliente, f, faixa, hoje, total(linhas), series(linhas, faixa, f.periodo()), linhas, excluidos, categorias, centros, metas, orcamentos,
                f.criterio() == Criterio.COMPETENCIA ? "PRINCIPAL" : "LIQUIDO",
                "Cobertura da base importada. Exclusões referem-se à base inteira, antes do recorte. Situação avaliada na data de hoje. Vencimento não comprova pagamento. Ajustes financeiros ficam separados dos rateios originais. Limites não são proporcionalizados; consumo usa a interseção com a vigência. Orçamentos sobrepostos podem compartilhar despesas."),cliente);
    }

    /**
     * Separate source: never adds extract movements to the same API payment.
     */
    private Resposta consultarExtrato(Long cliente, Filtro f, LocalDate hoje, boolean incluirLimites) {
        List<Linha> base = new ArrayList<>();
        Map<String, Integer> exclusions = new TreeMap<>();
        for (var saved : statements.findByClienteIdOrderByIdAsc(cliente)) {
            var l = statementImport.decode(saved);
            String exclusion = StatementCashPolicy.exclusion(l, hoje);
            if (exclusion != null) {
                contar(exclusions, exclusion);
                continue;
            }
            String tipo = ContaAzulStatementService.normalize(l.tipo()).toUpperCase(Locale.ROOT);
            var parts = l.rateios();
            boolean usable = parts != null && !parts.isEmpty() && parts.stream().allMatch(p -> p.valor() != null);
            if (usable) {
                usable = parts.stream().map(ContaAzulStatementService.Allocation::valor)
                        .reduce(BigDecimal.ZERO, BigDecimal::add).compareTo(l.valor()) == 0;
            }
            if (!usable) {
                base.add(new Linha(saved.getId(), "EXTRATO:" + saved.getChave() + ":" + saved.getOcorrencia(), l.descricao(), tipo,
                        l.movimento(), l.competencia(), l.vencimento(), "Categoria a revisar", "Sem centro de custo",
                        "DESPESA".equals(tipo) ? l.valor().negate() : l.valor()));
                contar(exclusions, "Rateios incompletos ou divergentes: valor mantido em Categoria a revisar");
                continue;
            }
            for (var part : parts) {
                String center = part.centro() != null && !part.centro().isBlank() && part.valorCentro() != null
                        && part.valorCentro().compareTo(part.valor()) == 0 ? part.centro() : "Sem centro de custo";
                base.add(new Linha(saved.getId(), "EXTRATO:" + saved.getChave() + ":" + saved.getOcorrencia(), l.descricao(), tipo,
                        l.movimento(), l.competencia(), l.vencimento(), part.categoria(), center,
                        "DESPESA".equals(tipo) ? part.valor().negate() : part.valor()));
            }
        }
        Faixa range = intervalo(f, hoje, base.stream().map(Linha::data).toList());
        var within = base.stream().filter(l -> !l.data().isBefore(range.inicio()) && !l.data().isAfter(range.fim())).toList();
        var categories = within.stream().map(Linha::categoria).distinct().sorted().toList();
        var centers = within.stream().map(Linha::centro).distinct().sorted().toList();
        var lines = within.stream().filter(l -> (f.situacoes()==null || !f.situacoes().isEmpty()) && correspondeSelecao(f.categoria(), f.categorias(), l.categoria()) && correspondeSelecao(f.centro(), f.centros(), l.centro()))
                .sorted(Comparator.comparing(Linha::data).thenComparing(Linha::id)).toList();
        List<Limite> goalLimits = new ArrayList<>(), budgetLimits = new ArrayList<>();
        if (incluirLimites) {
            for (var g : goals.listarComSituacao()) {
                if (cruza(g.dataInicio(), g.dataFim(), range)) {
                    goalLimits.add(limite(g.id(), g.serie() == null ? "Meta #" + g.id() : g.serie().nome(), g.dataInicio(), g.dataFim(), g.valorLimite(), lines, g.categoria(), g.centroCusto(), range));
                }
            }
            if (planAccess == null || planAccess.premiumEmpresa(cliente)) for (var b : budgets.listar()) {
                if (cruza(b.dataInicio(), b.dataFim(), range)) {
                    budgetLimits.add(limite(b.id(), b.nome(), b.dataInicio(), b.dataFim(), b.valorPlanejado(), lines, b.categoria(), b.centroCusto(), range));
                }
            }
            if (!cliente.equals(context.getClienteAtualId())) {
                throw new IllegalStateException("A empresa selecionada mudou.");
            }
        }
        return classificarReceitas(new Resposta(cliente, f, range, hoje, total(lines), series(lines, range, f.periodo()), lines, exclusions, categories, centers, goalLimits, budgetLimits, "LIQUIDO",
                "Fonte exclusiva: extratos confirmados desta empresa. Não soma parcelas ou baixas da API. Data de movimento e valor líquido; transferências e origens não financeiras ficam fora dos indicadores. Cobertura limitada aos arquivos enviados. Rateios não conferidos permanecem sinalizados para revisão. Limites não são proporcionalizados."),cliente);
    }

    public static List<BigDecimal> distribuir(BigDecimal valor, BigDecimal original, List<BigDecimal> pesos) {
        List<BigDecimal> resultado = new ArrayList<>();
        BigDecimal usado = BigDecimal.ZERO;
        if (pesos.isEmpty()) {
            throw new IllegalArgumentException("Rateio vazio.");
        }
        for (int i = 0; i < pesos.size(); i++) {
            BigDecimal parte = i == pesos.size() - 1 ? valor.subtract(usado) : original.signum() == 0 ? BigDecimal.ZERO
                    : valor.multiply(pesos.get(i)).divide(original, 2, RoundingMode.HALF_UP);
            resultado.add(parte);
            usado = usado.add(parte);
        }
        return List.copyOf(resultado);
    }

    static boolean correspondeSituacao(FinancialTransaction t, Situacao s, LocalDate hoje) {
        if (s == Situacao.TODAS) {
            return true;
        }
        var aberto = t.getValorTotalAberto();
        var pago = t.getValorTotalRealizado();
        if (aberto == null || pago == null) {
            return false;
        }
        return switch (s) {
            case PAGAS ->
                aberto.signum() == 0 && pago.signum() > 0;
            case ABERTAS ->
                aberto.signum() > 0;
            case VENCIDAS ->
                aberto.signum() > 0 && t.getDataVencimento() != null && t.getDataVencimento().isBefore(hoje);
            case PARCIAIS ->
                aberto.signum() > 0 && pago.signum() > 0;
            default ->
                true;
        };
    }

    private static boolean igual(BigDecimal a, BigDecimal b) {
        return a != null && b != null && a.compareTo(b) == 0;
    }

    private static void contar(Map<String, Integer> m, String k) {
        m.merge(k, 1, Integer::sum);
    }

    private static String tipo(FinancialTransaction t) {
        return t.getTipo() == null ? "" : t.getTipo().trim().toUpperCase(Locale.ROOT);
    }

    private static boolean filtro(String f, String v) {
        return f == null || f.isBlank() || f.trim().equalsIgnoreCase(v);
    }

    private static Linha linha(Movimento m, String categoria, String centro, BigDecimal valor) {
        return linha(m,categoria,centro,valor,false);
    }
    private static Linha linha(Movimento m,String categoria,String centro,BigDecimal valor,boolean ajuste) {
        var t=m.origem();
        return new Linha(t.getId(),t.getDocumentoReferencia(),t.getDescricao(),tipo(t),m.data(),t.getDataCompetencia(),
            t.getDataVencimento(),categoria,centro,valor,t.getValor(),t.getValorRealizado(),t.getValorAberto(),
            t.getValorTotalRealizado(),t.getValorTotalAberto(),m.movimentoId(),m.contaId(),null,ajuste);
    }

    static boolean cruza(LocalDate a, LocalDate b, Faixa f) {
        return !a.isAfter(f.fim()) && !b.isBefore(f.inicio());
    }

    static Limite limite(Long id, String nome, LocalDate a, LocalDate b, BigDecimal limite, List<Linha> linhas, String cat, String centro, Faixa faixa) {
        BigDecimal consumo = linhas.stream().filter(l -> "DESPESA".equals(l.tipo()) && !l.data().isBefore(a) && !l.data().isAfter(b) && filtro(cat, l.categoria()) && filtro(centro, l.centro())).map(Linha::valor).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Limite(id, nome, a, b, limite, consumo, limite.signum() > 0 ? consumo.multiply(new BigDecimal("100")).divide(limite, 2, RoundingMode.HALF_UP) : null, faixa.inicio().isAfter(a) || faixa.fim().isBefore(b));
    }

    public static Total totalIndicadores(List<Linha> linhas) {
        return total(linhas.stream()
                .filter(l -> l.receitaIndicador()!=null ? l.receitaIndicador() : RevenueIndicatorPolicy.incluir(l.tipo(), l.centro())).toList());
    }

    public static Total total(List<Linha> linhas) {
        BigDecimal r = BigDecimal.ZERO, d = BigDecimal.ZERO;
        for (var l : linhas) {
            if ("RECEITA".equals(l.tipo())) {
                r = r.add(l.valor());
            } else if ("DESPESA".equals(l.tipo())) {
                d = d.add(l.valor());
            }
        }
        return new Total(r, d, r.subtract(d));
    }

    static List<Serie> series(List<Linha> linhas, Faixa f, Periodo periodo) {
        boolean diario = java.time.temporal.ChronoUnit.DAYS.between(f.inicio(), f.fim()) < 32;
        Map<String, List<Linha>> grupos = new TreeMap<>();
        for (var l : linhas) {
            grupos.computeIfAbsent(diario ? l.data().toString() : YearMonth.from(l.data()).toString(), k -> new ArrayList<>()).add(l);
        }
        if (diario) {
            for (var d = f.inicio(); !d.isAfter(f.fim()); d = d.plusDays(1)) {
                grupos.putIfAbsent(d.toString(), List.of());
            }
        } else {
            for (var m = YearMonth.from(f.inicio()); !m.isAfter(YearMonth.from(f.fim())); m = m.plusMonths(1)) {
                grupos.putIfAbsent(m.toString(), List.of());
            }
        }
        return grupos.entrySet().stream().map(e -> {
            var t = total(e.getValue());
            return new Serie(e.getKey(), t.receita(), t.despesa(), t.resultado());
        }).toList();
    }
}
