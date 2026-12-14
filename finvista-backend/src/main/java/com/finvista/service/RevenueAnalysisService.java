package com.finvista.service;

import com.finvista.service.FinancialViewService.*;
import com.finvista.service.RevenueCategoryService.*;
import java.math.*;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RevenueAnalysisService {
    public record Parte(Long empresaId,String empresa,Long id,String movimento,String chave,LocalDate data,
        String descricao,String documento,String categoria,String centro,Grupo grupo,boolean operacional,
        BigDecimal valor,BigDecimal principal,BigDecimal ajuste,BigDecimal liquido,boolean ajusteSemVinculo) {}
    public record Empresa(Long id,String nome,Config classificacao) {}
    public record Resposta(Filtro filtro,Faixa intervalo,LocalDate hoje,List<Parte> partes,List<Empresa> empresas,
        List<RevenueCenterService.Resumo> regrasReceita,Map<String,Integer> exclusoes,List<String> avisos,boolean podeClassificar) {}
    private final FinancialViewService financial;
    private final ClienteContextService context;
    private final ClienteService clients;
    private final RevenueCategoryService categories;
    public RevenueAnalysisService(FinancialViewService financial,ClienteContextService context,ClienteService clients,RevenueCategoryService categories) {
        this.financial=financial;this.context=context;this.clients=clients;this.categories=categories;
    }
    @Transactional(readOnly=true)
    public Resposta consultar(Filtro filtro,boolean consolidado,Long usuarioAtendido) {
        List<Long> ids;
        if(consolidado) ids=(usuarioAtendido==null?clients.listarEmpresasVinculadas():clients.listarEmpresasDoCliente(usuarioAtendido)).stream().map(c->c.id()).distinct().toList();
        else ids=List.of(context.getClienteAtualId());
        if(ids.isEmpty())throw new IllegalArgumentException("Nenhuma empresa ativa no escopo selecionado.");

        var broad=new Filtro(filtro.criterio(),filtro.periodo(),filtro.situacao(),filtro.referencia(),filtro.inicio(),filtro.fim(),null,null,filtro.situacoes(),null,null);
        List<Parte> parts=new ArrayList<>();List<Empresa> companies=new ArrayList<>();List<RevenueCenterService.Resumo> rules=new ArrayList<>();
        Map<String,Integer> exclusions=new TreeMap<>();LocalDate first=null,last=null,today=null;
        for(Long id:ids) {
            var view=financial.consultarEmpresa(broad,id,false);
            var config=categories.resolver(id);
            var rule=view.regrasReceita().get(0);
            companies.add(new Empresa(id,rule.empresa(),config));rules.add(rule);
            parts.addAll(preparar(id,rule.empresa(),view,config));
            view.exclusoes().forEach((k,v)->exclusions.merge(k,v,Integer::sum));
            if(filtro.periodo()!=Periodo.TODOS || !view.categorias().isEmpty()) {
            first=first==null||view.intervalo().inicio().isBefore(first)?view.intervalo().inicio():first;
            last=last==null||view.intervalo().fim().isAfter(last)?view.intervalo().fim():last; } today=view.hoje();
        }
        if(first==null){first=today;last=today;}
        parts.sort(Comparator.comparing(Parte::data).thenComparing(Parte::empresaId).thenComparing(Parte::chave));
        return new Resposta(broad,new Faixa(first,last),today,List.copyOf(parts),List.copyOf(companies),List.copyOf(rules),Map.copyOf(exclusions),
            List.of("Base financeira importada: não equivale a faturamento fiscal nem a número de vendas ou clientes.",
                "Bruto financeiro = principal dos rateios operacionais. Líquido financeiro = principal mais ajustes vinculados, atribuídos proporcionalmente aos rateios.",
                "Competência não informa líquido; extrato informa valor líquido sem decomposição do bruto. Ausência de dados não é zero.",
                "A média mensal considera todos os meses civis do intervalo, inclusive sem registros; meses parciais não são proporcionalizados.",
                "Média por lançamento = soma dos valores positivos selecionados dividida pelos lançamentos distintos com valor positivo. Não é ticket por venda ou cliente.",
                "A classificação por categoria é explícita e por empresa. Sem mapeamento permanece A classificar; nunca vira Outras automaticamente.",
                consolidado?"Consolidado soma empresas vinculadas, sem eliminar operações entre elas.":"Valores restritos à empresa autorizada na sessão."),context.isAdmin()&&!consolidado);
    }
    public static List<Parte> preparar(Long empresa,String nome,FinancialViewService.Resposta view,Config config) {
        Map<String,List<Linha>> movements=new LinkedHashMap<>();
        for(var l:view.linhas())if("RECEITA".equals(l.tipo())) {
            String key=empresa+":"+l.id()+":"+l.data()+":"+Objects.toString(l.movimentoId(),"sem-movimento");
            movements.computeIfAbsent(key,k->new ArrayList<>()).add(l);
        }
        List<Parte> result=new ArrayList<>();boolean statement=view.filtro().criterio()==Criterio.BAIXA_EXTRATO;
        boolean hasNet=view.filtro().criterio()!=Criterio.COMPETENCIA;
        for(var entry:movements.entrySet()) {
            var all=entry.getValue();var bases=all.stream().filter(l->!l.ajusteFinanceiro()).toList();
            BigDecimal adjustment=all.stream().filter(Linha::ajusteFinanceiro).map(Linha::valor).reduce(BigDecimal.ZERO,BigDecimal::add);
            var weights=bases.stream().map(Linha::valor).toList();
            boolean mixed=weights.stream().anyMatch(v->v.signum()>0)&&weights.stream().anyMatch(v->v.signum()<0);
            boolean assign=!mixed&&weights.stream().anyMatch(v->v.signum()!=0);
            var distributed=assign?ratear(adjustment,weights.stream().map(BigDecimal::abs).toList()):Collections.nCopies(bases.size(),BigDecimal.ZERO);
            for(int i=0;i<bases.size();i++) {
                var l=bases.get(i);var delta=distributed.get(i);String category=l.categoria()==null||l.categoria().isBlank()?"Sem categoria":l.categoria();
                Grupo group=config.grupos().getOrDefault(RevenueCategoryService.chave(category),Grupo.NAO_CLASSIFICADA);
                boolean eligible=Boolean.TRUE.equals(l.receitaIndicador());
                BigDecimal net=hasNet&&(assign||adjustment.signum()==0)?l.valor().add(delta):null;
                result.add(new Parte(empresa,nome,l.id(),l.movimentoId(),entry.getKey()+":"+i,l.data(),l.descricao(),l.documento(),
                    category,l.centro(),group,eligible,l.valor(),statement?null:l.valor(),hasNet?delta:null,net,false));
            }
            if(!assign&&adjustment.signum()!=0) {
                var l=all.get(0);result.add(new Parte(empresa,nome,l.id(),l.movimentoId(),entry.getKey()+":ajuste",l.data(),l.descricao(),l.documento(),
                    "Ajuste sem vínculo proporcional seguro","Sem centro de custo",Grupo.NAO_CLASSIFICADA,false,BigDecimal.ZERO,BigDecimal.ZERO,
                    adjustment,adjustment,true));
            }
        }
        return List.copyOf(result);
    }

    public static List<BigDecimal> ratear(BigDecimal valor,List<BigDecimal> pesos) {
        BigInteger target=valor.abs().setScale(2,RoundingMode.HALF_UP).movePointRight(2).toBigIntegerExact();
        var weights=pesos.stream().map(v->v.abs().setScale(2,RoundingMode.HALF_UP).movePointRight(2).toBigIntegerExact()).toList();
        BigInteger sum=weights.stream().reduce(BigInteger.ZERO,BigInteger::add);
        if(sum.signum()==0)throw new IllegalArgumentException("Rateio sem principal.");
        List<BigInteger> cents=new ArrayList<>(),rests=new ArrayList<>();BigInteger used=BigInteger.ZERO;
        for(var weight:weights){var qr=target.multiply(weight).divideAndRemainder(sum);cents.add(qr[0]);rests.add(qr[1]);used=used.add(qr[0]);}
        List<Integer> order=new ArrayList<>();for(int i=0;i<weights.size();i++)order.add(i);
        order.sort((a,b)->{int c=rests.get(b).compareTo(rests.get(a));return c==0?Integer.compare(a,b):c;});
        int left=target.subtract(used).intValueExact();for(int i=0;i<left;i++){int index=order.get(i);cents.set(index,cents.get(index).add(BigInteger.ONE));}
        return cents.stream().map(v->new BigDecimal(v.multiply(BigInteger.valueOf(valor.signum())),2)).toList();
    }
}
