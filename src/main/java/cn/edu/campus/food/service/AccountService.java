package cn.edu.campus.food.service;

import cn.edu.campus.food.repository.FoodRepository;
import cn.edu.campus.food.support.BusinessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;

@Service
public class AccountService {
    public record Profile(long id, String displayName) {}
    public record Account(long id, String displayName, String passwordHash) {}
    private final FoodRepository db;
    private final SecureRandom random = new SecureRandom();

    public AccountService(FoodRepository db) { this.db = db; }

    public Profile profile(long id) {
        return db.require("SELECT id,display_name FROM app_users WHERE id=?", Profile.class, "账号", id);
    }

    public Profile register(String name, String password) {
        String display = name.strip();
        String key = display.toLowerCase(Locale.ROOT);
        if (!display.matches("[\\p{L}\\p{N}_-]{2,32}") || key.equals("legacy")) {
            throw BusinessException.invalid("用户名需为 2 至 32 位中文、字母、数字、下划线或短横线，legacy 为保留账号");
        }
        try {
            long id = db.insert("INSERT INTO app_users(id,username,display_name,password_hash) VALUES(NEXT VALUE FOR account_ids,?,?,?)",
                    key, display, encode(password));
            return new Profile(id, display);
        } catch (DuplicateKeyException ex) {
            throw new BusinessException(HttpStatus.CONFLICT, "USERNAME_TAKEN", "用户名已被使用");
        }
    }

    public void enableLegacy(String password) {
        if (!password.isBlank()) {
            db.update("UPDATE app_users SET username='legacy',password_hash=? WHERE id=1 AND password_hash IS NULL", encode(password));
        }
    }

    public Profile login(String name, String password) {
        var matches = db.query("SELECT id,display_name,password_hash FROM app_users WHERE username=?",
                Account.class, name.strip().toLowerCase(Locale.ROOT));
        if (!matches.isEmpty()) {
            var account = matches.get(0);
            String[] parts = account.passwordHash().split(":");
            byte[] salt = Base64.getDecoder().decode(parts[0]);
            if (MessageDigest.isEqual(Base64.getDecoder().decode(parts[1]), derive(password, salt))) {
                return new Profile(account.id(), account.displayName());
            }
        }
        throw new BusinessException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS", "用户名或密码错误");
    }

    private String encode(String password) {
        if (password.isBlank() || password.length() < 8 || password.length() > 128) {
            throw BusinessException.invalid("密码长度应为 8 至 128 位");
        }
        byte[] salt = new byte[16];
        random.nextBytes(salt);
        var encoder = Base64.getEncoder();
        return encoder.encodeToString(salt) + ":" + encoder.encodeToString(derive(password, salt));
    }

    private byte[] derive(String password, byte[] salt) {
        var spec = new PBEKeySpec(password.toCharArray(), salt, 600000, 256);
        try {
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException(ex);
        } finally {
            spec.clearPassword();
        }
    }
}
