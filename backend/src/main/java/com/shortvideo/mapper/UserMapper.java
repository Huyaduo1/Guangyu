package com.shortvideo.mapper;

import com.shortvideo.entity.*;

import java.util.*;
import org.apache.ibatis.annotations.Param;

public interface UserMapper {
    User credentials(@Param("account") String account);
    int register(@Param("account") String account, @Param("hash") String hash, @Param("nickname") String nickname);
    int edit(@Param("id") long id, @Param("nickname") String nickname, @Param("bio") String bio);
    Map<String, Object> profile(@Param("id") long id, @Param("me") Long me);
    Long lockUser(@Param("id") long id);
    Long activeFollow(@Param("actor") long actor, @Param("target") long target);
    int follow(Follow value);
    int unfollow(@Param("id") long id);
    List<Map<String, Object>> people(@Param("id") long id, @Param("fans") boolean fans, @Param("offset") int offset, @Param("limit") int limit);
}
