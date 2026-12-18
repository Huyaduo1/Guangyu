package com.shortvideo.mapper;

import com.shortvideo.entity.*;
import com.shortvideo.dto.*;
import java.util.*;
import org.apache.ibatis.annotations.Param;

public interface VideoMapper {
    List<Category> categories();
    Integer category(@Param("id") int id);
    Video lock(@Param("id") long id);
    String filename(@Param("id") long id);
    int publish(@Param("author") long author, @Param("category") int category, @Param("title") String title, @Param("intro") String intro, @Param("file") String file);
    long lastId();
    int edit(@Param("id") long id, @Param("title") String title, @Param("intro") String intro);
    int remove(@Param("id") long id);
    List<Map<String, Object>> find(@Param("id") Long id, @Param("me") Long me, @Param("q") VideoFilter q, @Param("offset") int offset, @Param("limit") int limit);
}
