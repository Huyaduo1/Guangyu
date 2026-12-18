package com.shortvideo.service;

import com.shortvideo.dto.*;
import com.shortvideo.entity.*;
import com.shortvideo.common.*;
import java.util.*;

public interface StatisticsService {
    Map<String, Object> video(long id);
    Map<String, Object> user(long id, Actor viewer);
    Map<String, Object> platform(Actor viewer);
    Page<Map<String, Object>> history(Actor viewer, ActivityFilter input, int page, int size);
}
