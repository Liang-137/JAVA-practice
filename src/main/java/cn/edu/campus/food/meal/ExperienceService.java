package cn.edu.campus.food.meal;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.catalog.CatalogService;
import cn.edu.campus.food.error.BusinessException;
import cn.edu.campus.food.model.Models.*;
import cn.edu.campus.food.model.Requests.*;
import cn.edu.campus.food.photo.PhotoService;
import cn.edu.campus.food.repository.FoodRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.ArrayList;

@Service
@Transactional
public class ExperienceService {
    public record Input(@Positive Long dishId, @Size(max=80) String dishName,
                        @NotNull @PastOrPresent LocalDateTime eatenAt, @NotNull MealType mealType,
                        @NotNull @DecimalMin("0") @Digits(integer=6,fraction=2) BigDecimal paidAmount,
                        @Min(1) @Max(100) Integer quantity, @Valid RatingInput rating, @Size(max=1000) String comment,
                        @Size(max=30) String category,
                        @Size(max=8) List<@NotBlank @Size(max=30) @Pattern(regexp="[^,]+") String> flavors) {}
    public record Line(@Positive Long dishId, @Positive Long stallId, @Positive Long merchantId, @Size(max=80) String dishName,
                       @Min(1) @Max(100) int quantity,
                       @NotNull @DecimalMin("0") @Digits(integer=6,fraction=2) BigDecimal paidAmount,
                       @Valid RatingInput rating, @Size(max=1000) String comment, @Size(max=30) String category,
                       @Size(max=8) List<@NotBlank @Size(max=30) @Pattern(regexp="[^,]+") String> flavors) {}
    public record Receipt(@NotNull @PastOrPresent LocalDateTime eatenAt, @NotNull MealType mealType,
                          @Size(max=1000) String note, @NotEmpty @Size(max=30) List<@NotNull @Valid Line> items,
                          @Size(max=30) List<@NotNull @PositiveOrZero Integer> photoCounts) {}
    public record Id(long id) {}
    public record Entry(long mealId, LocalDateTime eatenAt, MealItem item, List<String> photos, Boolean dishReused) {}
    private record Selection(long id, boolean reused) {}
    public record ImageData(String contentType, byte[] imageData) {}

    private final FoodRepository db;
    private final CurrentUser user;
    private final CatalogService catalog;
    private final MealService meals;
    private final MealSubmissions submissions;

    public ExperienceService(FoodRepository db, CurrentUser user, CatalogService catalog, MealService meals,
                             MealSubmissions submissions) {
        this.db = db;
        this.user = user;
        this.catalog = catalog;
        this.meals = meals;
        this.submissions = submissions;
    }

    @Transactional(rollbackFor=IOException.class)
    public Entry save(long stallId, Input input, List<MultipartFile> photos) throws IOException {
        return save(stallId, input, photos, null);
    }

    @Transactional(rollbackFor=IOException.class)
    public Entry save(long stallId, Input input, List<MultipartFile> photos, String key) throws IOException {
        return save(Source.CANTEEN, stallId, input, photos, key);
    }

    @Transactional(rollbackFor=IOException.class)
    public Entry save(Source source, long originId, Input input, List<MultipartFile> photos, String key) throws IOException {
        var request = key == null ? null : submissions.begin(key, source, originId, input, photos);
        if (request != null && request.previous() != null) {
            var old = request.previous();
            return entry(meals.get(old.mealId()), old.dishId(), old.dishReused());
        }
        if (source == Source.DELIVERY) {
            db.require("SELECT id FROM delivery_merchants WHERE id=? FOR UPDATE", Id.class, "外卖商家", originId);
        } else {
            db.require("SELECT id FROM stalls WHERE user_id=? AND id=? FOR UPDATE", Id.class, "档口", CatalogService.CATALOG, originId);
        }
        var selection = resolveDish(source, originId, input);
        long dishId = selection.id();
        int quantity = input.quantity() == null ? 1 : input.quantity();
        var item = new MealItemInput(dishId, quantity, input.paidAmount(), input.rating(),
                input.comment() == null ? "" : input.comment());
        Meal meal = meals.create(new MealInput(input.eatenAt(), input.mealType(), "", List.of(item)));
        insertPhotos(meal.id(), dishId, photos);
        if (request != null) submissions.complete(request, meal.id(), dishId, selection.reused());
        return entry(photos.isEmpty() ? meal : meals.get(meal.id()), dishId, selection.reused());
    }

