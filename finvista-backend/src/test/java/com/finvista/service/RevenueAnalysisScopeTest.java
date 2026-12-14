package com.finvista.service;
import com.finvista.dto.ClienteResponse;
import com.finvista.service.FinancialViewService.*;
import com.finvista.service.RevenueCategoryService.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class RevenueAnalysisScopeTest {
    FinancialViewService financial=mock(FinancialViewService.class);
    ClienteContextService context=mock(ClienteContextService.class);
    ClienteService clients=mock(ClienteService.class);
    RevenueCategoryService categories=mock(RevenueCategoryService.class);
    RevenueAnalysisService service=new RevenueAnalysisService(financial,context,clients,categories);
    Filtro filter=new Filtro(Criterio.BAIXA,Periodo.TODOS,Situacao.TODAS,null,null,null,null,null);
    ClienteResponse company(long id){var c=mock(ClienteResponse.class);when(c.id()).thenReturn(id);return c;}
    void view(long id,String start,String end,boolean empty){
        var a=LocalDate.parse(start);var b=LocalDate.parse(end);var today=LocalDate.parse("2026-12-10");
        var r=new FinancialViewService.Resposta(id,filter,new Faixa(a,b),today,null,List.of(),List.of(),Map.of(),empty?List.of():List.of("Consulta"),List.of(),List.of(),List.of(),"","",List.of(new RevenueCenterService.Resumo(id,"Empresa "+id,true,List.of("Receita"),null)));
        when(financial.consultarEmpresa(any(),eq(id),eq(false))).thenReturn(r);
        when(categories.resolver(id)).thenReturn(new Config(id,null,Map.of()));
    }
    @Test void individualUsaEmpresaDaSessaoUmaConsultaSemLimites(){
        when(context.getClienteAtualId()).thenReturn(7L);view(7,"2026-01-01","2026-10-31",false);
        var result=service.consultar(filter,false,999L);assertEquals(7L,result.empresas().get(0).id());
        verify(financial,times(1)).consultarEmpresa(any(),eq(7L),eq(false));verifyNoInteractions(clients);verify(categories,never()).resolver(999L);
    }
    @Test void consolidadoNaoEstendeFaixaPorEmpresaVazia(){
        var companies=List.of(company(2),company(7));
        when(clients.listarEmpresasVinculadas()).thenReturn(companies);
        view(2,"2026-12-10","2026-12-10",true);view(7,"2026-01-01","2026-10-31",false);
        var result=service.consultar(filter,true,null);assertEquals(LocalDate.parse("2026-10-31"),result.intervalo().fim());assertEquals(2,result.empresas().size());assertFalse(result.podeClassificar());
    }
    @Test void consolidadoAtendidoDelegaValidacaoDoUsuarioAoServicoExistente(){
        var companies=List.of(company(7));
        when(clients.listarEmpresasDoCliente(42L)).thenReturn(companies);view(7,"2026-12-10","2026-12-10",true);
        var result=service.consultar(filter,true,42L);assertEquals(LocalDate.parse("2026-12-10"),result.intervalo().inicio());verify(clients).listarEmpresasDoCliente(42L);verify(clients,never()).listarEmpresasVinculadas();
    }
}
