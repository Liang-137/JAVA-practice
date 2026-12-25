package cn.edu.campus.food.insights;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.catalog.CatalogService;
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
    public record Badge(String title, String rule, long count, List<Integer> thresholds) {
        public int getLevel() {
            int level = 0;
            while (level < thresholds.size() && count >= thresholds.get(level)) level++;
            return level;
        }
        public boolean isUnlocked() { return getLevel() > 0; }
        public int getGoal() { return thresholds.get(Math.min(getLevel(), thresholds.size() - 1)); }
    }
    public record Exploration(List<Progress> canteens, List<Badge> badges) {}
    public record Totals(int meals, int dishes, int ratings, int photos) {}

    public record Favorite(String name, long portions) {}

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
              (SELECT COUNT(*) FROM experience_photos p JOIN meals v ON p.meal_id=v.id WHERE v.user_id=?) AS photos
            FROM meals m JOIN meal_items i ON i.meal_id=m.id WHERE m.user_id=?
            """, Totals.class, "探索进度", user.id(), user.id());
        // “再吃一次” increments quantity in place. Count portions across meals, not rows.
        var favorite = db.query("""
            SELECT d.name, SUM(i.quantity) AS portions
            FROM meals m JOIN meal_items i ON i.meal_id=m.id JOIN dishes d ON d.id=i.dish_id
            WHERE m.user_id=? GROUP BY d.id,d.name
            ORDER BY portions DESC, MAX(m.eaten_at) DESC, d.id LIMIT 1
            """, Favorite.class, user.id()).stream().findFirst().orElse(new Favorite("同一道菜", 0));
        int explored = (int) canteens.stream().filter(c -> c.visited() > 0).count();
        return new Exploration(canteens, List.of(
                new Badge("初来乍到", "记录第一餐", totals.meals(), List.of(1)),
                new Badge("食堂常客", "累计记录 " + totals.meals() + " 餐", totals.meals(), List.of(10, 20, 50)),
                new Badge("美食探险家", "尝试过 " + totals.dishes() + " 道菜", totals.dishes(), List.of(10, 20, 50)),
                new Badge("校园美食家", "在每个有档口的食堂用餐", explored, List.of(Math.max(1, canteens.size()))),
                new Badge("忠实粉丝", favorite.name() + " · 累计 " + favorite.portions() + " 份",
                        favorite.portions(), List.of(10, 20, 50)),
                new Badge("美食评论家", "完成 " + totals.ratings() + " 次评分", totals.ratings(), List.of(10, 20, 50)),
                new Badge("摄影达人", "上传 " + totals.photos() + " 张用餐照片", totals.photos(), List.of(10, 20, 50))));
    }
}
