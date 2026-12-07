# 妆点 · 字段字典 v1

> 配套文档：[`ORDER-STATE-MACHINE.md`](./ORDER-STATE-MACHINE.md)（状态值、迁移、金额公式以它为准）。
> 本文只解决一件事：**每个字段叫什么、什么类型、能不能空、取值有哪些、给谁看时要脱敏**。
> 命名约定：库表 / API 用 `snake_case`，前端 TS 用 `camelCase`，两列并排给出。

---

## 0. 实体关系

```
Artist 1 ──< ServiceItem 1 ──< ScheduleSlot
   │                              │
   └──────────< Order >───────────┘        （下单时占用 slot，slot 反查 order_id）
                  │
      ┌───────────┼───────────┬──────────────┬─────────────┐
      │           │           │              │             │
   Payment     Refund      Trial        Reschedule     OrderEvent
                  │                                        │
              Review 1 ──< ReviewReply                （状态流水）
Order >── Address（快照）   Order >── Coupon（核销记录）
Artist 1 ──< Withdrawal        Customer 1 ──< Conversation 1 ──< Message
```

**快照原则**：订单落库时把 `service_name / price / duration / deposit_rate` 全量抄一份到订单行。改价、下架、改名都不得影响历史订单——设计稿里 20:201 有「已下架」的妆造，仍能被历史订单正确引用，靠的就是快照。

---

## 1. Order（订单）

### 1.1 标识与状态

| 字段 | TS | 类型 | 必填 | 取值 / 约束 | 说明 |
|---|---|---|---|---|---|
| `id` | `id` | string(24) | 是 | 内部主键 | 不对用户展示 |
| `order_no` | `orderNo` | string(12) | 是 | `ZD` + `yyyyMMdd` + 2 位当日流水 | **日期取服务日，不是下单日**。见 §1.6 |
| `status` | `status` | enum | 是 | 见状态机 §2（9 值） | |
| `refund_status` | `refundStatus` | enum | 是 | `NONE/REVIEWING/PROCESSING/SUCCESS/REJECTED/FAILED` | 冗余派生态，默认 `NONE` |
| `cancel_by` | `cancelBy` | enum? | 否 | `CUSTOMER/ARTIST/SYSTEM` | 仅终态为取消/拒绝时写 |
| `cancel_reason` | `cancelReason` | string(200)? | 否 | 自由文本 | 设计稿 7:915「时间冲突，无法到店」 |
| `cancel_at` | `cancelAt` | datetime? | 否 | | |

### 1.2 顾客与联系

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `customer_id` | `customerId` | string | 是 | |
| `customer_name` | `customerName` | string(30) | 是 | 下单时填的称呼，如「林小姐」。**列表页原样展示，不额外打码**（本身就是脱敏称呼） |
| `customer_phone` | `customerPhone` | string(11) | 是 | **任何界面一律 `138****6621` 展示**；完整值仅主理人「联系顾客」拨号时由服务端下发临时 token，不下发明文 |
| `customer_remark` | `customerRemark` | string(200)? | 否 | 顾客备注，如「希望风格自然通透，不要太浓；麻烦提前 10 分钟到。」 |

### 1.3 服务快照

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `service_item_id` | `serviceItemId` | string | 是 | |
| `service_name` | `serviceName` | string(40) | 是 | 快照，如「新娘妆 · 全天跟妆」 |
| `service_short_name` | `serviceShortName` | string(20) | 是 | 列表用，如「新娘妆」 |
| `duration_minutes` | `durationMinutes` | int | 是 | 480 / 120 / 240 / 90 |
| `look_count` | `lookCount` | int | 是 | 含几套造型（1 / 2） |
| `trial_included` | `trialIncluded` | bool | 是 | 套餐是否含试妆 |
| `trial_duration_minutes` | `trialDurationMinutes` | int? | 否 | 90（设计稿试妆 10:00–11:30） |
| `service_mode` | `serviceMode` | enum | 是 | `STUDIO`（到店）/ `HOME`（上门） |
| `service_address` | `serviceAddress` | string(120)? | 否 | 上门时必填；到店时为工作室地址 |
| `distance_km` | `distanceKm` | decimal(4,1)? | 否 | 上门才有，如 5.2 / 8.2 |
| `service_date` | `serviceDate` | date | 是 | 2026-12-13 |
| `service_start` | `serviceStart` | time | 是 | 07:00 |
| `service_end` | `serviceEnd` | time | 是 | 15:00 |
| `service_start_at` / `service_end_at` | `serviceStartAt` / `serviceEndAt` | datetime | 是 | 由上面三项合成，**所有倒计时按它算** |

