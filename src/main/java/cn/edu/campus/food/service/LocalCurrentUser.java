package cn.edu.campus.food.service;

import cn.edu.campus.food.support.BusinessException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class LocalCurrentUser implements CurrentUser {
    private final HttpServletRequest request;
    public LocalCurrentUser(HttpServletRequest request) { this.request = request; }

    @Override public long id() {
        if (request.getAttribute("accountId") instanceof Long id) return id;
        var session = request.getSession(false);
        if (session == null || !(session.getAttribute("accountId") instanceof Long id)) {
            throw new BusinessException(HttpStatus.UNAUTHORIZED, "LOGIN_REQUIRED", "请先登录");
        }
        request.setAttribute("accountId", id);
        return id;
    }
}
