package com.shortvideo.entity;

import java.time.LocalDateTime;

public record User(long id, String account, @com.fasterxml.jackson.annotation.JsonIgnore String passHash, String nickname, String bio, boolean admin, LocalDateTime createdAt) {}
