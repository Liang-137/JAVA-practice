package cn.edu.campus.food.catalog;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.model.DishQuery;
import cn.edu.campus.food.model.Models.Dish;
import cn.edu.campus.food.repository.FoodRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class RecommendationService {
    private final FoodRepository db;
    private final CurrentUser user;
    private final CatalogService catalog;

    public RecommendationService(FoodRepository db, CurrentUser user, CatalogService catalog) {
        this.db = db;
        this.user = user;
        this.catalog = catalog;
    }

    public record History(long dishId, String flavors, int visits, LocalDate lastVisit, int ratings, double tasteSum) {}
    private record Taste(double sum, long count) {
        Taste add(Taste other) { return new Taste(sum + other.sum, count + other.count); }
        double average() { return sum / count; }
    }
    public record Suggestion(Dish dish, double points, String reason) {}

    public enum Mode { PERSONALIZED, RANDOM, CHEAP, NEW, RATED, VARIETY }

    public List<Suggestion> ranked(DishQuery query) {
        return ranked(query, Mode.PERSONALIZED, 0);
    }

    public List<Suggestion> ranked(DishQuery query, Mode mode, int excludeDays) {
        boolean needHistory = excludeDays > 0 || mode == Mode.PERSONALIZED || mode == Mode.VARIETY || mode == Mode.NEW;
        List<History> history = !needHistory ? List.of() : db.query("""
            SELECT i.dish_id,d.flavors,COUNT(*) AS visits,CAST(MAX(m.eaten_at) AS DATE) AS last_visit,
                   COUNT(i.taste) AS ratings,COALESCE(SUM(i.taste),0) AS taste_sum
            FROM meal_items i JOIN meals m ON i.meal_id=m.id JOIN dishes d ON i.dish_id=d.id
            WHERE m.user_id=? AND d.user_id=1 GROUP BY i.dish_id,d.flavors
            """, History.class, user.id());
        var byDish = new HashMap<Long, History>();
        var preferences = new HashMap<String, Taste>();
        for (var row : history) {
            byDish.put(row.dishId(), row);
            if (mode != Mode.PERSONALIZED || row.ratings() == 0 || row.flavors().isBlank()) continue;
            for (String tag : row.flavors().split(",")) {
                preferences.merge(tag, new Taste(row.tasteSum(), row.ratings()), Taste::add);
            }
        }
        var today = LocalDate.now();
        var results = new ArrayList<Suggestion>();
        for (var dish : catalog.recommendable(query)) {
            var past = byDish.get(dish.id());
            if (past != null && (mode == Mode.NEW ||
                    (excludeDays > 0 && past.lastVisit().isAfter(today.minusDays(excludeDays))))) continue;
            var reason = switch (mode) {
                case PERSONALIZED -> null;
                case RANDOM -> "在符合条件的菜品中随机抽取。";
                case NEW -> "你还没有吃过这道菜。";
                case CHEAP -> "按参考单价从低到高推荐。";
                case RATED -> dish.score() == null ? "暂无个人评分，排在已评分菜品之后。" : "你的综合评分为 " + dish.score() + " 分。";
                case VARIETY -> past == null ? "还没吃过，试试新口味。" : "上次吃这道菜是在 " + past.lastVisit() + "。";
            };
            results.add(reason == null ? score(dish, past, preferences, today) : new Suggestion(dish, 0, reason));
        }
        Collections.shuffle(results);
        Comparator<Suggestion> order = switch (mode) {
            case PERSONALIZED -> Comparator.comparingDouble(Suggestion::points).reversed();
            case CHEAP -> Comparator.comparing(s -> s.dish().price());
            case RATED -> Comparator.comparing(s -> s.dish().score(), Comparator.nullsLast(Comparator.reverseOrder()));
            case VARIETY -> Comparator.comparing(s -> {
                var last = byDish.get(s.dish().id());
                return last == null ? LocalDate.MIN : last.lastVisit();
            });
            case NEW, RANDOM -> null;
        };
        if (order != null) results.sort(order);
        return results;
    }

    private Suggestion score(Dish dish, History history, Map<String, Taste> preferences, LocalDate today) {
        var reasons = new ArrayList<String>();
        double flavorTotal = 0;
        for (String tag : dish.flavors()) {
            var stats = preferences.get(tag);
            if (stats == null) {
                flavorTotal += 0.5;
                continue;
            }
            double average = stats.average();
            flavorTotal += (average - 0.5) / 4.5;
            if (average >= 4) reasons.add("你给「" + tag + "」菜品的味道平均打了" + String.format(Locale.ROOT, "%.1f", average) + "分");
        }
        double flavor = dish.flavors().isEmpty() ? 0.5 : flavorTotal / dish.flavors().size();
        double rating = dish.score() == null ? 0.5 : (dish.score().doubleValue() - 0.5) / 4.5;
        if (dish.score() != null) reasons.add("历史综合评分 " + dish.score().stripTrailingZeros().toPlainString() + "/5");
        int visits = history == null ? 0 : history.visits();
        double frequency = Math.min(visits / 3.0, 1);
        double freshness = 1;
        if (history != null) {
            long days = Math.max(0, ChronoUnit.DAYS.between(history.lastVisit(), today));
            freshness = Math.min(days / 7.0, 1);
            reasons.add("吃过 " + visits + " 次，" + (days == 0 ? "今天吃过" : "上次是 " + days + " 天前"));
        }
        if (dish.favorite()) reasons.add("已收藏");
        if (history == null) reasons.add(reasons.isEmpty() ? "还没有这道菜的记录，可以尝尝新口味" : "这道菜还没吃过");
        double points = 35 * flavor + 30 * rating + 15 * frequency + 15 * freshness + (dish.favorite() ? 5 : 0);
        return new Suggestion(dish, points, String.join("。", reasons) + "。");
    }
}
