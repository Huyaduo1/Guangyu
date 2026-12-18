# 光屿 · 短视频影廊
特别感谢晨风，QQ:1693957824

光屿支持按分类浏览、检索作品、播放、发布、关注、点赞、收藏、评论、转发与查看历史。管理员可以按时间、作品和用户查询行为。前端使用 Vue 3，支持深浅主题、键盘切换和手机布局。

| 目录 | 用途 |
| --- | --- |
| [frontend](frontend/) | 本地版的 Vue 客户端 |
| [backend](backend/) | Spring Boot、MyBatis 与媒体接口 |
| [database](database/) | MySQL 建表、演示数据、查询、事务与性能实验 |
| [online](online/) | 可独立运行的云端版本，含 Vue 前端、Worker、D1 迁移、R2 媒体存储适配与集成测试 |

本地和云端分别维护账号、视频、活动记录与存储。修改一端不会自动同步到另一端。仓库保留六个本地演示样片和云端作品元数据。真实上传文件、个人资料、口令、站长链接及数据库快照不纳入 Git。

## 启动本地版

1. 使用 MySQL 8 的独立开发库，依次执行 [建表脚本](database/01_schema.sql) 和 [示例数据](database/02_seed.sql)。脚本会使用 cliplab 库。演示作者的密码已禁用，请在网站内创建个人账号。
2. 复制 `backend/config/application.yml.example` 为同目录下的 `application.yml`，填入本机专用数据库连接。用 JDK 21 在 backend 目录执行 `mvn test` 和 `mvn spring-boot:run`。
3. 用 Node.js 24 在 frontend 目录执行 `npm ci` 和 `npm run dev`，打开 [本地前端](http://127.0.0.1:5173/)。开发服务器把 API 转发到本机 8080。

管理员的本地授权方法见 [后端说明](backend/README.md)。数据库性能实验请另建实验库。

## 云端版自测

在 online 目录使用 Node.js 24 运行以下命令。

```sh
npm ci
npm run build
node test-worker.mjs
```

测试会用内存 SQLite 和对象存储模拟器验证登录、权限、上传、分段播放、评论和互动，不需要部署账号。安装带 libx264 的 FFmpeg 后，可运行 `node test-worker.mjs --preview`，访问 [隔离预览](http://127.0.0.1:18744/)。预览邀请码为连续 48 个小写 a，仅适用于本机测试。关闭预览后测试数据消失。

## 云端配置

复制 `online/hosting.example.json` 到 `online/.openai/hosting.json`，替换为自己新建的项目 ID。构建输出包含 `dist/server/index.js`。部署时应用 `drizzle` 下的有序迁移，将 D1 绑定为 `DB`、R2 绑定为 `BUCKET`。通过托管平台的密钥设置提供四个彼此独立的高熵随机值，推荐分别使用 24 个随机字节的十六进制表示。

| 变量 | 用途 |
| --- | --- |
| GATE_KEY | 普通邀请，更新会使已签发的访问通行证失效 |
| OWNER_KEY | 用于首次注册唯一站长，单独保管 |
| PASSWORD_PEPPER | 登录校验所需的服务端密钥，应妥善备份，直接替换会影响已注册用户 |
| INGEST_KEY | 初始化演示内容的独立凭据 |

邀请链接使用站点路径 `/invite#join=<邀请码>`。只有验证过邀请的浏览器可以访问作品和注册。持有普通邀请的人可再次转发链接，请按需更换。站长邀请首次注册后即不可再用，之后从普通邀请链接登录。单条上传上限 30 MiB，账号累计上限 300 MiB，包含逻辑删除的作品。

新环境应先初始化内容再开放邀请。受保护的导入请求通过 `x-gallery-import` 请求头携带 INGEST_KEY，首先 POST `/api/import` 初始化分类与只读作者，然后按 `worker/catalog.json` 的 ID 向 `/api/import/<id>` PUT 对应 MP4 原始字节。服务端校验 SHA-256 并自动关联重复作品。GET `/api/import` 查看已导入编号。所有作品导入完成后 POST `/api/import/finish` 永久关闭该库的写入导入入口。完整素材另行保管，仅体验六个演示样片时，可在首次构建前把目录清单的 videos 数组限定为 ID 1 至 6。不要将真实密钥提交到仓库或放进前端。
