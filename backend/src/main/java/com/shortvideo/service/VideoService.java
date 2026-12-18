package com.shortvideo.service;

import com.shortvideo.dto.*;
import com.shortvideo.entity.*;
import com.shortvideo.common.*;
import java.util.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.core.io.Resource;

public interface VideoService {
    List<Category> categories();
    Page<Map<String, Object>> find(VideoFilter query, Actor viewer, int page, int size);
    Map<String, Object> detail(long id, Actor viewer);
    Resource media(long id);
    long publish(long actor, int category, VideoRequest input, MultipartFile file);
    void edit(long actor, long id, VideoRequest input);
    void remove(long actor, long id);
}
