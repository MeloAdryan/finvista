package com.finvista.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finvista.model.*;
import com.finvista.repository.*;
import com.finvista.service.RevenueCategoryService.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class RevenueCategoryServiceTest {
    RevenueCategoryConfigurationRepository repo=mock(RevenueCategoryConfigurationRepository.class);
    ClienteContextService ctx=mock(ClienteContextService.class);
    Map<Long,RevenueCategoryConfiguration> rows=new HashMap<>();
    RevenueCategoryService service=new RevenueCategoryService(repo,ctx,new ObjectMapper(),Clock.systemUTC());
    @BeforeEach void setup(){
        when(ctx.isAdmin()).thenReturn(true);when(ctx.getClienteAtualId()).thenReturn(7L);
        var user=mock(Usuario.class);when(user.getId()).thenReturn(1L);when(ctx.getUsuarioAutenticado()).thenReturn(user);
        when(repo.findById(anyLong())).thenAnswer(i->Optional.ofNullable(rows.get(i.getArgument(0))));
        when(repo.saveAndFlush(any())).thenAnswer(i->{RevenueCategoryConfiguration r=i.getArgument(0);r.versao=r.versao==null?0:r.versao+1;rows.put(r.clienteId,r);return r;});
    }
    @Test void semCadastroNaoBloqueiaAnaliseNemHerdaOutraEmpresa(){assertTrue(service.resolver(7L).grupos().isEmpty());assertNull(service.resolver(7L).versao());}
    @Test void clienteNaoPodeEditar(){when(ctx.isAdmin()).thenReturn(false);assertEquals(403,assertThrows(ResponseStatusException.class,()->service.salvar(new Alteracao(7L,null,Map.of()))).getStatusCode().value());verify(repo,never()).saveAndFlush(any());}
    @Test void trocaDeEmpresaNaoGrava(){assertEquals(409,assertThrows(ResponseStatusException.class,()->service.salvar(new Alteracao(2L,null,Map.of()))).getStatusCode().value());verify(repo,never()).saveAndFlush(any());}
    @Test void salvaEmLoteNormalizaPreservaConfiguracaoEIsolaEmpresa(){
        var saved=service.salvar(new Alteracao(7L,null,Map.of("  Consultoria ",Grupo.SERVICOS,"Venda",Grupo.PRODUTOS,"Antiga fora do periodo",Grupo.OUTRAS)));
        assertEquals(3,saved.grupos().size());assertEquals(Grupo.SERVICOS,saved.grupos().get("consultoria"));assertTrue(service.resolver(2L).grupos().isEmpty());
        assertEquals(1L,rows.get(7L).alteradoPor);assertNotNull(rows.get(7L).alteradoEm);
    }
    @Test void versaoAntigaNaoSobrescreve(){service.salvar(new Alteracao(7L,null,Map.of("Venda",Grupo.PRODUTOS)));assertEquals(409,assertThrows(ResponseStatusException.class,()->service.salvar(new Alteracao(7L,null,Map.of()))).getStatusCode().value());}
    @Test void duplicatasNormalizadasENulosSaoRejeitados(){
        assertEquals(400,assertThrows(ResponseStatusException.class,()->service.salvar(new Alteracao(7L,null,Map.of("Venda",Grupo.PRODUTOS," venda ",Grupo.OUTRAS)))).getStatusCode().value());
        assertThrows(ResponseStatusException.class,()->service.salvar(new Alteracao(7L,null,null)));
    }
    @Test void removerClassificacaoNaoRemoveLancamentos(){var saved=service.salvar(new Alteracao(7L,null,Map.of("Venda",Grupo.NAO_CLASSIFICADA)));assertTrue(saved.grupos().isEmpty());}
    @Test void jsonInvalidoNoBancoNaoViraResultadoSilencioso(){var r=new RevenueCategoryConfiguration();r.clienteId=7L;r.versao=0L;r.gruposJson="[]";rows.put(7L,r);assertThrows(ResponseStatusException.class,()->service.resolver(7L));}
}
