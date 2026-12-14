package com.finvista.config;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.finvista.controller.TaxSimulationController;
import com.finvista.model.PlanoAcesso;
import com.finvista.service.*;
import jakarta.servlet.Filter;
import java.util.List;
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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class TaxSimulationSecurityTest {
    static class Plans extends PlanAccessService {
        boolean premium=true;
        Plans(){super(null,null,null);}
        @Override public Acesso acesso(boolean all){return new Acesso("2.4",false,premium?PlanoAcesso.PREMIUM:PlanoAcesso.ESSENCIAL,premium,List.of(7L));}
    }
    static class Context extends ClienteContextService {
        Context(){super(null,null,null);}
        @Override public Long getClienteAtualId(){return 7L;}
    }
    static class Calculator extends TaxSimulationService {
        int calls;int statusCalls;Long company;String failure;
        Calculator(){super(new ObjectMapper(),null,true);}
        @Override public boolean habilitada(){statusCalls++;return true;}
        @Override public Result simular(Long empresa,com.finvista.dto.TaxSimulationRequest pedido){calls++;company=empresa;if(failure!=null)throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY,failure);return null;}
    }
    @Configuration @org.springframework.security.config.annotation.web.configuration.EnableWebSecurity
    @org.springframework.web.servlet.config.annotation.EnableWebMvc
    @Import({SecurityConfig.class,com.finvista.controller.CsrfController.class,TaxSimulationController.class,TaxSimulationAccessService.class,PremiumAccessConfig.class})
    static class Config {
        @Bean Plans plans(){return new Plans();}
        @Bean Context context(){return new Context();}
        @Bean Calculator service(){return new Calculator();}
        @Bean org.springframework.web.cors.CorsConfigurationSource corsConfigurationSource(){
            var source=new org.springframework.web.cors.UrlBasedCorsConfigurationSource();
            var cors=new org.springframework.web.cors.CorsConfiguration();cors.setAllowedOrigins(List.of("http://localhost:5173"));source.registerCorsConfiguration("/**",cors);return source;
        }
    }
    AnnotationConfigWebApplicationContext context;MockMvc mvc;
    @BeforeEach void setup(){context=new AnnotationConfigWebApplicationContext();context.setServletContext(new MockServletContext());
        context.getEnvironment().setActiveProfiles("prod");context.register(Config.class);context.refresh();
        mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean("springSecurityFilterChain",Filter.class)).build();}
    @AfterEach void close(){context.close();SecurityContextHolder.clearContext();}
    MockHttpSession session(){var session=new MockHttpSession();var security=SecurityContextHolder.createEmptyContext();security.setAuthentication(new UsernamePasswordAuthenticationToken("user@example.test",null,List.of(new SimpleGrantedAuthority("ROLE_CLIENTE"))));session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,security);return session;}
    String token(MockHttpSession session)throws Exception{return new ObjectMapper().readTree(mvc.perform(get("/api/auth/csrf").session(session)).andReturn().getResponse().getContentAsString()).path("token").asText();}
    String request(){return """
        {"regime":"REGULAR","data":"2027-03-15","documento":55,"baseCalculo":"1000.00","classificacao":"000001","ncm":"10063021","uf":"RS","municipio":4314902,"cst":"000","aliquotas":{"cbs":"8.8","ibsEstadual":"0.05","ibsMunicipal":"0.05"},"escopoConfirmado":true}
        """;}
    @Test void anonymousCannotReadFeatureStatus()throws Exception{mvc.perform(get("/api/simulacao-tributaria")).andExpect(status().isUnauthorized());org.junit.jupiter.api.Assertions.assertEquals(0,context.getBean(Calculator.class).calls);}
    @Test void postWithoutCsrfIsBlocked()throws Exception{mvc.perform(post("/api/simulacao-tributaria").session(session()).contentType("application/json").content(request())).andExpect(status().isForbidden());org.junit.jupiter.api.Assertions.assertEquals(0,context.getBean(Calculator.class).calls);}
    @Test void essentialCannotReadOrCalculateEvenWithCsrf()throws Exception{
        context.getBean(Plans.class).premium=false;
        var session=session();mvc.perform(get("/api/simulacao-tributaria").session(session)).andExpect(status().isForbidden());
        mvc.perform(post("/api/simulacao-tributaria").session(session).header("X-CSRF-TOKEN",token(session)).contentType("application/json").content(request())).andExpect(status().isForbidden());org.junit.jupiter.api.Assertions.assertEquals(0,context.getBean(Calculator.class).calls);}
    @Test void statusUsesSessionCompanyAndDoesNotInvokeCalculator()throws Exception{
        mvc.perform(get("/api/simulacao-tributaria").session(session()).param("clienteId","999")).andExpect(status().isOk()).andExpect(jsonPath("$.empresaId").value(7)).andExpect(header().string("Cache-Control","no-store"));
        org.junit.jupiter.api.Assertions.assertEquals(1,context.getBean(Calculator.class).statusCalls);org.junit.jupiter.api.Assertions.assertEquals(0,context.getBean(Calculator.class).calls);}
    @Test void invalidOrUnconfirmedInputCannotReachService()throws Exception{
        var s=session();mvc.perform(post("/api/simulacao-tributaria").session(s).header("X-CSRF-TOKEN",token(s)).contentType("application/json").content(request().replace("\"escopoConfirmado\":true","\"escopoConfirmado\":false"))).andExpect(status().isBadRequest());org.junit.jupiter.api.Assertions.assertEquals(0,context.getBean(Calculator.class).calls);}
    @Test void validPostUsesSessionCompanyAndNoStore()throws Exception{
        var s=session();mvc.perform(post("/api/simulacao-tributaria").param("clienteId","999").session(s).header("X-CSRF-TOKEN",token(s)).contentType("application/json").content(request())).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));org.junit.jupiter.api.Assertions.assertEquals(7L,context.getBean(Calculator.class).company);org.junit.jupiter.api.Assertions.assertEquals(1,context.getBean(Calculator.class).calls);}

    @Test void fiscalRejectionIsVisibleToFrontendWithOriginalStatus() throws Exception {
        context.getBean(Calculator.class).failure="Informe UF, município IBGE e CST.";
        var s=session();mvc.perform(post("/api/simulacao-tributaria").session(s).header("X-CSRF-TOKEN",token(s))
            .contentType("application/json").content(request())).andExpect(status().isUnprocessableEntity())
            .andExpect(header().string("Cache-Control","no-store"))
            .andExpect(jsonPath("$.mensagem").value("Informe UF, município IBGE e CST."));
    }
}
