package cn.edu.campus.food.bootstrap;

import java.util.List;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Upgrade the original H2 integer columns without rewriting existing scores. */
@Component
public class RatingMigration implements CommandLineRunner {
    private final JdbcTemplate db;

    public RatingMigration(JdbcTemplate db) { this.db = db; }

    @Override public void run(String... args) {
        for (String column : List.of("TASTE", "VALUE_SCORE", "PORTION", "RECOMMENDATION")) {
            // H2 generates different names for inline constraints in each database.
            var oldChecks = db.queryForList("""
                SELECT c.constraint_name FROM information_schema.table_constraints t
                JOIN information_schema.check_constraints c USING (constraint_schema, constraint_name)
                WHERE t.table_schema = CURRENT_SCHEMA AND t.table_name = 'MEAL_ITEMS'
                  AND c.check_clause = ?
                """, String.class, "\"" + column + "\" BETWEEN 1 AND 5");
            if (oldChecks.isEmpty()) continue;
            db.execute("ALTER TABLE meal_items ALTER COLUMN " + column + " DECIMAL(2,1)");
            db.execute("ALTER TABLE meal_items ADD CONSTRAINT IF NOT EXISTS stars_" + column
                    + " CHECK (" + column + " BETWEEN 0.5 AND 5 AND MOD(" + column + ",0.5)=0)");
            for (String name : oldChecks) db.execute("ALTER TABLE meal_items DROP CONSTRAINT \"" + name + "\"");
        }
    }
}