### 1.4 金额（全部为「分」）

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `service_price` | `servicePrice` | int | 是 | 服务价 113000 |
| `car_fee` | `carFee` | int | 是 | 车马费，到店为 0，默认 5000 |
| `order_amount` | `orderAmount` | int | 是 | `servicePrice + carFee` = 118000（设计稿「含车马费」） |
| `deposit_rate` | `depositRate` | decimal(3,2) | 是 | 0.30，快照 |
| `deposit` | `deposit` | int | 是 | 定金 33900，**不含车马费** |
| `final_amount` | `finalAmount` | int | 是 | `servicePrice − deposit` = 79100 |
| `paid_amount` | `paidAmount` | int | 是 | 已收首款 = `deposit + carFee` = 38900（**不含尾款**，尾款单记 `finalPaid`） |
| `final_paid` | `finalPaid` | int | 是 | 已收尾款，0 或 79100 |
| `awaiting_final` | `awaitingFinal` | bool | 是 | 自动完成时尾款未收置 true；可继续催收 30 天，收入侧计入「待收」不进「可提现」 |
| `refund_amount` | `refundAmount` | int | 是 | 已/应退金额，11400 |
| `served_fee` | `servedFee` | int | 是 | 服务中取消的已服务结算，22500 |
| `discount_amount` | `discountAmount` | int | 是 | 券抵扣，默认 0 |

> 金额字段一律 int（分）。前端展示 `¥${(v/100).toLocaleString()}`，不出现小数。

### 1.5 时间戳与规则版本

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `created_at` | `createdAt` | datetime | 是 | 下单 |
| `paid_at` | `paidAt` | datetime? | 否 | 定金到账，接单 24h 从此起算 |
| `accepted_at` | `acceptedAt` | datetime? | 否 | |
| `service_started_at` | `serviceStartedAt` | datetime? | 否 | 点「开始服务」 |
| `service_finished_at` | `serviceFinishedAt` | datetime? | 否 | 点「结束服务」，确认 24h 从此起算 |
| `completed_at` | `completedAt` | datetime? | 否 | |
| `settle_at` | `settleAt` | datetime? | 否 | 尾款结清时间，T+1 提现基准 |
| `auto_completed` | `autoCompleted` | bool | 是 | 默认 false，24h 自动完成置 true |
| `cancel_rule_version` | `cancelRuleVersion` | string(8) | 是 | 下单时快照的规则版本，如 `v3.2`。**规则改版不能追溯改历史订单** |
| `reschedule_used` | `rescheduleUsed` | int | 是 | 已改期次数，默认 0，上限 1。**只在改期被同意时 +1**，驳回/撤回/超时都不消耗 |

### 1.6 单号规则（易错点）

```
order_no = "ZD" + yyyyMMdd(service_date) + 2 位当日流水
          例：ZD2026121301 → 12/13 服务，当天第 1 单
```

设计稿 12 个单号全部符合此规则：`ZD2026120301`（12/3 服务、12/1 下单）、`ZD2026112801`（11/28 服务、11/21 下单）——**前缀是服务日，不是下单日**。若按写库时间生成，全部单号都会错位。流水按服务日 `count(*) + 1`，需唯一索引 `(service_date, seq)`。

---

## 2. Trial（试妆子预约）

