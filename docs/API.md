# 接口文档 v0.1

基础地址 `http://127.0.0.1:8080`，JSON 使用 UTF-8。成功响应直接返回资源、数组或分页对象；创建返回 201，删除/归档/恢复成功返回 204。

## 账号会话

POST /api/auth/register 与 POST /api/auth/login 接收 JSON 字段 username 和 password，成功后分别返回 201 和 200，并建立 HttpOnly 会话。POST /api/auth/logout 返回 204，立即使会话失效。除上述入口和 GET /api/health 外，请求均需携带会话 Cookie。未登录返回 401，重复用户名返回 409。浏览器可通过 X-Account-Id 校验会话是否已切换。

食堂、档口、菜品共享，修改与归档限创建者，菜品 editable 字段标明是否可编辑。照片、评分和标记只返回本人数据。

## 系统与菜单

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | /api/health | 存活状态 |
| GET | /api/me | 当前登录账号 id 和 displayName |
| GET / POST | /api/canteens | 食堂列表 / 新增 |
| GET / PUT / DELETE | /api/canteens/{id} | 查询 / 修改 / 归档 |
| POST | /api/canteens/{id}/restore | 恢复食堂 |
| GET / POST | /api/stalls | 档口列表 / 新增 |
| GET / PUT / DELETE | /api/stalls/{id} | 查询 / 修改 / 归档 |
| POST | /api/stalls/{id}/restore | 恢复档口 |
| GET / POST | /api/dishes | 菜品分页 / 新增 |
| GET / PUT / DELETE | /api/dishes/{id} | 查询 / 修改 / 归档 |
| POST | /api/dishes/{id}/restore | 恢复菜品 |
| PUT | /api/dishes/{id}/marks | 设置收藏和踩雷 |

食堂列表支持 `includeArchived=true`；档口列表支持 `canteenId`、`includeArchived`。
菜品中的 `active` 表示菜品自身状态，`available` 同时考虑食堂和档口状态。`score=null` 表示尚无评分，`photoUrl=null` 表示暂无照片。

新增和修改食堂：
```json
{"name":"第二食堂","location":"校园西侧"}
```

新增和修改档口：
```json
{"canteenId":1,"name":"面食档口"}
```

新增和修改菜品（PUT 需提交完整字段）：
```json
{"stallId":1,"name":"番茄牛腩饭","price":15.00,"category":"米饭","flavors":["不辣","酸甜"]}
```

修改标记（两个字段均必填，不能同时为 true）：
```json
{"favorite":true,"avoided":false}
```

## 筛选与推荐

`GET /api/dishes` 和 `GET /api/recommendations/random` 支持相同筛选字段：

| 参数 | 类型 | 含义 |
| --- | --- | --- |
| canteenId / stallId | 正整数 | 指定食堂 / 档口 |
| keyword | 字符串 | 菜名、档口名、食堂名包含关键词；按字面量查询 |
| category | 字符串 | 类别精确匹配 |
| flavor | 字符串 | 一个口味标签精确匹配 |
| minPrice / maxPrice | 金额 | 参考价格区间，包含上下界 |
| favorite / avoided | 布尔 | 是否收藏 / 是否踩雷；不传则不限制 |
| eaten | 布尔 | 是否存在吃过记录 |
| includeArchived | 布尔 | 列表是否包含已归档数据，默认 false |
| page / size | 正整数 | 列表分页；默认 1 / 20，size 最大 100 |

所有已传条件以 AND 组合。推荐忽略分页参数，并始终排除不可用及踩雷菜品；即使传 `includeArchived=true` 或 `avoided=true` 也不会突破排除规则。

```text
GET /api/dishes?maxPrice=15&flavor=不辣&size=10
GET /api/dishes?favorite=true
GET /api/dishes?avoided=true
GET /api/dishes?eaten=true
GET /api/recommendations/random?maxPrice=15
```

实际 URL 的中文参数需要编码，演示脚本会处理。分页响应结构：
```json
{"items":[],"page":1,"size":20,"total":0}
```

推荐响应为 `{"dish":{...},"candidateCount":2,"reason":"..."}`。无候选返回 404，业务码 `NO_CANDIDATE`。

