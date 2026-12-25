# 校园食记接口文档

基础地址 `http://127.0.0.1:8080`，JSON 使用 UTF-8。成功响应直接返回资源、数组或分页对象；创建返回 201，删除/归档/恢复成功返回 204。

## 账号会话

POST /api/auth/register 与 POST /api/auth/login 接收 JSON 字段 username 和 password，成功后分别返回 201 和 200，并建立 HttpOnly 会话。POST /api/auth/logout 返回 204，立即使会话失效。除上述入口和 GET /api/health 外，请求均需携带会话 Cookie。未登录返回 401，重复用户名返回 409。浏览器可通过 X-Account-Id 校验会话是否已切换。

食堂、档口、外卖商家和菜品共享，只有创建者能修改、归档或恢复。外卖商家和菜品的 `editable` 表示当前账号能否编辑。照片、评分、标记、用餐、榜单和账单只返回本人数据。

## 前端对接食堂和外卖

| 用户选择 | 食堂档口 | 外卖商家 |
| --- | --- | --- |
| 来源值 | `CANTEEN` | `DELIVERY` |
| 选择地点 | 先选食堂，再从 `GET /api/stalls?canteenId=1` 选档口 | 从 `GET /api/merchants` 选商家，找不到时可先创建 |
| 查菜品 | `GET /api/dishes?stallId=1` | `GET /api/dishes?merchantId=1` |
| 上传菜品并记餐 | `POST /api/stalls/{stallId}/experiences` | `POST /api/merchants/{merchantId}/experiences` |
| 只新增菜品 | `POST /api/dishes` 传 `stallId` | `POST /api/dishes` 传 `merchantId` |

切换来源时清空上一个来源的地点和菜品选择。档口与商家编号可能相同，不能仅按数字判断归属。菜品和用餐明细都返回 `source`、`stallId`、`merchantId`、`merchantName`。食堂菜品的商家字段为 null，外卖菜品的档口和食堂编号为 null。外卖商家不出现在食堂和档口列表中，初始没有预置商家或菜品。

菜品、随机推荐、个性化推荐、食记、榜单和月度统计都可附加查询参数 `source=CANTEEN` 或 `source=DELIVERY`。选择“全部”时省略 `source` 并清空地点筛选，不传字符串 `ALL`。例如

```http
GET /api/dishes?source=DELIVERY&maxPrice=25
GET /api/recommendations/personalized?source=CANTEEN
GET /api/recommendations/random?merchantId=1
GET /api/meals?month=2026-12&source=DELIVERY
GET /api/rankings?metric=VALUE&source=DELIVERY
GET /api/statistics/monthly?month=2026-12&source=CANTEEN
```

### 添加商家后上传第一道外卖

1. 向 `POST /api/merchants` 发送 `{"name":"北门面馆"}`。成功返回 201，例如 `{"id":7,"name":"北门面馆","active":true,"editable":true}`。名称去除首尾空白后全目录唯一，最长 80 字。重名返回 409，可重新加载商家列表。不同分店可在名称里注明门店。
2. 取返回的 `id` 作为 `merchantId`，使用下例上传。`photos` 是用户选择的 File 数组，可为空。调用时为这次提交生成一个 UUID，重试时传回相同的 `key`。浏览器自动生成 multipart 请求头。

```js
async function saveDelivery(merchantId, photos, key) {
    const form = new FormData();
    const record = {
        dishName: "牛肉面", category: "面食", flavors: ["微辣"],
        eatenAt: "2026-12-01T12:00:00", mealType: "LUNCH",
        quantity: 1, paidAmount: 18.5
    };
    form.append("record", new Blob([JSON.stringify(record)], { type: "application/json" }));
    for (const photo of photos) form.append("photos", photo);
    const response = await fetch(`/api/merchants/${merchantId}/experiences`, {
        method: "POST", headers: { "Idempotency-Key": key }, body: form
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    return data;
}
```

3. 返回 201 后使用 `data.item.dishId` 和 `data.mealId` 刷新菜品和食记。此请求已保存用餐，不能再为同一笔调用 `POST /api/meals`。再次点同一道菜时可以用 `dishId` 代替 `dishName`。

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
| GET / POST | /api/merchants | 外卖商家列表 / 新增商家 |
| GET / PUT / DELETE | /api/merchants/{id} | 查询 / 修改名称 / 归档 |
| POST | /api/merchants/{id}/restore | 恢复外卖商家 |
| GET / POST | /api/dishes | 菜品分页 / 新增 |
| GET / PUT / DELETE | /api/dishes/{id} | 查询 / 修改 / 归档 |
| POST | /api/dishes/{id}/restore | 恢复菜品 |
| PUT | /api/dishes/{id}/marks | 设置收藏和踩雷 |

