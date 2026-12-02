package com.finvista.config;

import com.finvista.service.PlanAccessService;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.*;

@Configuration
public class PremiumAccessConfig implements WebMvcConfigurer {
    private final PlanAccessService service;
    public PremiumAccessConfig(PlanAccessService service) { this.service=service; }
    @Override public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new PremiumAccessInterceptor(service));
    }
}