## 记录一餐与评分

### 重试与防重复记账

`POST /api/meals` 和 `POST /api/stalls/{stallId}/experiences` 共用同一账号的提交编号。请求头 `Idempotency-Key` 可传 1～128 个英文字母、数字或 `._:-`，建议每次新建一餐生成一个 UUID。未传时每个请求单独创建，旧客户端保持原有行为。

- 网络超时后重发同一次提交，保留编号、字段内容、照片内容和顺序。服务器返回 201 和原餐的当前数据，已编辑的记录不会被重试覆盖。
- 同一编号用于不同内容、其他入口、已删除的餐或被移除的原菜品时返回 409。先核对食记，确实要新记一餐时再换编号。
- 提交失败并回滚时编号仍可使用。不同账号可以独立使用相同编号。

### 用餐接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | /api/meals | 创建一餐 |
| GET | /api/meals | 按 month、dishId、page、size 查询记录 |
| GET | /api/meals/{id} | 一餐详情 |
| PUT | /api/meals/{id} | 完整替换一餐及其明细、评分 |
| DELETE | /api/meals/{id} | 删除一餐，重新反映在榜单与统计中 |

```json
{
  "eatenAt":"2026-11-23T12:00:00",
  "mealType":"LUNCH",
  "note":"今天和同学一起吃",
  "items":[
    {
      "dishId":1,
      "quantity":2,
      "paidAmount":28.00,
      "rating":{"taste":5,"valueScore":4,"portion":5,"recommendation":5},
      "comment":"牛肉很软"
    }
  ]
}
```

- `mealType` 为 BREAKFAST / LUNCH / DINNER / SNACK。
- `eatenAt` 不得在未来，上面的日期仅示例；按本机校园时间填写。
- `note` 和 `comment` 必填但可为空字符串。
- 同一餐 1～30 种菜，每种菜 1～100 份，不得重复 dishId。
- `paidAmount` 为该菜全部份数实付总额，金额范围 0～999999.99。
- `rating` 可不传或为 null；传入时四项均须为 1～5 整数。
- 用餐响应含历史 `dishName`、`totalAmount` 和菜品明细。
- PUT 为整餐替换，不是局部补丁。历史中原有的已归档菜品仍可保留，但不能向其中添加新的已归档菜品。
- 新增没有幂等去重；相同请求提交两次会记录两餐。

## 照片

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | /api/dishes/{id}/photos | multipart/form-data，文件字段名 file |
| GET | /api/dishes/{id}/photos | 菜品的照片列表，新图在前 |
| GET | /api/photos/{id}/content | 获取二进制图片 |
| DELETE | /api/photos/{id} | 删除照片记录与文件 |

支持 JPEG/PNG，单张最多 5MB 和 1200 万像素，每次请求含表单字段和分隔符共计最多 6MB。封面优先使用本人最近有照片的一餐中该菜的第一张照片。没有用餐照片时使用个人菜品相册的最新照片，全部为空时返回 null。

### 管理已保存的用餐照片

| 方法 | 路径 | 请求和返回 |
| --- | --- | --- |
| POST | /api/meals/{mealId}/dishes/{dishId}/photos | multipart/form-data，重复传 `photos` 可追加多张，201 返回该菜的本次体验及全部照片地址 |
| GET | /api/experience-photos/{id} | 返回真实图片内容，地址取自体验的 `photos` |
| PUT | /api/experience-photos/{id} | multipart/form-data，传一张 `file`，204 原位替换，地址和顺序不变 |
| DELETE | /api/experience-photos/{id} | 204 删除单张，保留餐费、评分和其他照片 |

只能操作本人记录。非本人的照片、本餐不存在的菜品返回 404。批量追加时有一张不合法就整批回滚。删除整餐或移除餐中某道菜时，对应的用餐照片一起删除。更改后重新查询菜品可取得当前封面。

```powershell
curl.exe -F "file=@F:\photos\lunch.jpg" http://127.0.0.1:8080/api/dishes/1/photos
```

## 榜单与消费