试妆是订单内的**子预约**，独立实体、独立状态，不占用订单状态机。

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `id` / `order_id` | `id` / `orderId` | string | 是 | |
| `status` | `status` | enum | 是 | `PENDING`（待确认）/ `SCHEDULED`（已约）/ `DONE`（已到店）/ `CANCELED` / `EXPIRED`（过期未到） |
| `trial_date` | `trialDate` | date | 是 | 2026-12-06 |
| `trial_start` / `trial_end` | `trialStart` / `trialEnd` | time | 是 | 10:00 / 11:30 |
| `location` | `location` | string(60) | 是 | 「妆点工作室 · 南山店」 |
| `reschedule_used` | `rescheduleUsed` | int | 是 | 默认 0，上限 1 |
| `rescheduled_from` | `rescheduledFrom` | date? | 否 | 改约前日期，用于展示「原试妆 12/6 → 12/7」 |
| `note` | `note` | string(200)? | 否 | 试妆确认的妆面要点，婚礼当天照此执行 |

**规则**：开始前 24h 内不可改约；每单 1 次；改约不占用订单改期次数（两套额度互相独立，设计稿 45:290 板已声明）。

---

## 3. Reschedule（改期记录）

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `id` / `order_id` | `id` / `orderId` | string | 是 | |
| `status` | `status` | enum | 是 | `NONE`（默认）/ `REQUESTED` / `APPROVED` / `REJECTED`。顾客撤回回 `NONE`（状态机 §5 口径），不设 `WITHDRAWN`——那是 `Refund` 的枚举，别混用 |
| `from_date` / `from_start` / `from_end` | 同名 | date/time | 是 | 原时段 |
| `to_date` / `to_start` / `to_end` | 同名 | date/time | 是 | 新时段 |
| `requested_at` | `requestedAt` | datetime | 是 | |
| `handled_at` | `handledAt` | datetime? | 否 | |
| `handled_by` | `handledBy` | enum? | 否 | `ARTIST` / `SYSTEM`（超时） |
| `reject_reason` | `rejectReason` | string(100)? | 否 | |

---

## 4. Payment（支付流水）

一笔订单可能有 2 笔正向支付（定金 / 尾款）+ N 笔退款（在 Refund 表）。

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `id` / `order_id` | `id` / `orderId` | string | 是 | |
| `kind` | `kind` | enum | 是 | `DEPOSIT`（含车马费）/ `FINAL` |
| `channel` | `channel` | enum | 是 | `WECHAT` / `OFFLINE_CASH` / `OFFLINE_TRANSFER` |
| `amount` | `amount` | int | 是 | 定金笔 38900，尾款笔 79100 |
| `status` | `status` | enum | 是 | `CREATED` / `PAYING` / `SUCCESS` / `FAILED` / `CLOSED` |
| `prepay_id` | `prepayId` | string? | 否 | 微信预支付 id，15 分钟有效 |
| `transaction_id` | `transactionId` | string? | 否 | 微信支付单号，对账用 |
| `fail_code` / `fail_msg` | `failCode` / `failMsg` | string? | 否 | `ORDERPAID` / `NOTENOUGH` / `SYSTEMERROR` |
| `paid_at` | `paidAt` | datetime? | 否 | |
| `expire_at` | `expireAt` | datetime | 是 | 下单 + 15min，前端倒计时用它 |

> 15 分钟倒计时**由服务端 `expire_at` 驱动**，前端只做展示。设计稿 49:133 的「剩余 14:32」即 `expire_at − now`。

---

