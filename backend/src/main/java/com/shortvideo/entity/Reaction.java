package com.shortvideo.entity;

public record Reaction(long actorId, long videoId, String kind) {}
