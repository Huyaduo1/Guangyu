package com.shortvideo.mapper;

import com.shortvideo.entity.*;

import java.util.*;
import org.apache.ibatis.annotations.Param;

public interface InteractionMapper {
    Long reaction(Reaction value);
    int add(Reaction value);
    int cancel(Reaction value);
    int record(Event value);
    Map<String, Object> recorded(Event value);
    int comment(Comment value);
    long lastId();
    int deleteComment(@Param("id") long id, @Param("actor") long actor);
    List<Map<String, Object>> comments(@Param("id") long id, @Param("offset") int offset, @Param("limit") int limit);
}
