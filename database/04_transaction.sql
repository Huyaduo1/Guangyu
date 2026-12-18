-- 在刚导入样例的专用测试库运行。使用未被点赞的组合，演示后清理本次临时数据。
SET time_zone='+08:00';
DROP PROCEDURE IF EXISTS clip_demo_tx;
DELIMITER //
CREATE PROCEDURE clip_demo_tx(IN fail_mid BOOLEAN)
BEGIN
 DECLARE EXIT HANDLER FOR SQLEXCEPTION
 BEGIN
   ROLLBACK;
   RESIGNAL;
 END;
 START TRANSACTION;
 SELECT id INTO @locked FROM videos WHERE id=2 AND deleted_at IS NULL FOR UPDATE;
 INSERT INTO reactions(actor_id,video_id,kind) VALUES(4,2,'LIKE');
 IF fail_mid THEN
   BEGIN
     DECLARE EXIT HANDLER FOR SQLSTATE '45000'
     BEGIN
       ROLLBACK;
       SELECT 'rollback' phase,COUNT(*) relations,
        (SELECT COUNT(*) FROM events WHERE actor_id=4 AND video_id=2 AND kind='LIKE') logs
         FROM reactions WHERE actor_id=4 AND video_id=2 AND kind='LIKE';
     END;
     SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='simulated failure between writes';
   END;
 ELSE
   INSERT INTO events(actor_id,video_id,kind) VALUES(4,2,'LIKE');
   SET @demo_event=LAST_INSERT_ID();
   COMMIT;
   SELECT 'commit' phase,COUNT(*) relations,
    (SELECT COUNT(*) FROM events WHERE actor_id=4 AND video_id=2 AND kind='LIKE') logs
     FROM reactions WHERE actor_id=4 AND video_id=2 AND kind='LIKE';
   START TRANSACTION;
   DELETE FROM events WHERE id=@demo_event;
   DELETE FROM reactions WHERE actor_id=4 AND video_id=2 AND kind='LIKE';
   COMMIT;
 END IF;
END//
DELIMITER ;
CALL clip_demo_tx(TRUE);
CALL clip_demo_tx(FALSE);
DROP PROCEDURE clip_demo_tx;
