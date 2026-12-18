-- 使用独立临时副本固定行集，仅改变索引，不删除业务表的索引
DROP TEMPORARY TABLE IF EXISTS bench_events;
CREATE TEMPORARY TABLE bench_events ENGINE=InnoDB AS
 SELECT id,actor_id,video_id,kind,happened_at FROM events WHERE id BETWEEN 10001 AND 110000;
ALTER TABLE bench_events ADD PRIMARY KEY(id);
SELECT COUNT(*) total FROM bench_events;
SELECT COUNT(*) hits FROM bench_events WHERE actor_id=10043 AND kind='PLAY'
 AND happened_at>='2025-02-10' AND happened_at<'2025-02-17';
EXPLAIN ANALYZE SELECT id,video_id,happened_at FROM bench_events WHERE actor_id=10043 AND kind='PLAY'
 AND happened_at>='2025-02-10' AND happened_at<'2025-02-17' ORDER BY happened_at DESC;
ALTER TABLE bench_events ADD INDEX ix_watch(actor_id,kind,happened_at);
SELECT COUNT(*) hits FROM bench_events WHERE actor_id=10043 AND kind='PLAY'
 AND happened_at>='2025-02-10' AND happened_at<'2025-02-17';
EXPLAIN ANALYZE SELECT id,video_id,happened_at FROM bench_events WHERE actor_id=10043 AND kind='PLAY'
 AND happened_at>='2025-02-10' AND happened_at<'2025-02-17' ORDER BY happened_at DESC;
DROP TEMPORARY TABLE bench_events;
