package com.shortvideo.mapper;

import com.shortvideo.entity.*;
import com.shortvideo.dto.*;
import java.util.*;
import org.apache.ibatis.annotations.Param;

public interface StatisticsMapper {
    Map<String, Object> video(@Param("id") long id);
    List<Map<String, Object>> actions(@Param("id") long id);
    Map<String, Object> platform();
    List<Map<String, Object>> history(@Param("q") ActivityFilter q, @Param("offset") int offset, @Param("limit") int limit);
}
