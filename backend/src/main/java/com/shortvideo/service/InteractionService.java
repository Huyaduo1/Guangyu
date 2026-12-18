package com.shortvideo.service;

import com.shortvideo.dto.*;
import com.shortvideo.entity.*;
import com.shortvideo.common.*;
import java.util.*;

public interface InteractionService {
    void react(long actor, long video, String kind, boolean enabled);
    Map<String, Object> record(long actor, long video, String kind, String requestId);
    long comment(long actor, long video, CommentRequest input);
    void deleteComment(long actor, long id);
    Page<Map<String, Object>> comments(long video, int page, int size);
}
