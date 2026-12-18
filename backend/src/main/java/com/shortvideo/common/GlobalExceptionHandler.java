package com.shortvideo.common;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.dao.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.ErrorResponse;
import org.slf4j.LoggerFactory;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Result<Void>> handle(Exception e) {
        int code = 500;
        String message = "服务异常";
        if (e instanceof BusinessException b) {
            code = b.status;
            message = b.getMessage();
        } else if (e instanceof DuplicateKeyException) {
            code = 409;
            message = "账号或记录已存在";
        } else if (e instanceof MaxUploadSizeExceededException) {
            code = 413;
            message = "文件不能超过 100 MB";
        } else if (e instanceof ErrorResponse error) {
            code = error.getStatusCode().value();
            message = "请求参数、路径或方法错误";
        } else if (e instanceof org.springframework.http.converter.HttpMessageNotReadableException
                || e instanceof org.springframework.beans.TypeMismatchException
                || e instanceof IllegalArgumentException) {
            code = 400;
            message = "参数格式错误";
        }
        if (code >= 500) LoggerFactory.getLogger(getClass()).error("处理请求失败", e);
        return ResponseEntity.status(code).body(new Result<>(code, message, null));
    }
}
