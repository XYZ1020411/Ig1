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

post("/application/status", async (ctx) => {\n  const settings = await ctx.runQuery(internal.claims.getSettings, {});\n  const now = Date.now();\n  const open = !settings || (settings.enabled && now >= settings.startAt && now <= settings.endAt);\n  return out({ settings: settings ?? null, open, now });\n});\n\npost("/claim", async (ctx, b) => {
  const result: any = await ctx.runMutation(internal.claims.submit, {
    ig: String(b.ig ?? ""), cls: String(b.cls ?? ""), email: String(b.email ?? ""),
  });
  if (!result.ok) return out(result);

  const place = "新竹市東區培英國中 前門";
  const adminEmail = process.env.ADMIN_EMAIL ?? "";
  const adminText = [
    "收到新的領獎申請。",
    `姓名：${result.name}`,
    `IG：${result.ig}`,
    `班級：${result.cls}`,
    `申請者 Email：${result.email}`,
    `領取日期：${result.date}`,
  ].join("\n");
  const applicantText = [
    `${result.name} 你好：`,
    "",
    "你的領獎申請已成功登記。",
    `領取地點：${place}`,
    `領取日期：${result.date}`,
    `班級：${result.cls}`,
    `IG 帳號：${result.ig}`,
    "",
    "請於指定日期前往領取，並出示 IG 帳號作為憑證。",
  ].join("\n");

  const [adminMail, applicantMail] = await Promise.all([
    sendEmail(adminEmail, "培英領獎登記：收到新的申請", adminText),
    sendEmail(result.email, "培英領獎登記成功通知", applicantText),
  ]);
  return out({
    ...result,
    emails: { admin: adminMail.ok, applicant: applicantMail.ok },
    emailErrors: { admin: adminMail.error ?? null, applicant: applicantMail.error ?? null },
  });
});

post("/admin/settings", async (ctx, b) => {\n  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);\n  return out({ settings: await ctx.runQuery(internal.claims.getSettings, {}) });\n});\npost("/admin/settings/save", async (ctx, b) => {\n  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);\n  await ctx.runMutation(internal.claims.saveSettings, {\n    enabled: Boolean(b.enabled), title: String(b.title ?? ""), description: String(b.description ?? ""),\n    startAt: Number(b.startAt), endAt: Number(b.endAt),\n  });\n  return out({ ok: true });\n});\n\npost("/admin/list", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  await ctx.runMutation(internal.claims.seed, {});
  return out({ rows: await ctx.runQuery(internal.claims.list, {}) });
});
post("/admin/date", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  await ctx.runMutation(internal.claims.setDate, { key: String(b.key), date: String(b.date) });
  return out({ ok: true });
});
post("/admin/pick", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "管理員密碼錯誤或尚未設定" }, 401);
  await ctx.runMutation(internal.claims.togglePick, { key: String(b.key) });
  return out({ ok: true });
});
export default http;
