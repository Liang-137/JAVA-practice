package cn.edu.campus.food.bootstrap;

import cn.edu.campus.food.account.AccountService;
import cn.edu.campus.food.repository.FoodRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Component
public class DemoDataInitializer implements CommandLineRunner {
    private final FoodRepository db;
    private final boolean enabled;
    private final AccountService accounts;
    private final ObjectMapper mapper;

    public DemoDataInitializer(FoodRepository db, ObjectMapper mapper, AccountService accounts, @Value("${app.demo-data:true}") boolean enabled) {
        this.db = db;
        this.mapper = mapper;
        this.accounts = accounts;
        this.enabled = enabled;
    }

    @Override
    @Transactional(rollbackFor = IOException.class)
    public void run(String... args) throws IOException {
        if (db.query("SELECT id FROM app_users WHERE id=1", Id.class).isEmpty()) {
            db.update("INSERT INTO app_users(id,display_name) VALUES(1,?)", "本地体验用户");
        }
        accounts.enableLegacy(System.getenv().getOrDefault("CAMPUS_LEGACY_PASSWORD", ""));
        if (!enabled) return;
        String version = "xueyuanlu-v1";
        if (!db.query("SELECT 1 AS id FROM catalog_imports WHERE version=?", Id.class, version).isEmpty()) return;

        // The offline page loads the same JSON array via a classic script under file://.
        var resource = new ClassPathResource("static/prototype/data/campus.js");
        String script = resource.getContentAsString(StandardCharsets.UTF_8);
        String json = script.substring(script.indexOf('['), script.lastIndexOf(']') + 1);
        for (var floor : mapper.readValue(json, CampusFloor[].class)) {
            var matches = db.query("SELECT id FROM canteens WHERE user_id=1 AND name=?", Id.class, floor.canteen());
            long canteenId = matches.isEmpty()
                    ? db.insert("INSERT INTO canteens(user_id,name,location) VALUES(1,?,?)", floor.canteen(), floor.campus())
                    : matches.get(0).id();
            for (String name : floor.stalls()) {
                var existing = db.query("SELECT id FROM stalls WHERE user_id=1 AND canteen_id=? AND name=?",
                        Id.class, canteenId, name);
                if (existing.isEmpty()) {
                    db.update("INSERT INTO stalls(user_id,canteen_id,name,floor_label) VALUES(1,?,?,?)",
                            canteenId, name, floor.floor());
                } else {
                    db.update("UPDATE stalls SET floor_label=? WHERE id=? AND floor_label IS NULL",
                            floor.floor(), existing.get(0).id());
                }
            }
        }
        db.update("INSERT INTO catalog_imports(version) VALUES(?)", version);
    }

    public record Id(long id) {}
    public record CampusFloor(String campus, String canteen, String floor, List<String> stalls) {}
}
