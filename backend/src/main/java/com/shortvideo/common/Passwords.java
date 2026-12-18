package com.shortvideo.common;

import java.security.*;
import java.util.HexFormat;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import static com.shortvideo.common.BusinessException.check;

// 与 database/02_seed.sql 一致，保存十六进制盐值和派生密钥。
public final class Passwords {
    private static final HexFormat HEX = HexFormat.of();
    private static final SecureRandom RANDOM = new SecureRandom();

    public static String encode(String password) {
        check(password != null && !password.isBlank() && password.length() >= 8
                && password.length() <= 128, 400, "密码应为 8 至 128 位");
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return HEX.formatHex(salt) + "$" + HEX.formatHex(derive(password, salt));
    }
    public static boolean matches(String password, String stored) {
        if (password == null || password.length() > 128 || stored == null
                || !stored.matches("[0-9a-f]{32}[$][0-9a-f]{64}")) return false;
        return MessageDigest.isEqual(derive(password, HEX.parseHex(stored.substring(0, 32))),
                HEX.parseHex(stored.substring(33)));
    }
    private static byte[] derive(String password, byte[] salt) {
        var spec = new PBEKeySpec(password.toCharArray(), salt, 600000, 256);
        try {
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        } finally { spec.clearPassword(); }
    }
}
