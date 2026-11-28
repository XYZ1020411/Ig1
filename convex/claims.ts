import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";

const BASE: [string, string][] = [
  ["ack122999", "ACK"], ["zyunjie.1104", "章魚"], ["justinishandsomexd1113", "熊顥文"],
  ["cclemon955", "林暐祚"], ["t_y._.s0131", "忻."], ["_kccy._", "荔枝:D"],
  ["math_lover_ray", "張睿張"], ["hwh.__.0803", "奶黃包"], ["twh03_02", "神."],
  ["aing0128", "黃筱涵"], ["eth.an4395", "梁益信"], ["wangqi8352", "王祈"],
  ["enchen_liu", "劉恩辰"], ["cindyylee_1015", "Cindy"],
];

async function ensureSeed(ctx: any) {
  if (await ctx.db.query("claims").first()) return;
  for (let i = 0; i < BASE.length; i++) {
    await ctx.db.insert("claims", {
      ig: BASE[i][0].toLowerCase(), igDisplay: BASE[i][0], name: BASE[i][1],
      date: i < 7 ? "12/14" : "12/15", claimed: false, picked: false,
    });
  }
}

export const seed = internalMutation({ args: {}, handler: async (ctx) => { await ensureSeed(ctx); } });

export const list = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("claims").collect();
    return rows.map((r) => ({
      ig: r.igDisplay, key: r.ig, name: r.name, date: r.date,
      claimed: r.claimed, picked: r.picked, cls: r.cls ?? "", email: r.email ?? "",
    }));
  },
});

export const submit = internalMutation({
  args: { ig: v.string(), cls: v.string(), email: v.string() },
  handler: async (ctx, a) => {
    await ensureSeed(ctx);
    const ig = a.ig.trim().replace(/^@/, "").toLowerCase();
    const cls = a.cls.trim().slice(0, 20);
    const email = a.email.trim().slice(0, 100);
    if (!ig || !cls || !email) return { error: "請完整填寫班級、IG 帳號與電子郵件" };
    if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "電子郵件格式不正確" };
    const r = await ctx.db.query("claims").withIndex("by_ig", (q) => q.eq("ig", ig)).unique();
    if (!r) return { error: "找不到此 IG 帳號在領獎名單中，請確認拼字" };
    await ctx.db.patch(r._id, { cls, email, claimed: true, time: new Date().toISOString() });
    return { ok: true, date: r.date, name: r.name, ig: r.igDisplay, cls, email };
  },
});

export const setDate = internalMutation({
  args: { key: v.string(), date: v.string() },
  handler: async (ctx, a) => {
    if (a.date !== "12/14" && a.date !== "12/15") return;
    const r = await ctx.db.query("claims").withIndex("by_ig", (q) => q.eq("ig", a.key)).unique();
    if (r) await ctx.db.patch(r._id, { date: a.date });
  },
});

export const togglePick = internalMutation({
  args: { key: v.string() },
  handler: async (ctx, a) => {
    const r = await ctx.db.query("claims").withIndex("by_ig", (q) => q.eq("ig", a.key)).unique();
    if (r) await ctx.db.patch(r._id, { picked: !r.picked });
  },
});
