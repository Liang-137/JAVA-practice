package cn.edu.campus.food.insights;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.error.BusinessException;
import cn.edu.campus.food.model.Models.*;
import cn.edu.campus.food.repository.FoodRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.*;
import java.time.*;
import java.util.*;
import java.util.stream.IntStream;

@Service
@Transactional(readOnly = true)
public class InsightsService {
    private final FoodRepository db;
    private final CurrentUser user;
    public InsightsService(FoodRepository db, CurrentUser user) { this.db = db; this.user = user; }

    public enum RankingMetric { OVERALL, TASTE, VALUE, PORTION, RECOMMENDATION }
    public record RankRow(long dishId, String name, BigDecimal score, int ratingCount, String photoUrl) { }
    public List<RankEntry> ranking(RankingMetric metric, int limit) {
        return ranking(metric, limit, null);
    }
    public List<RankEntry> ranking(RankingMetric metric, int limit, Source source) {
        if (limit < 1 || limit > 100) throw BusinessException.invalid("limit 必须在 1～100 之间");
        String scoreExpression = switch (metric) {
            case OVERALL -> "(i.taste+i.value_score+i.portion+i.recommendation)/4.0";
            case TASTE -> "i.taste";
            case VALUE -> "i.value_score";
            case PORTION -> "i.portion";
            case RECOMMENDATION -> "i.recommendation";
        };
        String sql = """
            SELECT d.id AS dish_id,d.name,AVG(%s) AS score,COUNT(*) AS rating_count,
              %s
            FROM meal_items i JOIN meals e ON e.id=i.meal_id JOIN dishes d ON d.id=i.dish_id
            WHERE e.user_id=? AND d.user_id=1 AND i.taste IS NOT NULL%s
            GROUP BY d.id,d.name,d.user_id
            ORDER BY score DESC,rating_count DESC,d.id ASC LIMIT ?
            """.formatted(scoreExpression, FoodRepository.COVER_SQL, FoodRepository.sourceFilter(source));
        var rows = db.query(sql, RankRow.class, user.id(), user.id(), user.id(), limit);
        return IntStream.range(0, rows.size()).mapToObj(i -> {
            var row = rows.get(i);
            return new RankEntry(i + 1, row.dishId(), row.name(), row.score().setScale(2, RoundingMode.HALF_UP),
                    row.ratingCount(), row.photoUrl());
        }).toList();
    }

    public record ExpenseRow(LocalDate date, BigDecimal amount, int mealCount) { }
    public MonthlyExpense monthly(YearMonth month) {
        return monthly(month, null);
    }
    public MonthlyExpense monthly(YearMonth month, Source source) {
        var rows = db.query("""
            SELECT CAST(e.eaten_at AS DATE) AS date,SUM(i.paid_amount) AS amount,COUNT(DISTINCT e.id) AS meal_count
            FROM meals e JOIN meal_items i ON i.meal_id=e.id JOIN dishes d ON d.id=i.dish_id
            WHERE e.user_id=? AND e.eaten_at>=? AND e.eaten_at<?%s
            GROUP BY CAST(e.eaten_at AS DATE) ORDER BY date
            """.formatted(FoodRepository.sourceFilter(source)), ExpenseRow.class, user.id(),
                month.atDay(1).atStartOfDay(), month.plusMonths(1).atDay(1).atStartOfDay());
        Map<LocalDate, ExpenseRow> byDate = new HashMap<>();
        rows.forEach(row -> byDate.put(row.date(), row));
        var days = IntStream.rangeClosed(1, month.lengthOfMonth()).mapToObj(day -> {
            LocalDate date = month.atDay(day);
            var row = byDate.get(date);
            return new DailyExpense(date, row == null ? new BigDecimal("0.00") : row.amount(), row == null ? 0 : row.mealCount());
        }).toList();
        BigDecimal total = rows.stream().map(ExpenseRow::amount).reduce(new BigDecimal("0.00"), BigDecimal::add);
        int count = rows.stream().mapToInt(ExpenseRow::mealCount).sum();
        BigDecimal average = count == 0 ? new BigDecimal("0.00") : total.divide(BigDecimal.valueOf(count), 2, RoundingMode.HALF_UP);
        return new MonthlyExpense(month.toString(), total, count, average, days);
    }

