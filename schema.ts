import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  claims: defineTable({
    ig: v.string(), // 小寫、不含 @
    igDisplay: v.string(),
    name: v.string(),
    date: v.string(), // "12/14" | "12/15"
    claimed: v.boolean(),
    picked: v.boolean(),
    cls: v.optional(v.string()),
    email: v.optional(v.string()),
    time: v.optional(v.string()),
  }).index("by_ig", ["ig"]),
});
