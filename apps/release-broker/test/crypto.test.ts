import { describe, expect, it } from "vitest";
import { createAppJwt, importAppPrivateKey, signWebhookBody, verifyWebhookSignature } from "../src/crypto";
import { testKeys } from "./helpers";

const dec = (s: string) => JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/")));

describe("webhook signatures", () => {
  it("accepts GitHub's documented example", async () => {
    // https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries#testing-the-webhook-payload-validation
    const ok = await verifyWebhookSignature(
      "It's a Secret to Everybody",
      "Hello, World!",
      "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17",
    );
    expect(ok).toBe(true);
  });

  it("rejects wrong, malformed and missing signatures", async () => {
    const sig = await signWebhookBody("s3cret", "{}");
    expect(await verifyWebhookSignature("s3cret", "{}", sig)).toBe(true);
    expect(await verifyWebhookSignature("other", "{}", sig)).toBe(false);
    expect(await verifyWebhookSignature("s3cret", "{ }", sig)).toBe(false);
    expect(await verifyWebhookSignature("s3cret", "{}", sig.replace("sha256=", "sha1="))).toBe(false);
    expect(await verifyWebhookSignature("s3cret", "{}", "sha256=zz")).toBe(false);
    expect(await verifyWebhookSignature("s3cret", "{}", null)).toBe(false);
  });
});

describe("GitHub App JWT", () => {
  it("signs RS256 JWTs from PKCS#1 and PKCS#8 keys", async () => {
    const keys = await testKeys();
    for (const pem of [keys.pkcs1Pem, keys.pkcs8Pem, keys.pkcs1Pem.replace(/\n/g, "\\n")]) {
      const key = await importAppPrivateKey(pem);
      const now = Date.UTC(2026, 11, 13, 12, 0, 0);
      const jwt = await createAppJwt("424242", key, now);
      const [h, p, s] = jwt.split(".");
      expect(dec(h)).toEqual({ alg: "RS256", typ: "JWT" });
      const claims = dec(p);
      expect(claims.iss).toBe(424242);
      expect(claims.iat).toBe(now / 1000 - 60);
      expect(claims.exp - claims.iat).toBeLessThanOrEqual(600);
      const sig = Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", keys.publicKey, sig, new TextEncoder().encode(h + "." + p));
      expect(valid).toBe(true);
    }
  });

  it("rejects text that is not a PEM key", async () => {
    await expect(importAppPrivateKey("not a key")).rejects.toThrow(/not a PEM/);
  });
});
