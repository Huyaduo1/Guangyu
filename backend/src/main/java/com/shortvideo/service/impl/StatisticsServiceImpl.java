package com.shortvideo.service.impl;

import com.shortvideo.service.StatisticsService;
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
public class StatisticsServiceImpl implements StatisticsService {
    private final StatisticsMapper statistics;
    private final UserMapper users;

    public StatisticsServiceImpl(StatisticsMapper statistics, UserMapper users) {
        this.statistics = statistics;
        this.users = users;
    }

    @Override
    public Map<String, Object> video(long id) {
        var result = statistics.video(id);
        check(result != null, 404, "作品不存在或已删除");
        return result;
    }

    @Override
    public Map<String, Object> user(long id, Actor viewer) {
        var result = users.profile(id, viewer == null ? null : viewer.id());
        check(result != null, 404, "用户不存在");
        if (viewer != null && (viewer.admin() || viewer.id() == id)) {
            result.put("actions", statistics.actions(id));
        }
        return result;
    }

    @Override
    public Map<String, Object> platform(Actor viewer) {
        check(viewer.admin(), 403, "仅管理员可以查看全站统计");
        return statistics.platform();
    }

    @Override
    public Page<Map<String, Object>> history(Actor viewer, ActivityFilter input, int page, int size) {
        Long user = input.userId();
        if (!viewer.admin()) {
            check(user == null || user == viewer.id(), 403, "无权查询他人行为");
            user = viewer.id();
        }
        check(input.kind() == null || Set.of("PLAY", "SHARE", "LIKE", "UNLIKE", "SAVE", "UNSAVE",
                "COMMENT", "DELETE_COMMENT", "FOLLOW", "UNFOLLOW").contains(input.kind()), 400, "行为类型无效");
        check(input.from() == null || input.to() == null || input.from().isBefore(input.to()), 400, "时间范围错误");
        var query = new ActivityFilter(user, input.videoId(), input.kind(), input.from(), input.to());
        return Page.of(page, size, statistics.history(query, Page.offset(page, size), size + 1));
    }
}
