package com.shortvideo.entity;

import java.time.LocalDateTime;

public record Video(long id, long authorId, int categoryId, String title, String intro, String filename, LocalDateTime publishedAt, LocalDateTime deletedAt) {}
