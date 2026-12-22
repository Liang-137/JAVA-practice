# 校园食记

面向对象程序设计三人组大作业，含可持久保存的 Java 后端和一套前端交互原型。

## 预览前端

在项目根目录运行 `.\build.ps1 run` 后，打开 [校园食记原型](http://127.0.0.1:8080/prototype/index.html)。也可以直接打开 `src/main/resources/static/prototype/index.html`，离线浏览校园目录。

- [A 图文首页](http://127.0.0.1:8080/prototype/index.html?variant=A) 以菜品照片和随机推荐为主。
- [B 筛选工作台](http://127.0.0.1:8080/prototype/index.html?variant=B) 以食堂、预算、分类筛选和菜品列表为主。
- [C 食记首页](http://127.0.0.1:8080/prototype/index.html?variant=C) 以用餐记录、月度消费和个人榜单为主。

底栏依次是「首页」「菜谱」「我的市集」。在首页或菜谱中依次展开食堂、楼层和档口即可查看菜品。我的市集中可以查看收藏、用餐和月度消费。用页脚的切换器或键盘 `←` / `→` 比较首页布局。原型优先读取本地 API 的菜单、照片和用餐记录。连接后端后，在档口点“添加菜品”保存第一餐，或点“记一餐”选择已有菜品。可上传多张 JPEG/PNG，填写四项评分和评价。点开菜品即可按时间查看每次体验和照片。添加菜品时可填写分类与口味，已有菜品可在详情页修改。收藏和踩雷会保存到数据库。封面优先采用最近一次有照片的用餐记录的首图。菜品详情和我的市集均可编辑或删除整餐，编辑保留照片，删除会一并移除该餐照片。没有连接 API 时，页脚显示「离线目录」。

## 运行

在 Windows 上准备 JDK 17～27 和 PowerShell 7，将 `JAVA_HOME` 设为本机 JDK 的安装目录。在包含 `pom.xml` 和 `build.ps1` 的项目根目录打开 PowerShell。首次构建会从 Maven Central 下载 Maven 和依赖，缓存分别位于项目的 `.tools` 和 `.m2`。

### 测试并启动

```powershell
& "$env:JAVA_HOME\bin\java.exe" -version
.\build.ps1 test
.\build.ps1 run
```

保持服务窗口打开，在项目根目录打开**第二个 PowerShell 窗口**检查服务并运行演示。健康检查应返回 `status = UP`。

```powershell
Invoke-RestMethod 'http://127.0.0.1:8080/api/health'
.\scripts\demo.ps1
```

启动时自动导入学院路校区 3 个食堂、10 个楼层区域和 66 个档口，初始菜品为空。已有数据库保留历史数据，目录仅导入一次。每次运行演示脚本都会新增一套餐单和用餐记录。要同时演示照片上传，运行脚本时加上 `-PhotoPath` 并传入本机现有 JPEG 或 PNG 文件的路径。照片演示使用 PowerShell 7 的表单上传功能，运行脚本时请登录已注册的账号。

### 运行打包后的 JAR

在服务窗口按 Ctrl+C 停止当前实例，再从项目根目录执行以下命令。

```powershell
.\build.ps1 package
& "$env:JAVA_HOME\bin\java.exe" -jar .\target\food-diary-0.1.0.jar
```

数据库、照片和日志分别保存在当前工作目录的 `data`、`uploads` 和 `logs` 中。从同一目录重新启动即可继续使用原有数据。
在 IntelliJ IDEA 中可直接打开 `pom.xml`，选择项目 JDK，运行 `FoodDiaryApplication`，并将运行配置的工作目录设为项目根目录。

## 持续集成

每个 PR 和每次推送到 `main` 都会产生 `Build and test` 检查。它在 Windows 上使用 JDK 17，运行 `./build.ps1 package` 执行集成测试并打包，再启动 JAR，运行包含 PNG 上传的 `scripts/demo.ps1`。同一 PR 更新时，GitHub 会取消旧运行。

只改 `README.md` 或 `docs/` 下的 Markdown 时，检查会跳过构建。推送到 `main` 时，若浅克隆中缺少上次推送的提交，CI 会执行完整构建。需要强制跑完整流程时，可在 GitHub 的 **Actions → CI → Run workflow** 中手动触发。

## 已实现

| 功能 | 接口能力 |
| --- | --- |
| 食堂、档口、菜品 | 新增、查询、修改、归档、恢复 |
| 菜品照片与价格 | JPEG/PNG 上传、浏览、删除；参考价格保存 |
| 四项评分 | 每次用餐可评味道、性价比、分量、推荐程度 |
| 个人记录 | 吃过记录、收藏、踩雷；用餐记录修改和删除 |
| 筛选 | 食堂、档口、关键词、预算上下限、口味、类别、标记、是否吃过 |
| 个性化推荐 | 网页按口味匹配、历史评分、食用次数、距上次食用时间和收藏排序，显示理由并支持换一道 |
| 随机推荐 | 按筛选条件抽取，排除踩雷及不可用菜品 |
| 个人榜单 | 综合、味道、性价比、分量、推荐五种榜单 |
| 月度消费 | 总消费、用餐次数、平均每餐金额、逐日明细 |

## 业务规则

- 一餐可以有多个不同菜品；同一道菜多份使用 `quantity` 表达。
- `paidAmount` 是该行**全部份数的实付总额**，不是单价。例如两份共花 18 元：`quantity=2, paidAmount=18`。月度统计不再乘份数。
- 金额使用 `BigDecimal` 和数据库 `DECIMAL`，接口最多接受两位小数。
- 用餐时间为校园本地时间，格式 `yyyy-MM-dd'T'HH:mm:ss`。不能记录未来时间。
- 一次评价必须同时给出四项 1～5 的整数评分；不评价时 `rating=null`。
- 综合分先对一次评价的四项求平均，再对该菜的所有有效评价求平均；未评价不算零分。
- 榜单按未舍入的平均分降序、评价次数降序、菜品 ID 升序排列，展示保留两位小数。
- 收藏和踩雷互斥，可同时取消。标记不修改消费记录。
- 食堂、档口、菜品的 DELETE 表示归档；归档父级会让下属菜品暂时不可用，但不改写子级自身的归档状态。恢复父级不会意外恢复此前单独归档的菜品。
- 已归档菜品不参与推荐和新增用餐；已有历史记录仍可查、可改、可删，榜单和消费不因归档而丢失。
- 历史记录保存菜名和实付金额快照；以后菜品改名、涨价不修改历史。菜品不能直接转移到其他档口，档口不能转移到其他食堂。
- 两个记餐接口都支持 `Idempotency-Key`。一次提交生成一个编号，网络重试时沿用原编号和内容。同一账号的同一次提交只记一笔。不带编号的旧客户端仍按每次请求分别记餐。
- 后端支持补传、原位替换和单独删除本人每餐每道菜的照片。照片接口和记餐重试规则见 [接口文档](docs/API.md)。

## 多账号与旧版数据

启动后从 http://127.0.0.1:8080/prototype/index.html 进入，首次使用点击“立即注册”。用户名为 2～32 个字母、汉字、数字、下划线或短横线，登录时忽略大小写。密码为 8～128 位，H2 仅保存随机盐及 PBKDF2-HMAC-SHA256 派生值。注册后自动登录，右上角退出。会话空闲 30 分钟失效。

同一后端的账号共享食堂、档口和菜名、参考单价、分类、口味，只有创建者能修改或归档。用餐、照片和封面、评分、收藏、踩雷、账单、榜单及推荐按登录账号独立计算。请用普通窗口和隐私窗口同时登录两个账号进行演示。默认服务仅监听本机，分开启动的数据库相互独立。

旧版食记归保留账号 legacy。只有需要访问旧数据的本机使用者，才需要先停止服务，在项目目录用 PowerShell 启动一次：

```powershell
$secret = Read-Host '为旧版账号设置密码（8～128 位）' -AsSecureString
$env:CAMPUS_LEGACY_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
try { .\build.ps1 run } finally { Remove-Item Env:CAMPUS_LEGACY_PASSWORD }
```

使用 legacy 和刚设置的密码登录。密码仅在旧账号尚未激活时写入，之后正常启动即可。

## 文件结构

```text
src/main/java/cn/edu/campus/food/
  api/          HTTP 接口、请求校验
  domain/       不可变业务结果
  repository/   JDBC 查询、数据映射和持久化辅助
  service/      菜单、用餐、推荐、榜单、统计、照片、当前用户
  support/      统一错误处理、首次启动数据
src/main/resources/   配置与建表 SQL
src/test/             业务及真实 HTTP 集成测试
scripts/demo.ps1      可执行演示流程
docs/                 接口说明、课程对照与设计说明
data/                 本地数据库（启动后生成）
uploads/              上传照片（上传后生成）
logs/                 日志（运行后生成）
.tools/、.m2/         项目内构建工具和依赖缓存（不提交）
target/               构建产物（不提交源码包）
```

## 配置与常见问题

- 端口占用：运行前 `$env:PORT='8081'`；演示时加 `-BaseUrl 'http://127.0.0.1:8081'`。
- 图片支持真实 JPEG/PNG，单张最多 5MB、1200 万像素，不支持把其他文件改名伪装图片。
- 数据库被占用：确认没有同时启动两个使用相同数据目录的实例。
- 首次下载中断时，确认网络能访问 `repo.maven.apache.org`，然后在项目根目录重新运行 `.\build.ps1 test`。脚本会自行下载并校验 Maven，无需全局安装。如果已经用 IDEA 的 Maven 导入项目，也可以从 Maven 工具窗口运行 `Lifecycle → test`。
- 测试使用独立内存数据库和临时图片目录，不会清空开发数据库。
- 用餐和体验历史在数据库内分页。菜品列表仍在筛选后于内存分页。
- 如不需要导入校园目录，在第一次启动前于 `application.properties` 添加 `app.demo-data=false`。已生成数据不会被此开关删除。
- 故障响应带有 `errorId` 时，可在 `logs/food-diary.log` 查找对应日志；接口不泄露数据库异常或本机路径。

更多说明见 [接口文档](docs/API.md)、[设计说明](docs/DESIGN.md)、[课程要求与阶段计划](docs/COURSE.md)、[验证记录](docs/TESTING.md)。
