package com.shortvideo.controller;

import com.shortvideo.dto.*;
import com.shortvideo.common.Result;
import com.shortvideo.config.SessionUser;
import com.shortvideo.service.StatisticsService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class StatisticsController {
    private final StatisticsService service;
    private final SessionUser session;

    public StatisticsController(StatisticsService service, SessionUser session) {
        this.service = service;
        this.session = session;
    }

    @GetMapping("/statistics/videos/{id}")
    public Result<?> video(@PathVariable long id) {
        return Result.ok(service.video(id));
    }

    @GetMapping("/statistics/users/{id}")
    public Result<?> user(@PathVariable long id) {
        return Result.ok(service.user(id, session.current()));
    }

    @GetMapping("/statistics/platform")
    public Result<?> platform() {
        return Result.ok(service.platform(session.require()));
    }

    @GetMapping("/activities")
    public Result<?> activities(@ModelAttribute ActivityFilter query, @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "12") int size) {
        return Result.ok(service.history(session.require(), query, page, size));
    }

    @GetMapping("/users/me/history")
    public Result<?> history(@ModelAttribute ActivityFilter query, @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "12") int size) {
        Actor actor = session.require();
        var plays = new ActivityFilter(actor.id(), query.videoId(), "PLAY", query.from(), query.to());
        return Result.ok(service.history(actor, plays, page, size));
    }
}
