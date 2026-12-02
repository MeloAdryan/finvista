package com.finvista.service;

import com.finvista.model.*;
import com.finvista.dto.ClienteResponse;
import com.finvista.repository.ClienteRepository;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PlanAccessServiceTest {
    final ClienteContextService context=mock(ClienteContextService.class);
    final ClienteService clients=mock(ClienteService.class);
    final ClienteRepository repository=mock(ClienteRepository.class);
    final PlanAccessService service=new PlanAccessService(context,clients,repository);
    Cliente company(long id,PlanoAcesso plan) {
        var c=new Cliente("Empresa "+id);c.setPlano(plan);
        org.springframework.test.util.ReflectionTestUtils.setField(c,"id",id);
        when(repository.findByIdAndAtivoTrue(id)).thenReturn(Optional.of(c));return c;
    }
    @Test void legacyCompaniesKeepPremium() {assertEquals(PlanoAcesso.PREMIUM,new Cliente("Existente").getPlano());}
    @Test void essentialOnlyRestrictsPremiumModules() {
        company(7,PlanoAcesso.ESSENCIAL);when(context.getClienteAtualId()).thenReturn(7L);
        var access=service.acesso(false);assertFalse(access.premium());assertEquals(List.of(7L),access.empresas());
    }
    @Test void changingCompanyUsesItsOwnPlan() {
        company(7,PlanoAcesso.ESSENCIAL);company(8,PlanoAcesso.PREMIUM);
        when(context.getClienteAtualId()).thenReturn(7L,8L);
        assertFalse(service.acesso(false).premium());assertTrue(service.acesso(false).premium());
    }
    @Test void mixedConsolidatedScopeCannotUnlockPremium() {
        var a=company(7,PlanoAcesso.PREMIUM);var b=company(8,PlanoAcesso.ESSENCIAL);
        when(clients.listarEmpresasVinculadas()).thenReturn(List.of(ClienteResponse.de(a),ClienteResponse.de(b)));
        assertFalse(service.acesso(true).premium());
        b.setPlano(PlanoAcesso.PREMIUM);assertTrue(service.acesso(true).premium());
    }
    @Test void downgradeIsEffectiveWithoutLoggingOut() {
        var c=company(7,PlanoAcesso.PREMIUM);when(context.getClienteAtualId()).thenReturn(7L);
        assertTrue(service.acesso(false).premium());c.setPlano(PlanoAcesso.ESSENCIAL);assertFalse(service.acesso(false).premium());
    }
    @Test void adminsRetainAccessEvenWithoutSelectedCompany() {
        when(context.isAdmin()).thenReturn(true);assertTrue(service.acesso(true).premium());
        assertTrue(service.acesso(false).administrador());verifyNoInteractions(repository,clients);
    }
    @Test void emptyConsolidationIsDenied() {when(clients.listarEmpresasVinculadas()).thenReturn(List.of());assertThrows(ResponseStatusException.class,()->service.acesso(true));}
    @Test void inactiveCompanyIsDenied() {when(context.getClienteAtualId()).thenReturn(7L);when(repository.findByIdAndAtivoTrue(7L)).thenReturn(Optional.empty());assertThrows(ResponseStatusException.class,()->service.acesso(false));}
    @Test void financialLimitsCannotReadAnUnlinkedCompany() {when(clients.listarEmpresasVinculadas()).thenReturn(List.of());assertThrows(ResponseStatusException.class,()->service.premiumEmpresa(99L));verifyNoInteractions(repository);}
    @Test void financialLimitsReflectTheCompanyPlan() {
        var c=company(7,PlanoAcesso.ESSENCIAL);when(clients.listarEmpresasVinculadas()).thenReturn(List.of(ClienteResponse.de(c)));
        assertFalse(service.premiumEmpresa(7L));c.setPlano(PlanoAcesso.PREMIUM);assertTrue(service.premiumEmpresa(7L));
    }
}
