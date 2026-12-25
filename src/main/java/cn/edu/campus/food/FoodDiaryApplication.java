package cn.edu.campus.food;

import java.util.TimeZone;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class FoodDiaryApplication {
    public static void main(String[] args) {
        // Match campusDate() for local timestamps, validation and daily recommendations.
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Shanghai"));
        SpringApplication.run(FoodDiaryApplication.class, args);
    }
}
