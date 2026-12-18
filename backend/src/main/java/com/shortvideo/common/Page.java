package com.shortvideo.common;

import java.util.List;
import static com.shortvideo.common.BusinessException.check;

public record Page<T>(int page, int size, boolean hasNext, List<T> items) {
    public static int offset(int page, int size) {
        check(page >= 1 && page <= 1000000 && size >= 1 && size <= 100, 400, "分页参数无效");
        return (page - 1) * size;
    }
    // 多取一行用于判断是否存在下一页，避免对行为视图反复 COUNT。
    public static <T> Page<T> of(int page, int size, List<T> rows) {
        return new Page<>(page, size, rows.size() > size, rows.subList(0, Math.min(rows.size(), size)));
    }
}
