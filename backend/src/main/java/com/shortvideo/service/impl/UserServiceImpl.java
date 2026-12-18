package com.shortvideo.service.impl;

import com.shortvideo.service.UserService;
import com.shortvideo.dto.*;
import com.shortvideo.entity.*;
import com.shortvideo.common.*;
import java.util.*;
import com.shortvideo.mapper.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shortvideo.common.BusinessException.check;
import static com.shortvideo.common.BusinessException.text;

@Service
public class UserServiceImpl implements UserService {
    private final UserMapper users;

    public UserServiceImpl(UserMapper users) {
        this.users = users;
    }

    @Override
    public void register(RegisterRequest input) {
        String account = text(input.account(), 32, true);
        check(account.matches("[a-zA-Z0-9_]{3,32}"), 400, "账号需为 3 至 32 位字母、数字或下划线");
        users.register(account, Passwords.encode(input.password()), text(input.nickname(), 32, true));
    }

    @Override
    public Actor login(LoginRequest input) {
        User user = users.credentials(text(input.account(), 32, true));
        check(user != null && Passwords.matches(input.password(), user.passHash()), 401, "账号或密码错误");
        return new Actor(user.id(), user.admin());
    }

    @Override
    public Map<String, Object> profile(long id, Actor viewer) {
        var row = users.profile(id, viewer == null ? null : viewer.id());
        check(row != null, 404, "用户不存在");
        return row;
    }

    @Override
    public void edit(long actor, ProfileRequest input) {
        users.edit(actor, text(input.nickname(), 32, true), text(input.bio(), 240, false));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void follow(long actor, long target, boolean enabled) {
        check(actor != target, 400, "不能关注自己");
        check(users.lockUser(target) != null, 404, "用户不存在");
        Long active = users.activeFollow(actor, target);
        if (enabled && active == null) users.follow(new Follow(actor, target, null, null));
        if (!enabled && active != null) users.unfollow(active);
    }

    @Override
    public Page<Map<String, Object>> people(long id, boolean fans, int page, int size) {
        return Page.of(page, size, users.people(id, fans, Page.offset(page, size), size + 1));
    }
}