## 5. Refund（退款单）

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `id` / `order_id` | `id` / `orderId` | string | 是 | |
| `status` | `status` | enum | 是 | `PENDING_REVIEW` / `APPROVED` / `REJECTED` / `WITHDRAWN` / `PROCESSING` / `SUCCESS` / `FAILED` |
| `path` | `path` | enum | 是 | `PRE_SERVICE_REVIEW`（提前取消走审核）/ `IN_SERVICE_AUTO`（服务中自动）/ `REJECT_FULL`（拒单全额）/ `TIMEOUT_FULL`（超时未接单） |
| `apply_amount` | `applyAmount` | int | 是 | 申请时按规则算出的应退 |
| `actual_amount` | `actualAmount` | int? | 否 | 审核可改（协商场景），默认等于 `apply_amount` |
| `reason` | `reason` | string(200)? | 否 | 顾客填的退款原因 |
| `reviewer_id` | `reviewerId` | string? | 否 | 主理人 |
| `reviewed_at` | `reviewedAt` | datetime? | 否 | |
| `reject_reason` | `rejectReason` | string(100)? | 否 | 设计稿 33:346「距服务 2 天，落在 3 天内不退区间」 |
| `refund_no` | `refundNo` | string? | 否 | 微信退款单号 |
| `retry_count` | `retryCount` | int | 是 | 已自动重试次数，上限 3（1h/6h/24h） |
| `last_fail_code` | `lastFailCode` | string? | 否 | 最近一次失败码，如 `ACCOUNT_ABNORMAL` / `NOTENOUGH` |
| `manual_handled_at` | `manualHandledAt` | datetime? | 否 | 转人工后的处理时间；`FAILED` 非终态，可回到 `PROCESSING` |
| `arrive_estimate` | `arriveEstimate` | datetime? | 否 | 预计到账，文案「1–3 个工作日」「预计 12月4日 到账」 |
| `arrived_at` | `arrivedAt` | datetime? | 否 | 实际到账 |

**阶梯比例落库**：`apply_amount` 必须在下单时按 `cancel_rule_version` 记录的三档（100% / 50% / 0%）算，不能在退款时重算——规则改版不能影响历史单。

---

## 6. Review（评价）

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `id` / `order_id` | `id` / `orderId` | string | 是 | 一单一评，`order_id` 唯一索引 |
| `rating` | `rating` | int(1) | 是 | 1–5，设计稿展示五星 |
| `content` | `content` | string(500) | 是 | |
| `images` | `images` | string[] ≤ 9 | 否 | 客片 |
| `reply` | `reply` | object? | 否 | `{ content, repliedAt }` 单条回复，不支持多轮 |
| `visible` | `visible` | bool | 是 | 默认 true，「客户效果」页过滤条件 |
| `created_at` | | datetime | 是 | |

**聚合**：`Artist.rating_avg` = 所有 `visible` 评价的均值（设计稿 4.9）；`review_count` = 168。待回复数 = `visible && !reply` 的计数（49:229 显示「待回复 3」）。

---

## 7. ServiceItem（妆造项目）

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `id` / `artist_id` | | string | 是 | |
| `name` | `name` | string(40) | 是 | 「新娘妆 · 全天跟妆」 |
| `short_name` | `shortName` | string(20) | 是 | 「新娘妆」 |
| `category` | `category` | enum | 是 | `BRIDE` / `DAILY` / `PHOTO` / `BANQUET` |
| `price` | `price` | int | 是 | 113000 / 88000 / 48000 / 38000 |
| `duration_minutes` | `durationMinutes` | int | 是 | |
| `look_count` | `lookCount` | int | 是 | |
| `trial_included` | `trialIncluded` | bool | 是 | |
| `trial_price` | `trialPrice` | int? | 否 | 不含试妆的套餐单独加购价（9900，配「8 折试妆券」） |
| `status` | `status` | enum | 是 | `ONLINE` / `OFFLINE`（已下架，历史订单不受影响） |
| `cover_image` | `coverImage` | string | 是 | |
| `sort_weight` | `sortWeight` | int | 是 | 列表排序 |

---

## 8. ScheduleSlot（档期）

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `id` / `artist_id` | | string | 是 | |
| `date` | `date` | date | 是 | |
| `start_time` / `end_time` | | time | 是 | 07:00 / 15:00 |
| `capacity` | `capacity` | int | 是 | 默认 1（一单一段） |
| `order_id` | `orderId` | string? | 否 | 占用者 |
| `lock_type` | `lockType` | enum | 是 | `FREE` / `TEMP_LOCK`（支付中 15min）/ `BOOKED` |
| `lock_expire_at` | `lockExpireAt` | datetime? | 否 | 支付倒计时 |

**并发**：`TEMP_LOCK` 用唯一索引 `(artist_id, date, start_time) where lock_type != 'FREE'` 兜底，插入失败即「已被占」。设计稿 20:2099 的「16:00–18:00 已约满」即此判定。

---

## 9. Withdrawal（提现）

