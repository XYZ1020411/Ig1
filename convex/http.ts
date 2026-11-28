import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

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

async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const url = process.env.ZOHO_BRIDGE_URL;
  const token = process.env.ZOHO_BRIDGE_TOKEN;
  const from = process.env.ZOHO_EMAIL;
  const password = process.env.ZOHO_APP_PASSWORD;
  if (!url || !token || !from || !password || !to) return false;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, password, to, subject, text }),
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result?.ok === true;
  } catch {
    return false;
  }
}

post("/claim", async (ctx, b) => {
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

  const [adminSent, applicantSent] = await Promise.all([
    sendEmail(adminEmail, "培英領獎登記：收到新的申請", adminText),
    sendEmail(result.email, "培英領獎登記成功通知", applicantText),
  ]);
  return out({ ...result, emails: { admin: adminSent, applicant: applicantSent } });
});

post("/admin/list", async (ctx, b) => {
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
