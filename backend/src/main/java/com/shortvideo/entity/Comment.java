package com.shortvideo.entity;

public record Comment(long actorId, long videoId, String body) {}