```text
GET /api/rankings?metric=OVERALL&limit=10
GET /api/statistics/monthly?month=2026-11
```

榜单 `metric`：OVERALL、TASTE、VALUE、PORTION、RECOMMENDATION；limit 为 1～100。结果字段为 rank、dishId、name、score、ratingCount、photoUrl。历史已评分菜品归档后仍保留在个人榜单。

月度结果字段为 month、totalAmount、mealCount、averagePerMeal、days。
days 包含该月的每一天，每天有 date、amount、mealCount，无消费日补 0。月份使用半开时间区间 `[当月首日00:00, 下月首日00:00)`，不把下一月零点计入本月。

## 错误响应

```json
{"code":"INVALID_ARGUMENT","message":"最低价格不能大于最高价格","timestamp":"2026-11-23T15:00:00","errorId":null}
```

| HTTP 状态 | 常见 code | 含义 |
| --- | --- | --- |
| 400 | INVALID_ARGUMENT / VALIDATION_FAILED | 参数、JSON、评分、金额等不合法 |
| 404 | NOT_FOUND / NO_CANDIDATE | 无资源、资源不属于当前用户、无推荐候选 |
| 405 | METHOD_NOT_ALLOWED | 请求方法错误 |
| 409 | DATA_CONFLICT | 同一位置重复名称或数据关联冲突 |
| 409 | SUBMISSION_CONFLICT | 提交编号与已有记录冲突 |
| 409 | DISH_ARCHIVED | 档口同名菜品已归档，需创建者先恢复 |
| 413 | FILE_TOO_LARGE | 上传请求超过大小限制 |
| 415 | UNSUPPORTED_MEDIA_TYPE | Content-Type 不支持 |
| 500 | INTERNAL_ERROR | 服务内部错误，通过 errorId 关联日志 |


## 从档口记录一次用餐体验

`POST /api/stalls/{stallId}/experiences` 使用 multipart/form-data。必填的 `record` 部分使用 application/json，例如：

```json
{"dishName":"牛肉面","eatenAt":"2026-11-20T12:00:00","mealType":"LUNCH","paidAmount":15,"comment":"汤比较清淡","rating":{"taste":4,"valueScore":5,"portion":4,"recommendation":4}}
```

可选的 `photos` 部分可以重复提交多张 JPEG 或 PNG，单张最大 5MB，整个请求最大 6MB。comment 和 rating 都可省略。首次建菜可传 category（最多 30 字，默认“未分类”）和 flavors（最多 8 个口味字符串，每个最多 30 字）。quantity 默认 1，范围 1～100。paidAmount 为全部份数的实付总额。新菜以首次实付总额除以份数作为参考单价。

按共享档口和去除首尾空白后的菜名匹配。新建返回 `dishReused=false`，复用同名菜品或指定已有 dishId 返回 `dishReused=true`，不会覆盖原价格、分类和口味。归档菜品不会自动恢复。保存成功返回 201，包含 mealId、eatenAt、item、photos 和 dishReused。查询历史或补传照片时 dishReused 为 null。

`GET /api/dishes/{dishId}/experiences?page=1&size=20` 返回按用餐时间倒序分页的体验，时间相同按用餐 ID 倒序。多菜用餐只展示所选菜品的评分、文字和照片。旧用餐记录同样可见，原菜品相册继续通过原接口读取。
从已有菜品详情再次记录时，record 可以传 dishId 并省略 dishName。服务端校验该菜品属于当前档口。

## 个性化推荐

GET /api/recommendations/personalized 支持菜品查询条件，返回推荐分降序排列的数组，每项包含 dish、points（百分制）和 reason。无候选时返回空数组，排除归档及踩雷菜品。同分随机排序。网页对照当前筛选结果展示推荐，“换一道”按本次排名循环。

口味匹配占 35 分。按本人历次味道评分计算各标签均分，再对目标菜品的标签取平均。历史综合评分占 30 分。两项评分均按（均分 − 1）÷ 4 归一化，缺失值按 3 分处理。每次食用加 5 分，最多 15 分。间隔 7 天及以上或未吃过加 15 分，当天为 0 分，中间按天数等比例计分。收藏加 5 分。
