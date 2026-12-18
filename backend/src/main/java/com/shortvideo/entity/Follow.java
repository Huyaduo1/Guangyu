package com.shortvideo.entity;

import java.time.LocalDateTime;

public record Follow(long actorId, long targetId, LocalDateTime startedAt, LocalDateTime endedAt) {}
