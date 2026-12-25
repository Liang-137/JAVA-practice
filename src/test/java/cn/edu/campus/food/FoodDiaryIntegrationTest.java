package cn.edu.campus.food;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.catalog.CatalogService;
import cn.edu.campus.food.catalog.RecommendationService;
import cn.edu.campus.food.error.BusinessException;
import cn.edu.campus.food.insights.ExplorationService;
import cn.edu.campus.food.insights.InsightsService;
import cn.edu.campus.food.insights.InsightsService.RankingMetric;
import cn.edu.campus.food.meal.ExperienceService;
import cn.edu.campus.food.meal.MealService;
import cn.edu.campus.food.model.DishQuery;
import cn.edu.campus.food.model.Models.*;
import cn.edu.campus.food.model.Requests.*;
import cn.edu.campus.food.photo.PhotoService;
import cn.edu.campus.food.repository.FoodRepository;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.*;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.*;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.*;
import java.nio.file.Path;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:food-test;DB_CLOSE_DELAY=-1", "app.demo-data=false", "logging.file.name=./target/test.log"
})
@Import(FoodDiaryIntegrationTest.UserConfig.class)
class FoodDiaryIntegrationTest {
    @TempDir static Path uploads;
    @DynamicPropertySource static void storage(DynamicPropertyRegistry registry) {
        registry.add("app.storage-path", () -> uploads.toString());
    }
    static class TestUser implements CurrentUser {
        final AtomicLong current = new AtomicLong(1);
        @Override public long id() { return current.get(); }
    }
    @TestConfiguration static class UserConfig {
        @Bean @Primary TestUser testUser() { return new TestUser(); }
    }
    @Autowired FoodRepository db;
    @Autowired CatalogService catalog;
    @Autowired MealService meals;
    @Autowired InsightsService insights;
    @Autowired PhotoService photos;
    @Autowired TestUser user;
    @LocalServerPort int port;
    private static final HttpClient HTTP = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
            .proxy(HttpClient.Builder.NO_PROXY).connectTimeout(Duration.ofSeconds(5)).build();
    long canteenId, stallId;

    @BeforeEach void reset() {
        user.current.set(1);
        for (String table : List.of("meal_items", "meals", "dish_photos", "dish_marks", "dishes", "delivery_merchants", "stalls", "canteens", "app_users"))
            db.update("DELETE FROM " + table);
        db.update("INSERT INTO app_users(id,display_name) VALUES(1,'测试用户一'),(2,'测试用户二')");
        canteenId = catalog.createCanteen(new CanteenInput("第一食堂", "东区")).id();
        stallId = catalog.createStall(new StallInput(canteenId, "家常菜")).id();
    }
    Dish dish(String name, String price, String flavor) {
        return catalog.createDish(new DishInput(stallId, name, new BigDecimal(price), "米饭", List.of(flavor)));
    }
    MealItemInput item(long id, String paid, Integer score) {
        return new MealItemInput(id, 1, new BigDecimal(paid), score == null ? null : new RatingInput(score.doubleValue(), score.doubleValue(), score.doubleValue(), score.doubleValue()), "");
    }
    MealInput meal(int day, MealItemInput... items) {
        return new MealInput(LocalDateTime.of(2020, 1, day, 12, 0), MealType.LUNCH, "", List.of(items));
    }
    DishQuery filter(BigDecimal max, String flavor, Boolean eaten, Boolean archived) {
        return new DishQuery(null,null,null,null,flavor,null,max,null,null,eaten,archived,null,null);
    }
    @Test void mealTotalsUseActualPaymentAndCountMealsInsteadOfDishes() {
        var rice = dish("牛肉饭", "15.00", "微辣");
        var soup = dish("汤", "5.00", "清淡");
        var saved = meals.create(meal(2, item(rice.id(), "13.10", 5), item(soup.id(), "4.20", null)));
        assertThat(saved.totalAmount()).isEqualByComparingTo("17.30");
        catalog.updateDish(rice.id(), new DishInput(stallId,"改名后的牛肉饭", new BigDecimal("99.00"),"米饭",List.of("微辣")));
        var stats = insights.monthly(YearMonth.of(2020, 1));
        assertThat(stats.totalAmount()).isEqualByComparingTo("17.30");
        assertThat(stats.mealCount()).isEqualTo(1);
        assertThat(stats.averagePerMeal()).isEqualByComparingTo("17.30");
        assertThat(stats.days()).hasSize(31);
        assertThat(meals.get(saved.id()).items().get(0).dishName()).isEqualTo("牛肉饭");
        meals.update(saved.id(), meal(2,item(rice.id(),"13.10",5)));
        assertThat(meals.get(saved.id()).items().get(0).dishName()).isEqualTo("牛肉饭");
    }
    @Test void rankingAveragesRepeatedRatingsAndIgnoresUnratedMeals() {
        var a = dish("A", "10.00", "清淡"); var b = dish("B", "12.00", "清淡");
        meals.create(meal(1,item(a.id(),"10",5)));
        var low = meals.create(meal(2,item(a.id(),"10",1)));
        meals.create(meal(3,item(a.id(),"10",null)));
        meals.create(meal(4,item(b.id(),"12",4)));
        var rank = insights.ranking(RankingMetric.OVERALL,10);
        assertThat(rank).extracting(RankEntry::dishId).containsExactly(b.id(),a.id());
        assertThat(rank.get(1).score()).isEqualByComparingTo("3.00");
        assertThat(rank.get(1).ratingCount()).isEqualTo(2);
        meals.delete(low.id());
        assertThat(insights.ranking(RankingMetric.TASTE,10).get(0).dishId()).isEqualTo(a.id());
    }
    @Test void invalidNewOrUpdatedMealRollsBackAllChanges() {
        var dish = dish("饭", "10.00", "清淡");
        assertThatThrownBy(() -> meals.create(meal(1,item(dish.id(),"10",5),item(999999,"4",1))))
                .isInstanceOf(BusinessException.class);
        assertThat(meals.list(null,null,1,20).total()).isZero();
        var saved = meals.create(meal(1,item(dish.id(),"10",5)));
        assertThatThrownBy(() -> meals.update(saved.id(),meal(2,item(dish.id(),"10",3),item(dish.id(),"20",2))))
                .isInstanceOf(BusinessException.class);
        assertThat(meals.get(saved.id()).totalAmount()).isEqualByComparingTo("10");
        assertThat(meals.get(saved.id()).items().get(0).rating().taste()).isEqualTo(5.0);
    }
    @Autowired RecommendationService recommendations;

    @Test void personalizedScoresUsePastTasteEvenOutsideBudgetAndRespectMarks() throws Exception {
        var past = dish("辣锅", "30", "微辣");
        var similar = dish("辣面", "12", "微辣");
        var other = dish("汤", "10", "清淡");
        var budget = filter(new BigDecimal("15"), null, null, null);
        assertThat(recommendations.ranked(budget)).allMatch(row -> row.points() == 47.5);
        meals.create(meal(1, item(past.id(), "30", 5)));
        catalog.mark(other.id(), new MarkInput(true, false));
        var ranked = recommendations.ranked(budget);
        assertThat(ranked).extracting(row -> row.dish().id()).containsExactly(similar.id(), other.id());
        assertThat(ranked.get(0).points()).isEqualTo(65);
        assertThat(ranked.get(0).reason()).contains("微辣");
        assertThat(ranked.get(1).points()).isEqualTo(52.5);
        catalog.mark(similar.id(), new MarkInput(false, true));
        assertThat(recommendations.ranked(budget)).hasSize(1);
        catalog.archiveDish(other.id());
        assertThat(request("GET", "/api/recommendations/personalized?maxPrice=15", null).body()).isEqualTo("[]");
    }

