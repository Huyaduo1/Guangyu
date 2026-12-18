package com.shortvideo.service;

import com.shortvideo.dto.*;
import com.shortvideo.entity.*;
import com.shortvideo.common.*;
import java.util.*;

public interface UserService {
    void register(RegisterRequest input);
    Actor login(LoginRequest input);
    Map<String, Object> profile(long id, Actor viewer);
    void edit(long actor, ProfileRequest input);
    void follow(long actor, long target, boolean enabled);
    Page<Map<String, Object>> people(long id, boolean fans, int page, int size);
}
