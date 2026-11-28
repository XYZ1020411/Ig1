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
// 管理員密碼：在 Convex 設定環境變數 ADMIN_PASSWORD，沒設定則預設 1234
const authed = (p: any) => String(p) === (process.env.ADMIN_PASSWORD ?? "1234");

const http = httpRouter();

function post(path: string, fn: (ctx: any, b: any) => Promise<Response>) {
  http.route({
    path, method: "POST",
    handler: httpAction(async (ctx, req) => {
      let b: any = {};
      try { b = JSON.parse(await req.text()); } catch {}
      return fn(ctx, b);
    }),
  });
  http.route({
    path, method: "OPTIONS",
    handler: httpAction(async () => new Response(null, { status: 204, headers: H })),
  });
}

post("/claim", async (ctx, b) =>
  out(await ctx.runMutation(internal.claims.submit, {
    ig: String(b.ig ?? ""), cls: String(b.cls ?? ""), email: String(b.email ?? ""),
  })));

post("/admin/list", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "密碼錯誤" }, 401);
  await ctx.runMutation(internal.claims.seed, {});
  return out({ rows: await ctx.runQuery(internal.claims.list, {}) });
});

post("/admin/date", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "密碼錯誤" }, 401);
  await ctx.runMutation(internal.claims.setDate, { key: String(b.key), date: String(b.date) });
  return out({ ok: true });
});

post("/admin/pick", async (ctx, b) => {
  if (!authed(b.password)) return out({ error: "密碼錯誤" }, 401);
  await ctx.runMutation(internal.claims.togglePick, { key: String(b.key) });
  return out({ ok: true });
});

export default http;
