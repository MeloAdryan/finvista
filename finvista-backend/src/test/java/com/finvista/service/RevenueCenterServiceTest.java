package com.finvista.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finvista.model.*;
import com.finvista.repository.*;
import org.junit.jupiter.api.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class RevenueCenterServiceTest {
    RevenueCenterConfigurationRepository repo=mock(RevenueCenterConfigurationRepository.class);
    ClienteRepository clientes=mock(ClienteRepository.class);
    ClienteContextService ctx=mock(ClienteContextService.class);
    Map<Long,RevenueCenterConfiguration> rows=new HashMap<>();
    RevenueCenterService service=new RevenueCenterService(repo,clientes,ctx,new ObjectMapper(),Clock.fixed(Instant.parse("2026-11-26T12:00:00Z"),ZoneOffset.UTC));
    @BeforeEach void setup() {
        when(ctx.getClienteAtualId()).thenReturn(7L);when(ctx.isAdmin()).thenReturn(true);
        var user=mock(Usuario.class);when(user.getId()).thenReturn(42L);when(ctx.getUsuarioAutenticado()).thenReturn(user);
        var c=mock(Cliente.class);when(c.getNome()).thenReturn("LR Clinic Ltda");when(clientes.findById(anyLong())).thenReturn(Optional.of(c));
        when(repo.findById(anyLong())).thenAnswer(i->Optional.ofNullable(rows.get(i.getArgument(0))));
        when(repo.centrosDisponiveis(7L)).thenReturn(List.of("Receitas de Serviços","Consultoria","Sem centro","Centro a revisar","Empréstimo J Barros","Aplicação bancária"));
        when(repo.saveAndFlush(any())).thenAnswer(i->{RevenueCenterConfiguration r=i.getArgument(0);r.versao=r.versao==null?0:r.versao+1;rows.put(r.clienteId,r);return r;});
    }
    void regra(long id,String json,long versao) {var r=new RevenueCenterConfiguration();r.clienteId=id;r.centrosJson=json;r.versao=versao;rows.put(id,r);}
    @Test void empresaSemExcecaoFuncionaAutomaticamenteSemHerdarOutraEmpresa() {
        regra(2,"[\"Receitas de Serviços\"]",0);
        var r=service.atual();assertTrue(r.regra().configurada());assertEquals("AUTOMATICO",r.regra().modo());assertEquals(List.of(),r.regra().centros());
        assertEquals(List.of("Consultoria","Receitas de Serviços"),r.disponiveis());
    }
    @Test void administradorSalvaCentrosDaEmpresaAtualEDeduplica() {
        var r=service.salvar(new RevenueCenterService.Alteracao(7L,null,List.of(" receitas de serviços ","Receitas de Serviços")));
        assertTrue(r.regra().configurada());assertEquals(List.of("Receitas de Serviços"),r.regra().centros());
        assertEquals(42L,rows.get(7L).alteradoPor);assertEquals(0L,r.regra().versao());assertFalse(rows.containsKey(2L));
    }
    @Test void clienteComumNaoPodeEditar() {
        when(ctx.isAdmin()).thenReturn(false);
        assertEquals(403,assertThrows(ResponseStatusException.class,()->service.salvar(new RevenueCenterService.Alteracao(7L,null,List.of("Consultoria")))).getStatusCode().value());
        verify(repo,never()).saveAndFlush(any());
    }
    @Test void trocaDeEmpresaDuranteEdicaoRetornaConflito() {
        assertEquals(409,assertThrows(ResponseStatusException.class,()->service.salvar(new RevenueCenterService.Alteracao(2L,null,List.of("Consultoria")))).getStatusCode().value());
        verify(repo,never()).saveAndFlush(any());
    }
    @Test void versaoAntigaNaoSobrescreveEdicaoDeOutroAdministrador() {
        regra(7,"[\"Consultoria\"]",2);
        assertEquals(409,assertThrows(ResponseStatusException.class,()->service.salvar(new RevenueCenterService.Alteracao(7L,1L,List.of("Receitas de Serviços")))).getStatusCode().value());
        assertEquals("[\"Consultoria\"]",rows.get(7L).centrosJson);verify(repo,never()).saveAndFlush(any());
    }
    @Test void naoAceitaEmprestimoCentroReservadoNomeDeOutraEmpresaOuSelecaoVazia() {
        for(var nome:List.of("Empréstimo J Barros","Aplicação bancária","Centro a revisar","Sem centro","Projeto de outra empresa"))
            assertEquals(400,assertThrows(ResponseStatusException.class,()->service.salvar(new RevenueCenterService.Alteracao(7L,null,List.of(nome)))).getStatusCode().value());
        assertThrows(ResponseStatusException.class,()->service.salvar(new RevenueCenterService.Alteracao(7L,null,List.of())));
        verify(repo,never()).saveAndFlush(any());
    }
    @Test void configuracoesDoMesmoCentroSaoIndependentesPorEmpresa() {
        regra(7,"[\"Receitas de Serviços\"]",0);regra(2,"[\"Consultoria\"]",0);
        assertTrue(RevenueIndicatorPolicy.incluir("RECEITA","RECEITAS DE SERVIÇOS",service.resolver(7L).centros()));
        assertFalse(RevenueIndicatorPolicy.incluir("RECEITA","Receitas de Serviços",service.resolver(2L).centros()));
        assertTrue(RevenueIndicatorPolicy.incluir("DESPESA",null,List.of()));
    }
    @Test void dadosInvalidosNoBancoNaoViramTotaisAparentementeValidos() {
        regra(7,"[\"Empréstimo J Barros\"]",0);
        assertThrows(ResponseStatusException.class,()->service.resolver(7L));
    }
    @Test void modoAutomaticoIncluiCentrosNovosSemCadastroOuSelecao() {
        var regra=service.resolver(7L);
        for(int i=1;i<=1000;i++) assertTrue(RevenueIndicatorPolicy.incluir("RECEITA","Contrato "+i,regra));
        for(var centro:List.of("Sem centro","Sem centro de custo","Centro a revisar","Empréstimo J Barros","Aplicação bancária"))
            assertFalse(RevenueIndicatorPolicy.incluir("RECEITA",centro,regra));
        assertFalse(RevenueIndicatorPolicy.incluir("RECEITA",null,regra));
        assertTrue(RevenueIndicatorPolicy.incluir("DESPESA",null,regra));
        verify(repo,never()).saveAndFlush(any());
    }
    @Test void excecaoExistenteContinuaValendoSemAtivarTodosOsCentros() {
        regra(7,"[\"Receitas de Serviços\"]",0);
        var r=service.resolver(7L);assertEquals("PERSONALIZADO",r.modo());
        assertTrue(RevenueIndicatorPolicy.incluir("RECEITA","Receitas de Serviços",r));
        assertFalse(RevenueIndicatorPolicy.incluir("RECEITA","Consultoria",r));
    }
    @Test void administradorPodeVoltarAoAutomaticoSemApagarDadosFinanceiros() {
        regra(7,"[\"Receitas de Serviços\"]",2);
        doAnswer(i->{RevenueCenterConfiguration r=i.getArgument(0);rows.remove(r.clienteId);return null;}).when(repo).delete(any());
        var r=service.salvar(new RevenueCenterService.Alteracao(7L,2L,List.of(),true));
        assertEquals("AUTOMATICO",r.regra().modo());assertTrue(r.regra().configurada());
        verify(repo).delete(any());verify(repo).flush();verify(repo,never()).saveAndFlush(any());
    }
    @Test void clienteNaoPodeTrocarModoENemVersaoAntigaPodeRemoverExcecao() {
        regra(7,"[\"Receitas de Serviços\"]",2);
        assertEquals(409,assertThrows(ResponseStatusException.class,()->service.salvar(new RevenueCenterService.Alteracao(7L,1L,List.of(),true))).getStatusCode().value());
        when(ctx.isAdmin()).thenReturn(false);
        assertEquals(403,assertThrows(ResponseStatusException.class,()->service.salvar(new RevenueCenterService.Alteracao(7L,2L,List.of(),true))).getStatusCode().value());
        verify(repo,never()).delete(any());
    }
}
