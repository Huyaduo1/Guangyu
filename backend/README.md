# 短视频数据管理系统 · 后端

这是独立的 Maven 工程，在 IntelliJ IDEA 中打开本目录的 pom.xml，选择 JDK 17。使用 Spring Boot 4.1.2、Spring MVC、MyBatis、MySQL Connector/J。没有前端、内嵌数据库、自动建表逻辑或数据库连接参数。

## 构建与运行边界

在 backend 目录执行 `mvn test` 可在没有数据库时运行测试，首次获取依赖需要网络。`mvn package` 生成 target/shortvideo-backend.jar。测试使用模拟数据源，验证 Spring 上下文、XML 映射、动态 SQL、请求与业务逻辑。

正常运行 Application.main 或 `java -jar target/shortvideo-backend.jar` 前，需要运行环境提供已有的 Spring DataSource。复制 config/application.yml.example 为 config/application.yml 后填写自己的连接信息。未提供数据源时，应用会在启动阶段报错。数据库契约对应同级 database 目录下的 01_schema.sql 和 02_seed.sql。接口默认端口 8080。

## 本地数据库和账号

在全新的本地 MySQL 8.0 实例或空的 `cliplab` 库中依次执行 [01_schema.sql](../database/01_schema.sql) 和 [02_seed.sql](../database/02_seed.sql)。仓库提供六段样片，启动 Java 时将工作目录设为 `backend`。性能实验脚本只能用于单独的实验库。

四个样例账号的密码字段均为不可登录的占位值，保留它们是为了关联样片和互动记录。按[前端说明](../frontend/README.md)在网页注册自己的普通账号。使用 IDEA 的 `requests.http` 时，在本地 `backend/http-client.private.env.json` 的同一个环境下设置 `account` 与 `password`，选择该环境后再发送登录请求。此配置和 `backend/config/application.yml` 仅保留在本机。

## 本地管理员授权

这一步只用于自己管理的本地演示数据库。先用新注册的账号登录，通过 `GET /api/users/me` 查看自己的编号。确认账号和编号后，使用有权限的数据库连接单独执行下面的 SQL。把第一处 `NULL` 换成自己的数字编号，第二处换成用单引号括起来的本人账号。原样执行不会授权任何人。

```sql
USE cliplab;
SET @my_id = NULL;
SET @my_account = NULL;
UPDATE users SET is_admin = 1
WHERE id = @my_id AND account = @my_account AND pass_hash <> '!disabled';
SELECT id, account, is_admin FROM users WHERE id = @my_id AND account = @my_account;
```

确认查询结果为本人且 `is_admin` 为 1 后，退出网页并重新登录以刷新会话。若要取消该授权，把上面的更新值改为 0 并按相同步骤操作。

## 代码导航

| 目录 | 职责 |
|---|---|
| controller | User、Video、Interaction、Statistics 四组 REST 入口 |
| service 和 service/impl | 接口定义、业务规则、权限、事务 |
| mapper 和 resources/mapper | MyBatis 接口与同名 XML，一一对应 |
| entity 和 dto | 持久化对象、请求参数、会话身份，使用 Java 17 record |
| config | SessionUser 维护登录身份，登录时换新会话，退出时销毁 |
| common | 统一结果、分页、异常、密码派生及视频存储 |

以点赞为例，InteractionController.like 从会话提取用户 ID，InteractionServiceImpl.react 锁定可见视频、检查当前状态，在一次事务内执行 InteractionMapper.add 和 record。SQL 位于 InteractionMapper.xml。重复请求不新增事件，取消时删除当前关系并追加 UNLIKE 事件。

## 接口速查

以下路径统一以 `/api` 开头。请求体默认 JSON。登录后保留 JSESSIONID Cookie，不在请求中传操作者或管理员身份。除媒体内容外，响应为 `{"code":200,"message":"成功","data":...}`。错误使用对应 HTTP 状态码，400 参数错误、401 未登录、403 无权限、404 已删除或不存在、409 冲突。列表支持 page 和 size，默认 1、12，size 最大 100。分页内容包含 page、size、hasNext、items。

| 方法 | 路径 | 参数或用途 |
|---|---|---|
| POST | /users/register | account、password、nickname。注册后单独登录 |
| POST | /users/login | account、password |
| POST | /users/logout | 注销 |
| GET | /users/me | 本人编号和管理员标记 |
| PUT | /users/me | nickname、bio，修改本人资料 |
| GET | /users/{id} | 公开主页及收到的互动汇总 |
| POST / DELETE | /users/{id}/follow | 关注 / 取消关注 |
| GET | /users/{id}/followers | 粉丝及当前关注时间 |
| GET | /users/{id}/following | 关注列表及当前关注时间 |
| GET | /categories | 全部分类 |
| GET | /videos | keyword、authorId、categoryId、sort=asc 或 desc。filter=liked、saved、following 分别查本人点赞、收藏、关注动态 |
| POST | /videos | multipart/form-data，file、title、categoryId、可选 intro，返回新视频 ID |
| GET | /videos/{id} | 作品详情、当前互动状态与统计 |
| GET | /videos/{id}/media | MP4 / WebM 内容，支持 Range。读取文件不计播放 |
| PUT / DELETE | /videos/{id} | PUT 提交 title、intro。仅作者可修改或逻辑删除 |
| POST / DELETE | /videos/{id}/like | 点赞 / 取消 |
| POST / DELETE | /videos/{id}/favorite | 收藏 / 取消 |
| POST | /videos/{id}/play | 开始播放。必传请求头 Idempotency-Key |
| POST | /videos/{id}/share | 站内转发。必传相同名称的请求头 |
| GET / POST | /videos/{id}/comments | 分页查询有效评论，或提交 body 发表评论 |
| DELETE | /comments/{id} | 逻辑删除自己的评论 |
| GET | /users/me/history | 本人播放历史，可按 videoId、from、to 筛选 |
| GET | /activities | 个人或管理员行为明细，支持 userId、videoId、kind、from、to |
| GET | /statistics/videos/{id} | 当前赞、收藏、评论，累计播放、转发、去重观众 |
| GET | /statistics/users/{id} | 用户汇总，只有本人或管理员能看到 actions |
| GET | /statistics/platform | 管理员全站统计 |

行为类型包括 PLAY、LIKE、UNLIKE、SAVE、UNSAVE、SHARE、COMMENT、DELETE_COMMENT、FOLLOW、UNFOLLOW。时间采用本地日期时间，如 2026-12-12T10:00:00，开始包含、结束不包含。查本人转发和评论分别使用 kind=SHARE 和 kind=COMMENT。管理员不传 userId 时查看全站。

实际启动播放时上报 play。每次新的播放或转发生成新请求编号，网络重试复用原编号。编号仅接受字母、数字、下划线及短横线，1 至 64 位。不同用户和不同操作类型独立去重。

上传文件存入工作目录 uploads，单个文件最大 100 MiB，检查 MP4/WebM 文件头，不做转码。存储路径在 application.yml 的 video.directory 中指定。本整合包已在 backend/uploads 放入六段样片。