| 字段 | TS | 类型 | 必填 | 说明 |
|---|---|---|---|---|
| `id` / `artist_id` | | string | 是 | |
| `amount` | `amount` | int | 是 | 328100，最低 100 分 |
| `status` | `status` | enum | 是 | `PENDING` / `PROCESSING` / `SUCCESS` / `FAILED` |
| `channel` | `channel` | enum | 是 | `WECHAT_WALLET`（微信零钱） |
| `account_masked` | `accountMasked` | string | 是 | 「微信零钱 · 林夏」 |
| `fee` | `fee` | int | 是 | 当前 0 |
| `arrive_estimate` | `arriveEstimate` | datetime? | 否 | 「12月4日 前」 |
| `created_at` / `arrived_at` | | datetime | 是 / 否 | |

**收入聚合**（非存储，视图算）：`pending` / `withdrawable` / `withdrawn` / `gross` / `net`，公式见状态机 §6.6。要点：服务中取消的 `servedFee` **计入**服务收入；退款只按**实退金额**扣减；`awaitingFinal` 的订单进「待收尾款」不进可提现。

---

## 10. Address / Coupon / Message

### Address

| 字段 | 必填 | 说明 |
|---|---|---|
| `id`, `customer_id` | 是 | |
| `contact_name` (30) | 是 | |
| `contact_phone` (11) | 是 | 展示时 `138****8842` |
| `region` (40) | 是 | 省市区 |
| `detail` (120) | 是 | 「福田区香蜜湖路 1088 号 3 栋 1802」 |
| `is_default` (bool) | 是 | |
| `tag` (10)? | 否 | 「家」「公司」 |

### Coupon

| 字段 | 必填 | 说明 |
|---|---|---|
| `id`, `customer_id` | 是 | |
| `type` | 是 | `CASH`（满减）/ `PERCENT`（折扣）/ `ADDON`（加购券） |
| `title` (20) | 是 | 「评价赠送券」「试妆加购券」 |
| `value` | 是 | 满减 5000（¥50）/ 折扣 0.80 |
| `threshold` | 是 | 满 50000 可用，0 表示无门槛 |
| `scope` | 是 | `ALL` / `SERVICE` / `TRIAL_ADDON` |
| `valid_from` / `valid_to` | 是 | 12/22、12/31 |
| `status` | 是 | `UNUSED` / `USED` / `EXPIRED` |
| `used_order_id` | 否 | |

### Message

| 字段 | 必填 | 说明 |
|---|---|---|
| `id`, `conversation_id`, `sender_role` | 是 | `CUSTOMER` / `ARTIST` / `SYSTEM` |
| `type` | 是 | `TEXT` / `ORDER` / `SYSTEM` / `IMAGE` |
| `content` (1000) | 是 | 系统消息带 `orderId` 可跳转 |
| `read_at` | 否 | |
| `created_at` | 是 | |

**会话未读数**：两端各自算，`conversation.unread_customer` / `unread_artist` 两个字段，避免互相覆盖。

---

## 11. Artist（主理人）

| 字段 | 必填 | 说明 |
|---|---|---|
| `id`, `name` (20), `avatar` | 是 | |
| `studio_name` (30) | 是 | 「妆点工作室 · 主理化妆师」 |
| `phone` (11) | 是 | 登录账号，平台开通，不开放注册 |
| `status` | 是 | `ACTIVE` / `SUSPENDED` |
| `rating_avg` (decimal 2,1) | 是 | 4.9，聚合值 |
| `review_count` / `order_count` / `customer_count` | 是 | 168 / 168 / 96 |
| `deposit_rate` | 是 | 0.30，可调 |
| `car_fee_rules` | 是 | JSON：`[{minKm:0,maxKm:5,fee:0},{minKm:5,maxKm:10,fee:5000}]` |
| `cancel_rule_version` | 是 | 当前生效规则版本 |
| `reschedule_days` | 是 | 3（提前 3 天可改期） |
| `trial_reschedule_hours` | 是 | 24 |

---

## 12. TypeScript 骨架