    @Transactional(rollbackFor=IOException.class)
    public Meal recordMeal(Receipt receipt, List<MultipartFile> photos, String key) throws IOException {
        var request = key == null ? null : submissions.begin(key, receipt, photos);
        if (request != null && request.previous() != null) return meals.get(request.previous().mealId());

        for (Line line : receipt.items()) {
            if (line.stallId() != null && line.merchantId() != null)
                throw BusinessException.invalid("每道菜只能选择一个档口或外卖商家");
        }
        var counts = receipt.photoCounts();
        if (counts != null && (counts.size() != receipt.items().size()
                || counts.stream().mapToLong(Integer::longValue).sum() != photos.size()))
            throw BusinessException.invalid("照片数量与菜品不匹配，请重新选择照片");

        // Always lock stalls before merchants, then by id within each group.
        for (long id : receipt.items().stream().filter(i -> i.dishId() == null && i.stallId() != null)
                .map(Line::stallId).distinct().sorted().toList()) {
            db.require("SELECT id FROM stalls WHERE user_id=? AND id=? FOR UPDATE", Id.class, "档口", CatalogService.CATALOG, id);
        }
        for (long id : receipt.items().stream().filter(i -> i.dishId() == null && i.merchantId() != null)
                .map(Line::merchantId).distinct().sorted().toList()) {
            db.require("SELECT id FROM delivery_merchants WHERE id=? FOR UPDATE", Id.class, "外卖商家", id);
        }
        var items = new ArrayList<MealItemInput>();
        for (Line line : receipt.items()) {
            long dishId;
            if (line.dishId() != null && line.stallId() == null && line.merchantId() == null) {
                dishId = existing(catalog.dish(line.dishId())).id();
            } else {
                if (line.stallId() == null && line.merchantId() == null)
                    throw BusinessException.invalid("请选择档口或外卖商家");
                var input = new Input(line.dishId(), line.dishName(), receipt.eatenAt(), receipt.mealType(),
                        line.paidAmount(), line.quantity(), line.rating(), line.comment(), line.category(), line.flavors());
                dishId = line.merchantId() == null
                        ? resolveDish(Source.CANTEEN, line.stallId(), input).id()
                        : resolveDish(Source.DELIVERY, line.merchantId(), input).id();
            }
            items.add(new MealItemInput(dishId, line.quantity(), line.paidAmount(), line.rating(),
                    line.comment() == null ? "" : line.comment()));
        }
        Meal meal = meals.create(new MealInput(receipt.eatenAt(), receipt.mealType(),
                receipt.note() == null ? "" : receipt.note(), items));
        if (counts == null) {
            // Legacy clients sent one group for the first dish.
            insertPhotos(meal.id(), items.get(0).dishId(), photos);
        } else {
            int offset = 0;
            for (int i = 0; i < items.size(); i++) {
                int end = offset + counts.get(i);
                insertPhotos(meal.id(), items.get(i).dishId(), photos.subList(offset, end));
                offset = end;
            }
        }
        if (request != null) submissions.complete(request, meal.id(), null, null);
        return photos.isEmpty() ? meal : meals.get(meal.id());
    }


    private ImageData readImage(MultipartFile photo) throws IOException {
        if (photo.isEmpty() || photo.getSize() > 5 * 1024 * 1024) throw BusinessException.invalid("图片必须非空且不超过 5MB");
        byte[] bytes = photo.getBytes();
        String type = PhotoService.validateImage(bytes).equals("png") ? "image/png" : "image/jpeg";
        return new ImageData(type, bytes);
    }

    private void insertPhotos(long mealId, long dishId, List<MultipartFile> photos) throws IOException {
        for (var photo : photos) {
            var image = readImage(photo);
            db.update("INSERT INTO experience_photos(meal_id,dish_id,content_type,image_data) VALUES(?,?,?,?)",
                    mealId, dishId, image.contentType(), image.imageData());
        }
    }

