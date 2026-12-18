package com.shortvideo.dto;

import java.time.LocalDateTime;

public record ActivityFilter(Long userId, Long videoId, String kind, LocalDateTime from, LocalDateTime to) {}
