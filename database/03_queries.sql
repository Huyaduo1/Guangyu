-- 新库先执行 01、02。时间区间采用左闭右开，便于相邻区间拼接。
SET time_zone='+08:00';
SET @u=3, @v=1, @lo=CURRENT_DATE-INTERVAL 7 DAY, @hi=CURRENT_DATE+INTERVAL 1 DAY;
-- 1. 用户行为时间线，含撤销动作与已删除作品
SELECT a.ref_id,a.kind,a.happened_at,v.id video_id,v.title,u.nickname author,a.body
FROM activity a JOIN videos v ON v.id=a.video_id JOIN users u ON u.id=v.author_id
WHERE a.actor_id=@u AND a.happened_at>=@lo AND a.happened_at<@hi
ORDER BY a.happened_at,a.ref_id;
-- 2. 视频统计，原始样例的六项结果依次为 1、1、1、3、2、1
SELECT * FROM video_stats WHERE video_id=@v;
-- 3. 播放前三名，平局时编号小者优先，含零播放作品
SELECT v.id,v.title,COUNT(e.id) plays FROM videos v LEFT JOIN events e
 ON e.video_id=v.id AND e.kind='PLAY' AND e.happened_at>=@lo AND e.happened_at<@hi
WHERE v.deleted_at IS NULL GROUP BY v.id,v.title ORDER BY plays DESC,v.id LIMIT 3;
-- 4. 每个有播放的自然日的播放次数和去重人数
SELECT DATE(happened_at) day_at,COUNT(*) plays,COUNT(DISTINCT actor_id) viewers
FROM events WHERE kind='PLAY' AND happened_at>=@lo AND happened_at<@hi
GROUP BY DATE(happened_at) ORDER BY day_at;
-- 5. 含今天的七个自然日，至少三天有观看
SELECT u.id,u.nickname,COUNT(DISTINCT DATE(e.happened_at)) days_active
FROM events e JOIN users u ON u.id=e.actor_id WHERE e.kind='PLAY'
AND e.happened_at>=CURRENT_DATE-INTERVAL 6 DAY AND e.happened_at<CURRENT_DATE+INTERVAL 1 DAY
GROUP BY u.id,u.nickname HAVING days_active>=3 ORDER BY u.id;
-- 6. 近七个自然日新作及同期播放。包含已删作品和近期零发布作者。
SELECT u.id,u.nickname,COUNT(DISTINCT v.id) new_works,COUNT(e.id) plays
FROM users u LEFT JOIN videos v ON v.author_id=u.id
 AND v.published_at>=CURRENT_DATE-INTERVAL 6 DAY AND v.published_at<CURRENT_DATE+INTERVAL 1 DAY
LEFT JOIN events e ON e.video_id=v.id AND e.kind='PLAY'
 AND e.happened_at>=CURRENT_DATE-INTERVAL 6 DAY AND e.happened_at<CURRENT_DATE+INTERVAL 1 DAY
WHERE EXISTS (SELECT 1 FROM videos old WHERE old.author_id=u.id)
GROUP BY u.id,u.nickname ORDER BY u.id;
-- 7. 选做，窗口函数按分类对公开作品排名
SELECT v.category_id,v.id,v.title,s.plays,
 ROW_NUMBER() OVER(PARTITION BY v.category_id ORDER BY s.plays DESC,v.id) position_in_category
FROM videos v JOIN video_stats s ON s.video_id=v.id WHERE v.deleted_at IS NULL ORDER BY v.category_id,position_in_category;
