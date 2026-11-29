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
  const existing = await ctx.db.query("claims").collect();
  if (existing.length) {
    // Fill the default schedule once for the original 14 recipients.
    // Preserve any date/time that an administrator has already customized.
    for (let i = 0; i < BASE.length; i++) {
      const ig = BASE[i][0].toLowerCase();
      const row = existing.find((item: any) => item.ig === ig);
      if (row && !row.pickupTime) {
        await ctx.db.patch(row._id, {
          date: i < 7 ? "12/14" : "12/15",
          pickupTime: "16:00",
        });
      }
    }
    return;
  }
  for (let i = 0; i < BASE.length; i++) {
    await ctx.db.insert("claims", {
      ig: BASE[i][0].toLowerCase(), igDisplay: BASE[i][0], name: BASE[i][1],
      date: i < 7 ? "12/14" : "12/15", pickupTime: "16:00",
      claimed: false, picked: false,
    });
  }
}

export const seed = internalMutation({ args: {}, handler: async (ctx) => { await ensureSeed(ctx); } });

export const list = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("claims").collect();
    return rows.map((r) => ({
      ig: r.igDisplay, key: r.ig, name: r.name, date: r.date, pickupTime: r.pickupTime ?? "",
      claimed: r.claimed, picked: r.picked, cls: r.cls ?? "", email: r.email ?? "",
    }));
  },
});

export const getSettings = internalQuery({
  args: {},
  handler: async (ctx) => await ctx.db.query("applicationSettings")
    .withIndex("by_key", (q) => q.eq("key", "main")).unique(),
});

export const saveSettings = internalMutation({
  args: {
    enabled: v.boolean(), title: v.string(), description: v.string(),
    startAt: v.number(), endAt: v.number(),
    adminSubject: v.optional(v.string()), adminBody: v.optional(v.string()),
    userSubject: v.optional(v.string()), userBody: v.optional(v.string()),
    deliveryTime: v.optional(v.string()), deliveryPlace: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    if (a.endAt <= a.startAt) throw new Error("截止時間必須晚於開始時間");
    const old = await ctx.db.query("applicationSettings")
      .withIndex("by_key", (q) => q.eq("key", "main")).unique();
    const data = { ...a, adminSubject: a.adminSubject ?? old?.adminSubject, adminBody: a.adminBody ?? old?.adminBody, userSubject: a.userSubject ?? old?.userSubject, userBody: a.userBody ?? old?.userBody, deliveryTime: a.deliveryTime ?? old?.deliveryTime, deliveryPlace: a.deliveryPlace ?? old?.deliveryPlace, title: a.title.trim().slice(0, 80), description: a.description.trim().slice(0, 500), updatedAt: Date.now() };
    if (old) await ctx.db.patch(old._id, data);
    else await ctx.db.insert("applicationSettings", { key: "main", ...data });
    return { ok: true };
  },
});

export const submit = internalMutation({
  args: { ig: v.string(), cls: v.string(), email: v.string() },
  handler: async (ctx, a) => {
    await ensureSeed(ctx);
    const settings = await ctx.db.query("applicationSettings")
      .withIndex("by_key", (q) => q.eq("key", "main")).unique();
    const now = Date.now();
    if (settings) {
      if (!settings.enabled) return { error: "目前尚未開放申請" };
      if (now < settings.startAt) return { error: "申請尚未開始，請於開放時間再試" };
      if (now > settings.endAt) return { error: "申請時間已截止" };
    }
    const ig = a.ig.trim().replace(/^@/, "").toLowerCase();
    const cls = a.cls.trim().slice(0, 20);
    const email = a.email.trim().toLowerCase().slice(0, 100);
    if (!ig || !cls || !email) return { error: "請完整填寫班級、IG 帳號與電子郵件" };
    if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "電子郵件格式不正確" };
    const r = await ctx.db.query("claims").withIndex("by_ig", (q) => q.eq("ig", ig)).unique();
    if (!r) return { error: "找不到此 IG 帳號在領獎名單中，請確認拼字" };
    if (r.claimed) return { error: "此 IG 帳號已申請過，每人限申請一次" };
    // Email is normalized to lowercase before lookup.
    const emailMatches = await ctx.db.query("claims")
      .withIndex("by_email", (q) => q.eq("email", email)).collect();
    if (emailMatches.length > 0) {
      return { error: "此電子郵件已使用過，請勿重複申請；每個 Email 限登記一次" };
    }
    await ctx.db.patch(r._id, { cls, email, claimed: true, time: new Date().toISOString() });
    return { ok: true, date: r.date, pickupTime: r.pickupTime ?? "", name: r.name, ig: r.igDisplay, cls, email };
  },
});

export const setDate = internalMutation({
  args: { key: v.string(), date: v.string(), pickupTime: v.optional(v.string()) },
  handler: async (ctx, a) => {
    if (!a.date.trim() || a.date.length > 30) return;
    const r = await ctx.db.query("claims").withIndex("by_ig", (q) => q.eq("ig", a.key)).unique();
    if (r) await ctx.db.patch(r._id, { date: a.date.trim(), pickupTime: (a.pickupTime ?? "").trim().slice(0, 50) });
  },
});

export const togglePick = internalMutation({
  args: { key: v.string() },
  handler: async (ctx, a) => {
    const r = await ctx.db.query("claims").withIndex("by_ig", (q) => q.eq("ig", a.key)).unique();
    if (r) await ctx.db.patch(r._id, { picked: !r.picked });
  },
});
