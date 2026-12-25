package cn.edu.campus.food.catalog;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.error.BusinessException;
import cn.edu.campus.food.model.DishQuery;
import cn.edu.campus.food.model.Models.*;
import cn.edu.campus.food.model.Requests.*;
import cn.edu.campus.food.repository.FoodRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.concurrent.ThreadLocalRandom;

@Service
@Transactional
public class CatalogService {
    // The original local catalogue is the common namespace for all accounts.
    public static final long CATALOG = 1;
    private final FoodRepository db;
    private final CurrentUser user;
    public CatalogService(FoodRepository db, CurrentUser user) { this.db = db; this.user = user; }

    private void updateOwned(String sql, Object... args) {
        if (db.update(sql, args) == 0) {
            throw new BusinessException(org.springframework.http.HttpStatus.FORBIDDEN, "NOT_CREATOR", "只有创建者可以修改共享菜单信息");
        }
    }

    public List<Canteen> canteens(boolean archived) { return db.canteens(CATALOG, archived); }
    public Canteen canteen(long id) { return db.canteen(CATALOG, id); }
    public Canteen createCanteen(CanteenInput input) {
        long id = db.insert("INSERT INTO canteens(user_id,creator_id,name,location) VALUES(1,?,?,?)", user.id(), input.name().strip(), input.location().strip());
        return canteen(id);
    }
    public Canteen updateCanteen(long id, CanteenInput input) {
        canteen(id);
        updateOwned("UPDATE canteens SET name=?,location=? WHERE id=? AND creator_id=?", input.name().strip(), input.location().strip(), id, user.id());
        return canteen(id);
    }
    public void archiveCanteen(long id) {
        canteen(id); updateOwned("UPDATE canteens SET active=FALSE WHERE id=? AND creator_id=?", id, user.id());
    }
    public void restoreCanteen(long id) {
        canteen(id); updateOwned("UPDATE canteens SET active=TRUE WHERE id=? AND creator_id=?", id, user.id());
    }
    public List<Stall> stalls(Long canteenId, boolean archived) {
        if (canteenId != null) canteen(canteenId);
        return db.stalls(CATALOG, canteenId, archived);
    }
    public Stall stall(long id) { return db.stall(CATALOG, id); }
    private void requireActiveCanteen(long id) {
        if (!canteen(id).active()) throw BusinessException.invalid("食堂已归档，请先恢复");
    }
    private void requireActiveStall(long id) {
        Stall stall = stall(id);
        if (!stall.active()) throw BusinessException.invalid("档口已归档，请先恢复");
        requireActiveCanteen(stall.canteenId());
    }
    public Stall createStall(StallInput input) {
        requireActiveCanteen(input.canteenId());
        long id = db.insert("INSERT INTO stalls(user_id,creator_id,canteen_id,name) VALUES(1,?,?,?)", user.id(), input.canteenId(), input.name().strip());
        return stall(id);
    }
    public Stall updateStall(long id, StallInput input) {
        var original = stall(id);
        if (original.canteenId() != input.canteenId()) throw BusinessException.invalid("不能更改档口所属食堂，请新建档口");
        updateOwned("UPDATE stalls SET name=? WHERE id=? AND creator_id=?", input.name().strip(), id, user.id());
        return stall(id);
    }
    public void archiveStall(long id) { stall(id); updateOwned("UPDATE stalls SET active=FALSE WHERE id=? AND creator_id=?", id, user.id()); }
    public void restoreStall(long id) {
        requireActiveCanteen(stall(id).canteenId());
        updateOwned("UPDATE stalls SET active=TRUE WHERE id=? AND creator_id=?", id, user.id());
    }
    public List<Merchant> merchants(boolean archived) { return db.merchants(user.id(), archived); }
    public Merchant merchant(long id) { return db.merchant(user.id(), id); }
    public Merchant createMerchant(MerchantInput input) {
        long id = db.insert("INSERT INTO delivery_merchants(creator_id,name) VALUES(?,?)", user.id(), input.name().strip());
        return merchant(id);
    }
    public Merchant updateMerchant(long id, MerchantInput input) {
        merchant(id);
        updateOwned("UPDATE delivery_merchants SET name=? WHERE id=? AND creator_id=?", input.name().strip(), id, user.id());
        return merchant(id);
    }
    public void setMerchantActive(long id, boolean active) {
        merchant(id);
        updateOwned("UPDATE delivery_merchants SET active=? WHERE id=? AND creator_id=?", active, id, user.id());
    }

