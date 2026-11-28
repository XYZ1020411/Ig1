import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  claims: defineTable({
    ig: v.string(),
    igDisplay: v.string(),
    name: v.string(),
    date: v.string(),
    claimed: v.boolean(),
    picked: v.boolean(),
    cls: v.optional(v.string()),
    email: v.optional(v.string()),
    time: v.optional(v.string()),
  }).index("by_ig", ["ig"]),
});
