package com.finvista.config;

import com.finvista.controller.*;
import com.finvista.service.PlanAccessService;
import com.finvista.model.PlanoAcesso;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.*;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.bind.annotation.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PremiumRouteCoverageTest {

    @Test
    void everyPremiumControllerMethodIsBlockedIncludingGroupRoutes() throws Exception {
        var service = mock(PlanAccessService.class);
        when(service.acesso(anyBoolean())).thenReturn(new PlanAccessService.Acesso("2.4", false, PlanoAcesso.ESSENCIAL, false, List.of(7L)));
        var guard = new PremiumAccessInterceptor(service);
        int tested = 0;
        for (Class<?> type : List.of(TaxSimulationController.class, BudgetPipelineController.class, ProjectionController.class, ProjectionPlanningController.class, FinancialAlertsController.class, AlertCenterController.class, GroupPlanningController.class)) {
            Object bean = mock(type);
            for (var m : type.getDeclaredMethods()) {
                if (m.isAnnotationPresent(GetMapping.class) || m.isAnnotationPresent(PostMapping.class) || m.isAnnotationPresent(DeleteMapping.class)) {
                    var response = new MockHttpServletResponse();
                    assertFalse(guard.preHandle(new MockHttpServletRequest(), response, new HandlerMethod(bean, m)), type.getSimpleName() + "." + m.getName());
                    assertEquals(403, response.getStatus());
                    tested++;
                }
            }
        }
        assertTrue(tested >= 10);
        verify(service, atLeastOnce()).acesso(true);
    }

    @Test
    void managementControllerPreservesSharedAnalysisEndpoints() throws Exception {
        var service = mock(PlanAccessService.class);
        when(service.acesso(false)).thenReturn(new PlanAccessService.Acesso("2.4", false, PlanoAcesso.ESSENCIAL, false, List.of(7L)));
        var guard = new PremiumAccessInterceptor(service);
        var bean = mock(FinancialManagementController.class);
        for (var method : FinancialManagementController.class.getDeclaredMethods()) {
            if (method.isAnnotationPresent(GetMapping.class)) {
                var allowed = guard.preHandle(new MockHttpServletRequest(), new MockHttpServletResponse(), new HandlerMethod(bean, method));
                assertEquals(Set.of("openPosition", "detail").contains(method.getName()), allowed, method.getName());
            }
        }
    }

    @Test
    void allGoalOperationsStayOutsideThePremiumGate() throws Exception {
        var service = mock(PlanAccessService.class);
        var guard = new PremiumAccessInterceptor(service);
        for (Class<?> type : List.of(SpendingGoalController.class, SpendingGoalRecurrenceController.class, SpendingGoalTimelineController.class)) {
            Object bean = mock(type);
            for (var m : type.getDeclaredMethods()) {
                assertTrue(guard.preHandle(new MockHttpServletRequest(), new MockHttpServletResponse(), new HandlerMethod(bean, m)));
            }
        }
        verifyNoInteractions(service);
    }
}