    @Transactional(rollbackFor=IOException.class)
    public Entry addPhotos(long mealId, long dishId, List<MultipartFile> photos) throws IOException {
        if (photos.isEmpty()) throw BusinessException.invalid("请至少上传一张照片");
        db.require("SELECT id FROM meals WHERE id=? AND user_id=? FOR UPDATE", Id.class, "用餐记录", mealId, user.id());
        var meal = meals.get(mealId);
        if (meal.items().stream().noneMatch(i -> i.dishId() == dishId)) throw BusinessException.missing("本餐菜品");
        insertPhotos(mealId, dishId, photos);
        return entry(meals.get(mealId), dishId, null);
    }

    @Transactional(rollbackFor=IOException.class)
    public void replacePhoto(long id, MultipartFile file) throws IOException {
        db.require("""
                SELECT id FROM experience_photos WHERE id=? AND meal_id IN
                (SELECT id FROM meals WHERE user_id=?) FOR UPDATE
                """, Id.class, "照片", id, user.id());
        var image = readImage(file);
        db.update("UPDATE experience_photos SET content_type=?,image_data=? WHERE id=?",
                image.contentType(), image.imageData(), id);
    }

    public void deletePhoto(long id) {
        int count = db.update("""
                DELETE FROM experience_photos WHERE id=? AND meal_id IN
                (SELECT id FROM meals WHERE user_id=?)
                """, id, user.id());
        if (count == 0) throw BusinessException.missing("照片");
    }

    private Selection existing(Dish dish) {
        if (!dish.active()) throw new BusinessException(HttpStatus.CONFLICT, "DISH_ARCHIVED",
                "该菜品已归档，请联系创建者恢复后再记餐");
        return new Selection(dish.id(), true);
    }

    private Selection resolveDish(Source source, long originId, Input input) {
        Long stallId = source == Source.CANTEEN ? originId : null;
        Long merchantId = source == Source.DELIVERY ? originId : null;
        if (input.dishId() != null) {
            var selected = catalog.dish(input.dishId());
            if (!Objects.equals(selected.stallId(), stallId) || !Objects.equals(selected.merchantId(), merchantId))
                throw BusinessException.invalid("该菜品不属于选中的档口或外卖商家");
            return existing(selected);
        }
        if (originId <= 0) throw BusinessException.invalid("请选择档口或外卖商家");
        if (input.dishName() == null || input.dishName().isBlank()) throw BusinessException.invalid("请填写菜名或选择已有菜品");
        String name = input.dishName().strip();
        String column = source == Source.CANTEEN ? "stall_id" : "merchant_id";
        var matches = db.query("SELECT id FROM dishes WHERE user_id=? AND " + column + "=? AND name=?",
                Id.class, CatalogService.CATALOG, originId, name);
        if (!matches.isEmpty()) return existing(catalog.dish(matches.get(0).id()));
        int quantity = input.quantity() == null ? 1 : input.quantity();
        var price = input.paidAmount().divide(BigDecimal.valueOf(quantity), 2, java.math.RoundingMode.HALF_UP);
        String category = input.category() == null || input.category().isBlank() ? "未分类" : input.category();
        var flavors = input.flavors() == null ? List.<String>of() : input.flavors();
        var dish = catalog.createDish(new DishInput(stallId, name, price, category, flavors, merchantId, source));
        return new Selection(dish.id(), false);
    }

    private Entry entry(Meal meal, long dishId, Boolean reused) {
        var item = meal.items().stream().filter(i -> i.dishId() == dishId).findFirst()
                .orElseThrow(MealSubmissions::conflict);
        return new Entry(meal.id(), meal.eatenAt(), item, item.photos(), reused);
    }

    public Page<Entry> history(long dishId, int page, int size) {
        var result = meals.list(null, dishId, page, size);
        return new Page<>(result.items().stream().map(m -> entry(m, dishId, null)).toList(), page, size, result.total());
    }

    public ImageData image(long id) {
        return db.require("SELECT p.content_type,p.image_data FROM experience_photos p JOIN meals m ON p.meal_id=m.id WHERE p.id=? AND m.user_id=?",
                ImageData.class, "照片", id, user.id());
    }
}
