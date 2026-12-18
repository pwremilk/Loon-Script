# QQ音乐 签到与金币领奖 · Egern 版

原版：[ZenmoFeiShi/Qx](https://github.com/ZenmoFeiShi/Qx) 的 `qqmusic.js` v2.0.0（Quantumult X），由海鸥移植为 Egern（松鼠）专用脚本。API 全部替换为 Egern 的 `ctx.http / ctx.storage / ctx.notify / export default`，业务逻辑未改动。

## 文件

- `qqmusic.js` — Egern 脚本（抓包采集登录状态 + 定时跑任务，同一文件）
- `qqmusic.egern.yaml` — Egern 模块，装这个就行（含图标、scriptings、MITM）
- `qqmusic.webp` — 图标，保留自原版鲸屿规则库的 QQ 音乐图标

## 安装

### 方式一：模块（推荐）

Egern → 配置 → 模块 → 添加，填远程模块地址：

```
https://raw.githubusercontent.com/pwremilk/Loon-Script/main/Egern/QQMusic/qqmusic.egern.yaml
```

### 方式二：手动合并

把 `qqmusic.egern.yaml` 里的 `scriptings` 和 `mitm` 两段合并进 `Profile.yaml`。

## 使用

1. 开启 MITM 并信任证书（需要覆盖 `u6.y.qq.com`）
2. 打开 QQ 音乐，进入「金币签到页」一次——脚本抓包保存本机登录状态（`qm_keyst`/`uin` 等，只存本机、只用于 QQ 音乐官方接口）
3. 之后每 5 分钟定时任务自动：续期 musickey → 签到 → 领已达标任务奖励 → 金币抽奖 → 查余额

注意：
- 听歌、收藏、看视频等任务需在客户端完成，脚本只领「已达标」的奖励
- 首次没进过签到页会提示「没有本机登录状态」，重进一次即可
- 存储键沿用原版 `qqmusic_qx_*`；通知在每轮有实际动作时发送

## API 映射（移植说明）

| QX 原版 | Egern 版 |
|---|---|
| `$task.fetch({url,method,headers,body,opts})` | `ctx.http.post(url, {headers,body,timeout,redirect})` |
| `$prefs.valueForKey / setValueForKey` | `ctx.storage.get / set` |
| `$prefs.removeValueForKey` | `ctx.storage.delete` |
| `$request.url / headers / body` | `ctx.request.url / headers / text()` |
| `$notify(title,subtitle,body)` | `ctx.notify({title,subtitle,body})` |
| `$done({})` 放行 | 返回 `{body: 原body文本}` 放行 |
| 顶层 `if ($request)` 分流 | `export default async (ctx)` + `if (ctx.request)` |

## 上游同步

原版更新时（`ZenmoFeiShi/Qx` 的 `qqmusic.js`），按上表逐处替换 API 即可；业务函数（`zzcSign`/`hash33`/任务逻辑）原样保留。
