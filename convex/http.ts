import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

// Redeploy trigger: refresh the Convex backend deployment.
const H = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json",
};
const out = (b: any, s = 200) => new Response(JSON.stringify(b), { status: s, headers: H });
// 必須在 Convex Dashboard 設定 ADMIN_PASSWORD；未設定時停用管理員登入。
const authed = (p: any) => Boolean(process.env.ADMIN_PASSWORD) && String(p) === process.env.ADMIN_PASSWORD;

const http = httpRouter();
function post(path: string, fn: (ctx: any, b: any) => Promise<Response>) {
  http.route({ path, method: "POST", handler: httpAction(async (ctx, req) => {
    let b: any = {};
    try { b = JSON.parse(await req.text()); } catch {}
    return fn(ctx, b);
  })});
  http.route({ path, method: "OPTIONS", handler: httpAction(async () => new Response(null, { status: 204, headers: H })) });
}

type MailResult = { ok: boolean; error?: string };
async function sendEmail(to: string, subject: string, text: string): Promise<MailResult> {
  const url = process.env.ZOHO_BRIDGE_URL;
  const token = process.env.ZOHO_BRIDGE_TOKEN;
  const from = process.env.ZOHO_EMAIL;
  const password = process.env.ZOHO_APP_PASSWORD;
  const missing = [
    !url && "ZOHO_BRIDGE_URL",
    !token && "ZOHO_BRIDGE_TOKEN",
    !from && "ZOHO_EMAIL",
    !password && "ZOHO_APP_PASSWORD",
    !to && "收件地址",
  ].filter(Boolean);
  if (missing.length) return { ok: false, error: "缺少設定：" + missing.join(", ") };
  try {
    const response = await fetch(url!, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, password, to, subject, text }),
    });
    const raw = await response.text();
    let result: any = {};
    try { result = JSON.parse(raw); } catch {}
    if (!response.ok) {
      return { ok: false, error: `郵件服務 HTTP ${response.status}：${String(result?.error ?? raw ?? "未知錯誤").slice(0, 240)}` };
    }
    if (result?.ok !== true) return { ok: false, error: String(result?.error ?? "郵件服務未確認寄送成功").slice(0, 240) };
    return { ok: true };
  } catch (error: any) {
    return { ok: false, error: String(error?.message ?? "連線郵件服務失敗").slice(0, 240) };
  }
}

post("/application/status", async (ctx) => {
  const settings = await ctx.runQuery(internal.claims.getSettings, {});
  const now = Date.now();
  const open = !settings || (settings.enabled && now >= settings.startAt && now <= settings.endAt);
  return out({ settings: settings ?? null, open, now });
});

post("/claim", async (ctx, b) => {
  const result: any = await ctx.runMutation(internal.claims.submit, {
    ig: String(b.ig ?? ""), cls: String(b.cls ?? ""), email: String(b.email ?? ""),
  });
  if (!result.ok) return out(result);

  const settings: any = await ctx.runQuery(internal.claims.getSettings, {});
  const place = String(settings?.deliveryPlace || "新竹市東區培英國中 前門");
  const adminEmail = process.env.ADMIN_EMAIL ?? "";
  const timeText = String(settings?.deliveryTime || "依活動公告");
  const vars: Record<string,string> = {
    "#名字": String(result.name ?? ""), "#IG": String(result.ig ?? ""),
    "#班級": String(result.cls ?? ""), "#Email": String(result.email ?? ""),
    "#日期": String(result.date ?? ""), "#時間": String(result.pickupTime || timeText || "16:00"),
    "#地點": place, "#申請名稱": String(settings?.title ?? "領獎登記"),
  };
  const fill = (template: string) => template.replace(/#名字|#IG|#班級|#Email|#日期|#時間|#地點|#申請名稱/g, (key) => vars[key] ?? "");
  const adminSubject = fill(settings?.adminSubject || "培英領獎登記：收到新的申請");
  const adminText = fill(settings?.adminBody || "收到新的領獎申請。\n姓名：#名字\nIG：#IG\n班級：#班級\n申請者 Email：#Email\n領取日期：#日期\n領取時間：#時間");
  const userSubject = fill(settings?.userSubject || "培英領獎登記成功通知");
  const applicantText = fill(settings?.userBody || "#名字 你好：\n\n你的領獎申請已成功登記。\n領取地點：#地點\n領取日期：#日期\n領取時間：#時間\n班級：#班級\nIG 帳號：#IG\n\n若 16:00 領取時間不方便，請聯絡管理員協調調整。\n請於指定日期前往領取，並出示 IG 帳號作為憑證。");

  const [adminMail, applicantMail] = await Promise.all([
    sendEmail(adminEmail, adminSubject, adminText),
    sendEmail(result.email, userSubject, applicantText),
  ]);
  return out({
    ...result,
    emails: { admin: adminMail.ok, applicant: applicantMail.ok },
    emailErrors: { admin: adminMail.error ?? null, applicant: applicantMail.error ?? null },
  });
});

post("/admin/settings", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  return out({ settings: await ctx.runQuery(internal.claims.getSettings, {}) });
});
post("/admin/settings/save", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  await ctx.runMutation(internal.claims.saveSettings, {
    enabled: Boolean(b.enabled), title: String(b.title ?? ""), description: String(b.description ?? ""),
    startAt: Number(b.startAt), endAt: Number(b.endAt),
    deliveryTime: String(b.deliveryTime ?? "依活動公告").slice(0, 100), deliveryPlace: String(b.deliveryPlace ?? "新竹市東區培英國中 前門").slice(0, 200),
  });
  return out({ ok: true });
});

post("/admin/email-templates", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  const s: any = await ctx.runQuery(internal.claims.getSettings, {});
  return out({ templates: s ? { adminSubject: s.adminSubject, adminBody: s.adminBody, userSubject: s.userSubject, userBody: s.userBody } : {} });
});
post("/admin/email-templates/save", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  const old: any = await ctx.runQuery(internal.claims.getSettings, {});
  if (!old) return out({ error: "請先儲存限時申請設定，再設定郵件範本" }, 400);
  await ctx.runMutation(internal.claims.saveSettings, {
    enabled: old.enabled, title: old.title, description: old.description,
    startAt: old.startAt, endAt: old.endAt,
    adminSubject: String(b.adminSubject ?? "").slice(0, 200),
    adminBody: String(b.adminBody ?? "").slice(0, 10000),
    userSubject: String(b.userSubject ?? "").slice(0, 200),
    userBody: String(b.userBody ?? "").slice(0, 10000),
  });
  return out({ ok: true });
});
post("/admin/list", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  await ctx.runMutation(internal.claims.seed, {});
  return out({ rows: await ctx.runQuery(internal.claims.list, {}) });
});
post("/admin/date", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  await ctx.runMutation(internal.claims.setDate, { key: String(b.key), date: String(b.date), pickupTime: String(b.pickupTime ?? "") });
  return out({ ok: true });
});
post("/admin/pick", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  await ctx.runMutation(internal.claims.togglePick, { key: String(b.key) });
  return out({ ok: true });
});
export default http;
