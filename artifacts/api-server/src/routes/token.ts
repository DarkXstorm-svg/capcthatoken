import { Router, type IRouter } from "express";
import { db, tokensTable } from "@workspace/db";
import { eq, desc, count, sql } from "drizzle-orm";
import crypto from "crypto";
import { generateRealToken, warmup } from "../yidun-service.js";

const router: IRouter = Router();

warmup().catch(() => {});

function generateTokenId(): string {
  return crypto.randomUUID();
}

async function expireOldTokens() {
  await db
    .update(tokensTable)
    .set({ status: "expired" })
    .where(
      sql`${tokensTable.expiresAt} <= NOW() AND ${tokensTable.status} = 'valid'`
    );
}

router.post("/generate", async (req, res) => {
  const startTime = Date.now();
  try {
    await expireOldTokens();

    const token = await generateRealToken();
    const processingTime = Date.now() - startTime;

    if (!token) {
      return res.status(502).json({
        success: false,
        error: "captcha_failed",
        message: "Could not solve CAPTCHA. Yidun returned invalid result.",
      });
    }

    const tokenId = generateTokenId();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);

    await db.insert(tokensTable).values({
      tokenId,
      token,
      status: "valid",
      algorithm: "Yidun-v3",
      version: "v2.28.5",
      captchaType: "click-captcha-7",
      processingTime,
      generatedAt: now,
      expiresAt,
    });

    res.json({
      success: true,
      token,
      tokenId,
      generatedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      metadata: {
        algorithm: "Yidun-v3",
        version: "v2.28.5",
        captchaType: "click-captcha-7",
        processingTime,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Token generation error:", msg);
    res.status(500).json({ success: false, error: "generation_failed", message: msg });
  }
});

router.get("/history", async (req, res) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? "50"), 10), 100);
    await expireOldTokens();

    const tokens = await db
      .select()
      .from(tokensTable)
      .orderBy(desc(tokensTable.generatedAt))
      .limit(limit);

    const totalResult = await db.select({ value: count() }).from(tokensTable);
    const total = Number(totalResult[0]?.value ?? 0);

    const mapped = tokens.map((t) => ({
      id: String(t.id),
      token: t.token,
      status: t.status as "valid" | "expired" | "used",
      generatedAt: t.generatedAt.toISOString(),
      expiresAt: t.expiresAt.toISOString(),
      metadata: {
        algorithm: t.algorithm ?? undefined,
        version: t.version ?? undefined,
        captchaType: t.captchaType ?? undefined,
        processingTime: t.processingTime ?? undefined,
      },
    }));

    res.json({ tokens: mapped, total });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("History fetch error:", msg);
    res.status(500).json({ success: false, error: "fetch_failed", message: msg });
  }
});

router.get("/stats", async (req, res) => {
  try {
    await expireOldTokens();

    const totalResult = await db.select({ value: count() }).from(tokensTable);
    const total = Number(totalResult[0]?.value ?? 0);

    const validResult = await db
      .select({ value: count() })
      .from(tokensTable)
      .where(eq(tokensTable.status, "valid"));
    const valid = Number(validResult[0]?.value ?? 0);

    const expiredResult = await db
      .select({ value: count() })
      .from(tokensTable)
      .where(eq(tokensTable.status, "expired"));
    const expired = Number(expiredResult[0]?.value ?? 0);

    const usedResult = await db
      .select({ value: count() })
      .from(tokensTable)
      .where(eq(tokensTable.status, "used"));
    const used = Number(usedResult[0]?.value ?? 0);

    const successRate = total > 0 ? Math.round((valid / total) * 100) : 100;

    res.json({
      totalGenerated: total,
      validTokens: valid,
      expiredTokens: expired,
      usedTokens: used,
      successRate,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Stats fetch error:", msg);
    res.status(500).json({ success: false, error: "stats_failed", message: msg });
  }
});

router.post("/generate-batch", async (req, res) => {
  const startTime = Date.now();
  try {
    const rawCount = req.body?.count ?? 1;
    const batchSize = Math.min(Math.max(parseInt(String(rawCount), 10) || 1, 1), 500);

    await expireOldTokens();

    const results: string[] = [];
    const failed: number[] = [];

    for (let i = 0; i < batchSize; i++) {
      const token = await generateRealToken();
      if (token) {
        results.push(token);
      } else {
        failed.push(i + 1);
      }
    }

    if (results.length === 0) {
      return res.status(502).json({
        success: false,
        error: "all_failed",
        message: "No tokens could be generated. CAPTCHA solving failed for all attempts.",
        failed: batchSize,
      });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
    const processingTime = Date.now() - startTime;

    const rows = results.map((token) => ({
      tokenId: generateTokenId(),
      token,
      status: "valid" as const,
      algorithm: "Yidun-v3",
      version: "v2.28.5",
      captchaType: "click-captcha-7",
      processingTime,
      generatedAt: now,
      expiresAt,
    }));

    await db.insert(tokensTable).values(rows);

    res.json({
      success: true,
      tokens: results,
      count: results.length,
      failed: failed.length,
      generatedAt: now.toISOString(),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Batch generation error:", msg);
    res.status(500).json({ success: false, error: "batch_failed", message: msg });
  }
});

router.delete("/all", async (_req, res) => {
  try {
    await db.delete(tokensTable);
    res.json({ success: true, message: "All tokens deleted." });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Delete all error:", msg);
    res.status(500).json({ success: false, error: "delete_failed", message: msg });
  }
});

export default router;
