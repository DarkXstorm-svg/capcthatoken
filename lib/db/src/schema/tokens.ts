import { pgTable, text, serial, timestamp, real, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tokenStatusEnum = pgEnum("token_status", ["valid", "expired", "used"]);

export const tokensTable = pgTable("tokens", {
  id: serial("id").primaryKey(),
  tokenId: text("token_id").notNull().unique(),
  token: text("token").notNull(),
  status: tokenStatusEnum("status").notNull().default("valid"),
  algorithm: text("algorithm"),
  version: text("version"),
  captchaType: text("captcha_type"),
  processingTime: real("processing_time"),
  generatedAt: timestamp("generated_at").notNull().defaultNow(),
  expiresAt: timestamp("expires_at").notNull(),
});

export const insertTokenSchema = createInsertSchema(tokensTable).omit({ id: true });
export type InsertToken = z.infer<typeof insertTokenSchema>;
export type Token = typeof tokensTable.$inferSelect;
