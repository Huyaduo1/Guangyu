package com.shortvideo.service.impl;

import com.shortvideo.service.VideoService;
import com.shortvideo.dto.*;
import com.shortvideo.entity.*;
import com.shortvideo.common.*;
import java.util.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.core.io.Resource;
import com.shortvideo.mapper.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shortvideo.common.BusinessException.check;
import static com.shortvideo.common.BusinessException.text;

@Service
public class VideoServiceImpl implements VideoService {
    private final VideoMapper videos;
    private final VideoStorage storage;

    public VideoServiceImpl(VideoMapper videos, VideoStorage storage) {
        this.videos = videos;
        this.storage = storage;
    }

    private void requireOwner(long actor, long id) {
        Video video = videos.lock(id);
        check(video != null, 404, "作品不存在或已删除");
        check(video.authorId() == actor, 403, "只能管理自己的作品");
    }

    @Override
    public List<Category> categories() {
        return videos.categories();
    }

    @Override
    public Page<Map<String, Object>> find(VideoFilter query, Actor viewer, int page, int size) {
        check(query.sort() == null || Set.of("asc", "desc").contains(query.sort()), 400, "排序参数无效");
        if (query.filter() != null) {
            check(Set.of("liked", "saved", "following").contains(query.filter()), 400, "筛选类型无效");
            check(viewer != null, 401, "请先登录");
        }
        return Page.of(page, size, videos.find(null, viewer == null ? null : viewer.id(),
                query, Page.offset(page, size), size + 1));
    }

    @Override
    public Map<String, Object> detail(long id, Actor viewer) {
        var rows = videos.find(id, viewer == null ? null : viewer.id(), null, 0, 1);
        check(!rows.isEmpty(), 404, "作品不存在或已删除");
        return rows.get(0);
    }

    @Override
    public Resource media(long id) {
        String file = videos.filename(id);
        check(file != null, 404, "作品不存在或已删除");
        return storage.load(file);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public long publish(long actor, int category, VideoRequest input, MultipartFile file) {
        String title = text(input.title(), 100, true);
        String intro = text(input.intro(), 600, false);
        check(videos.category(category) != null, 400, "无效的分类");
        String name = storage.save(file);
        videos.publish(actor, category, title, intro, name);
        return videos.lastId();
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void edit(long actor, long id, VideoRequest input) {
        requireOwner(actor, id);
        videos.edit(id, text(input.title(), 100, true), text(input.intro(), 600, false));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void remove(long actor, long id) {
        requireOwner(actor, id);
        videos.remove(id);
    }
}
