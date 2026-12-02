package com.finvista.config;

import com.finvista.controller.*;
import com.finvista.service.*;
import com.finvista.model.*;
import com.finvista.dto.ClienteResponse;
import com.finvista.repository.ClienteRepository;
import jakarta.servlet.Filter;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PremiumAccessTest {
    @Configuration @EnableWebSecurity @EnableWebMvc
    @Import({SecurityConfig.class,PremiumAccessConfig.class,CsrfController.class})
    static class Config {
        @Bean jakarta.persistence.EntityManagerFactory entityManagerFactory(){return mock(jakarta.persistence.EntityManagerFactory.class);}
        @Bean ClienteContextService context(){return mock(ClienteContextService.class);}
        @Bean ClienteService clients(){return mock(ClienteService.class);}
        @Bean ClienteRepository repository(){return mock(ClienteRepository.class);}
        @Bean PlanAccessService plans(ClienteContextService c,ClienteService s,ClienteRepository r){return new PlanAccessService(c,s,r);}
        @Bean ProjectionService projection(){return mock(ProjectionService.class);}
        @Bean BudgetPipelineService budgets(){return mock(BudgetPipelineService.class);}
        @Bean SpendingGoalService goals(){return mock(SpendingGoalService.class);}
        @Bean ProjectionController projectionController(ProjectionService s){return new ProjectionController(s);}
        @Bean BudgetPipelineController budgetController(BudgetPipelineService s){return new BudgetPipelineController(s);}
        @Bean SpendingGoalController goalController(SpendingGoalService s){return new SpendingGoalController(s);}
        @Bean FinancialManagementController managementController(ClienteContextService c){return new FinancialManagementController(mock(FinancialManagementService.class),mock(ContaAzulReconciliationService.class),c,mock(ManagerialDreService.class));}
        @Bean PlanAccessController planController(PlanAccessService s){return new PlanAccessController(s);}
    }
    AnnotationConfigWebApplicationContext app; MockMvc mvc; MockHttpSession session;
    Cliente company;
    @BeforeEach void setup(){
        app=new AnnotationConfigWebApplicationContext();app.setServletContext(new MockServletContext());
        app.register(Config.class);app.refresh();
        mvc=MockMvcBuilders.webAppContextSetup(app).addFilters(app.getBean("springSecurityFilterChain",Filter.class)).build();
        company=new Cliente("Empresa teste");company.setPlano(PlanoAcesso.ESSENCIAL);
        org.springframework.test.util.ReflectionTestUtils.setField(company,"id",7L);
        when(app.getBean(ClienteContextService.class).getClienteAtualId()).thenReturn(7L);
        when(app.getBean(ClienteRepository.class).findByIdAndAtivoTrue(7L)).thenReturn(Optional.of(company));
        when(app.getBean(ClienteService.class).listarEmpresasVinculadas()).thenReturn(List.of(ClienteResponse.de(company)));
        session=new MockHttpSession();var security=SecurityContextHolder.createEmptyContext();
        security.setAuthentication(UsernamePasswordAuthenticationToken.authenticated("client@example.test","unused",List.of(new SimpleGrantedAuthority("ROLE_CLIENTE"))));
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,security);
    }
    @AfterEach void close(){app.close();SecurityContextHolder.clearContext();}
    @Test void controlApisAreAlsoBlockedForEssential() throws Exception {
        for(String path:List.of("saude","atrasos","realizado-previsto","conferencia","dre"))
            mvc.perform(get("/api/gestao-financeira/"+path).session(session)).andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("PREMIUM_REQUIRED"));
    }
    @Test void directPremiumUrlReturns403AndDoesNotInvokeCalculation() throws Exception {
        mvc.perform(get("/api/projecao").session(session)).andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("PREMIUM_REQUIRED"));
        mvc.perform(get("/api/orcamentos").session(session)).andExpect(status().isForbidden());
        verifyNoInteractions(app.getBean(ProjectionService.class),app.getBean(BudgetPipelineService.class));
    }
    @Test void goalsRemainAvailableToEssential() throws Exception {mvc.perform(get("/api/metas-gastos").session(session)).andExpect(status().isOk());verify(app.getBean(SpendingGoalService.class)).listarComSituacao(null,null);}
    @Test void premiumCanReadBothModules() throws Exception {company.setPlano(PlanoAcesso.PREMIUM);mvc.perform(get("/api/projecao").session(session)).andExpect(status().isOk());mvc.perform(get("/api/orcamentos").session(session)).andExpect(status().isOk());}
    @Test void administrativeAccessBypassesCompanyPlan() throws Exception {when(app.getBean(ClienteContextService.class).isAdmin()).thenReturn(true);mvc.perform(get("/api/projecao").session(session)).andExpect(status().isOk());}
    @Test void existingSessionLosesPremiumAfterDowngrade() throws Exception {company.setPlano(PlanoAcesso.PREMIUM);mvc.perform(get("/api/projecao").session(session)).andExpect(status().isOk());company.setPlano(PlanoAcesso.ESSENCIAL);mvc.perform(get("/api/projecao").session(session)).andExpect(status().isForbidden());}
    @Test void anonymousCannotReadPlanOrPremiumData() throws Exception {mvc.perform(get("/api/projecao")).andExpect(status().isUnauthorized());mvc.perform(get("/api/acesso/plano")).andExpect(status().isUnauthorized());}
    @Test void csrfStillProtectsWrites() throws Exception {company.setPlano(PlanoAcesso.PREMIUM);mvc.perform(post("/api/orcamentos").session(session).contentType("application/json").content("{}" )).andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("CSRF_INVALID"));verifyNoInteractions(app.getBean(BudgetPipelineService.class));}
    @Test void validCsrfDoesNotAllowForgingPremiumInRequestBody() throws Exception {
        var response=mvc.perform(get("/api/auth/csrf").session(session)).andExpect(status().isOk()).andReturn();
        var json=new com.fasterxml.jackson.databind.ObjectMapper().readTree(response.getResponse().getContentAsString());
        mvc.perform(post("/api/orcamentos").session(session).header(json.get("headerName").asText(),json.get("token").asText()).contentType("application/json").content("{\"plano\":\"PREMIUM\"}"))
            .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("PREMIUM_REQUIRED"));
        verifyNoInteractions(app.getBean(BudgetPipelineService.class));
    }
}
