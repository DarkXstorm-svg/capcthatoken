import { Router, type IRouter } from "express";
import { db, tokensTable } from "@workspace/db";
import { eq, desc, count, sql } from "drizzle-orm";
import { GenerateTokenResponse } from "@workspace/api-zod";
import crypto from "crypto";

const router: IRouter = Router();

function generateCaptchaToken(): string {
  const chars = "aZbY0cXdW1eVf2Ug3Th4SiR5jQk6PlO7mNn8MoL9pKqJrIsHtGuFvEwDxCyBzA";
  const timestamp = Date.now().toString(36);
  const randomPart1 = crypto.randomBytes(16).toString("hex");
  const randomPart2 = Array.from({ length: 32 }, () =>
    chars[Math.floor(Math.random() * chars.length)]
  ).join("");
  const checksum = crypto
    .createHash("sha256")
    .update(randomPart1 + timestamp)
    .digest("hex")
    .slice(0, 16);
  return `${randomPart2}${timestamp}${checksum}${randomPart1.slice(0, 8)}`;
}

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

    const token = generateCaptchaToken();
    const tokenId = generateTokenId();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
    const processingTime = Date.now() - startTime;

    await db.insert(tokensTable).values({
      tokenId,
      token,
      status: "valid",
      algorithm: "SHA-256",
      version: "v1.1",
      captchaType: "web-token",
      processingTime,
      generatedAt: now,
      expiresAt,
    });

    GenerateTokenResponse.parse({
      success: true,
      token,
      tokenId,
      generatedAt: now,
      expiresAt,
      metadata: {
        algorithm: "SHA-256",
        version: "v1.1",
        captchaType: "web-token",
        processingTime,
      },
    });

    res.json({
      success: true,
      token,
      tokenId,
      generatedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      metadata: {
        algorithm: "SHA-256",
        version: "v1.1",
        captchaType: "web-token",
        processingTime,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Token generation error:", msg);
    res.status(500).json({ success: false, error: "generation_failed", message: "Failed to generate token" });
  }
});

router.get("/history", async (req, res) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? "20"), 10), 100);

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
    res.status(500).json({ success: false, error: "fetch_failed", message: "Failed to fetch history" });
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
    res.status(500).json({ success: false, error: "stats_failed", message: "Failed to fetch stats" });
  }
});

router.post("/generate-batch", async (req, res) => {
  const startTime = Date.now();
  try {
    const rawCount = req.body?.count ?? 1;
    const count = Math.min(Math.max(parseInt(String(rawCount), 10) || 1, 1), 500);

    await expireOldTokens();

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
    const processingTime = Date.now() - startTime;

    const generatedTokens: string[] = [];

    const rows = Array.from({ length: count }, () => {
      const token = generateCaptchaToken();
      generatedTokens.push(token);
      return {
        tokenId: generateTokenId(),
        token,
        status: "valid" as const,
        algorithm: "SHA-256",
        version: "v1.1",
        captchaType: "web-token",
        processingTime,
        generatedAt: now,
        expiresAt,
      };
    });

    await db.insert(tokensTable).values(rows);

    res.json({
      success: true,
      tokens: generatedTokens,
      count: generatedTokens.length,
      generatedAt: now.toISOString(),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Batch generation error:", msg);
    res.status(500).json({ success: false, error: "batch_failed", message: "Failed to generate tokens" });
  }
});

export default router;
