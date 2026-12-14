//2026/12/14  13:36  Egern 转换版
/*
@Name：蔚来签到与惊喜商城(Egern)
@Author：TG@ZenMoFiShi  (converted for Egern)

scriptings:
  - name: 蔚来签到-抓凭据
    match: ^https:\/\/gateway-front-external\.nio\.com\/moat\/2001244\/n\/c\/csd-config\/config|^https:\/\/app\.nio\.com\/n\/c\/award\/v2\/checkin
    script_url: https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/NIO.js
    timeout: 10
  - name: 蔚来签到与惊喜商城
    cron: 40 8 * * *
    script_url: https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/NIO.js
    timeout: 120
    update_interval: 86400

MITM hostname 需包含: app.nio.com, gateway-front-external.nio.com
*/

const NIO_NAME = "蔚来签到与惊喜商城";
const NIO_AUTH = "nio_authorization";
const NIO_UA = "nio_user_agent";
const NIO_BASE = "https://gateway-front-external.nio.com/moat/2001244";

function nioJson(text) {
  try { return JSON.parse(text || "{}"); } catch (_) { return {}; }
}

function nioDate() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

function nioOk(json) {
  return json && (json.result_code === "success" || json.resultCode === "0000");
}

function nioError(json, status) {
  const code = String(json.result_code || json.resultCode || status || "unknown");
  if (/unauthor|invalid.*token|auth.*fail|login/i.test(code) || status === 401 || status === 403) {
    return "登录凭据已失效，请重新打开蔚来福利中心";
  }
  return json.message || json.resultDesc || json.resultMsg || code;
}

async function nioFetch(ctx, path, method, body, auth, ua, form) {
  const headers = {
    Accept: "application/json, text/plain, */*",
    Authorization: auth,
    "User-Agent": ua,
    "Accept-Language": "zh-CN,zh-Hans;q=0.9",
    Origin: "null"
  };
  let payload;
  if (body !== undefined) {
    if (form) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      payload = Object.keys(body).map(k => encodeURIComponent(k) + "=" + encodeURIComponent(body[k])).join("&");
    } else {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
  }
  const opts = { headers, body: payload, timeout: 30000 };
  const resp = (method || "GET") === "POST"
    ? await ctx.http.post(NIO_BASE + path, opts)
    : await ctx.http.get(NIO_BASE + path, opts);
  const json = nioJson(await resp.text());
  console.log(NIO_NAME + " " + path.split("?")[0] + " HTTP " + resp.status);
  if (resp.status < 200 || resp.status >= 300) throw new Error(nioError(json, resp.status));
  return json;
}

export default async function (ctx) {
  // 有 ctx.request = http_request 脚本:抓 Authorization/UA 存 storage
  if (ctx.request) {
    try {
      const auth = ctx.request.headers.get("Authorization") || "";
      const ua = ctx.request.headers.get("User-Agent") || "";
      if (auth) {
        const changed = ctx.storage.get(NIO_AUTH) !== auth;
        ctx.storage.set(NIO_AUTH, auth);
        if (ua) ctx.storage.set(NIO_UA, ua);
        if (changed) ctx.notify({ title: NIO_NAME, subtitle: "凭据获取成功", body: "已保存 Authorization，可执行自动任务" });
      }
    } catch (e) {
      console.log(NIO_NAME + " 凭据保存失败：" + (e.message || e));
    }
    return;
  }

  // schedule 脚本:执行签到
  const auth = ctx.storage.get(NIO_AUTH) || "";
  const ua = ctx.storage.get(NIO_UA) || "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 NIOAppCN/6.11.1";
  if (!auth) {
    ctx.notify({ title: NIO_NAME, subtitle: "缺少登录凭据", body: "请打开蔚来 App 福利中心，等待凭据获取通知" });
    return;
  }

  try {
    const config = await nioFetch(ctx, "/n/c/csd-config/config?key=nio-community-h5.nio-community-h5.new-checkin-activity&biz_code=nio-h5-cn", "GET", undefined, auth, ua);
    if (!nioOk(config)) throw new Error(nioError(config));
    const configData = typeof config.data === "string" ? nioJson(config.data) : (config.data || {});
    const mocId = configData.common && configData.common.moc_id;
    if (!mocId) throw new Error("未获取到签到活动 ID");

    const sign = await nioFetch(ctx, "/n/c/award/v2/checkin", "POST", { event: "checkin" }, auth, ua);
    if (!nioOk(sign)) throw new Error("每日签到失败：" + nioError(sign));
    const signData = sign.data || {};
    const lines = ["每日签到：" + (signData.checked_in ? "成功" : "已签到")];
    if (signData.continuous_checkin_days !== undefined) lines.push("连续签到 " + signData.continuous_checkin_days + " 天，累计 " + (signData.accumulate_days || 0) + " 天");

    const recommend = await nioFetch(ctx, "/n/a/csd-page/recommendation/detail/area", "POST", {
      area_code: "common_surprise_mall_recommend",
      num: 4,
      public_features: {}
    }, auth, ua);
    if (!nioOk(recommend)) throw new Error("惊喜商城商品获取失败：" + nioError(recommend));
    const feeds = recommend.data && Array.isArray(recommend.data.feed_list) ? recommend.data.feed_list : [];
    const product = feeds.map(x => x.feed_detail || {}).find(x => x.spu_code);
    if (!product) throw new Error("惊喜商城暂未返回可浏览商品");

    const now = Math.floor(Date.now() / 1000);
    const view = await nioFetch(ctx, "/c/award_cn/checkin", "POST", {
      event: "life_view",
      report_time: String(now),
      resource_id: String(product.spu_code)
    }, auth, ua, true);
    if (!nioOk(view) || !view.data || view.data.checked_in !== true) throw new Error("商城浏览任务失败：" + nioError(view));
    const stats = view.data.stats || {};
    lines.push("惊喜商城：浏览成功（" + (product.product_name || product.spu_code) + "）");
    if (stats.continuous_days !== undefined) lines.push("商城任务：连续 " + stats.continuous_days + " 天，累计 " + (stats.accumulate_days || 0) + " 天");

    try {
      await nioFetch(ctx, "/n/a/gameplay/v1/moc/checkin_activity/card/ack", "POST", { date_str: nioDate() }, auth, ua);
    } catch (e) {
      console.log(NIO_NAME + " 日签卡确认跳过：" + (e.message || e));
    }

    ctx.notify({ title: NIO_NAME, subtitle: "任务完成", body: lines.join("\n") });
  } catch (e) {
    console.log(NIO_NAME + " 执行失败：" + (e.message || e));
    ctx.notify({ title: NIO_NAME, subtitle: "执行失败", body: String(e.message || e) });
  }
}
