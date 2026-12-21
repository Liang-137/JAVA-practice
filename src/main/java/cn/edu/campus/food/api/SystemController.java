package cn.edu.campus.food.api;

import cn.edu.campus.food.service.AccountService;
import cn.edu.campus.food.service.AccountService.Profile;
import cn.edu.campus.food.service.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class SystemController {
    private final CurrentUser user;
    private final AccountService accounts;

    public SystemController(CurrentUser user, AccountService accounts) {
        this.user = user;
        this.accounts = accounts;
    }

    public record Credentials(@NotBlank @Size(max=40) String username, @NotBlank @Size(max=128) String password) {}

    @GetMapping("/health") public Map<String,String> health() { return Map.of("status", "UP", "application", "food-diary"); }
    @GetMapping("/me") public Profile me() { return accounts.profile(user.id()); }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    public Profile register(@Valid @RequestBody Credentials input, HttpServletRequest request) {
        return signIn(accounts.register(input.username(), input.password()), request);
    }

    @PostMapping("/auth/login")
    public Profile login(@Valid @RequestBody Credentials input, HttpServletRequest request) {
        return signIn(accounts.login(input.username(), input.password()), request);
    }

    private Profile signIn(Profile profile, HttpServletRequest request) {
        logout(request);
        request.getSession(true).setAttribute("accountId", profile.id());
        return profile;
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session != null) session.invalidate();
    }
}