```ts
/** 订单主状态，与 ORDER-STATE-MACHINE §2 一一对应 */
export type OrderStatus =
  | 'PENDING_PAY' | 'PENDING_ACCEPT' | 'PENDING_SERVICE' | 'IN_SERVICE'
  | 'PENDING_CONFIRM' | 'COMPLETED' | 'CANCELED' | 'REJECTED' | 'CLOSED';

export type RefundStatus = 'NONE' | 'REVIEWING' | 'PROCESSING' | 'SUCCESS' | 'REJECTED' | 'FAILED';
export type RefundRecordStatus =
  | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | 'PROCESSING' | 'SUCCESS' | 'FAILED';
export type ServiceMode = 'STUDIO' | 'HOME';
export type CancelBy = 'CUSTOMER' | 'ARTIST' | 'SYSTEM';

export interface Order {
  id: string;
  orderNo: string;                 // ZD + yyyyMMdd(服务日) + 2 位流水
  status: OrderStatus;
  refundStatus: RefundStatus;
  cancelBy?: CancelBy;
  cancelReason?: string;
  cancelAt?: string;

  customerId: string;
  customerName: string;
  customerPhoneMasked: string;     // 永远只给掩码
  customerRemark?: string;

  serviceItemId: string;
  serviceName: string;
  serviceShortName: string;
  durationMinutes: number;
  lookCount: number;
  trialIncluded: boolean;
  serviceMode: ServiceMode;
  serviceAddress?: string;
  distanceKm?: number;
  serviceDate: string;             // yyyy-MM-dd
  serviceStart: string;            // HH:mm
  serviceEnd: string;
  serviceStartAt: string;          // ISO
  serviceEndAt: string;

  /** 全部金额单位为「分」 */
  servicePrice: number;
  carFee: number;
  orderAmount: number;
  depositRate: number;
  deposit: number;
  finalAmount: number;
  paidAmount: number;
  finalPaid: number;
  awaitingFinal: boolean;          // 自动完成时尾款未收
  refundAmount: number;
  servedFee: number;
  discountAmount: number;

  createdAt: string;
  paidAt?: string;
  acceptedAt?: string;
  serviceStartedAt?: string;
  serviceFinishedAt?: string;
  completedAt?: string;
  settleAt?: string;
  autoCompleted: boolean;
  cancelRuleVersion: string;
  rescheduleUsed: number;          // 仅改期被同意时 +1
}
```

**金额展示**：写一个 `formatFee(cents: number)` 统一出口，禁止在组件里手写 `¥` 拼接。

---

## 13. 脱敏与可见性矩阵

| 字段 | 顾客端 | 主理人端 | 列表 / 导出 / 截图 |
|---|---|---|---|
| 顾客手机号 | 不展示自己 | `138****6621` | 一律掩码 |
| 主理人手机号 | 不展示（走「联系主理人」会话） | `138****6621`（自己） | 掩码 |
| 顾客姓名 | 自己 | 「林小姐」（下单称呼） | 原样 |
| 服务地址 | 自己填的原文 | 原文（需上门） | **导出打码到楼栋** |
| 订单金额 | 全部可见 | 全部可见 | — |
| 微信 transaction_id | 不可见 | 不可见 | 仅财务后台 |

---

## 14. 与设计稿的已知偏差

| # | 设计稿 | 字典口径 | 处理 |
|---|---|---|---|
| 1 | 7:915「预约 12月6日 · 距今 4 天」 | 距服务 96h，落 3–6 天档 | 一致，但实现须按小时算，文案用「4 天」会与 72h 边界打架 |
| 2 | 45:59「2 小时 15 分 × ¥100/小时 = 225」 | 分钟精确计：135 × 10000 / 60 = 22500 分 | **一致，保留原文案**。实现禁止半小时进位（否则变 250，退款多 25） |
| 3 | 20:2290「退款扣回 −339」把 225 一起扣掉了，服务结算却没进收入 | 已定：服务结算 +225 计入，退款只扣实退 114 | **已改稿**：20:2290 毛 5,905 / 净 5,791 / 可提现 3,731 / 明细 −114 / 5,605；33:384 四处同步 3,731 |
| 4 | 7:146 无「退款中」筛选 | 状态机层面退款不是订单状态 | 保持现状，靠详情页看进度 |
