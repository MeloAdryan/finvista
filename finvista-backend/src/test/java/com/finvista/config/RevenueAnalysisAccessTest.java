package com.finvista.config;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finvista.controller.RevenueAnalysisController;
import com.finvista.model.Usuario;
import com.finvista.repository.*;
import com.finvista.service.*;
import jakarta.persistence.EntityManagerFactory;
import jakarta.servlet.Filter;
import java.time.Clock;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
class RevenueAnalysisAccessTest {
    @Configuration @Import(RevenueAnalysisController.class)
    static class Config {
        @Bean RevenueAnalysisService analysis(){return mock(RevenueAnalysisService.class);}
        @Bean EntityManagerFactory entityManagerFactory(){return mock(EntityManagerFactory.class);}
        @Bean RevenueCategoryConfigurationRepository revenueRepo(){
            var r=mock(RevenueCategoryConfigurationRepository.class);
            when(r.saveAndFlush(any())).thenAnswer(i->{var row=(com.finvista.model.RevenueCategoryConfiguration)i.getArgument(0);row.versao=0L;return row;});return r;
        }
        @Bean RevenueCategoryService revenueService(RevenueCategoryConfigurationRepository repo){
            var ctx=mock(ClienteContextService.class);
            when(ctx.getClienteAtualId()).thenReturn(7L);
            when(ctx.isAdmin()).thenAnswer(i->SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_ADMIN")));
            var u=mock(Usuario.class);when(u.getId()).thenReturn(42L);when(ctx.getUsuarioAutenticado()).thenReturn(u);
            return new RevenueCategoryService(repo,ctx,new ObjectMapper(),Clock.systemUTC());
        }
    }
    AnnotationConfigWebApplicationContext context;MockMvc mvc;
    @BeforeEach void setup(){
        context=new AnnotationConfigWebApplicationContext();context.setServletContext(new MockServletContext());
        context.getEnvironment().setActiveProfiles("prod");context.register(CsrfIntegrationTest.TestConfig.class,Config.class);context.refresh();
        mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean("springSecurityFilterChain",Filter.class)).build();
    }
    @AfterEach void cleanup(){context.close();SecurityContextHolder.clearContext();}
    MockHttpSession session(String role){
        var s=new MockHttpSession();var sc=SecurityContextHolder.createEmptyContext();
        sc.setAuthentication(new UsernamePasswordAuthenticationToken("teste@example.test",null,List.of(new SimpleGrantedAuthority("ROLE_"+role))));
        s.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,sc);return s;
    }
    String csrf(MockHttpSession s)throws Exception{
        var r=mvc.perform(get("/api/auth/csrf").session(s)).andExpect(status().isOk()).andReturn();
        return new ObjectMapper().readTree(r.getResponse().getContentAsString()).get("token").asText();
    }
    String pedido(){return "{\"clienteId\":7,\"versao\":null,\"grupos\":{\"Consultoria\":\"SERVICOS\"}}";}
    @Test void anonimoNaoConsulta()throws Exception{mvc.perform(get("/api/receitas/analise")).andExpect(status().isUnauthorized());}
    @Test void clientePodeConsultarAnalise()throws Exception{
        mvc.perform(get("/api/receitas/analise").session(session("CLIENTE")))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
        verify(context.getBean(RevenueAnalysisService.class)).consultar(any(),eq(false),isNull());
    }
    @Test void administradorSemCsrfNaoSalva()throws Exception{
        mvc.perform(put("/api/receitas/classificacao").session(session("ADMIN")).contentType("application/json").content(pedido()))
                .andExpect(status().isForbidden());
        verify(context.getBean(RevenueCategoryConfigurationRepository.class),never()).saveAndFlush(any());
    }
    @Test void clienteComCsrfAindaNaoPodeSalvar()throws Exception{
        var s=session("CLIENTE");var token=csrf(s);
        mvc.perform(put("/api/receitas/classificacao").session(s).header("X-CSRF-TOKEN",token).contentType("application/json").content(pedido()))
                .andExpect(status().isForbidden());
        verify(context.getBean(RevenueCategoryConfigurationRepository.class),never()).saveAndFlush(any());
    }
    @Test void administradorComCsrfSalva()throws Exception{
        var s=session("ADMIN");var token=csrf(s);
        mvc.perform(put("/api/receitas/classificacao").session(s).header("X-CSRF-TOKEN",token).contentType("application/json").content(pedido()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.clienteId").value(7));
        verify(context.getBean(RevenueCategoryConfigurationRepository.class)).saveAndFlush(any());
    }
}
