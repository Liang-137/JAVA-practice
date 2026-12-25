package cn.edu.campus.food.meal;

import cn.edu.campus.food.account.CurrentUser;
import cn.edu.campus.food.error.BusinessException;
import cn.edu.campus.food.model.Models.Source;
import cn.edu.campus.food.model.Requests.MealInput;
import cn.edu.campus.food.repository.FoodRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;

@Component
public class MealSubmissions {
    public record Saved(String fingerprint, Long mealId, Long dishId, Boolean dishReused) {}
    public record Owner(long id) {}
    public record Request(String key, String fingerprint, Saved previous) {}

    private final FoodRepository db;
    private final CurrentUser user;
    private final ObjectMapper mapper;

    public MealSubmissions(FoodRepository db, CurrentUser user, ObjectMapper mapper) {
        this.db = db;
        this.user = user;
        this.mapper = mapper;
    }

    private static MessageDigest digest() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    Request begin(String key, MealInput input) {
        return lookup(key, digest().digest(mapper.writeValueAsBytes(input)));
    }

    Request begin(String key, Source source, long originId, ExperienceService.Input input, List<MultipartFile> photos) throws IOException {
        var fields = source == Source.CANTEEN ? List.of(originId, input) : List.of(source, originId, input);
        return withPhotos(key, fields, photos);
    }

    Request begin(String key, ExperienceService.Receipt receipt, List<MultipartFile> photos) throws IOException {
        return withPhotos(key, List.of("receipt", receipt), photos);
    }

    private Request withPhotos(String key, Object fields, List<MultipartFile> photos) throws IOException {
        var hash = digest();
        hash.update(digest().digest(mapper.writeValueAsBytes(fields)));
        for (var photo : photos) hash.update(digest().digest(photo.getBytes()));
        return lookup(key, hash.digest());
    }

    private Request lookup(String key, byte[] hash) {
        if (!key.matches("[A-Za-z0-9._:-]{1,128}")) throw BusinessException.invalid("提交编号格式不正确");
        var fingerprint = HexFormat.of().formatHex(hash);
        db.require("SELECT id FROM app_users WHERE id=? FOR UPDATE", Owner.class, "账号", user.id());
        var saved = db.query("""
                SELECT fingerprint,meal_id,dish_id,dish_reused FROM meal_submissions
                WHERE user_id=? AND request_key=?
                """, Saved.class, user.id(), key).stream().findFirst().orElse(null);
        if (saved != null && (!saved.fingerprint().equals(fingerprint) || saved.mealId() == null)) {
            throw conflict();
        }
        return new Request(key, fingerprint, saved);
    }

    static BusinessException conflict() {
        return new BusinessException(HttpStatus.CONFLICT, "SUBMISSION_CONFLICT", "该提交编号已使用，请核对食记后再提交");
    }

    void complete(Request request, long mealId, Long dishId, Boolean reused) {
        db.update("""
                INSERT INTO meal_submissions(user_id,request_key,fingerprint,meal_id,dish_id,dish_reused)
                VALUES(?,?,?,?,?,?)
                """, user.id(), request.key(), request.fingerprint(), mealId, dishId, reused);
    }
}
