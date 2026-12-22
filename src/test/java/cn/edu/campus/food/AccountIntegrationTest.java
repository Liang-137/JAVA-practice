package cn.edu.campus.food;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.net.CookieManager;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:accounts;DB_CLOSE_DELAY=-1", "logging.file.name=./target/accounts.log"
})
class AccountIntegrationTest {
    @LocalServerPort int port;

    private HttpClient browser() {
        return HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .proxy(HttpClient.Builder.NO_PROXY).connectTimeout(Duration.ofSeconds(5))
                .cookieHandler(new CookieManager()).build();
    }

    private String call(HttpClient browser, String method, String path, String body, int status) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/" + path))
                .timeout(Duration.ofSeconds(15)).header("Content-Type", "application/json")
                .method(method, HttpRequest.BodyPublishers.ofString(body)).build();
        var result = browser.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(result.statusCode()).as(path + " " + result.body()).isEqualTo(status);
        return result.body();
    }

    @Test void twoSessionsShareOneDishAndKeepPersonalDataSeparate() throws Exception {
        var a = browser();
        var b = browser();
        String first = """
                {"username":"小王","password":"test-example-A"}
                """;
        String second = """
                {"username":"小李","password":"test-example-B"}
                """;
        call(a, "GET", "meals", "", 401);
        call(a, "POST", "auth/register", first, 201);
        call(b, "POST", "auth/register", first, 409);
        call(b, "POST", "auth/register", second, 201);
        call(a, "POST", "dishes", """
                {"stallId":1,"name":"拉面","price":15,"category":"面食","flavors":["微辣"]}
                """, 201);
        call(a, "PUT", "dishes/1/marks", """
                {"favorite":true,"avoided":false}
                """, 200);
        String meal = """
                {"eatenAt":"2020-01-01T12:00:00","mealType":"LUNCH","note":"private",
                 "items":[{"dishId":1,"quantity":1,"paidAmount":15,"comment":"good",
                 "rating":{"taste":5,"valueScore":5,"portion":5,"recommendation":5}}]}
                """;
        call(a, "POST", "meals", meal, 201);
        assertThat(call(b, "GET", "dishes/1", "", 200)).contains("拉面", "\"favorite\":false", "\"score\":null");
        call(b, "DELETE", "dishes/1", "", 403);
        call(b, "GET", "meals/1", "", 404);
        call(b, "DELETE", "meals/1", "", 404);
        assertThat(call(b, "GET", "rankings", "", 200)).isEqualTo("[]");
        assertThat(call(b, "GET", "statistics/monthly?month=2020-01", "", 200)).contains("\"mealCount\":0");
        call(b, "POST", "meals", meal.replace(":5", ":3").replace(":15", ":12"), 201);
        assertThat(call(b, "GET", "dishes/1", "", 200)).contains("\"score\":3");
        assertThat(call(a, "GET", "dishes/1", "", 200)).contains("\"score\":5", "\"favorite\":true");
        call(a, "POST", "auth/logout", "", 204);
        call(a, "GET", "me", "", 401);
        call(a, "POST", "auth/login", first.replace("example-A", "example-X"), 401);
        call(a, "POST", "auth/login", first, 200);
        assertThat(call(a, "GET", "meals", "", 200)).contains("\"total\":1");
    }
}
