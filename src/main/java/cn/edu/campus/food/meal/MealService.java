package cn.edu.campus.food.meal;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.error.BusinessException;
import cn.edu.campus.food.model.Models.*;
import cn.edu.campus.food.model.Requests.*;
import cn.edu.campus.food.repository.FoodRepository;
import cn.edu.campus.food.repository.FoodRepository.MealHeader;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.temporal.ChronoField;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class MealService {
    private static final DateTimeFormatter MONTH_FORMAT = new DateTimeFormatterBuilder()
            .appendValue(ChronoField.YEAR, 4).appendLiteral('-').appendValue(ChronoField.MONTH_OF_YEAR, 2)
            .toFormatter(Locale.ROOT);

    private final FoodRepository db;
    private final CurrentUser user;
    private final MealSubmissions submissions;
    public MealService(FoodRepository db, CurrentUser user, MealSubmissions submissions) {
        this.db = db;
        this.user = user;
        this.submissions = submissions;
    }

    public Meal get(long id) { return db.meal(user.id(), id); }
    public Meal create(MealInput input, String key) {
        if (key == null) return create(input);
        var request = submissions.begin(key, input);
        if (request.previous() != null) return get(request.previous().mealId());
        var meal = create(input);
        submissions.complete(request, meal.id(), null, null);
        return meal;
    }
    public Meal increment(long id, long dishId) {
        int changed = db.update("""
            UPDATE meal_items SET paid_amount=paid_amount+ROUND(paid_amount/quantity,2), quantity=quantity+1
            WHERE meal_id=? AND dish_id=? AND meal_id IN (SELECT id FROM meals WHERE user_id=?)
              AND quantity<100 AND paid_amount+ROUND(paid_amount/quantity,2)<=999999.99
            """, id, dishId, user.id());
        if (changed == 0) throw BusinessException.invalid("菜品不存在或已达到份数、金额上限");
        return get(id);
    }

    public MealInput repeatDraft(long id) {
        var items = get(id).items().stream().map(item -> {
            if (!db.dish(user.id(), item.dishId()).available())
                throw BusinessException.invalid(item.dishName() + " 已归档，请手动选择其他菜品");
            return new MealItemInput(item.dishId(), item.quantity(), item.paidAmount(), null, "");
        }).toList();
        var now = LocalDateTime.now().withSecond(0).withNano(0);
        int hour = now.getHour();
        MealType type = hour >= 5 && hour < 10 ? MealType.BREAKFAST
                : hour >= 10 && hour < 15 ? MealType.LUNCH : MealType.DINNER;
        return new MealInput(now, type, "", items);
    }
    public Meal create(MealInput input) {
        long id = db.insert("INSERT INTO meals(user_id,eaten_at,meal_type,note) VALUES(?,?,?,?)",
                user.id(), input.eatenAt(), input.mealType().name(), input.note().strip());
        saveItems(id, input.items(), Map.of());
        return get(id);
    }
    public Meal update(long id, MealInput input) {
        int changed = db.update("UPDATE meals SET eaten_at=?,meal_type=?,note=? WHERE id=? AND user_id=?",
                input.eatenAt(), input.mealType().name(), input.note().strip(), id, user.id());
        if (changed == 0) throw BusinessException.missing("用餐记录");
        Map<Long,String> originalNames = db.mealItems(id).stream().collect(Collectors.toMap(MealItem::dishId, MealItem::dishName));
        Set<Long> retained = input.items().stream().map(MealItemInput::dishId).collect(Collectors.toSet());
        for (long dishId : originalNames.keySet()) {
            if (!retained.contains(dishId)) db.update("DELETE FROM meal_items WHERE meal_id=? AND dish_id=?", id, dishId);
        }
        saveItems(id, input.items(), originalNames);
        return get(id);
    }
    private void saveItems(long mealId, List<MealItemInput> items, Map<Long,String> originalNames) {
        Set<Long> seen = new HashSet<>();
        for (var item : items) {
            if (!seen.add(item.dishId())) throw BusinessException.invalid("同一餐中菜品不能重复，请合并份数");
            var dish = db.dish(user.id(), item.dishId());
            if (!dish.available() && !originalNames.containsKey(dish.id())) throw BusinessException.invalid("不能为已归档的食堂、档口、外卖商家或菜品新增用餐记录");
            var rating = item.rating();
            db.update("""
                MERGE INTO meal_items(meal_id,dish_id,dish_name,quantity,paid_amount,taste,value_score,portion,recommendation,comment)
                KEY(meal_id,dish_id) VALUES(?,?,?,?,?,?,?,?,?,?)
                """, mealId, dish.id(), originalNames.getOrDefault(dish.id(), dish.name()), item.quantity(), item.paidAmount(),
                    rating == null ? null : rating.taste(), rating == null ? null : rating.valueScore(),
                    rating == null ? null : rating.portion(), rating == null ? null : rating.recommendation(), item.comment().strip());
        }
    }
    public void delete(long id) {
        if (db.update("DELETE FROM meals WHERE id=? AND user_id=?", id, user.id()) == 0)
            throw BusinessException.missing("用餐记录");
    }
    public Page<Meal> list(YearMonth month, Long dishId, Integer page, Integer size) {
        return list(month, dishId, page, size, null);
    }
    public Page<Meal> list(YearMonth month, Long dishId, Integer page, Integer size, Source source) {
        int p = page == null ? 1 : page, s = size == null ? 20 : size;
        if (p < 1 || s < 1 || s > 100) throw BusinessException.invalid("page 必须 >=1，size 必须在 1～100 之间");
        var args = new ArrayList<Object>(); args.add(user.id());
        String sql = " FROM meals e WHERE e.user_id=?";
        if (month != null) {
            sql += " AND e.eaten_at>=? AND e.eaten_at<?";
            args.add(month.atDay(1).atStartOfDay()); args.add(month.plusMonths(1).atDay(1).atStartOfDay());
        }
        if (dishId != null || source != null) {
            sql += " AND EXISTS(SELECT 1 FROM meal_items i JOIN dishes d ON d.id=i.dish_id WHERE i.meal_id=e.id"
                    + FoodRepository.sourceFilter(source);
            if (dishId != null) {
                db.dish(user.id(), dishId);
                sql += " AND i.dish_id=?";
                args.add(dishId);
            }
            sql += ")";
        }
        long total = db.count("SELECT COUNT(*)" + sql, args.toArray());
        long offset = ((long)p - 1) * s;
        if (offset >= total) return new Page<>(List.of(), p, s, total);
        args.add(s);
        args.add(offset);
        var headers = db.query("SELECT e.id,e.eaten_at,e.meal_type,e.note" + sql
                + " ORDER BY e.eaten_at DESC,e.id DESC LIMIT ? OFFSET ?", MealHeader.class, args.toArray());
        return new Page<>(db.meals(headers), p, s, total);
    }
    public static YearMonth parseMonth(String value) {
        try { return YearMonth.parse(value, MONTH_FORMAT); }
        catch (DateTimeException ex) { throw BusinessException.invalid("月份格式应为 yyyy-MM，例如 2026-11"); }
    }
}
