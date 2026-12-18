package com.shortvideo.common;

public class BusinessException extends RuntimeException {
    public final int status;
    public BusinessException(int status, String message) {
        super(message);
        this.status = status;
    }
    public static void check(boolean condition, int status, String message) {
        if (!condition) throw new BusinessException(status, message);
    }
    public static String text(String value, int max, boolean required) {
        String s = value == null ? "" : value.strip();
        check(!required || !s.matches("(?U)\\s*"), 400, "必填内容不能为空");
        check(s.length() <= max, 400, "内容长度超过 " + max);
        return s;
    }
}
