package com.shortvideo.controller;

import com.shortvideo.dto.*;
import com.shortvideo.common.Result;
import com.shortvideo.config.SessionUser;
import com.shortvideo.service.InteractionService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class InteractionController {
    private final InteractionService service;
    private final SessionUser session;

    public InteractionController(InteractionService service, SessionUser session) {
        this.service = service;
        this.session = session;
    }

    @PostMapping("/videos/{id}/like")
    public Result<?> like(@PathVariable long id) {
        service.react(session.id(), id, "LIKE", true);
        return Result.ok();
    }

    @DeleteMapping("/videos/{id}/like")
    public Result<?> unlike(@PathVariable long id) {
        service.react(session.id(), id, "LIKE", false);
        return Result.ok();
    }

    @PostMapping("/videos/{id}/favorite")
    public Result<?> favorite(@PathVariable long id) {
        service.react(session.id(), id, "SAVE", true);
        return Result.ok();
    }

    @DeleteMapping("/videos/{id}/favorite")
    public Result<?> unfavorite(@PathVariable long id) {
        service.react(session.id(), id, "SAVE", false);
        return Result.ok();
    }

    @PostMapping("/videos/{id}/play")
    public Result<?> play(@PathVariable long id, @RequestHeader("Idempotency-Key") String key) {
        return Result.ok(service.record(session.id(), id, "PLAY", key));
    }

    @PostMapping("/videos/{id}/share")
    public Result<?> share(@PathVariable long id, @RequestHeader("Idempotency-Key") String key) {
        return Result.ok(service.record(session.id(), id, "SHARE", key));
    }

    @GetMapping("/videos/{id}/comments")
    public Result<?> comments(@PathVariable long id, @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "12") int size) {
        return Result.ok(service.comments(id, page, size));
    }

    @PostMapping("/videos/{id}/comments")
    public Result<?> comment(@PathVariable long id, @RequestBody CommentRequest input) {
        return Result.ok(service.comment(session.id(), id, input));
    }

    @DeleteMapping("/comments/{id}")
    public Result<?> deleteComment(@PathVariable long id) {
        service.deleteComment(session.id(), id);
        return Result.ok();
    }
}
