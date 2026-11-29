import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  claims: defineTable({
    ig: v.string(),
    igDisplay: v.string(),
    name: v.string(),
    date: v.string(),
    pickupTime: v.optional(v.string()),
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
    updatedAt: v.number(),
    adminSubject: v.optional(v.string()),
    adminBody: v.optional(v.string()),
    userSubject: v.optional(v.string()),
    userBody: v.optional(v.string()),
    deliveryTime: v.optional(v.string()),
    deliveryPlace: v.optional(v.string()),
  }).index("by_key", ["key"]),
});
