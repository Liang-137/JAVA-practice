package cn.edu.campus.food.account;

import cn.edu.campus.food.error.BusinessException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class SessionConfig implements WebMvcConfigurer {
    private final CurrentUser user;
    public SessionConfig(CurrentUser user) { this.user = user; }

    @Override public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                response.setHeader("Cache-Control", "no-store");
                String origin = request.getHeader("Origin");
                if (origin != null && !request.getMethod().equals("GET")
                        && !origin.equals(request.getScheme() + "://" + request.getHeader("Host"))) {
                    throw new BusinessException(HttpStatus.FORBIDDEN, "ORIGIN", "请从本站提交");
                }
                String path = request.getServletPath();
                if (!path.equals("/api/health") && !path.startsWith("/api/auth/")) {
                    long id = user.id();
                    String expected = request.getHeader("X-Account-Id");
                    if (expected != null && !expected.equals(Long.toString(id))) {
                        throw new BusinessException(HttpStatus.UNAUTHORIZED, "ACCOUNT_CHANGED", "登录账号已切换");
                    }
                }
                return true;
            }
        }).addPathPatterns("/api/**");
    }
}
