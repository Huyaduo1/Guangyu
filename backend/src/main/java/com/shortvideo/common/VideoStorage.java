package com.shortvideo.common;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.springframework.core.io.*;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.support.*;
import org.springframework.web.multipart.MultipartFile;
import static com.shortvideo.common.BusinessException.check;

@Component
public class VideoStorage {
    private final Path directory;
    public VideoStorage(@Value("${video.directory}") String path) {
        directory = Path.of(path).toAbsolutePath().normalize();
    }

    public Resource load(String name) {
        check(name.matches("[A-Za-z0-9_-]+\\.(mp4|webm)"), 404, "文件名无效");
        Path file = directory.resolve(name);
        check(Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS), 404, "媒体文件不存在");
        return new FileSystemResource(file);
    }

    public String save(MultipartFile file) {
        check(!file.isEmpty() && file.getSize() <= 100L * 1024 * 1024, 400, "文件大小无效");
        try (var in = file.getInputStream()) {
            byte[] head = in.readNBytes(12);
            check(head.length == 12, 400, "文件不完整");
            boolean mp4 = new String(head, 4, 4, java.nio.charset.StandardCharsets.US_ASCII).equals("ftyp");
            check(mp4 || HexFormat.of().formatHex(head, 0, 4).equals("1a45dfa3"), 400, "需要 MP4 或 WebM 文件");
            String name = UUID.randomUUID() + (mp4 ? ".mp4" : ".webm");
            Files.createDirectories(directory);
            Path dest = directory.resolve(name);
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCompletion(int status) {
                    if (status == STATUS_ROLLED_BACK) {
                        try { Files.deleteIfExists(dest); }
                        catch (IOException ex) {
                            org.slf4j.LoggerFactory.getLogger(VideoStorage.class).warn("文件清理失败 {}", dest, ex);
                        }
                    }
                }
            });
            try (var out = Files.newOutputStream(dest, StandardOpenOption.CREATE_NEW)) {
                out.write(head);
                in.transferTo(out);
            }
            return name;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