    @Test void repeatedVisitsAreCappedAndEatingTodayReducesRecencyPoints() {
        var rice = dish("炒饭", "10", "咸香");
        var query = filter(null, null, null, null);
        for (int day = 1; day <= 4; day++) {
            meals.create(meal(day, item(rice.id(), "10", 5)));
            assertThat(recommendations.ranked(query).get(0).points()).isEqualTo(80 + 5 * Math.min(day, 3));
        }
        meals.create(new MealInput(LocalDate.now().atStartOfDay(), MealType.LUNCH, "",
                List.of(item(rice.id(), "10", 5))));
        assertThat(recommendations.ranked(query).get(0).points()).isEqualTo(80);
    }

    @Test void filtersAndRecommendationsExcludeAvoidedAndArchivedDishes() {
        var good = dish("清淡饭", "10", "清淡"); var bad = dish("踩雷饭", "11", "清淡");
        dish("辣饭", "30", "麻辣");
        catalog.mark(bad.id(),new MarkInput(false,true));
        var query = filter(new BigDecimal("15"),"清淡",null,false);
        assertThat(catalog.dishes(query,1,20).total()).isEqualTo(2);
        for (int i=0;i<10;i++) assertThat(catalog.recommend(query).dish().id()).isEqualTo(good.id());
        assertThatThrownBy(() -> catalog.mark(good.id(),new MarkInput(true,true))).isInstanceOf(BusinessException.class);
        meals.create(meal(1,item(good.id(),"9",5)));
        assertThat(catalog.dishes(filter(null,null,true,false),1,20).total()).isEqualTo(1);
        catalog.archiveCanteen(canteenId);
        assertThat(catalog.dishes(query,1,20).total()).isZero();
        assertThatThrownBy(() -> catalog.recommend(filter(null,null,null,true))).isInstanceOf(BusinessException.class);
        assertThat(insights.monthly(YearMonth.of(2020,1)).totalAmount()).isEqualByComparingTo("9");
        catalog.restoreCanteen(canteenId);
        assertThat(catalog.dish(good.id()).available()).isTrue();
    }
    @Test void sharedMenuKeepsEachUsersMealsMarksRankingsAndPhotosPrivate() throws Exception {
        var dish = dish("私有菜品", "10", "清淡");
        var meal = meals.create(meal(1,item(dish.id(),"10",5)));
        var photo = photos.upload(dish.id(),png());
        catalog.mark(dish.id(), new MarkInput(true,false));
        user.current.set(2);
        assertThat(catalog.canteens(true)).hasSize(1);
        assertThat(catalog.stalls(canteenId, false)).hasSize(1);
        var shared = catalog.dish(dish.id());
        assertThat(shared.score()).isNull();
        assertThat(shared.photoUrl()).isNull();
        assertThat(shared.favorite()).isFalse();
        assertThat(catalog.mark(dish.id(),new MarkInput(false,true)).avoided()).isTrue();
        assertThatThrownBy(() -> catalog.archiveDish(dish.id())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> meals.get(meal.id())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> photos.download(photo.id())).isInstanceOf(BusinessException.class);
        assertThat(insights.ranking(RankingMetric.OVERALL,10)).isEmpty();
        assertThat(insights.monthly(YearMonth.of(2020,1)).mealCount()).isZero();
    }
    @Autowired ExperienceService experiences;

    @Test void experiencesReuseOnlyTheSameStallDishAndKeepPhotosPerVisit() throws Exception {
        var input = new ExperienceService.Input(null, "拉面", meal(2).eatenAt(), MealType.LUNCH, BigDecimal.TEN, null, null, null, "面食", List.of("微辣"));
        var first = experiences.save(stallId, input, List.of(png(), png()));
        var created = catalog.dish(first.item().dishId());
        assertThat(created.category()).isEqualTo("面食");
        assertThat(created.flavors()).containsExactly("微辣");
        assertThat(created.photoUrl()).isEqualTo(first.photos().get(0));
        var second = experiences.save(stallId, input, List.of(png()));
        long dishId = first.item().dishId();
        assertThat(second.item().dishId()).isEqualTo(dishId);
        var other = catalog.createStall(new StallInput(canteenId, "另一档口"));
        assertThat(experiences.save(other.id(), input, List.of()).item().dishId()).isNotEqualTo(dishId);
        var side = dish("汤", "2", "清淡");
        meals.update(first.mealId(), meal(3, item(dishId, "10", 5), item(side.id(), "2", null)));
        var updated = meals.increment(first.mealId(), dishId);
        assertThat(updated.totalAmount()).isEqualByComparingTo("22.00");
        assertThat(updated.items()).extracting(MealItem::quantity).containsExactly(2, 1);
        assertThat(updated.items().get(0).photos()).isEqualTo(first.photos());
        assertThat(updated.items().get(1).photos()).isEmpty();
        assertThat(updated.items().get(0).rating().taste()).isEqualTo(5.0);
        var history = experiences.history(dishId, 1, 20).items();
        assertThat(history).extracting(ExperienceService.Entry::mealId).containsExactly(first.mealId(), second.mealId());
        assertThat(history.get(0).photos()).hasSize(2).isEqualTo(first.photos());
        assertThat(history.get(1).photos()).hasSize(1).doesNotContainAnyElementsOf(first.photos());
        assertThat(experiences.history(side.id(), 1, 20).items().get(0).photos()).isEmpty();
        var url = first.photos().get(0);
        long photoId = Long.parseLong(url.substring(url.lastIndexOf('/') + 1));
        assertThat(experiences.image(photoId).imageData()).isEqualTo(png().getBytes());
        assertThat(catalog.dish(dishId).photoUrl()).isEqualTo(first.photos().get(0));
        meals.delete(first.mealId());
        assertThat(catalog.dish(dishId).photoUrl()).isEqualTo(second.photos().get(0));
        assertThatThrownBy(() -> experiences.image(photoId)).isInstanceOf(BusinessException.class);
    }

    @Test void invalidExperiencePhotoRollsBackNewDishAndMeal() {
        var input = new ExperienceService.Input(null, "拉面", meal(2).eatenAt(), MealType.LUNCH, BigDecimal.TEN, null, null, null, "面食", List.of("微辣"));
        assertThatThrownBy(() -> experiences.save(stallId, input, List.of(png(), new MockMultipartFile("photos", new byte[0]))))
                .isInstanceOf(BusinessException.class);
        assertThat(meals.list(null, null, 1, 20).total()).isZero();
        assertThat(catalog.dishes(filter(null, null, null, null), 1, 20).total()).isZero();
    }

