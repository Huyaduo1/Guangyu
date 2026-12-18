package com.shortvideo.config;

import com.shortvideo.dto.Actor;
import com.shortvideo.common.BusinessException;
import jakarta.servlet.http.*;
import org.springframework.stereotype.Component;

@Component
public class SessionUser {
    private final HttpServletRequest request;
    public SessionUser(HttpServletRequest request) { this.request = request; }

    public void signIn(Actor actor) {
        signOut();
        request.getSession(true).setAttribute("actor", actor);
    }
    public void signOut() {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
    }
    public Actor current() {
        HttpSession session = request.getSession(false);
        return session == null ? null : (Actor) session.getAttribute("actor");
    }
    public Actor require() {
        Actor actor = current();
        if (actor == null) throw new BusinessException(401, "请先登录");
        return actor;
    }
    public long id() { return require().id(); }
}
