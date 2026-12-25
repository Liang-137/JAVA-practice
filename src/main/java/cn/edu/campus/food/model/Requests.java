package cn.edu.campus.food.model;

import cn.edu.campus.food.model.Models.Source;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public final class Requests {
    private Requests() { }

    public record CanteenInput(@NotBlank @Size(max = 80) String name,
                               @NotNull @Size(max = 200) String location) { }
    public record StallInput(@Positive long canteenId, @NotBlank @Size(max = 80) String name) { }
    public record MerchantInput(@NotBlank @Size(max = 80) String name) { }
    public record DishInput(@Positive Long stallId, @NotBlank @Size(max = 80) String name,
                            @NotNull @DecimalMin("0.00") @DecimalMax("999999.99")
                            @Digits(integer = 6, fraction = 2) BigDecimal price,
                            @NotBlank @Size(max = 30) String category,
                            @NotNull @Size(max = 8) List<@NotBlank @Size(max = 30)
                            @Pattern(regexp = "[^,]+", message = "口味标签不能包含逗号") String> flavors,
                            @Positive Long merchantId, Source source) {
        public DishInput(long stallId, String name, BigDecimal price, String category, List<String> flavors) {
            this(stallId, name, price, category, flavors, null, Source.CANTEEN);
        }
    }
    public record MarkInput(@NotNull Boolean favorite, @NotNull Boolean avoided) { }
    public record RatingInput(Double taste, Double valueScore, Double portion, Double recommendation) {
        @AssertTrue(message = "评分须在 0.5 至 5 星之间，以半星为单位")
        public boolean isValidRating() {
            return validStar(taste) && validStar(valueScore) && validStar(portion) && validStar(recommendation);
        }
        private static boolean validStar(Double value) {
            return value != null && value >= 0.5 && value <= 5 && value % 0.5 == 0;
        }
    }
    public record MealItemInput(@Positive long dishId, @Min(1) @Max(100) int quantity,
                                @NotNull @DecimalMin("0.00") @DecimalMax("999999.99")
                                @Digits(integer = 6, fraction = 2) BigDecimal paidAmount,
                                @Valid RatingInput rating,
                                @NotNull @Size(max = 1000) String comment) { }
    public record MealInput(@NotNull @PastOrPresent LocalDateTime eatenAt,
                            @NotNull MealType mealType, @NotNull @Size(max = 1000) String note,
                            @NotEmpty @Size(max = 30) List<@NotNull @Valid MealItemInput> items) { }
    public enum MealType { BREAKFAST, LUNCH, DINNER, SNACK }
}
