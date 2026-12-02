package com.finvista.config;

import com.finvista.controller.*;
import com.finvista.service.PlanAccessService;
import jakarta.servlet.http.*;
import java.util.Set;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/** Matched by controller identity, so alternate URL encodings cannot bypass a string-prefix check. */
public class PremiumAccessInterceptor implements HandlerInterceptor {
    private static final Set<Class<?>> PREMIUM = Set.of(
        BudgetPipelineController.class,
        ProjectionController.class, ProjectionPlanningController.class,
        FinancialAlertsController.class, AlertCenterController.class, GroupPlanningController.class);
    private final PlanAccessService service;
    public PremiumAccessInterceptor(PlanAccessService service) { this.service=service; }
    @Override
    public boolean preHandle(HttpServletRequest request,HttpServletResponse response,Object handler) throws Exception {
        if (!(handler instanceof HandlerMethod method)) return true;
        boolean restricted = PREMIUM.stream().anyMatch(c->c.isAssignableFrom(method.getBeanType()))
            || (FinancialManagementController.class.isAssignableFrom(method.getBeanType())
                && Set.of("health", "aging", "forecast", "reconcile", "dre").contains(method.getMethod().getName()));
        if (!restricted) return true;
        if (service.acesso(GroupPlanningController.class.isAssignableFrom(method.getBeanType())).premium()) return true;
        response.setStatus(403);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.setHeader("Cache-Control","no-store");
        response.getWriter().write("{\"codigo\":\"PREMIUM_REQUIRED\",\"mensagem\":\"Este recurso está disponível no plano Premium.\"}");
        return false;
    }
}
