package com.finvista.controller;

import com.finvista.dto.DashboardResponse;
import com.finvista.service.DashboardAnalysisService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final DashboardAnalysisService dashboardService;

    public DashboardController(
            DashboardAnalysisService dashboardService
    ) {
        this.dashboardService
                = dashboardService;
    }

    @GetMapping
    public DashboardResponse getDashboard() {
        return dashboardService.consultar(null, null, null).indicadores();
    }
}
