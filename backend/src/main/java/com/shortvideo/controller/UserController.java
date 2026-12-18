package com.shortvideo.controller;

import com.shortvideo.dto.*;
import com.shortvideo.common.Result;
import com.shortvideo.config.SessionUser;
import com.shortvideo.service.UserService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users")
public class UserController {
    private final UserService service;
    private final SessionUser session;

    public UserController(UserService service, SessionUser session) {
        this.service = service;
        this.session = session;
    }

    @PostMapping("/register")
    public Result<?> register(@RequestBody RegisterRequest input) {
        service.register(input);
        return Result.ok();
    }

    @PostMapping("/login")
    public Result<?> login(@RequestBody LoginRequest input) {
        Actor actor = service.login(input);
        session.signIn(actor);
        return Result.ok(actor);
    }

    @PostMapping("/logout")
    public Result<?> logout() {
        session.signOut();
        return Result.ok();
    }

    @GetMapping("/me")
    public Result<?> me() {
        return Result.ok(session.require());
    }

    @PutMapping("/me")
    public Result<?> edit(@RequestBody ProfileRequest input) {
        service.edit(session.id(), input);
        return Result.ok();
    }

    @GetMapping("/{id}")
    public Result<?> profile(@PathVariable long id) {
        return Result.ok(service.profile(id, session.current()));
    }

    @PostMapping("/{id}/follow")
    public Result<?> follow(@PathVariable long id) {
        service.follow(session.id(), id, true);
        return Result.ok();
    }

    @DeleteMapping("/{id}/follow")
    public Result<?> unfollow(@PathVariable long id) {
        service.follow(session.id(), id, false);
        return Result.ok();
    }

    @GetMapping("/{id}/followers")
    public Result<?> followers(@PathVariable long id, @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "12") int size) {
        return Result.ok(service.people(id, true, page, size));
    }

    @GetMapping("/{id}/following")
    public Result<?> following(@PathVariable long id, @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "12") int size) {
        return Result.ok(service.people(id, false, page, size));
    }
}
