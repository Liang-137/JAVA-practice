package cn.edu.campus.food.repository;

import cn.edu.campus.food.api.DishQuery;
import cn.edu.campus.food.domain.Models.*;
import cn.edu.campus.food.support.BusinessException;
import org.springframework.jdbc.core.*;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.*;

@Repository
public class FoodRepository {
    private final JdbcTemplate jdbc;
    public FoodRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public int update(String sql, Object... args) { return jdbc.update(sql, args); }
    public long count(String sql, Object... args) {
        return Objects.requireNonNull(jdbc.queryForObject(sql, Long.class, args));
    }
    public long insert(String sql, Object... args) {
        var holder = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            var statement = connection.prepareStatement(sql, new String[]{"ID"});
            for (int i = 0; i < args.length; i++) statement.setObject(i + 1, args[i]);
            return statement;
        }, holder);
        return Objects.requireNonNull(holder.getKey()).longValue();
    }
    public <T> List<T> query(String sql, Class<T> type, Object... args) {
        return jdbc.query(sql, DataClassRowMapper.newInstance(type), args);
    }
    public <T> T require(String sql, Class<T> type, String resource, Object... args) {
        return query(sql, type, args).stream().findFirst().orElseThrow(() -> BusinessException.missing(resource));
    }

    public List<Canteen> canteens(long user, boolean archived) {
        return query("SELECT id,name,location,active FROM canteens WHERE user_id=? "
                + (archived ? "" : "AND active=TRUE ") + "ORDER BY id", Canteen.class, user);
    }
    public Canteen canteen(long user, long id) {
        return require("SELECT id,name,location,active FROM canteens WHERE user_id=? AND id=?",
                Canteen.class, "食堂", user, id);
    }
    public Stall stall(long user, long id) {
        return require("SELECT id,canteen_id,name,active,floor_label AS \"floor\" FROM stalls WHERE user_id=? AND id=?",
                Stall.class, "档口", user, id);
    }
    public List<Stall> stalls(long user, Long canteen, boolean archived) {
        var args = new ArrayList<Object>();
        args.add(user);
        String sql = "SELECT s.id,s.canteen_id,s.name,s.active,s.floor_label AS \"floor\" FROM stalls s JOIN canteens c ON c.id=s.canteen_id WHERE s.user_id=?";
        if (canteen != null) { sql += " AND s.canteen_id=?"; args.add(canteen); }
        if (!archived) sql += " AND s.active=TRUE AND c.active=TRUE";
        return query(sql + " ORDER BY s.id", Stall.class, args.toArray());
    }

    public Merchant merchant(long user, long id) {
        return require("SELECT id,name,active,(creator_id=?) AS editable FROM delivery_merchants WHERE id=?",
                Merchant.class, "外卖商家", user, id);
    }

    public List<Merchant> merchants(long user, boolean archived) {
        return query("SELECT id,name,active,(creator_id=?) AS editable FROM delivery_merchants "
                + (archived ? "" : "WHERE active=TRUE ") + "ORDER BY id", Merchant.class, user);
    }

    public static String sourceFilter(Source source) {
        if (source == null) return "";
        return source == Source.DELIVERY ? " AND d.merchant_id IS NOT NULL" : " AND d.stall_id IS NOT NULL";
    }

    public static final String COVER_SQL = """
        COALESCE(
          (SELECT CONCAT('/api/experience-photos/',p.id) FROM experience_photos p
           JOIN meals visit ON visit.id=p.meal_id
           WHERE p.dish_id=d.id AND visit.user_id=?
           ORDER BY visit.eaten_at DESC,visit.id DESC,p.id LIMIT 1),
          (SELECT CONCAT('/api/photos/',p.id,'/content') FROM dish_photos p
           WHERE p.dish_id=d.id AND p.user_id=? ORDER BY p.id DESC LIMIT 1)
        ) AS photo_url
        """;

    private static final String AVAILABLE = "(d.active AND CASE WHEN d.merchant_id IS NULL THEN s.active AND c.active ELSE mrc.active END)";
    private static final String DISH_SELECT = """
        SELECT (d.creator_id=?) AS editable,d.id,d.stall_id,s.canteen_id,d.merchant_id,mrc.name AS merchant_name,
          d.name,d.price,d.category,d.flavors,d.active,%s AS available,
          COALESCE(m.favorite,FALSE) AS favorite, COALESCE(m.avoided,FALSE) AS avoided,
          (SELECT ROUND(AVG((i.taste+i.value_score+i.portion+i.recommendation)/4.0),2)
             FROM meal_items i JOIN meals e ON e.id=i.meal_id
             WHERE i.dish_id=d.id AND e.user_id=? AND i.taste IS NOT NULL) AS score,
          %s
        FROM dishes d LEFT JOIN stalls s ON s.id=d.stall_id LEFT JOIN canteens c ON c.id=s.canteen_id
        LEFT JOIN delivery_merchants mrc ON mrc.id=d.merchant_id
        LEFT JOIN dish_marks m ON m.dish_id=d.id AND m.user_id=?
        WHERE d.user_id=1
        """.formatted(AVAILABLE, COVER_SQL);

    private final RowMapper<Dish> dishMapper = (rs, row) -> {
        String flavors = rs.getString("flavors");
        Long merchant = rs.getObject("merchant_id", Long.class);
        return new Dish(rs.getLong("id"), rs.getObject("stall_id", Long.class), rs.getObject("canteen_id", Long.class),
                merchant, rs.getString("merchant_name"), merchant == null ? Source.CANTEEN : Source.DELIVERY,
                rs.getString("name"), rs.getBigDecimal("price"), rs.getString("category"),
                flavors.isEmpty() ? List.of() : List.of(flavors.split(",")), rs.getBoolean("active"),
                rs.getBoolean("available"), rs.getBoolean("favorite"), rs.getBoolean("avoided"),
                rs.getBigDecimal("score"), rs.getString("photo_url"), rs.getBoolean("editable"));
    };

    public Dish dish(long user, long id) {
        return jdbc.query(DISH_SELECT + " AND d.id=?", dishMapper, user, user, user, user, user, id).stream().findFirst()
                .orElseThrow(() -> BusinessException.missing("菜品"));
    }
    public List<Dish> dishes(long user, DishQuery q) {
        var sql = new StringBuilder(DISH_SELECT);
        var args = new ArrayList<Object>();
        Collections.addAll(args, user, user, user, user, user);
        if (!Boolean.TRUE.equals(q.includeArchived())) sql.append(" AND ").append(AVAILABLE);
        sql.append(sourceFilter(q.source()));
        filter(sql, args, " AND d.merchant_id=?", q.merchantId());
        filter(sql, args, " AND s.canteen_id=?", q.canteenId());
        filter(sql, args, " AND d.stall_id=?", q.stallId());
        if (q.keyword() != null && !q.keyword().isBlank()) {
            sql.append(" AND (LOCATE(LOWER(?),LOWER(d.name))>0 OR LOCATE(LOWER(?),LOWER(s.name))>0"
                    + " OR LOCATE(LOWER(?),LOWER(c.name))>0 OR LOCATE(LOWER(?),LOWER(mrc.name))>0)");
            args.addAll(Collections.nCopies(4, q.keyword().strip()));
        }
        filter(sql, args, " AND d.category=?", trim(q.category()));
        filter(sql, args, " AND LOCATE(CONCAT(',',?,','),CONCAT(',',d.flavors,','))>0", trim(q.flavor()));
        filter(sql, args, " AND d.price>=?", q.minPrice());
        filter(sql, args, " AND d.price<=?", q.maxPrice());
        filter(sql, args, " AND COALESCE(m.favorite,FALSE)=?", q.favorite());
        filter(sql, args, " AND COALESCE(m.avoided,FALSE)=?", q.avoided());
        if (q.eaten() != null) {
            args.add(user);
            sql.append(q.eaten() ? " AND EXISTS" : " AND NOT EXISTS");
            sql.append(" (SELECT 1 FROM meal_items i JOIN meals e ON e.id=i.meal_id WHERE i.dish_id=d.id AND e.user_id=?)");
        }
        return jdbc.query(sql + " ORDER BY d.id DESC", dishMapper, args.toArray());
    }
    private static String trim(String s) { return s == null || s.isBlank() ? null : s.strip(); }
    private static void filter(StringBuilder sql, List<Object> args, String clause, Object value) {
        if (value != null) { sql.append(clause); args.add(value); }
    }

    public List<Photo> photos(long user, long dishId) {
        return jdbc.query("SELECT id,dish_id,content_type FROM dish_photos WHERE user_id=? AND dish_id=? ORDER BY id DESC",
                (rs, row) -> new Photo(rs.getLong("id"), rs.getLong("dish_id"),
                        "/api/photos/" + rs.getLong("id") + "/content", rs.getString("content_type")), user, dishId);
    }
    public PhotoFile photoFile(long user, long photoId) {
        return require("SELECT id,filename,content_type FROM dish_photos WHERE user_id=? AND id=?",
                PhotoFile.class, "照片", user, photoId);
    }

    public record MealHeader(long id, java.time.LocalDateTime eatenAt, String mealType, String note) { }
    private MealHeader mealHeader(long user, long id) {
        return require("SELECT id,eaten_at,meal_type,note FROM meals WHERE user_id=? AND id=?",
                MealHeader.class, "用餐记录", user, id);
    }
    private static final String MEAL_ITEMS_SELECT = """
        SELECT i.*,d.stall_id,d.merchant_id,m.name AS merchant_name,
               ARRAY(SELECT CONCAT('/api/experience-photos/',p.id) FROM experience_photos p
                     WHERE p.meal_id=i.meal_id AND p.dish_id=i.dish_id ORDER BY p.id) AS visit_photos
        FROM meal_items i JOIN dishes d ON d.id=i.dish_id
        LEFT JOIN delivery_merchants m ON m.id=d.merchant_id
        """;
    private final RowMapper<MealItem> mealItemMapper = (rs, row) -> {
        Double taste = rs.getObject("taste", Double.class);
        Rating rating = taste == null ? null : new Rating(taste, rs.getObject("value_score", Double.class),
                rs.getObject("portion", Double.class), rs.getObject("recommendation", Double.class));
        Long merchant = rs.getObject("merchant_id", Long.class);
        return new MealItem(rs.getLong("dish_id"), rs.getString("dish_name"), rs.getInt("quantity"),
                rs.getBigDecimal("paid_amount"), rating, rs.getString("comment"),
                merchant == null ? Source.CANTEEN : Source.DELIVERY, rs.getObject("stall_id", Long.class),
                merchant, rs.getString("merchant_name"),
                Arrays.stream((Object[]) rs.getArray("visit_photos").getArray()).map(Object::toString).toList());
    };

    public List<MealItem> mealItems(long id) {
        return jdbc.query(MEAL_ITEMS_SELECT + " WHERE i.meal_id=? ORDER BY i.id", mealItemMapper, id);
    }

    public List<Meal> meals(List<MealHeader> headers) {
        if (headers.isEmpty()) return List.of();
        var rows = new HashMap<Long,List<MealItem>>();
        var ids = headers.stream().map(MealHeader::id).toArray();
        String placeholders = String.join(",", Collections.nCopies(ids.length, "?"));
        jdbc.query(MEAL_ITEMS_SELECT + " WHERE i.meal_id IN (" + placeholders + ") ORDER BY i.id", rs -> {
            rows.computeIfAbsent(rs.getLong("meal_id"), k -> new ArrayList<>()).add(mealItemMapper.mapRow(rs, 0));
        }, ids);
        return headers.stream().map(header -> {
            var items = rows.getOrDefault(header.id(), List.of());
            var total = items.stream().map(MealItem::paidAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
            return new Meal(header.id(), header.eatenAt(), header.mealType(), header.note(), total, List.copyOf(items));
        }).toList();
    }

    public Meal meal(long user, long id) {
        return meal(mealHeader(user, id));
    }
    public Meal meal(MealHeader header) {
        return meals(List.of(header)).get(0);
    }
}