    MockMultipartFile png() throws IOException {
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2,2,BufferedImage.TYPE_INT_RGB),"png",bytes);
        return new MockMultipartFile("file","../../photo.png","image/png",bytes.toByteArray());
    }
    @Test void realPhotoRoundTripsAndFakeImageIsRejected() throws Exception {
        var dish = dish("拍照菜品", "10", "清淡"); var file = png();
        var photo = photos.upload(dish.id(),file);
        assertThat(photos.list(dish.id())).hasSize(1);
        assertThat(photos.download(photo.id()).resource().getContentAsByteArray()).isEqualTo(file.getBytes());
        var response = request("GET",photo.url(),null);
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Content-Type")).contains("image/png");
        assertThatThrownBy(() -> photos.upload(dish.id(),new MockMultipartFile("file","fake.png","image/png","not an image".getBytes())))
                .isInstanceOf(BusinessException.class);
        photos.delete(photo.id());
        assertThat(photos.list(dish.id())).isEmpty();
        assertThatThrownBy(() -> photos.download(photo.id())).isInstanceOf(BusinessException.class);
    }
    @Test void statisticsUseHalfOpenMonthBoundariesAndHandleEmptyMonths() {
        var dish = dish("饭", "10", "清淡");
        meals.create(meal(31,item(dish.id(),"10.01",null)));
        meals.create(new MealInput(LocalDateTime.of(2020,2,1,0,0),MealType.SNACK,"",List.of(item(dish.id(),"4.99",null))));
        assertThat(insights.monthly(YearMonth.of(2020,1)).totalAmount()).isEqualByComparingTo("10.01");
        assertThat(insights.monthly(YearMonth.of(2020,2)).totalAmount()).isEqualByComparingTo("4.99");
        var empty = insights.monthly(YearMonth.of(2020,3));
        assertThat(empty.totalAmount()).isEqualByComparingTo("0.00");
        assertThat(empty.averagePerMeal()).isEqualByComparingTo("0.00");
    }
    @Test void httpContractRejectsInvalidRequestsAndReturnsUsefulStatusCodes() throws Exception {
        assertThat(request("GET","/api/health",null).statusCode()).isEqualTo(200);
        assertThat(request("POST","/api/canteens","{\"name\":\"\",\"location\":\"\"}").statusCode()).isEqualTo(400);
        assertThat(request("POST","/api/canteens","{").statusCode()).isEqualTo(400);
        assertThat(request("GET","/api/dishes?size=0",null).statusCode()).isEqualTo(400);
        assertThat(request("GET","/api/dishes?minPrice=20&maxPrice=10",null).statusCode()).isEqualTo(400);
        assertThat(request("GET","/api/statistics/monthly?month=2020-99",null).statusCode()).isEqualTo(400);
        assertThat(request("GET","/api/rankings?metric=INVALID",null).statusCode()).isEqualTo(400);
        assertThat(request("GET","/api/dishes/999999",null).statusCode()).isEqualTo(404);
        assertThat(request("GET","/api/does-not-exist",null).statusCode()).isEqualTo(404);
        assertThat(request("GET","/api/recommendations/random",null).body()).contains("NO_CANDIDATE");
        var created = request("POST","/api/canteens","{\"name\":\"新食堂\",\"location\":\"西区\"}");
        assertThat(created.statusCode()).isEqualTo(201);
        assertThat(created.body()).contains("新食堂");
        assertThat(request("POST","/api/canteens","{\"name\":\"新食堂\",\"location\":\"西区\"}").statusCode()).isEqualTo(409);
    }
    @Test void httpCanCreateRatedMealAndReturnRankingsAndStatistics() throws Exception {
        var dish = dish("接口菜品","10","清淡");
        String payload = """
            {"eatenAt":"2020-01-02T12:00:00","mealType":"LUNCH","note":"接口测试",
             "items":[{"dishId":%d,"quantity":2,"paidAmount":18.50,"comment":"好吃",
              "rating":{"taste":5,"valueScore":4,"portion":4,"recommendation":5}}]}
            """.formatted(dish.id());
        var created = request("POST","/api/meals",payload);
        assertThat(created.statusCode()).isEqualTo(201);
        assertThat(created.body()).contains("18.50","2020-01-02T12:00:00");
        assertThat(request("GET","/api/rankings",null).body()).contains("4.50","接口菜品");
        assertThat(request("GET","/api/statistics/monthly?month=2020-01",null).body()).contains("18.50","\"mealCount\":1");
        assertThat(request("POST","/api/meals",payload.replace("\"taste\":5","\"taste\":6")).statusCode()).isEqualTo(400);
        assertThat(request("POST","/api/meals",payload.replace("18.50","-1")).statusCode()).isEqualTo(400);
    }
    @Test void backdatedSnackUsesSelectedMonthAndRejectsFutureTime() throws Exception {
        var id = dish("夜宵","8","清淡").id();
        String body = """
                {"eatenAt":"2024-02-29T23:59","mealType":"SNACK","note":"",
                 "items":[{"dishId":%d,"quantity":1,"paidAmount":8,"comment":""}]}
                """.formatted(id);
        assertThat(request("POST","/api/meals",body).statusCode()).isEqualTo(201);
        var saved = meals.list(YearMonth.of(2024,2),null,1,10).items().get(0);
        assertThat(saved.eatenAt()).isEqualTo(LocalDateTime.of(2024,2,29,23,59));
        assertThat(saved.mealType()).isEqualTo(MealType.SNACK.name());
        assertThat(insights.monthly(YearMonth.of(2024,3)).totalAmount()).isZero();
        String future = body.replace("2024-02-29T23:59", LocalDateTime.now().plusDays(1).toString());
        assertThat(request("POST","/api/meals",future).statusCode()).isEqualTo(400);
        assertThat(meals.list(null,null,1,10).total()).isOne();
    }

    @Test void mealWritesRejectFractionalIntegersAndNumericMealTypes() throws Exception {
        var dish = dish("套餐","10","清淡");
        String payload = """
            {"eatenAt":"2020-01-02T12:00:00","mealType":"LUNCH","note":"",
             "items":[{"dishId":%d,"quantity":2,"paidAmount":18.50,"comment":"",
               "rating":{"taste":5,"valueScore":4,"portion":4,"recommendation":5}}]}
            """.formatted(dish.id());
        var original = meals.create(meal(1, item(dish.id(), "10", 5)));
        for (String invalid : List.of(payload.replace("\"taste\":5", "\"taste\":4.9"),
                payload.replace("\"quantity\":2", "\"quantity\":2.7"),
                payload.replace("\"LUNCH\"", "0"))) {
            assertThat(request("POST", "/api/meals", invalid).statusCode()).isEqualTo(400);
            assertThat(request("PUT", "/api/meals/" + original.id(), invalid).statusCode()).isEqualTo(400);
        }
        assertThat(meals.list(null, null, 1, 20).total()).isEqualTo(1);
        assertThat(meals.get(original.id())).isEqualTo(original);
        String half = payload.replace("\"taste\":5", "\"taste\":0.5").replace("\"portion\":4", "\"portion\":4.5");
        assertThat(request("PUT", "/api/meals/" + original.id(), half).statusCode()).isEqualTo(200);
        var rating = meals.get(original.id()).items().get(0).rating();
        assertThat(rating.taste()).isEqualTo(0.5);
        assertThat(rating.portion()).isEqualTo(4.5);
        assertThat(insights.ranking(RankingMetric.OVERALL,10).get(0).score()).isEqualByComparingTo("3.5");
    }

    @Test void monthFiltersRequireFourDigitYearAndValidTwoDigitMonth() throws Exception {
        for (String endpoint : List.of("/api/statistics/monthly", "/api/meals")) {
            for (String invalid : List.of("%2B999999999-12", "%2B10000-01", "-2020-01", "2020-1", "2020-13")) {
                assertThat(request("GET", endpoint + "?month=" + invalid, null).statusCode())
                        .as("%s month=%s", endpoint, invalid).isEqualTo(400);
            }
            assertThat(request("GET", endpoint + "?month=2020-12", null).statusCode()).isEqualTo(200);
        }
    }

    @Test void recommendationIgnoresPaginationAndValidatesDishFilters() throws Exception {
        dish("面", "10", "清淡");
        String endpoint = "/api/recommendations/random";
        for (String pagination : List.of("page=-1&size=0", "page=abc&size=xyz", "page=9&size=101")) {
            assertThat(request("GET", endpoint + "?maxPrice=10&" + pagination, null).statusCode()).isEqualTo(200);
            assertThat(request("GET", "/api/dishes?" + pagination, null).statusCode()).isEqualTo(400);
        }
        assertThat(request("GET", endpoint + "?minPrice=-1&size=0", null).statusCode()).isEqualTo(400);
        assertThat(request("GET", endpoint + "?maxPrice=9&size=0", null).body()).contains("NO_CANDIDATE");
        assertThat(request("GET", "/api/dishes?page=2&size=1", null).body()).contains("\"items\":[]");
    }

    @Autowired ExplorationService exploration;

    @Test void reportCountsMealsAndFirstTastesAndIsolatesBudgets() throws Exception {
        var month = YearMonth.of(2020, 1);
        var a = dish("小米粥", "3", "清淡");
        var b = dish("包子", "2", "咸");
        meals.create(meal(1, item(a.id(),"3.25",4), item(b.id(),"2",null)));
        meals.create(meal(3, item(a.id(),"3",5)));
        assertThat(request("PUT", "/api/budgets/2020-01", "{\"amount\":0}").statusCode()).isEqualTo(400);
        assertThat(request("PUT", "/api/budgets/2020-01", "{\"amount\":8}").statusCode()).isEqualTo(204);
        var report = insights.report(month);
        assertThat(report.expense().mealCount()).isEqualTo(2);
        assertThat(report.remaining()).isEqualByComparingTo("-0.25");
        assertThat(report.canteens().get(0).amount()).isEqualByComparingTo("8.25");
        assertThat(report.newDishes()).isEqualTo(2);
        assertThat(report.frequentDish()).isEqualTo("小米粥");
        meals.create(new MealInput(LocalDateTime.of(2020,2,1,0,0), MealType.SNACK,"",List.of(item(a.id(),"3",null))));
        var feb = insights.report(month.plusMonths(1));
        assertThat(feb.newDishes()).isZero();
        assertThat(feb.change()).isEqualByComparingTo("-5.25");
        assertThat(feb.budget()).isNull();
        user.current.set(2);
        assertThat(insights.report(month).budget()).isNull();
        assertThat(insights.report(month).expense().mealCount()).isZero();
        user.current.set(1);
        assertThat(request("DELETE","/api/budgets/2020-01",null).statusCode()).isEqualTo(204);
        assertThat(insights.report(month).budget()).isNull();
    }

    @Test void loyaltyCountsPortionsAcrossMealsAndRecalculatesLevels() throws Exception {
        var rice = dish("滑蛋饭", "15", "清淡");
        var other = dish("面", "12", "咸");
        var saved = meals.create(meal(1, item(rice.id(),"15",5),item(other.id(),"12",4)));
        java.util.function.IntFunction<MealItemInput> portions = n ->
                new MealItemInput(rice.id(), n, BigDecimal.valueOf(15L*n), null, "");
        java.util.function.Supplier<ExplorationService.Badge> loyalty = () -> exploration.progress().badges()
                .stream().filter(b -> b.title().equals("忠实粉丝")).findFirst().orElseThrow();
        var second = meals.create(meal(2, portions.apply(8)));
        assertThat(loyalty.get().count()).isEqualTo(9);
        assertThat(loyalty.get().isUnlocked()).isFalse();
        meals.increment(saved.id(), rice.id());
        assertThat(loyalty.get().getLevel()).isOne();
        assertThat(loyalty.get().rule()).contains("滑蛋饭", "10 份");
        assertThat(loyalty.get().getGoal()).isEqualTo(20);
        assertThat(exploration.progress().badges()).filteredOn(b -> b.title().equals("食堂常客"))
                .extracting(ExplorationService.Badge::count).containsExactly(2L);
        meals.update(second.id(), meal(2, portions.apply(18)));
        assertThat(loyalty.get().getLevel()).isEqualTo(2);
        meals.update(second.id(), meal(2, portions.apply(48)));
        assertThat(loyalty.get().getLevel()).isEqualTo(3);
        assertThat(request("GET","/api/exploration",null).body()).contains("\"level\":3", "\"goal\":50");
        user.current.set(2);
        assertThat(loyalty.get().count()).isZero();
        user.current.set(1);
        meals.delete(second.id());
        assertThat(loyalty.get().count()).isEqualTo(2);
        assertThat(loyalty.get().getLevel()).isZero();
    }

    @Test void explorationAndRepeatFollowPersonalHistory() throws Exception {
        var a = dish("粥", "3", "清淡");
        var b = dish("包子", "2", "咸");
        var saved = meals.create(meal(2,item(a.id(),"3",5),item(b.id(),"2",4)));
        var draft = meals.repeatDraft(saved.id());
        assertThat(draft.items()).hasSize(2).allMatch(i -> i.rating() == null && i.comment().isEmpty());
        assertThat(draft.items().get(0).paidAmount()).isEqualByComparingTo("3");
        assertThat(exploration.progress().canteens().get(0).visited()).isOne();
        assertThat(request("GET","/api/exploration",null).body()).contains("\"unlocked\":true");
        user.current.set(2);
        assertThatThrownBy(() -> meals.repeatDraft(saved.id())).isInstanceOf(BusinessException.class);
        assertThat(exploration.progress().badges()).noneMatch(ExplorationService.Badge::isUnlocked);
        user.current.set(1);
        meals.delete(saved.id());
        assertThat(exploration.progress().canteens().get(0).visited()).isZero();
        assertThat(exploration.progress().badges()).noneMatch(ExplorationService.Badge::isUnlocked);
    }

    @Test void recommendationModesAndInclusiveSevenDayWindow() throws Exception {
        var a = dish("便宜", "1", "咸");
        var b = dish("高分", "5", "鲜");
        var c = dish("新菜", "3", "辣");
        var now = LocalDate.now().atStartOfDay();
        meals.create(new MealInput(now.minusDays(6),MealType.LUNCH,"",List.of(item(a.id(),"1",3))));
        meals.create(new MealInput(now.minusDays(7),MealType.LUNCH,"",List.of(item(b.id(),"5",5))));
        var q = filter(null,null,null,null);
        var cheap = RecommendationService.Mode.CHEAP;
        assertThat(recommendations.ranked(q,cheap,0).get(0).dish().id()).isEqualTo(a.id());
        assertThat(recommendations.ranked(q,cheap,7)).extracting(r -> r.dish().id()).containsExactly(c.id(),b.id());
        assertThat(recommendations.ranked(q,RecommendationService.Mode.NEW,0)).hasSize(1);
        assertThat(recommendations.ranked(q,RecommendationService.Mode.RATED,0).get(0).dish().id()).isEqualTo(b.id());
        assertThat(recommendations.ranked(q,RecommendationService.Mode.VARIETY,0).get(0).dish().id()).isEqualTo(c.id());
        catalog.mark(c.id(),new MarkInput(false,true));
        assertThat(recommendations.ranked(q,RecommendationService.Mode.RANDOM,7)).hasSize(1);
        assertThat(request("GET","/api/recommendations/personalized?excludeDays=8",null).statusCode()).isEqualTo(400);
    }

    @Test void multiDishReceiptIsAtomicAndKeepsPicturesOnFirstDish() throws Exception {
        var a = new ExperienceService.Line(null,stallId,null,"汤",1,BigDecimal.ONE,null,"",null,null);
        var b = new ExperienceService.Line(null,stallId,null,"面",2,BigDecimal.TEN,null,"",null,null);
        var bad = new ExperienceService.Receipt(meal(1).eatenAt(),MealType.LUNCH,"",List.of(a,a),null);
        assertThatThrownBy(() -> experiences.recordMeal(bad,List.of(),null)).isInstanceOf(BusinessException.class);
        assertThat(catalog.candidates(filter(null,null,null,null))).isEmpty();
        var good = new ExperienceService.Receipt(meal(1).eatenAt(),MealType.LUNCH,"",List.of(a,b),null);
        var saved = experiences.recordMeal(good,List.of(png()),null);
        assertThat(saved.totalAmount()).isEqualByComparingTo("11");
        assertThat(saved.items()).hasSize(2);
        assertThat(experiences.history(saved.items().get(0).dishId(),1,10).items().get(0).photos()).hasSize(1);
    }

    @Test void receiptDistributesPhotosAndRejectsChangedGroupingOnRetry() throws Exception {
        String path = "/api/meals/record";
        String body = """
                {"eatenAt":"2020-01-02T12:00:00","mealType":"LUNCH","photoCounts":[0,2,1],"items":[
                  {"stallId":%d,"dishName":"饭","quantity":1,"paidAmount":8},
                  {"merchantId":%d,"dishName":"茶","quantity":1,"paidAmount":5},
                  {"stallId":%d,"dishName":"汤","quantity":1,"paidAmount":3}]}
                """.formatted(stallId, merchant("饮品店"), stallId);
        byte[] image = png().getBytes();
        for (String counts : List.of("1,2", "0,0,0", "-1,2,2", "null,2,1")) {
            assertThat(multipart("POST",path,"groups",body.replace("0,2,1",counts),image,image,image)
                    .statusCode()).isEqualTo(400);
        }
        assertThat(multipart("POST",path,"groups",body,image,image,new byte[]{1}).statusCode()).isEqualTo(400);
        assertThat(meals.list(null,null,1,10).total()).isZero();
        assertThat(catalog.candidates(filter(null,null,null,null))).isEmpty();
        for (int i = 0; i < 2; i++)
            assertThat(multipart("POST",path,"groups",body,image,image,image).statusCode()).isEqualTo(201);
        assertThat(multipart("POST",path,"groups",body.replace("0,2,1","1,1,1"),image,image,image)
                .statusCode()).isEqualTo(409);
        var page = meals.list(null,null,1,10);
        assertThat(page.total()).isOne();
        var meal = page.items().get(0);
        assertThat(meal.items()).extracting(item -> item.photos().size()).containsExactly(0,2,1);
        var updated = meals.increment(meal.id(),meal.items().get(1).dishId());
        assertThat(updated.totalAmount()).isEqualByComparingTo("21");
        assertThat(updated.eatenAt()).isEqualTo(meal.eatenAt());
        var draft = meals.repeatDraft(meal.id());
        assertThat(meals.list(null,null,1,10).total()).isOne();
        var copy = meals.create(draft);
        assertThat(copy.id()).isNotEqualTo(meal.id());
        assertThat(copy.items()).allMatch(item -> item.photos().isEmpty());
        assertThat(meals.get(meal.id()).items()).extracting(item -> item.photos().size()).containsExactly(0,2,1);
    }

    @Test void mixedReceiptRetriesSaveOneMealAndOnePhoto() throws Exception {
        String path = "/api/meals/record";
        String body = """
                {"eatenAt":"2020-01-02T12:00:00","mealType":"LUNCH","items":[
                  {"stallId":%d,"dishName":"鸡饭","quantity":1,"paidAmount":12},
                  {"merchantId":%d,"dishName":"奶茶","quantity":2,"paidAmount":8}]}
                """.formatted(stallId, merchant("茶铺"));
        var image = png().getBytes();
        assertThat(multipart("POST", path, "mixed", body, new byte[]{1}).statusCode()).isEqualTo(400);
        assertThat(meals.list(null,null,1,10).total()).isZero();
        Callable<HttpResponse<String>> submit = () -> multipart("POST", path, "mixed", body, image);
        var pool = Executors.newFixedThreadPool(3);
        try {
            var results = pool.invokeAll(List.of(submit, submit, submit));
            for (var result : results) {
                assertThat(result.get().statusCode()).isEqualTo(201);
                assertThat(result.get().body()).isEqualTo(results.get(0).get().body());
            }
        } finally { pool.shutdownNow(); }
        var page = meals.list(null,null,1,10);
        assertThat(page.total()).isOne();
        var meal = page.items().get(0);
        assertThat(meal.totalAmount()).isEqualByComparingTo("20");
        assertThat(meal.items()).extracting(i -> i.source()).containsExactlyInAnyOrder(Source.CANTEEN, Source.DELIVERY);
        assertThat(meal.items().stream().mapToInt(i -> i.photos().size()).sum()).isOne();
        assertThat(multipart("POST", path, "mixed", body, image, image).statusCode()).isEqualTo(409);
        assertThat(multipart("POST", path, "mixed", body.replace("奶茶","果茶"), image).statusCode()).isEqualTo(409);
        meals.delete(meal.id());
        assertThat(submit.call().statusCode()).isEqualTo(409);
    }

    @Test void receiptRejectsAmbiguousOrigin() throws Exception {
        String body = """
                {"eatenAt":"2020-01-02T12:00:00","mealType":"LUNCH","items":[
                  {"stallId":%d,"merchantId":%d,"dishName":"汤","quantity":1,"paidAmount":5}]}
                """.formatted(stallId, merchant("汤铺"));
        assertThat(multipart("POST","/api/meals/record","both",body).statusCode()).isEqualTo(400);
        assertThat(meals.list(null,null,1,10).total()).isZero();
    }

    @Test void modestConcurrentRequestsCompleteWithoutServerErrors() throws Exception {
        dish("并发查询菜品","10","清淡");
        var executor = Executors.newFixedThreadPool(8);
        try {
            var tasks = new ArrayList<Callable<Integer>>();
            for (int i=0;i<32;i++) tasks.add(() -> request("GET","/api/dishes?size=10",null).statusCode());
            for (var result : executor.invokeAll(tasks)) assertThat(result.get()).isEqualTo(200);
        } finally { executor.shutdownNow(); }
    }
    HttpResponse<String> send(String method, String path, String key, String type, byte[] body) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(15)).header("Content-Type", type);
        if (key != null) request.header("Idempotency-Key", key);
        return HTTP.send(request.method(method, HttpRequest.BodyPublishers.ofByteArray(body)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    HttpResponse<String> multipart(String method, String path, String key, String record, byte[]... files) throws Exception {
        var bytes = new ByteArrayOutputStream();
        var out = new DataOutputStream(bytes);
        if (record != null) {
            out.writeBytes("--testBoundary\r\nContent-Disposition: form-data; name=\"record\"\r\nContent-Type: application/json\r\n\r\n");
            out.write(record.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            out.writeBytes("\r\n");
        }
        String field = method.equals("PUT") ? "file" : "photos";
        for (byte[] file : files) {
            out.writeBytes("--testBoundary\r\nContent-Disposition: form-data; name=\"" + field
                    + "\"; filename=\"photo.png\"\r\nContent-Type: image/png\r\n\r\n");
            out.write(file);
            out.writeBytes("\r\n");
        }
        out.writeBytes("--testBoundary--\r\n");
        return send(method, path, key, "multipart/form-data; boundary=testBoundary", bytes.toByteArray());
    }

    @Test void concurrentMealRetriesChargeOnceAndNeverReviveDeletedMeals() throws Exception {
        long id = dish("盖饭", "10", "清淡").id();
        String body = """
                {"eatenAt":"2020-01-02T12:00:00","mealType":"LUNCH","note":"",
                 "items":[{"dishId":%d,"quantity":1,"paidAmount":10,"comment":""}]}
                """.formatted(id);
        Callable<HttpResponse<String>> submit = () -> send("POST", "/api/meals", "same", "application/json", body.getBytes());
        var pool = Executors.newFixedThreadPool(3);
        try {
            var results = pool.invokeAll(List.of(submit, submit, submit));
            for (var result : results) assertThat(result.get().statusCode()).isEqualTo(201);
            assertThat(insights.monthly(YearMonth.of(2020,1)).totalAmount()).isEqualByComparingTo("10");
            assertThat(results.get(1).get().body()).isEqualTo(results.get(0).get().body());
        } finally { pool.shutdownNow(); }
        assertThat(send("POST", "/api/meals", "same", "application/json",
                body.replace("Amount\":10", "Amount\":15").getBytes()).statusCode()).isEqualTo(409);
        meals.delete(meals.list(null,null,1,1).items().get(0).id());
        assertThat(submit.call().statusCode()).isEqualTo(409);
        user.current.set(2);
        assertThat(submit.call().statusCode()).isEqualTo(201);
        assertThat(meals.list(null,null,1,1).total()).isEqualTo(1);
    }

    String visit() {
        return """
                {"dishName":"  米线 ","eatenAt":"2020-01-02T12:00:00","mealType":"LUNCH","paidAmount":12}
                """;
    }

    @Test void experienceRetriesKeepOnePhotoAndFailedUploadsCanRetry() throws Exception {
        String path = "/api/stalls/" + stallId + "/experiences";
        var image = png().getBytes();
        assertThat(multipart("POST", path, "visit", visit(), image, new byte[]{1}).statusCode()).isEqualTo(400);
        var saved = multipart("POST", path, "visit", visit(), image);
        assertThat(saved.statusCode()).isEqualTo(201);
        assertThat(saved.body()).contains("\"dishReused\":false");
        assertThat(multipart("POST", path, "visit", visit(), image).body()).isEqualTo(saved.body());
        assertThat(multipart("POST", path, "visit", visit(), image, image).statusCode()).isEqualTo(409);
        var all = meals.list(null, null, 1, 10);
        assertThat(all.total()).isEqualTo(1);
        assertThat(experiences.history(all.items().get(0).items().get(0).dishId(),1,10)
                .items().get(0).photos()).hasSize(1);
    }

    @Test void sharedNameReuseIsExplicitAndArchivedDishesStayArchived() throws Exception {
        String path = "/api/stalls/" + stallId + "/experiences";
        var existing = dish("米线","18","酸辣");
        var result = multipart("POST",path,null,visit());
        assertThat(result.statusCode()).isEqualTo(201);
        assertThat(result.body()).contains("\"dishReused\":true");
        assertThat(catalog.dish(existing.id()).price()).isEqualByComparingTo("18");
        catalog.archiveDish(existing.id());
        var blocked = multipart("POST",path,null,visit());
        assertThat(blocked.statusCode()).isEqualTo(409);
        assertThat(blocked.body()).contains("DISH_ARCHIVED");
        assertThat(meals.list(null,null,1,1).total()).isEqualTo(1);
        assertThat(catalog.dish(existing.id()).active()).isFalse();
    }

    @Test void visitPhotosCanBeAddedReplacedAndRemovedWithoutChangingTheMeal() throws Exception {
        var rice = dish("饭","10","清淡");
        var first = experiences.save(stallId,new ExperienceService.Input(rice.id(),null,meal(1).eatenAt(),
                MealType.LUNCH,BigDecimal.TEN,1,null,null,null,null), List.of(png()));
        var saved = meals.create(meal(2,item(rice.id(),"10",5)));
        String path = "/api/meals/" + saved.id() + "/dishes/" + rice.id() + "/photos";
        byte[] image = png().getBytes();
        long otherId = dish("粥","6","清淡").id();
        assertThat(multipart("POST","/api/meals/" + saved.id() + "/dishes/" + otherId + "/photos",
                null,null,image).statusCode()).isEqualTo(404);
        assertThat(multipart("POST",path,null,null,image,new byte[]{1}).statusCode()).isEqualTo(400);
        assertThat(catalog.dish(rice.id()).photoUrl()).isEqualTo(first.photos().get(0));
        assertThat(multipart("POST",path,null,null,image,image).statusCode()).isEqualTo(201);
        var urls = experiences.history(rice.id(),1,10).items().get(0).photos();
        assertThat(urls).hasSize(2);
        String url = urls.get(0);
        assertThat(catalog.dish(rice.id()).photoUrl()).isEqualTo(url);
        var jpeg = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(3,3,BufferedImage.TYPE_INT_RGB),"jpeg",jpeg);
        assertThat(multipart("PUT",url,null,null,jpeg.toByteArray()).statusCode()).isEqualTo(204);
        assertThat(multipart("PUT",url,null,null,new byte[]{1}).statusCode()).isEqualTo(400);
        assertThat(request("GET",url,null).headers().firstValue("Content-Type")).contains("image/jpeg");
        user.current.set(2);
        assertThat(multipart("POST",path,null,null,image).statusCode()).isEqualTo(404);
        assertThat(multipart("PUT",url,null,null,image).statusCode()).isEqualTo(404);
        assertThat(request("DELETE",url,null).statusCode()).isEqualTo(404);
        assertThat(request("GET",url,null).statusCode()).isEqualTo(404);
        user.current.set(1);
        assertThat(request("DELETE",url,null).statusCode()).isEqualTo(204);
        assertThat(catalog.dish(rice.id()).photoUrl()).isEqualTo(urls.get(1));
        assertThat(request("DELETE",urls.get(1),null).statusCode()).isEqualTo(204);
        assertThat(catalog.dish(rice.id()).photoUrl()).isEqualTo(first.photos().get(0));
        assertThat(meals.get(saved.id())).isEqualTo(saved);
    }

    @Test void simultaneousWholeMealEditsNeverMergeTwoDifferentOrders() throws Exception {
        var original = dish("原菜", "10", "清淡");
        var saved = meals.create(meal(1, item(original.id(),"10",null)));
        var orders = new ArrayList<Callable<Meal>>();
        for (int i = 1; i <= 6; i++) {
            var next = dish("新菜" + i, "12", "清淡");
            var input = meal(i, item(next.id(),"12",5));
            orders.add(() -> meals.update(saved.id(), input));
        }
        var pool = Executors.newFixedThreadPool(6);
        try {
            for (var result : pool.invokeAll(orders)) assertThat(result.get().items()).hasSize(1);
            assertThat(meals.get(saved.id()).items()).hasSize(1);
            assertThat(insights.monthly(YearMonth.of(2020,1)).totalAmount()).isEqualByComparingTo("12");
        } finally { pool.shutdownNow(); }
    }

    @Test void historyPagesRespectFiltersTieBreaksAndEmptyPages() {
        long id = dish("炒饭", "8", "清淡").id();
        var other = dish("汤", "2", "清淡");
        var first = meals.create(meal(1,item(id,"8",null),item(other.id(),"2",null)));
        meals.create(meal(1,item(id,"7",null)));
        meals.create(meal(2,item(other.id(),"2",null)));
        var page = meals.list(YearMonth.of(2020,1), id, 2, 1);
        assertThat(page.total()).isEqualTo(2);
        assertThat(page.items()).containsExactly(first);
        assertThat(experiences.history(id,2,1).items().get(0).mealId()).isEqualTo(first.id());
        var empty = meals.list(null,id,Integer.MAX_VALUE,100);
        assertThat(empty.total()).isEqualTo(2);
        assertThat(empty.items()).isEmpty();
    }

    @Test void oversizedPhotoRequestsAreRejectedBeforeWriting() throws Exception {
        String path = "/api/stalls/" + stallId + "/experiences";
        var part = new byte[3 * 1024 * 1024];
        var response = multipart("POST",path,null,visit(),part,part);
        assertThat(response.statusCode()).isEqualTo(413);
        assertThat(response.body()).contains("FILE_TOO_LARGE","6MB");
        assertThat(meals.list(null,null,1,1).total()).isZero();
    }

    @Autowired tools.jackson.databind.ObjectMapper json;

    long merchant(String name) throws Exception {
        var created = request("POST","/api/merchants","{\"name\":\"" + name + "\"}");
        assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
        return json.readTree(created.body()).get("id").asLong();
    }

    String deliveryDish(long id) {
        return """
                {"merchantId":%d,"name":"米线","price":16,"category":"面食","flavors":["微辣"]}
                """.formatted(id);
    }

    @Test void merchantLifecycleIsIndependentOfCampusAndLimitedToCreator() throws Exception {
        long id = merchant("  邻家面馆 ");
        String path = "/api/merchants/" + id;
        assertThat(request("GET","/api/merchants",null).body()).contains("邻家面馆");
        assertThat(request("GET","/api/stalls",null).body()).doesNotContain("邻家面馆");
        assertThat(request("POST","/api/merchants","{\"name\":\"邻家面馆\"}").statusCode()).isEqualTo(409);
        assertThat(request("POST","/api/merchants","{\"name\":\"  \"}").statusCode()).isEqualTo(400);
        String rename = "{\"name\":\"小馆\"}";
        user.current.set(2);
        assertThat(request("GET",path,null).body()).contains("\"editable\":false");
        assertThat(request("PUT",path,rename).statusCode()).isEqualTo(403);
        assertThat(request("DELETE",path,null).statusCode()).isEqualTo(403);
        user.current.set(1);
        assertThat(request("PUT",path,rename).body()).contains("小馆");
        assertThat(request("DELETE",path,null).statusCode()).isEqualTo(204);
        assertThat(request("GET","/api/merchants",null).body()).isEqualTo("[]");
        assertThat(request("POST","/api/dishes",deliveryDish(id)).statusCode()).isEqualTo(400);
        assertThat(request("POST",path+"/restore",null).statusCode()).isEqualTo(204);
        assertThat(request("GET",path,null).body()).contains("\"active\":true");
    }

    @Test void sourceAndMerchantFiltersApplyToBothRecommendationModes() throws Exception {
        dish("米线","9","微辣");
        long id = merchant("东街店");
        var added = request("POST","/api/dishes",deliveryDish(id));
        assertThat(added.statusCode()).as(added.body()).isEqualTo(201);
        assertThat(added.body()).contains("\"source\":\"DELIVERY\"","\"merchantName\":\"东街店\"","\"stallId\":null");
        long food = json.readTree(added.body()).get("id").asLong();
        assertThat(request("GET","/api/dishes",null).body()).contains("\"total\":2");
        assertThat(request("GET","/api/dishes?keyword=%E4%B8%9C%E8%A1%97",null).body()).contains("\"total\":1");
        for (String endpoint : List.of("/api/dishes","/api/recommendations/random","/api/recommendations/personalized")) {
            assertThat(request("GET",endpoint+"?source=DELIVERY",null).body()).contains("东街店").doesNotContain("CANTEEN");
            assertThat(request("GET",endpoint+"?source=CANTEEN",null).body()).contains("CANTEEN").doesNotContain("东街店");
            assertThat(request("GET",endpoint+"?merchantId="+id,null).body()).contains("东街店").doesNotContain("CANTEEN");
            assertThat(request("GET",endpoint+"?source=DELIVERY&stallId="+stallId,null).statusCode()).isEqualTo(400);
        }
        assertThat(request("GET","/api/recommendations/random?source=DELIVERY&maxPrice=10",null).statusCode()).isEqualTo(404);
        catalog.mark(food,new MarkInput(false,true));
        assertThat(request("GET","/api/recommendations/personalized?source=DELIVERY",null).body()).isEqualTo("[]");
        String both = deliveryDish(id).replace("{","{\"stallId\":" + stallId + ",");
        assertThat(request("POST","/api/dishes",both).statusCode()).isEqualTo(400);
        assertThat(request("POST","/api/dishes",deliveryDish(id).replace("merchantId","unknown")).statusCode()).isEqualTo(400);
        assertThat(request("PUT","/api/dishes/"+food,deliveryDish(id).replace("merchantId","stallId")).statusCode()).isEqualTo(400);
        assertThat(request("PUT","/api/dishes/"+food,deliveryDish(id).replace("16","19")).statusCode()).isEqualTo(200);
    }

    @Test void deliveryVisitsReuseWithinMerchantOnlyAndKeepPhotosPrivate() throws Exception {
        long a = merchant("北店"), b = merchant("南店");
        String path = "/api/merchants/" + a + "/experiences";
        var image = png().getBytes();
        var result = multipart("POST",path,"order",visit(),image);
        assertThat(result.statusCode()).as(result.body()).isEqualTo(201);
        assertThat(result.body()).contains("\"dishReused\":false","北店","DELIVERY");
        assertThat(multipart("POST",path,"order",visit(),image).body()).isEqualTo(result.body());
        assertThat(multipart("POST","/api/stalls/"+stallId+"/experiences","order",visit(),image).statusCode()).isEqualTo(409);
        assertThat(multipart("POST",path,null,visit()).body()).contains("\"dishReused\":true");
        String other = "/api/merchants/"+b+"/experiences";
        assertThat(multipart("POST",other,null,visit()).body()).contains("\"dishReused\":false");
        var entry = json.readTree(result.body());
        long food = entry.get("item").get("dishId").asLong();
        String selected = visit().replace("{","{\"dishId\":"+food+",");
        assertThat(multipart("POST",other,null,selected).statusCode()).isEqualTo(400);
        assertThat(multipart("POST","/api/stalls/"+stallId+"/experiences",null,selected).statusCode()).isEqualTo(400);
        assertThat(multipart("POST",path,null,selected).statusCode()).isEqualTo(201);
        user.current.set(2);
        assertThat(request("GET",entry.get("photos").get(0).asString(),null).statusCode()).isEqualTo(404);
        assertThat(request("GET","/api/meals?source=DELIVERY",null).body()).contains("\"total\":0");
        assertThat(request("GET","/api/statistics/monthly?month=2020-01&source=DELIVERY",null).body()).contains("\"mealCount\":0");
    }

    @Test void personalStatisticsSplitMixedMealsByActualPaymentAndSurviveArchive() throws Exception {
        long id = merchant("外卖小铺");
        var response = request("POST","/api/dishes",deliveryDish(id));
        assertThat(response.statusCode()).isEqualTo(201);
        long delivery = json.readTree(response.body()).get("id").asLong();
        long campus = dish("小菜","3","酸").id();
        meals.create(meal(1,item(delivery,"13.50",4),item(campus,"3",5)));
        meals.create(meal(2,item(campus,"6",4)));
        String path = "/api/merchants/"+id;
        assertThat(request("DELETE",path,null).statusCode()).isEqualTo(204);
        assertThat(request("GET","/api/dishes?source=DELIVERY",null).body()).contains("\"total\":0");
        assertThat(request("GET","/api/dishes?source=DELIVERY&includeArchived=true",null).body()).contains("\"available\":false");
        assertThat(request("GET","/api/recommendations/random?source=DELIVERY",null).statusCode()).isEqualTo(404);
        String stats = "/api/statistics/monthly?month=2020-01";
        assertThat(request("GET",stats,null).body()).contains("\"totalAmount\":22.50","\"mealCount\":2");
        assertThat(request("GET",stats+"&source=DELIVERY",null).body()).contains("\"totalAmount\":13.50","\"mealCount\":1");
        assertThat(request("GET",stats+"&source=CANTEEN",null).body()).contains("\"totalAmount\":9.00","\"mealCount\":2");
        assertThat(request("GET","/api/meals?source=DELIVERY",null).body()).contains("\"total\":1","外卖小铺");
        assertThat(request("GET","/api/meals?source=DELIVERY&dishId="+campus,null).body()).contains("\"total\":0");
        assertThat(request("GET","/api/rankings?source=DELIVERY",null).body()).contains("米线").doesNotContain("小菜");
        assertThat(request("POST",path+"/restore",null).statusCode()).isEqualTo(204);
        assertThat(catalog.dish(delivery).available()).isTrue();
    }

    private tools.jackson.databind.JsonNode report(String month) throws Exception {
        var response = request("GET", "/api/statistics/monthly-report?month=" + month, null);
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return json.readTree(response.body());
    }

    @Test void reportComparesActualPaymentsAcrossYearsAndFillsMissingMonths() throws Exception {
        long id = dish("米线","18","清淡").id();
        meals.create(new MealInput(LocalDateTime.of(2019,7,31,23,59),MealType.LUNCH,"",List.of(item(id,"99",null))));
        meals.create(new MealInput(LocalDateTime.of(2019,8,1,0,0),MealType.LUNCH,"",List.of(item(id,"6.50",null))));
        meals.create(new MealInput(LocalDateTime.of(2019,12,31,23,59),MealType.LUNCH,"",List.of(item(id,"20",null))));
        meals.create(meal(1,item(id,"8",null)));
        meals.create(meal(31,item(id,"7",null)));
        meals.create(new MealInput(LocalDateTime.of(2020,2,1,0,0),MealType.LUNCH,"",List.of(item(id,"88",null))));
        var data = report("2020-01");
        assertThat(data.at("/summary/totalAmount").asDouble()).isEqualTo(15);
        assertThat(data.at("/summary/mealCount").asInt()).isEqualTo(2);
        assertThat(data.at("/summary/averagePerMeal").asDouble()).isEqualTo(7.5);
        assertThat(data.at("/summary/days").size()).isEqualTo(31);
        assertThat(data.at("/summary/days/30/amount").asDouble()).isEqualTo(7);
        assertThat(data.get("previousTotal").asDouble()).isEqualTo(20);
        assertThat(data.get("changeAmount").asDouble()).isEqualTo(-5);
        assertThat(data.get("changePercent").asDouble()).isEqualTo(-25);
        assertThat(data.get("trend").size()).isEqualTo(6);
        assertThat(data.at("/trend/0/month").asString()).isEqualTo("2019-08");
        assertThat(data.at("/trend/0/totalAmount").asDouble()).isEqualTo(6.5);
        assertThat(data.at("/trend/1/totalAmount").asDouble()).isZero();
        assertThat(data.at("/trend/5/totalAmount").asDouble()).isEqualTo(15);
    }

    @Test void emptyReportAndLeapMonthHaveNoInventedChangeRate() throws Exception {
        var empty = report("2020-02");
        assertThat(empty.at("/summary/days").size()).isEqualTo(29);
        assertThat(empty.at("/summary/totalAmount").asDouble()).isZero();
        assertThat(empty.get("changePercent").isNull()).isTrue();
        assertThat(empty.at("/sources/0/children").size()).isZero();
        assertThat(empty.at("/sources/1/children").size()).isZero();
        assertThat(request("GET","/api/statistics/monthly-report?month=2020-13",null).statusCode()).isEqualTo(400);
        assertThat(request("GET","/api/statistics/monthly-report",null).statusCode()).isEqualTo(400);
    }

    @Test void reportGroupsActualSpendingBySourceAndLocationEvenForMixedMeals() throws Exception {
        long shop = merchant("北门饭庄");
        var delivery = catalog.createDish(new DishInput(null,"盖饭",BigDecimal.TEN,"饭",List.of(),shop,Source.DELIVERY));
        var soup = catalog.createDish(new DishInput(null,"汤",BigDecimal.ONE,"汤",List.of(),shop,Source.DELIVERY));
        var noodles = catalog.createDish(new DishInput(null,"面",BigDecimal.TEN,"面",List.of(),merchant("面馆"),Source.DELIVERY));
        long campus = dish("米饭","1","清淡").id();
        long otherHall = catalog.createCanteen(new CanteenInput("第二食堂","西区")).id();
        long otherStall = catalog.createStall(new StallInput(otherHall,"家常菜")).id();
        long side = catalog.createDish(new DishInput(otherStall,"青菜",BigDecimal.ONE,"菜",List.of())).id();
        meals.create(meal(1, new MealItemInput(delivery.id(),2,new BigDecimal("24"),null,""),
                item(soup.id(),"6",null), item(campus,"45",null)));
        var last = meals.create(meal(2,item(noodles.id(),"10",null),item(side,"15",null)));
        catalog.setMerchantActive(shop,false);
        catalog.archiveStall(otherStall);
        var data = report("2020-01");
        assertThat(data.at("/summary/mealCount").asInt()).isEqualTo(2);
        assertThat(data.at("/summary/totalAmount").asDouble()).isEqualTo(100);
        assertThat(data.get("changePercent").isNull()).isTrue();
        var outside = data.at("/sources/0");
        assertThat(outside.get("source").asString()).isEqualTo("DELIVERY");
        assertThat(outside.get("sharePercent").asDouble()).isEqualTo(40);
        assertThat(outside.at("/children/0/name").asString()).isEqualTo("北门饭庄");
        assertThat(outside.at("/children/0/amount").asDouble()).isEqualTo(30);
        assertThat(outside.at("/children/0/withinSourcePercent").asDouble()).isEqualTo(75);
        assertThat(outside.at("/children/0/sharePercent").asDouble()).isEqualTo(30);
        assertThat(outside.at("/children/1/withinSourcePercent").asDouble()).isEqualTo(25);
        var hall = data.at("/sources/1");
        assertThat(hall.get("source").asString()).isEqualTo("CANTEEN");
        assertThat(hall.get("sharePercent").asDouble()).isEqualTo(60);
        assertThat(hall.get("children").size()).isEqualTo(2);
        assertThat(hall.at("/children/0/canteenName").asString()).isEqualTo("第一食堂");
        assertThat(hall.at("/children/1/canteenName").asString()).isEqualTo("第二食堂");
        assertThat(hall.at("/children/1/withinSourcePercent").asDouble()).isEqualTo(25);
        user.current.set(2);
        var own = report("2020-01");
        assertThat(own.toString()).doesNotContain("北门饭庄","家常菜");
        assertThat(own.at("/trend/5/totalAmount").asDouble()).isZero();
        user.current.set(1);
        meals.delete(last.id());
        assertThat(report("2020-01").at("/sources/0/children").size()).isEqualTo(1);
    }

    @Test void freeMealsAndSingleSourceDoNotCreateArtificialShares() throws Exception {
        long rice = dish("米饭","1","清淡").id();
        var free = meals.create(meal(3,item(rice,"0",null)));
        var zero = report("2020-01");
        assertThat(zero.at("/summary/mealCount").asInt()).isEqualTo(1);
        assertThat(zero.at("/sources/1/sharePercent").asDouble()).isZero();
        assertThat(zero.at("/sources/1/children/0/withinSourcePercent").asDouble()).isZero();
        meals.update(free.id(),meal(3,item(rice,"1.25",null)));
        var changed = report("2020-01");
        assertThat(changed.at("/sources/1/children/0/sharePercent").asDouble()).isEqualTo(100);
        assertThat(changed.at("/sources/0/sharePercent").asDouble()).isZero();
        assertThat(changed.at("/trend/5/totalAmount").asDouble()).isEqualTo(1.25);
        assertThat(report("2020-02").get("changePercent").asDouble()).isEqualTo(-100);
    }

    HttpResponse<String> request(String method,String path,String body) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+path)).timeout(Duration.ofSeconds(15));
        if (body != null) builder.header("Content-Type","application/json");
        builder.method(method,body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
        return HTTP.send(builder.build(),HttpResponse.BodyHandlers.ofString(java.nio.charset.StandardCharsets.UTF_8));
    }
}