    private void checkSource(Source source, boolean campus, boolean delivery) {
        if ((campus && delivery) || (campus && source == Source.DELIVERY) || (delivery && source == Source.CANTEEN))
            throw BusinessException.invalid("外卖商家和食堂档口不能混用，请核对来源");
    }
    private void validateDishSource(DishInput input) {
        if (input.stallId() == null && input.merchantId() == null)
            throw BusinessException.invalid("请选择食堂档口或外卖商家");
        checkSource(input.source(), input.stallId() != null, input.merchantId() != null);
    }
    private void requireActiveOrigin(Long stallId, Long merchantId) {
        if (merchantId == null) requireActiveStall(stallId);
        else if (!merchant(merchantId).active()) throw BusinessException.invalid("外卖商家已归档，请先恢复");
    }
    public Dish dish(long id) { return db.dish(user.id(), id); }
    public Dish createDish(DishInput input) {
        validateDishSource(input);
        requireActiveOrigin(input.stallId(), input.merchantId());
        long id = db.insert("INSERT INTO dishes(user_id,creator_id,stall_id,merchant_id,name,price,category,flavors) VALUES(1,?,?,?,?,?,?,?)",
                user.id(), input.stallId(), input.merchantId(), input.name().strip(), input.price(), input.category().strip(), flavors(input));
        return dish(id);
    }
    private String flavors(DishInput input) {
        return String.join(",", input.flavors().stream().map(String::strip).distinct().toList());
    }
    public Dish updateDish(long id, DishInput input) {
        validateDishSource(input);
        var old = dish(id);
        if (!Objects.equals(old.stallId(), input.stallId()) || !Objects.equals(old.merchantId(), input.merchantId()))
            throw BusinessException.invalid("不能更改菜品所属档口或外卖商家，请新建菜品");
        updateOwned("UPDATE dishes SET name=?,price=?,category=?,flavors=? WHERE id=? AND creator_id=?",
                input.name().strip(), input.price(), input.category().strip(), flavors(input), id, user.id());
        return dish(id);
    }
    public void archiveDish(long id) { dish(id); updateOwned("UPDATE dishes SET active=FALSE WHERE id=? AND creator_id=?", id, user.id()); }
    public void restoreDish(long id) {
        var old = dish(id);
        requireActiveOrigin(old.stallId(), old.merchantId());
        updateOwned("UPDATE dishes SET active=TRUE WHERE id=? AND creator_id=?", id, user.id());
    }
    public Dish mark(long id, MarkInput input) {
        dish(id);
        if (input.favorite() && input.avoided()) throw BusinessException.invalid("收藏与踩雷不能同时开启");
        db.update("MERGE INTO dish_marks(user_id,dish_id,favorite,avoided) KEY(user_id,dish_id) VALUES(?,?,?,?)",
                user.id(), id, input.favorite(), input.avoided());
        return dish(id);
    }
    public List<Dish> candidates(DishQuery query) {
        checkSource(query.source(), query.stallId() != null || query.canteenId() != null, query.merchantId() != null);
        if (query.minPrice() != null && query.maxPrice() != null && query.minPrice().compareTo(query.maxPrice()) > 0)
            throw BusinessException.invalid("最低价格不能大于最高价格");
        return db.dishes(user.id(), query);
    }
    public Page<Dish> dishes(DishQuery query, int page, int size) {
        return page(candidates(query), page, size);
    }
    List<Dish> recommendable(DishQuery query) {
        return candidates(query).stream().filter(d -> d.available() && !d.avoided()).toList();
    }
    public Recommendation recommend(DishQuery query) {
        var dishes = recommendable(query);
        if (dishes.isEmpty()) throw new BusinessException(org.springframework.http.HttpStatus.NOT_FOUND,
                "NO_CANDIDATE", "没有符合条件的菜品，请调整预算、口味或类别；踩雷和已归档菜品不会参与推荐");
        var selected = dishes.get(ThreadLocalRandom.current().nextInt(dishes.size()));
        return new Recommendation(selected, dishes.size(), "从符合筛选条件且未踩雷的可用菜品中等概率抽取");
    }
    public static <T> Page<T> page(List<T> all, Integer page, Integer size) {
        int p = page == null ? 1 : page, s = size == null ? 20 : size;
        if (p < 1 || s < 1 || s > 100) throw BusinessException.invalid("page 必须 >=1，size 必须在 1～100 之间");
        int start = (int) Math.min(((long) p - 1) * s, all.size());
        return new Page<>(all.subList(start, Math.min(start + s, all.size())), p, s, all.size());
    }
}