食堂列表支持 `includeArchived=true`；档口列表支持 `canteenId`、`includeArchived`。
商家列表默认只列可用商家，传 `includeArchived=true` 可查看已归档商家。修改名称与新增使用相同的 JSON。菜品的 `active` 表示自身状态，`available` 同时考虑食堂与档口或外卖商家的状态。商家归档后，旗下菜品不再参与推荐或新增记餐，历史仍可查。恢复商家不会恢复单独归档的菜品。`score=null` 表示尚无评分，`photoUrl=null` 表示暂无照片。

新增和修改食堂：
```json
{"name":"第二食堂","location":"校园西侧"}
```

新增和修改档口：
```json
{"canteenId":1,"name":"面食档口"}
```

新增和修改菜品时，`stallId`、`merchantId` 必须且只能填一个。`source` 可省略，由后端根据地点推断。显式传入时必须与地点一致。`PUT` 需提交完整字段，不能转移到其他档口、商家或来源。食堂示例
```json
{"stallId":1,"name":"番茄牛腩饭","price":15.00,"category":"米饭","flavors":["不辣","酸甜"]}
```

外卖示例
```json
{"source":"DELIVERY","merchantId":7,"name":"牛肉面","price":18.50,"category":"面食","flavors":["微辣"]}
```

修改标记（两个字段均必填，不能同时为 true）：
```json
{"favorite":true,"avoided":false}
```

## 筛选与推荐

`GET /api/dishes`、`GET /api/recommendations/random` 和 `GET /api/recommendations/personalized` 支持以下筛选。外卖商家不能与食堂或档口同时筛选，来源与地点冲突返回 400。

| 参数 | 类型 | 含义 |
| --- | --- | --- |
| canteenId / stallId | 正整数 | 指定食堂 / 档口 |
| source | 枚举 | CANTEEN 或 DELIVERY，省略表示不限来源 |
| merchantId | 正整数 | 指定外卖商家 |
| keyword | 字符串 | 菜名、档口名、食堂名或外卖商家名包含关键词，按字面量查询 |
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

`POST /api/meals`、食堂档口和外卖商家的两个体验入口共用同一账号的提交编号。请求头 `Idempotency-Key` 可传 1～128 个英文字母、数字或 `._:-`，建议每次新建一餐生成一个 UUID。未传时每个请求单独创建，旧客户端保持原有行为。

- 网络超时后重发同一次提交，保留编号、字段内容、照片内容和顺序。服务器返回 201 和原餐的当前数据，已编辑的记录不会被重试覆盖。
- 同一编号用于不同内容、其他入口、已删除的餐或被移除的原菜品时返回 409。先核对食记，确实要新记一餐时再换编号。
- 提交失败并回滚时编号仍可使用。不同账号可以独立使用相同编号。

### 用餐接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | /api/meals | 创建一餐 |
| GET | /api/meals | 按 month、dishId、source、page、size 查询记录 |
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
- `rating` 可不传或为 null；传入时四项均为 0.5～5 星，步长 0.5 星。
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

来源按每道菜的归属确定。一餐可以同时有食堂和外卖菜品。`GET /api/meals` 按来源筛选时返回包含该来源的整餐，便于完整编辑。同时选了 dishId 和 source 时，两者必须匹配同一道菜。榜单只计算符合来源的菜品。

统计按来源只加总该来源的实付金额，每餐在同一来源内只计一次。例如一餐有食堂小菜 3 元、外卖米线 13.50 元，全来源共 1 餐 16.50 元。按来源分别是食堂 1 餐 3 元、外卖 1 餐 13.50 元。总餐数取未筛选的统计结果，不能相加两类餐数。

```text
GET /api/rankings?metric=OVERALL&limit=10
GET /api/statistics/monthly?month=2026-11
```

榜单 `metric`：OVERALL、TASTE、VALUE、PORTION、RECOMMENDATION；limit 为 1～100。结果字段为 rank、dishId、name、score、ratingCount、photoUrl。历史已评分菜品归档后仍保留在个人榜单。

月度结果字段为 month、totalAmount、mealCount、averagePerMeal、days。
days 包含该月的每一天，每天有 date、amount、mealCount，无消费日补 0。月份使用半开时间区间 `[当月首日00:00, 下月首日00:00)`，不把下一月零点计入本月。

