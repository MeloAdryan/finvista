package com.finvista.service;
import com.finvista.service.FinancialViewService.*;
import com.finvista.service.RevenueCategoryService.*;
import java.math.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class RevenueAnalysisServiceTest {
    BigDecimal n(String v){return new BigDecimal(v);}
    Linha row(long id,String date,String movement,String value,boolean eligible,boolean adjustment) {
        var d=LocalDate.parse(date);
        return new Linha(id,"ref","Recebimento","RECEITA",d,d,d,adjustment?"Ajuste":"Consultoria",eligible?"Receita":"Sem centro de custo",n(value),n("1000"),n("1000"),BigDecimal.ZERO,n("980"),BigDecimal.ZERO,movement,"conta",eligible,adjustment);
    }
    FinancialViewService.Resposta view(Criterio c,Linha...rows){
        var f=new Filtro(c,Periodo.ANUAL,Situacao.TODAS,null,null,null,null,null);
        var d=LocalDate.parse("2026-01-01");
        return new FinancialViewService.Resposta(7L,f,new Faixa(d,d.plusYears(1).minusDays(1)),d,null,List.of(),List.of(rows),Map.of(),List.of("Consultoria"),List.of("Receita"),List.of(),List.of(),"","");
    }
    List<RevenueAnalysisService.Parte> parts(Criterio c,Linha...rows){return RevenueAnalysisService.preparar(7L,"Empresa",view(c,rows),new Config(7L,null,Map.of("consultoria",Grupo.SERVICOS)));}
    @Test void rateiosNaoSomamMetadadosIntegraisRepetidosEAjustesConservamTotal(){
        var p=parts(Criterio.BAIXA,row(1,"2026-09-10","a","600",true,false),row(1,"2026-09-10","a","400",false,false),row(1,"2026-09-10","a","-20",false,true));
        assertEquals(2,p.size());assertEquals(n("600"),p.get(0).principal());assertEquals(n("588.00"),p.get(0).liquido());
        assertEquals(n("392.00"),p.get(1).liquido());assertEquals(Grupo.SERVICOS,p.get(0).grupo());assertFalse(p.get(1).operacional());
        assertEquals(0,n("980").compareTo(p.stream().map(RevenueAnalysisService.Parte::liquido).reduce(BigDecimal.ZERO,BigDecimal::add)));
    }
    @Test void pagamentosParciaisPreservamMesEMovimento(){
        var p=parts(Criterio.BAIXA,row(1,"2026-09-10","a","400",true,false),row(1,"2026-10-10","b","600",true,false));
        assertEquals(2,p.size());assertEquals(LocalDate.parse("2026-09-10"),p.get(0).data());assertEquals(n("400"),p.get(0).principal());assertEquals(n("600"),p.get(1).principal());assertNotEquals(p.get(0).chave(),p.get(1).chave());
    }
    @Test void mesmosIdsEmEmpresasDiferentesNaoColidem(){
        var v=view(Criterio.BAIXA,row(1,"2026-09-10","a","400",true,false));
        var a=RevenueAnalysisService.preparar(2L,"A",v,new Config(2L,null,Map.of()));var b=RevenueAnalysisService.preparar(7L,"B",v,new Config(7L,null,Map.of()));
        assertNotEquals(a.get(0).chave(),b.get(0).chave());assertEquals(Grupo.NAO_CLASSIFICADA,a.get(0).grupo());assertTrue(a.get(0).operacional());
    }
    @Test void competenciaNaoInventaLiquidoEExtratoNaoInventaBruto(){
        var line=row(1,"2026-09-10","a","400",true,false);
        assertNull(parts(Criterio.COMPETENCIA,line).get(0).liquido());assertNull(parts(Criterio.COMPETENCIA,line).get(0).ajuste());
        assertNull(parts(Criterio.BAIXA_EXTRATO,line).get(0).principal());assertEquals(n("400.00"),parts(Criterio.BAIXA_EXTRATO,line).get(0).liquido());
    }
    @Test void ajusteSemBaseSeguraNaoViraReceitaOperacional(){
        var p=parts(Criterio.BAIXA,row(1,"2026-09-10","a","0",true,false),row(1,"2026-09-10","a","10",false,true));
        assertNull(p.get(0).liquido());assertTrue(p.get(1).ajusteSemVinculo());assertFalse(p.get(1).operacional());assertEquals(n("10"),p.get(1).liquido());
    }
    @Test void principaisComSinaisMistosNaoRecebemRateioArbitrario(){
        var p=parts(Criterio.BAIXA,row(1,"2026-09-10","a","100",true,false),row(1,"2026-09-10","a","-20",true,false),row(1,"2026-09-10","a","10",false,true));
        assertEquals(3,p.size());assertNull(p.get(0).liquido());assertNull(p.get(1).liquido());assertTrue(p.get(2).ajusteSemVinculo());
    }
    @Test void maioresRestosConservamCentavosPositivosENegativos(){
        for(var value:List.of("0.01","0.02","-0.01","-4.99","125.13")){
            var split=RevenueAnalysisService.ratear(n(value),List.of(n("1"),n("1"),n("1"),BigDecimal.ZERO));
            assertEquals(n(value),split.stream().reduce(BigDecimal.ZERO,BigDecimal::add));assertEquals(n("0.00"),split.get(3));
        }
    }
    @Test void semPesoRecusaRateio(){assertThrows(IllegalArgumentException.class,()->RevenueAnalysisService.ratear(n("1"),List.of(BigDecimal.ZERO)));}
}