    public record Budget(BigDecimal amount) {}
    public record DiningRow(long mealId, long dishId, String dishName, String canteen, String mealType,
                            BigDecimal amount, boolean firstMonth) {}
    public record Spending(String label, BigDecimal amount) {}
    public record Report(MonthlyExpense expense, BigDecimal budget, BigDecimal remaining, BigDecimal change,
                         int uniqueDishes, int newDishes, String frequentDish, String frequentCanteen,
                         List<Spending> canteens, List<Spending> mealTypes) {}

    @Transactional
    public void setBudget(YearMonth month, BigDecimal amount) {
        if (amount == null) {
            db.update("DELETE FROM monthly_budgets WHERE user_id=? AND budget_month=?", user.id(), month.atDay(1));
        } else {
            db.update("MERGE INTO monthly_budgets(user_id,budget_month,amount) KEY(user_id,budget_month) VALUES(?,?,?)",
                    user.id(), month.atDay(1), amount);
        }
    }

    private List<Spending> spending(Map<String, BigDecimal> amounts) {
        return amounts.entrySet().stream().map(e -> new Spending(e.getKey(), e.getValue()))
                .sorted(Comparator.comparing(Spending::amount).reversed()).toList();
    }

    private <K,V extends Collection<?>> K mostFrequent(Map<K,V> visits) {
        return visits.keySet().stream().max(Comparator.comparingInt(k -> visits.get(k).size())).orElse(null);
    }

    public Report report(YearMonth month) {
        var stats = monthly(month);
        var start = month.atDay(1).atStartOfDay();
        var budget = db.query("SELECT amount FROM monthly_budgets WHERE user_id=? AND budget_month=?",
                Budget.class, user.id(), month.atDay(1)).stream().findFirst().map(Budget::amount).orElse(null);
        var rows = db.query("""
            SELECT m.id AS meal_id,i.dish_id,i.dish_name,c.name AS canteen,m.meal_type,i.paid_amount AS amount,
                   NOT EXISTS(SELECT 1 FROM meal_items old JOIN meals prev ON old.meal_id=prev.id
                              WHERE prev.user_id=m.user_id AND old.dish_id=i.dish_id AND prev.eaten_at<?) AS first_month
            FROM meals m JOIN meal_items i ON i.meal_id=m.id JOIN dishes d ON i.dish_id=d.id
            JOIN stalls s ON s.id=d.stall_id JOIN canteens c ON c.id=s.canteen_id
            WHERE m.user_id=? AND m.eaten_at>=? AND m.eaten_at<? ORDER BY m.eaten_at DESC,i.id
            """, DiningRow.class, start, user.id(), start, month.plusMonths(1).atDay(1).atStartOfDay());
        var byCanteen = new LinkedHashMap<String,BigDecimal>();
        var byType = new LinkedHashMap<String,BigDecimal>();
        var dishes = new LinkedHashMap<Long,Set<Long>>();
        var names = new HashMap<Long,String>();
        var visits = new LinkedHashMap<String,Set<Long>>();
        var fresh = new HashSet<Long>();
        for (var row : rows) {
            byCanteen.merge(row.canteen(), row.amount(), BigDecimal::add);
            byType.merge(row.mealType(), row.amount(), BigDecimal::add);
            dishes.computeIfAbsent(row.dishId(), k -> new HashSet<>()).add(row.mealId());
            names.putIfAbsent(row.dishId(), row.dishName());
            visits.computeIfAbsent(row.canteen(), k -> new HashSet<>()).add(row.mealId());
            if (row.firstMonth()) fresh.add(row.dishId());
        }
        return new Report(stats, budget, budget == null ? null : budget.subtract(stats.totalAmount()),
                stats.totalAmount().subtract(monthly(month.minusMonths(1)).totalAmount()),
                dishes.size(), fresh.size(), names.get(mostFrequent(dishes)), mostFrequent(visits),
                spending(byCanteen), spending(byType));
    }
}