## 个人月度饮食报告

`GET /api/statistics/monthly-report?month=2026-11` 查询当前登录账号的完整月报。必填月份格式为 `yyyy-MM`，缺失或格式错误返回 400。这个接口同时返回两类来源，无需传 `source`。原有 `/api/statistics/monthly` 保持兼容。

[双层扇形图与消费趋势示例](examples/monthly-report.html) 可以下载后用浏览器离线打开。页面内嵌的是临时账号模拟消费的接口响应。正式月度账单已接入该接口，按当前账号和所选月份加载真实数据，离线示例仅用于演示。

| 字段 | 用法 |
| --- | --- |
| `summary` | 与不筛选来源的月度统计一致，含月总额、用餐次数、平均每餐和每天的实付金额。混合来源的一餐计一次。 |
| `previousTotal`、`changeAmount` | 上月总额、本月减上月的差额，单位为元。 |
| `changePercent` | 差额除以上月总额再乘 100。上月为 0 时返回 null，显示“暂无可比数据”。未结束的月份按已经录入的金额与完整上月比较。 |
| `trend` | 从所选月往前共 6 个月，按时间升序返回 `month` 和 `totalAmount`。缺少记录的月份补零。逐日趋势取 `summary.days`。 |
| `sources` | 依次为外卖 `DELIVERY` 和食堂档口 `CANTEEN`，包含 `amount`、占全月的 `sharePercent` 和 `children`。 |
| `sources[].children[]` | 每家商家或档口的 `id`、`name`、`canteenName`、`floor`、`amount`、`sharePercent`、`withinSourcePercent`。商家的食堂和楼层为 null。按金额降序，同额按编号升序。 |

### 用餐来源画在同一张图上

1. 内圈按外卖、食堂的实付金额分区。外圈按相同顺序展开对应的商家和档口。两圈均以全月实付金额为分母计算角度，保证每类的起止边界对齐。
2. 内圈显示 `sharePercent`。外圈标注 `withinSourcePercent`，明细表同时显示两者。百分数已乘 100，保留两位小数，扇区角度使用原始金额计算，避免舍入后产生缝隙。
3. 例如月消费 100 元，外卖 40 元，其中某店 30 元。外卖内圈占 40%，该店占外卖 75%，外圈角度为 360° × 30 / 100 = 108°。
4. 用 `source + id` 区分地点。同名档口按编号分开，显示时附食堂和楼层。已归档的商家、档口和菜品仍计入历史，地点名称取当前目录。
5. 零元餐计入用餐次数。某类消费为零时该类各项占比返回 0，未发生用餐的类别返回空明细。整月总额为零时显示“本月暂无消费金额”，不绘制扇区。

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
| 409 | DISH_ARCHIVED | 档口或商家的同名菜品已归档，需创建者先恢复 |
| 413 | FILE_TOO_LARGE | 上传请求超过大小限制 |
| 415 | UNSUPPORTED_MEDIA_TYPE | Content-Type 不支持 |
| 500 | INTERNAL_ERROR | 服务内部错误，通过 errorId 关联日志 |


## 从食堂档口或外卖商家记录一次用餐体验

`POST /api/stalls/{stallId}/experiences` 和 `POST /api/merchants/{merchantId}/experiences` 使用 multipart/form-data。必填的 `record` 部分使用 application/json，例如

```json
{"dishName":"牛肉面","eatenAt":"2026-11-20T12:00:00","mealType":"LUNCH","paidAmount":15,"comment":"汤比较清淡","rating":{"taste":4,"valueScore":5,"portion":4,"recommendation":4}}
```

可选的 `photos` 部分可以重复提交多张 JPEG 或 PNG，单张最大 5MB，整个请求最大 6MB。comment 和 rating 都可省略。首次建菜可传 category（最多 30 字，默认“未分类”）和 flavors（最多 8 个口味字符串，每个最多 30 字）。quantity 默认 1，范围 1～100。paidAmount 为全部份数的实付总额。新菜以首次实付总额除以份数作为参考单价。

只在选中的档口或商家内按去除首尾空白后的菜名匹配。新建返回 `dishReused=false`，复用同名菜品或指定已有 dishId 返回 `dishReused=true`，不会覆盖原价格、分类和口味。归档菜品不会自动恢复。保存成功返回 201，包含 mealId、eatenAt、item、photos 和 dishReused。查询历史或补传照片时 dishReused 为 null。

