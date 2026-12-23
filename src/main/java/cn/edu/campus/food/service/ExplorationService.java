package cn.edu.campus.food.service;

import cn.edu.campus.food.repository.FoodRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class ExplorationService {
    private final FoodRepository db;
    private final CurrentUser user;

    public ExplorationService(FoodRepository db, CurrentUser user) {
        this.db = db;
        this.user = user;
    }

    public record Progress(String name, int visited, int total) {}
    public record Badge(String title, String rule, int count, int goal) {
        public boolean isUnlocked() { return count >= goal; }
    }
    public record Exploration(List<Progress> canteens, List<Badge> badges) {}
    public record Totals(int meals, int dishes, int ratings, int repeats, int photos) {}

    // Derive badges from the current diary so edits and deletions cannot leave stale progress.
    public Exploration progress() {
        var canteens = db.query("""
            SELECT c.name, COUNT(DISTINCT seen.stall_id) AS visited, COUNT(DISTINCT s.id) AS total
            FROM canteens c JOIN stalls s ON s.canteen_id=c.id
            LEFT JOIN (SELECT DISTINCT d.stall_id FROM dishes d JOIN meal_items i ON d.id=i.dish_id
                       JOIN meals m ON m.id=i.meal_id WHERE m.user_id=?) seen ON seen.stall_id=s.id
            WHERE c.active AND s.active AND c.user_id=? GROUP BY c.id,c.name ORDER BY c.id
            """, Progress.class, user.id(), CatalogService.CATALOG);
        var totals = db.require("""
            SELECT COUNT(DISTINCT m.id) AS meals,COUNT(DISTINCT i.dish_id) AS dishes,COUNT(i.taste) AS ratings,
              COALESCE((SELECT COUNT(*) FROM meal_items t JOIN meals v ON t.meal_id=v.id WHERE v.user_id=?
               GROUP BY t.dish_id ORDER BY COUNT(*) DESC LIMIT 1),0) AS repeats,
              (SELECT COUNT(*) FROM experience_photos p JOIN meals v ON p.meal_id=v.id WHERE v.user_id=?) AS photos
            FROM meals m JOIN meal_items i ON i.meal_id=m.id WHERE m.user_id=?
            """, Totals.class, "探索进度", user.id(), user.id(), user.id());
        int explored = (int) canteens.stream().filter(c -> c.visited() > 0).count();
        return new Exploration(canteens, List.of(
                new Badge("初来乍到", "记录第一餐", totals.meals(), 1),
                new Badge("食堂常客", "记录 30 餐", totals.meals(), 30),
                new Badge("美食探险家", "尝试 20 道菜", totals.dishes(), 20),
                new Badge("校园美食家", "在每个有档口的食堂用餐", explored, Math.max(1, canteens.size())),
                new Badge("忠实粉丝", "同一道菜吃 10 次", totals.repeats(), 10),
                new Badge("美食评论家", "完成 30 次评分", totals.ratings(), 30),
                new Badge("摄影达人", "上传 20 张用餐照片", totals.photos(), 20)));
    }
}
