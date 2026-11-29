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
  }).index("by_ig", ["ig"]).index("by_email", ["email"]),
  applicationSettings: defineTable({
    key: v.string(),
    enabled: v.boolean(),
    title: v.string(),
    description: v.string(),
    startAt: v.number(),
    endAt: v.number(),
    updatedAt: v.number(),\n    adminSubject: v.optional(v.string()),\n    adminBody: v.optional(v.string()),\n    userSubject: v.optional(v.string()),\n    userBody: v.optional(v.string()),\n    deliveryTime: v.optional(v.string()),\n    deliveryPlace: v.optional(v.string()),
  }).index("by_key", ["key"]),
});
