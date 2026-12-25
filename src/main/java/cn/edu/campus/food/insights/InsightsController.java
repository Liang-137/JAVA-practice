package cn.edu.campus.food.insights;

import cn.edu.campus.food.insights.InsightsService.RankingMetric;
import cn.edu.campus.food.meal.MealService;
import cn.edu.campus.food.model.Models.*;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.math.BigDecimal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api")
public class InsightsController {
    private final InsightsService service;
    private final ExplorationService exploration;
    private final MonthlyReportService reports;
    public InsightsController(InsightsService service, ExplorationService exploration, MonthlyReportService reports) {
        this.service = service;
        this.exploration = exploration;
        this.reports = reports;
    }

    @GetMapping("/statistics/monthly-report")
    public MonthlyReportService.Report monthlyReport(@RequestParam String month) {
        return reports.report(MealService.parseMonth(month));
    }

    public record BudgetInput(@NotNull @Positive @Digits(integer=8, fraction=2) BigDecimal amount) {}

    @PutMapping("/budgets/{month}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setBudget(@PathVariable String month, @Valid @RequestBody BudgetInput input) {
        service.setBudget(MealService.parseMonth(month), input.amount());
    }

    @DeleteMapping("/budgets/{month}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearBudget(@PathVariable String month) {
        service.setBudget(MealService.parseMonth(month), null);
    }

    @GetMapping("/statistics/report")
    public InsightsService.Report report(@RequestParam String month) {
        return service.report(MealService.parseMonth(month));
    }

    @GetMapping("/exploration")
    public ExplorationService.Exploration progress() { return exploration.progress(); }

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
