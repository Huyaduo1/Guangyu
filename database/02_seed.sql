USE cliplab;
SET NAMES utf8mb4;
SET time_zone='+08:00';
START TRANSACTION;
INSERT INTO categories VALUES (1,'自然'),(2,'城市'),(3,'动画'),(4,'生活'),(5,'音乐'),(6,'知识')
ON DUPLICATE KEY UPDATE id=categories.id;
SET @fresh=(SELECT COUNT(*)=0 FROM users);
-- 四个样例账号只用于展示，密码字段使用不可登录的占位值。
-- 通过网页注册自己的普通账号。如需管理员权限，按 backend/README.md 单独执行授权语句。
INSERT INTO users(id,account,pass_hash,nickname,bio,is_admin) VALUES
(1,'admin','!disabled','管理员','平台数据管理',1),
(2,'luna','!disabled','林知夏','收藏日出和晚霞。',0),
(3,'mori','!disabled','山野来信','用镜头记下沿途的风景。',0),
(4,'echo','!disabled','阿澈','动画与数字艺术爱好者。',0)
ON DUPLICATE KEY UPDATE id=users.id;
UPDATE users SET created_at=NOW()-INTERVAL 10 DAY WHERE id IN (1,2,3,4) AND @fresh;
INSERT INTO videos(id,author_id,category_id,title,intro,filename,published_at,deleted_at) VALUES
(1,2,1,'橘子海，日落之前','落日、海浪与归航的帆船。','sunset.mp4',NOW()-INTERVAL 1 HOUR,NULL),
(2,3,1,'一封来自雪山的信','在薄雾散去之前，等一束光。','alpine.mp4',NOW()-INTERVAL 3 HOUR,NULL),
(3,4,2,'午夜霓虹列车','穿过这座不眠的城市。','city.mp4',NOW()-INTERVAL 5 HOUR,NULL),
(4,3,1,'风吹过绿色山谷','沿着山丘，气球向远方飞去。','hills.mp4',NOW()-INTERVAL 1 DAY,NULL),
(5,4,3,'星际漫游 · 引力','行星与它的星环。','orbit.mp4',NOW()-INTERVAL 2 DAY,NULL),
(6,2,3,'水母的蓝色梦境','潜入深海，听一段无声的故事。','ocean.mp4',NOW()-INTERVAL 3 DAY,NULL),
(7,2,1,'已删除样例','仅供核验历史','sunset.mp4',NOW()-INTERVAL 4 DAY,NOW()-INTERVAL 2 DAY)
ON DUPLICATE KEY UPDATE id=videos.id;
-- 自动初始化仅在空库执行，重复运行也不恢复用户已撤销的状态
SET @seed=(SELECT COUNT(*)=0 FROM events);
INSERT INTO events(id,actor_id,video_id,kind,request_id,happened_at) VALUES
(1,3,1,'PLAY','p1',NOW()-INTERVAL 40 MINUTE),(2,3,1,'PLAY','p2',NOW()-INTERVAL 39 MINUTE),
(3,3,1,'LIKE',NULL,NOW()-INTERVAL 38 MINUTE),(4,3,1,'UNLIKE',NULL,NOW()-INTERVAL 37 MINUTE),
(5,3,1,'LIKE',NULL,NOW()-INTERVAL 36 MINUTE),(6,3,1,'SAVE',NULL,NOW()-INTERVAL 35 MINUTE),
(7,3,1,'SHARE','s1',NOW()-INTERVAL 34 MINUTE),(8,4,1,'PLAY','p3',NOW()-INTERVAL 32 MINUTE),
(9,2,2,'PLAY','p4',NOW()-INTERVAL 2 HOUR),(10,4,7,'PLAY','p5',NOW()-INTERVAL 3 DAY),
(11,2,3,'PLAY','p6',NOW()-INTERVAL 4 HOUR),(12,4,4,'PLAY','p7',NOW()-INTERVAL 7 HOUR),
(13,3,5,'PLAY','p8',NOW()-INTERVAL 1 DAY),(14,2,6,'PLAY','p9',NOW()-INTERVAL 2 DAY),
(15,3,6,'PLAY','p10',NOW()-INTERVAL 2 DAY)
ON DUPLICATE KEY UPDATE id=events.id;
INSERT INTO events(actor_id,video_id,kind,request_id) VALUES(3,1,'SHARE','s1') ON DUPLICATE KEY UPDATE id=events.id;
INSERT INTO reactions SELECT 3,1,kind,happened_at FROM events WHERE id IN (5,6) AND @seed;
INSERT INTO follows(id,actor_id,target_id,started_at,ended_at) VALUES
(1,3,2,NOW()-INTERVAL 2 DAY,NOW()-INTERVAL 1 DAY),(2,3,2,NOW()-INTERVAL 1 HOUR,NULL)
ON DUPLICATE KEY UPDATE id=follows.id;
INSERT INTO comments(id,actor_id,video_id,body,created_at,deleted_at) VALUES
(1,3,1,'好喜欢海面的光。',NOW()-INTERVAL 20 MINUTE,NULL),
(2,4,1,'留一条删除测试',NOW()-INTERVAL 15 MINUTE,NOW()-INTERVAL 10 MINUTE)
ON DUPLICATE KEY UPDATE id=comments.id;
COMMIT;

SELECT * FROM video_stats WHERE video_id = 1;
