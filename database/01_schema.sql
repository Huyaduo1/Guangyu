-- 在自己的 MySQL 服务器中执行，后续脚本也请在 cliplab 库中运行。
CREATE DATABASE IF NOT EXISTS cliplab CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE cliplab;

-- MySQL 8.0.18+，在专用库中执行。已有业务数据保持不变。
SET NAMES utf8mb4;
SET time_zone='+08:00';

-- 1. 用户与管理员。账号唯一，pass_hash 仅保存带盐密码哈希。
CREATE TABLE IF NOT EXISTS users (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 account VARCHAR(32) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
 pass_hash VARCHAR(128) NOT NULL,
 nickname VARCHAR(32) NOT NULL,
 bio VARCHAR(240) NOT NULL DEFAULT '',
 is_admin BOOLEAN NOT NULL DEFAULT 0,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 CHECK (is_admin IN (0,1)),
 CHECK (CHAR_LENGTH(TRIM(nickname))>0)
) ENGINE=InnoDB;

-- 2. 视频分类。一个分类可以包含多个视频。
CREATE TABLE IF NOT EXISTS categories (
 id INT PRIMARY KEY,
 name VARCHAR(24) NOT NULL UNIQUE
) ENGINE=InnoDB;

-- 3. 作品。author_id 指向上传者，deleted_at 为 NULL 表示公开。
CREATE TABLE IF NOT EXISTS videos (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 author_id BIGINT NOT NULL,
 category_id INT NOT NULL,
 title VARCHAR(100) NOT NULL,
 intro VARCHAR(600) NOT NULL DEFAULT '',
 filename VARCHAR(120) NOT NULL,
 published_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 deleted_at DATETIME(6),
 FOREIGN KEY(author_id) REFERENCES users(id),
 FOREIGN KEY(category_id) REFERENCES categories(id),
 CHECK (CHAR_LENGTH(TRIM(title))>0),
 CHECK (deleted_at IS NULL OR deleted_at>=published_at),
 INDEX ix_feed(deleted_at,published_at,id),
 INDEX ix_author(author_id,deleted_at,published_at),
 INDEX ix_category(category_id,deleted_at,published_at)
) ENGINE=InnoDB;

-- 4. 关注区间。actor_id 关注 target_id，取消关注时填写 ended_at。唯一索引只限制当前有效的关系。
CREATE TABLE IF NOT EXISTS follows (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 actor_id BIGINT NOT NULL,
 target_id BIGINT NOT NULL,
 started_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 ended_at DATETIME(6),
 active TINYINT GENERATED ALWAYS AS (IF(ended_at IS NULL,1,NULL)) STORED,
 UNIQUE KEY uq_active(actor_id,target_id,active),
 INDEX ix_fan(target_id,ended_at),
 FOREIGN KEY(actor_id) REFERENCES users(id),
 FOREIGN KEY(target_id) REFERENCES users(id),
 CHECK(actor_id<>target_id),
 CHECK(ended_at IS NULL OR ended_at>=started_at)
) ENGINE=InnoDB;

-- 5. 当前点赞与收藏。同一用户可以同时点赞和收藏同一视频，每种关系只保留一行。
CREATE TABLE IF NOT EXISTS reactions (
 actor_id BIGINT NOT NULL,
 video_id BIGINT NOT NULL,
 kind VARCHAR(16) NOT NULL,
 since_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 PRIMARY KEY(actor_id,video_id,kind),
 INDEX ix_received(video_id,kind),
 FOREIGN KEY(actor_id) REFERENCES users(id),
 FOREIGN KEY(video_id) REFERENCES videos(id),
 CHECK(kind IN ('LIKE','SAVE'))
) ENGINE=InnoDB;

-- 6. 视频操作历史。播放和转发使用 request_id 防止重试重复计数，取消点赞和收藏也追加历史。
CREATE TABLE IF NOT EXISTS events (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 actor_id BIGINT NOT NULL,
 video_id BIGINT NOT NULL,
 kind VARCHAR(16) NOT NULL,
 request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin,
 happened_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(actor_id) REFERENCES users(id),
 FOREIGN KEY(video_id) REFERENCES videos(id),
 CHECK(kind IN ('PLAY','SHARE','LIKE','UNLIKE','SAVE','UNSAVE')),
 CHECK((kind IN ('PLAY','SHARE') AND request_id IS NOT NULL AND CHAR_LENGTH(TRIM(request_id))>0)
 OR (kind NOT IN ('PLAY','SHARE') AND request_id IS NULL)),
 UNIQUE KEY uq_retry(actor_id,kind,request_id),
 INDEX ix_watch(actor_id,kind,happened_at),
 INDEX ix_video(video_id,kind,actor_id),
 INDEX ix_period(kind,happened_at,video_id)
) ENGINE=InnoDB;

-- 7. 评论。正文不能全为空白，删除只修改 deleted_at。
CREATE TABLE IF NOT EXISTS comments (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 actor_id BIGINT NOT NULL,
 video_id BIGINT NOT NULL,
 body VARCHAR(500) NOT NULL,
 created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 deleted_at DATETIME(6),
 FOREIGN KEY(actor_id) REFERENCES users(id),
 FOREIGN KEY(video_id) REFERENCES videos(id),
 CHECK (REGEXP_LIKE(body,'[^[:space:]]')),
 CHECK (deleted_at IS NULL OR deleted_at>=created_at),
 INDEX ix_comments(video_id,deleted_at,created_at,id),
 INDEX ix_mine(actor_id,created_at)
) ENGINE=InnoDB;

-- 8. 视频统计视图。每个标量子查询只统计一种事实，避免把评论数和播放数相乘
CREATE OR REPLACE VIEW video_stats AS
SELECT v.id video_id,
 (SELECT COUNT(*) FROM reactions r WHERE r.video_id=v.id AND kind='LIKE') likes,
 (SELECT COUNT(*) FROM reactions r WHERE r.video_id=v.id AND kind='SAVE') saves,
 (SELECT COUNT(*) FROM events e WHERE e.video_id=v.id AND kind='SHARE') shares,
 (SELECT COUNT(*) FROM events e WHERE e.video_id=v.id AND kind='PLAY') plays,
 (SELECT COUNT(DISTINCT actor_id) FROM events e WHERE e.video_id=v.id AND kind='PLAY') viewers,
 (SELECT COUNT(*) FROM comments c WHERE c.video_id=v.id AND deleted_at IS NULL) comments
FROM videos v;

-- 9. 行为时间线。合并视频操作、评论和关注的发生及撤销记录。
CREATE OR REPLACE VIEW activity AS
 SELECT id ref_id,actor_id,video_id,CAST(NULL AS SIGNED) target_id,kind,happened_at,CAST(NULL AS CHAR(500)) body FROM events
 UNION ALL SELECT id,actor_id,video_id,NULL,'COMMENT',created_at,body FROM comments
 UNION ALL SELECT id,actor_id,video_id,NULL,'DELETE_COMMENT',deleted_at,body FROM comments WHERE deleted_at IS NOT NULL
 UNION ALL SELECT id,actor_id,NULL,target_id,'FOLLOW',started_at,NULL FROM follows
 UNION ALL SELECT id,actor_id,NULL,target_id,'UNFOLLOW',ended_at,NULL FROM follows WHERE ended_at IS NOT NULL;

-- 10. 核验。应显示 7 张基本表和 2 个视图。
SHOW FULL TABLES FROM cliplab;
SELECT TABLE_TYPE, COUNT(*) AS object_count
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'cliplab'
GROUP BY TABLE_TYPE;
