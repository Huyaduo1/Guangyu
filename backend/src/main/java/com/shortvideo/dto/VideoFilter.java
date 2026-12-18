package com.shortvideo.dto;

public record VideoFilter(String keyword, Long authorId, Integer categoryId, String sort, String filter) {}
