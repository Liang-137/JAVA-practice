package cn.edu.campus.food.api;

import cn.edu.campus.food.domain.Models.*;
import cn.edu.campus.food.service.*;
import cn.edu.campus.food.service.InsightsService.RankingMetric;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api")
public class InsightsController {
    private final InsightsService service;
    private final MonthlyReportService reports;
    public InsightsController(InsightsService service, MonthlyReportService reports) {
        this.service = service;
        this.reports = reports;
    }

    @GetMapping("/statistics/monthly-report")
    public MonthlyReportService.Report monthlyReport(@RequestParam String month) {
        return reports.report(MealService.parseMonth(month));
    }
    @GetMapping("/rankings") public List<RankEntry> ranking(
            @RequestParam(defaultValue = "OVERALL") RankingMetric metric,
            @RequestParam(defaultValue = "10") @Min(1) @Max(100) int limit,
            @RequestParam(required = false) Source source) {
        return service.ranking(metric, limit, source);
    }
    @GetMapping("/statistics/monthly") public MonthlyExpense monthly(@RequestParam String month,
            @RequestParam(required = false) Source source) {
        return service.monthly(MealService.parseMonth(month), source);
    }
}