`GET /api/dishes/{dishId}/experiences?page=1&size=20` 返回按用餐时间倒序分页的体验，时间相同按用餐 ID 倒序。多菜用餐只展示所选菜品的评分、文字和照片。旧用餐记录同样可见，原菜品相册继续通过原接口读取。
从已有菜品详情再次记录时，record 可以传 dishId 并省略 dishName。服务端校验该菜品属于当前档口或商家，跨店或跨来源提交返回 400。

## 个性化推荐

GET /api/recommendations/personalized 支持菜品查询条件，返回推荐分降序排列的数组，每项包含 dish、points（百分制）和 reason。无候选时返回空数组，排除归档及踩雷菜品。同分随机排序。网页对照当前筛选结果展示推荐，“换一道”按本次排名循环。

口味匹配占 35 分。按本人历次味道评分计算各标签均分，再对目标菜品的标签取平均。历史综合评分占 30 分。两项评分均按（均分 − 0.5）÷ 4.5 归一化，缺失时使用 0.5 作为归一化结果。每次食用加 5 分，最多 15 分。间隔 7 天及以上或未吃过加 15 分，当天为 0 分，中间按天数等比例计分。收藏加 5 分。

## 多菜记餐、推荐和个人统计

| 方法 | 路径 | 规则 |
| --- | --- | --- |
| POST | `/api/meals/record` | multipart 表单，`record` 为 JSON 文件，可附多张 `photos`。新菜、餐、明细和照片同一事务保存，成功返回 201 和整餐 |
| POST | `/api/meals/{id}/dishes/{dishId}/increment` | 给本人这餐的指定菜品加一份，按原实付均价四舍五入到分累加金额。返回整餐，每项的 `photos` 为对应照片地址列表 |
| GET | `/api/meals/{id}/repeat` | 只返回本人记录的草稿，时间和餐次更新，保留份数与实付，评分、备注、照片清空。归档菜品无法重复记录 |
| GET | `/api/recommendations/personalized` | 可传 `mode` 和 `excludeDays`。排除本人最近 N 个自然日吃过的菜，包含今天，范围 0 到 7，默认 0。无候选返回空数组 |
| PUT | `/api/budgets/2026-12` | `{"amount":600.00}`，正数，最多 8 位整数、2 位小数，按登录账号和月份覆盖，成功返回 204 |
| DELETE | `/api/budgets/2026-12` | 清除本人该月预算，返回 204 |
| GET | `/api/statistics/report?month=2026-12` | 月度账单、预算及余额、较上月金额变化、当月与初次尝试的菜品种数、最常吃的菜和常去食堂、食堂和餐次支出。未设预算时金额及余额为 null，负余额表示超支 |
| GET | `/api/exploration` | 本人全部用餐记录中的食堂探索进度和成就，探索按在册档口去重。成就返回 `count`、等级门槛 `thresholds`、已达等级 `level`、目标 `goal` 和是否解锁 `unlocked` |

`mode` 默认 `PERSONALIZED`，另有 `RANDOM` 随机、`CHEAP` 参考价升序、`NEW` 从未吃过、`RATED` 个人综合分降序（未评分排最后）、`VARIETY` 未吃过优先再按上次用餐日期升序。所有模式都排除踩雷和不可用菜品，同分随机。仅个性化模式使用推荐分。

联合记餐支持 `Idempotency-Key` 请求头。页面每次保存都携带该编号，重试时沿用原编号。同账号、同编号且内容和照片一致时返回原记录，内容不同或原餐已删除时返回 409。为兼容旧客户端，省略编号的请求不去重。

`record` 示例，已有菜提供 `dishId`，新菜提供 `dishName` 和 `stallId`（食堂）或 `merchantId`（外卖），二选一。同一来源同名复用已有菜品。每餐 1 到 30 道不同的菜，上传时按菜品顺序追加同名 `photos` 文件，`record.photoCounts` 按行注明各菜照片张数（如 `[0,2,1]`）。数组长度须与菜品数一致，非负整数之和须等于文件数。省略该字段时兼容旧版，照片归第一项。

```json
{"eatenAt":"2026-12-01T12:00","mealType":"LUNCH","note":"","items":[
  {"dishId":1,"quantity":1,"paidAmount":12},
  {"stallId":2,"dishName":"小米粥","quantity":2,"paidAmount":6,"category":"粥","flavors":["清淡"]},
  {"merchantId":3,"dishName":"奶茶","quantity":1,"paidAmount":8}
]}
```
