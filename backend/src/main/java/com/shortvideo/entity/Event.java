package com.shortvideo.entity;

public record Event(long actorId, long videoId, String kind, String requestId) {}
