package com.shortvideo.controller;

import com.shortvideo.dto.*;
import com.shortvideo.common.Result;
import com.shortvideo.config.SessionUser;
import com.shortvideo.service.VideoService;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.core.io.Resource;
import org.springframework.http.*;

@RestController
@RequestMapping("/api")
public class VideoController {
    private final VideoService service;
    private final SessionUser session;

    public VideoController(VideoService service, SessionUser session) {
        this.service = service;
        this.session = session;
    }

    @GetMapping("/categories")
    public Result<?> categories() {
        return Result.ok(service.categories());
    }

    @GetMapping("/videos")
    public Result<?> list(@ModelAttribute VideoFilter query, @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "12") int size) {
        return Result.ok(service.find(query, session.current(), page, size));
    }

    @GetMapping("/videos/{id}")
    public Result<?> detail(@PathVariable long id) {
        return Result.ok(service.detail(id, session.current()));
    }

    @GetMapping("/videos/{id}/media")
    public ResponseEntity<Resource> media(@PathVariable long id) {
        Resource resource = service.media(id);
        String type = resource.getFilename().endsWith(".mp4") ? "video/mp4" : "video/webm";
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(type)).body(resource);
    }

    @PostMapping("/videos")
    public Result<?> publish(@RequestParam MultipartFile file, @RequestParam int categoryId,
                             @RequestParam String title, @RequestParam(defaultValue = "") String intro) {
        return Result.ok(service.publish(session.id(), categoryId, new VideoRequest(title, intro), file));
    }

    @PutMapping("/videos/{id}")
    public Result<?> edit(@PathVariable long id, @RequestBody VideoRequest input) {
        service.edit(session.id(), id, input);
        return Result.ok();
    }

    @DeleteMapping("/videos/{id}")
    public Result<?> remove(@PathVariable long id) {
        service.remove(session.id(), id);
        return Result.ok();
    }
}
