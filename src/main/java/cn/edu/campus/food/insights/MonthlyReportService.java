package cn.edu.campus.food.insights;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.model.Models.MonthlyExpense;
import cn.edu.campus.food.model.Models.Source;
import cn.edu.campus.food.repository.FoodRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

@Service
@Transactional(readOnly = true, isolation = Isolation.SERIALIZABLE)
public class MonthlyReportService {
    public record Report(MonthlyExpense summary, BigDecimal previousTotal, BigDecimal changeAmount,
                         BigDecimal changePercent, List<TrendPoint> trend, List<SourceShare> sources) {}
    public record TrendPoint(String month, BigDecimal totalAmount) {}
    public record SourceShare(Source source, BigDecimal amount, BigDecimal sharePercent, List<PlaceShare> children) {}
    public record PlaceShare(long id, String name, String canteenName, String floor, BigDecimal amount,
                             BigDecimal sharePercent, BigDecimal withinSourcePercent) {}
    public record MonthRow(int calendarYear, int calendarMonth, BigDecimal amount) {}
    public record PlaceRow(Long merchantId, Long stallId, String name, String canteenName,
                           String floorLabel, BigDecimal amount) {}

    private static final BigDecimal ZERO = new BigDecimal("0.00");
    private final FoodRepository db;
    private final CurrentUser user;
    private final InsightsService insights;

    public MonthlyReportService(FoodRepository db, CurrentUser user, InsightsService insights) {
        this.db = db;
        this.user = user;
        this.insights = insights;
    }

    public Report report(YearMonth month) {
        var summary = insights.monthly(month);
        var trend = trend(month, summary.totalAmount());
        var previous = trend.get(trend.size() - 2).totalAmount();
        var change = summary.totalAmount().subtract(previous);
        var places = db.query("""
                SELECT d.merchant_id,d.stall_id,COALESCE(m.name,s.name) AS name,
                       c.name AS canteen_name,s.floor_label,SUM(i.paid_amount) AS amount
                FROM meals e JOIN meal_items i ON i.meal_id=e.id JOIN dishes d ON d.id=i.dish_id
                LEFT JOIN delivery_merchants m ON m.id=d.merchant_id
                LEFT JOIN stalls s ON s.id=d.stall_id LEFT JOIN canteens c ON c.id=s.canteen_id
                WHERE e.user_id=? AND e.eaten_at>=? AND e.eaten_at<?
                GROUP BY d.merchant_id,d.stall_id,m.name,s.name,c.name,s.floor_label
                ORDER BY amount DESC,d.merchant_id,d.stall_id
                """, PlaceRow.class, user.id(), month.atDay(1).atStartOfDay(), month.plusMonths(1).atDay(1).atStartOfDay());
        return new Report(summary, previous, change, previous.signum() == 0 ? null : percent(change, previous),
                trend, List.of(group(Source.DELIVERY, places, summary.totalAmount()),
                               group(Source.CANTEEN, places, summary.totalAmount())));
    }

    private List<TrendPoint> trend(YearMonth month, BigDecimal current) {
        var first = month.minusMonths(5);
        var rows = db.query("""
                SELECT YEAR(e.eaten_at) AS calendar_year,MONTH(e.eaten_at) AS calendar_month,
                       SUM(i.paid_amount) AS amount
                FROM meals e JOIN meal_items i ON i.meal_id=e.id
                WHERE e.user_id=? AND e.eaten_at>=? AND e.eaten_at<?
                GROUP BY YEAR(e.eaten_at),MONTH(e.eaten_at)
                """, MonthRow.class, user.id(), first.atDay(1).atStartOfDay(), month.atDay(1).atStartOfDay());
        var points = new ArrayList<TrendPoint>();
        for (var cursor = first; cursor.isBefore(month); cursor = cursor.plusMonths(1)) {
            points.add(new TrendPoint(cursor.toString(), ZERO));
        }
        for (var row : rows) {
            var date = YearMonth.of(row.calendarYear(), row.calendarMonth());
            points.set((int) first.until(date, java.time.temporal.ChronoUnit.MONTHS), new TrendPoint(date.toString(), row.amount()));
        }
        points.add(new TrendPoint(month.toString(), current));
        return List.copyOf(points);
    }

    private SourceShare group(Source source, List<PlaceRow> places, BigDecimal total) {
        var rows = places.stream().filter(p -> source == Source.DELIVERY ? p.merchantId() != null : p.stallId() != null).toList();
        var amount = rows.stream().map(PlaceRow::amount).reduce(ZERO, BigDecimal::add);
        var children = rows.stream().map(p -> new PlaceShare(
                source == Source.DELIVERY ? p.merchantId() : p.stallId(), p.name(), p.canteenName(), p.floorLabel(),
                p.amount(), percent(p.amount(), total), percent(p.amount(), amount))).toList();
        return new SourceShare(source, amount, percent(amount, total), children);
    }

    private BigDecimal percent(BigDecimal amount, BigDecimal total) {
        return total.signum() == 0 ? ZERO : amount.movePointRight(2).divide(total, 2, RoundingMode.HALF_UP);
    }
}
