package com.shortvideo.service.impl;

import com.shortvideo.service.InteractionService;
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
public class InteractionServiceImpl implements InteractionService {
    private final InteractionMapper interactions;
    private final VideoMapper videos;

    public InteractionServiceImpl(InteractionMapper interactions, VideoMapper videos) {
        this.interactions = interactions;
        this.videos = videos;
    }

    // 与作品删除共用同一行锁，检查通过后才允许写入互动。
    private void lockVisible(long video) {
        check(videos.lock(video) != null, 404, "作品不存在或已删除");
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void react(long actor, long video, String kind, boolean enabled) {
        check("LIKE".equals(kind) || "SAVE".equals(kind), 400, "无效的互动类型");
        lockVisible(video);
        Reaction relation = new Reaction(actor, video, kind);
        boolean exists = interactions.reaction(relation) != null;
        if (enabled == exists) return;
        if (enabled) interactions.add(relation);
        else interactions.cancel(relation);
        interactions.record(new Event(actor, video, enabled ? kind : "UN" + kind, null));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> record(long actor, long video, String kind, String requestId) {
        check("PLAY".equals(kind) || "SHARE".equals(kind), 400, "无效的事件类型");
        check(requestId != null && requestId.matches("[a-zA-Z0-9_-]{1,64}"), 400, "请求编号格式错误");
        lockVisible(video);
        Event event = new Event(actor, video, kind, requestId);
        interactions.record(event);
        var row = interactions.recorded(event);
        check(((Number) row.get("videoId")).longValue() == video, 409, "请求编号已用于其他作品");
        return row;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public long comment(long actor, long video, CommentRequest input) {
        String body = text(input.body(), 500, true);
        lockVisible(video);
        interactions.comment(new Comment(actor, video, body));
        return interactions.lastId();
    }

    @Override
    public void deleteComment(long actor, long id) {
        check(interactions.deleteComment(id, actor) == 1, 403, "只能删除自己的有效评论");
    }

    @Override
    public Page<Map<String, Object>> comments(long video, int page, int size) {
        return Page.of(page, size, interactions.comments(video, Page.offset(page, size), size + 1));
    }
}
