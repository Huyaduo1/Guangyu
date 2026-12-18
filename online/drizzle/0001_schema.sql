CREATE TABLE users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 account TEXT NOT NULL COLLATE NOCASE UNIQUE,
 nickname TEXT NOT NULL,
 bio TEXT NOT NULL DEFAULT '',
 pass_hash TEXT,
 is_admin INTEGER NOT NULL DEFAULT 0 CHECK(is_admin IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f','now','+8 hours'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX only_owner ON users(is_admin) WHERE is_admin=1;
--> statement-breakpoint
CREATE TABLE sessions (
 digest TEXT PRIMARY KEY, actor_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX session_expiry ON sessions(expires);
--> statement-breakpoint
CREATE TABLE attempts (
 subject TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX attempt_expiry ON attempts(expires);
--> statement-breakpoint
CREATE TABLE categories(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TABLE videos (
 id INTEGER PRIMARY KEY AUTOINCREMENT, author_id INTEGER NOT NULL REFERENCES users(id),
 category_id INTEGER NOT NULL REFERENCES categories(id), title TEXT NOT NULL,
 intro TEXT NOT NULL DEFAULT '', filename TEXT NOT NULL, bytes INTEGER NOT NULL DEFAULT 0,
 published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f','now','+8 hours')), deleted_at TEXT
);
--> statement-breakpoint
CREATE INDEX feed ON videos(deleted_at,published_at,id);
--> statement-breakpoint
CREATE INDEX authors ON videos(author_id,deleted_at,published_at);
--> statement-breakpoint
CREATE INDEX topic ON videos(category_id,deleted_at,published_at);
--> statement-breakpoint
CREATE TABLE follows (
 id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL REFERENCES users(id),
 target_id INTEGER NOT NULL REFERENCES users(id),started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f','now','+8 hours')),ended_at TEXT,
 CHECK(actor_id<>target_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX active_pair ON follows(actor_id,target_id) WHERE ended_at IS NULL;
--> statement-breakpoint
CREATE INDEX fans ON follows(target_id,ended_at);
--> statement-breakpoint
CREATE TABLE reactions (
 actor_id INTEGER NOT NULL REFERENCES users(id),video_id INTEGER NOT NULL REFERENCES videos(id),
 kind TEXT NOT NULL CHECK(kind IN('LIKE','SAVE')),since_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f','now','+8 hours')),PRIMARY KEY(actor_id,video_id,kind)
);
--> statement-breakpoint
CREATE INDEX received ON reactions(video_id,kind);
--> statement-breakpoint
CREATE TABLE events (
 id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL REFERENCES users(id),video_id INTEGER NOT NULL REFERENCES videos(id),
 kind TEXT NOT NULL CHECK(kind IN ('PLAY','SHARE','LIKE','UNLIKE','SAVE','UNSAVE')),
 request_id TEXT,happened_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f','now','+8 hours')),UNIQUE(actor_id,kind,request_id)
);
--> statement-breakpoint
CREATE INDEX watch ON events(actor_id,kind,happened_at);
--> statement-breakpoint
CREATE INDEX watched ON events(video_id,kind,actor_id);
--> statement-breakpoint
CREATE TABLE comments (
 id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL REFERENCES users(id),video_id INTEGER NOT NULL REFERENCES videos(id),
 body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f','now','+8 hours')),deleted_at TEXT
);
--> statement-breakpoint
CREATE INDEX discussion ON comments(video_id,deleted_at,created_at,id);
--> statement-breakpoint
CREATE INDEX mine ON comments(actor_id,created_at);
--> statement-breakpoint
CREATE VIEW video_stats AS SELECT v.id video_id,
 (SELECT COUNT(*) FROM reactions r WHERE r.video_id=v.id AND kind='LIKE') likes,
 (SELECT COUNT(*) FROM reactions r WHERE r.video_id=v.id AND kind='SAVE') saves,
 (SELECT COUNT(*) FROM events e WHERE e.video_id=v.id AND kind='SHARE') shares,
 (SELECT COUNT(*) FROM events e WHERE e.video_id=v.id AND kind='PLAY') plays,
 (SELECT COUNT(DISTINCT actor_id) FROM events e WHERE e.video_id=v.id AND kind='PLAY') viewers,
 (SELECT COUNT(*) FROM comments c WHERE c.video_id=v.id AND deleted_at IS NULL) comments
FROM videos v;
--> statement-breakpoint
CREATE VIEW activity AS
 SELECT id ref_id,actor_id,video_id,NULL target_id,kind,happened_at,NULL body FROM events
 UNION ALL SELECT id,actor_id,video_id,NULL,'COMMENT',created_at,body FROM comments
 UNION ALL SELECT id,actor_id,video_id,NULL,'DELETE_COMMENT',deleted_at,body FROM comments WHERE deleted_at IS NOT NULL
 UNION ALL SELECT id,actor_id,NULL,target_id,'FOLLOW',started_at,NULL FROM follows
 UNION ALL SELECT id,actor_id,NULL,target_id,'UNFOLLOW',ended_at,NULL FROM follows;
--> statement-breakpoint
CREATE TABLE rollout (id INTEGER PRIMARY KEY CHECK(id=1), ready INTEGER NOT NULL DEFAULT 0);
