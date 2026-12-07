export const SESSION_COOKIE_NAME = "via27_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface SessionPayload {
  v: 1;
  exp: number;
}

interface RateLimitEntry {
  count: number;
  firstAttemptAt: number;
}

const failedAttemptsByIp = new Map<string, RateLimitEntry>();

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
    const padLength = (4 - (base64.length % 4)) % 4;
    const padded = base64 + "=".repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "SESSION_SECRET environment variable must be configured (at least 16 characters)."
    );
  }
  return secret;
}

/**
 * Create an HMAC-SHA256 signed session token:
 * base64url(JSON({ v: 1, exp })) + "." + base64url(HMAC_SHA256(payload, SESSION_SECRET))
 */
export async function createSessionToken(
  nowSeconds: number = Math.floor(Date.now() / 1000)
): Promise<string> {
  const secret = getSessionSecret();
  const payload: SessionPayload = {
    v: 1,
    exp: nowSeconds + SESSION_MAX_AGE_SECONDS,
  };
  const encodedPayload = bytesToBase64Url(
    textEncoder.encode(JSON.stringify(payload))
  );
  const key = await importHmacKey(secret);
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(encodedPayload)
  );
  const encodedSignature = bytesToBase64Url(new Uint8Array(signatureBuffer));
  return `${encodedPayload}.${encodedSignature}`;
}

/**
 * Verify an HMAC-SHA256 signed session token using Web Crypto API.
 * Safe to run in both Edge Middleware and Node.js Route Handlers.
 */
export async function verifySessionToken(
  token: string | undefined | null,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  if (!token) return false;
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) return false;

  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0 || dotIndex !== token.lastIndexOf(".")) {
    return false;
  }

  const encodedPayload = token.slice(0, dotIndex);
  const encodedSignature = token.slice(dotIndex + 1);
  if (!encodedPayload || !encodedSignature) return false;

  const signatureBytes = base64UrlToBytes(encodedSignature);
  if (!signatureBytes) return false;

  try {
    const key = await importHmacKey(secret);
    const expectedBuffer = await crypto.subtle.sign(
      "HMAC",
      key,
      textEncoder.encode(encodedPayload)
    );
    const expectedBytes = new Uint8Array(expectedBuffer);

    if (!constantTimeEqual(signatureBytes, expectedBytes)) {
      return false;
    }

    const payloadBytes = base64UrlToBytes(encodedPayload);
    if (!payloadBytes) return false;

    const parsed = JSON.parse(textDecoder.decode(payloadBytes)) as Partial<SessionPayload>;
    if (parsed.v !== 1 || typeof parsed.exp !== "number") {
      return false;
    }

    return parsed.exp > nowSeconds;
  } catch {
    return false;
  }
}

/**
 * Constant-time PIN verification over UTF-8 SHA-256 digests.
 */
export async function verifyPin(inputPin: string): Promise<boolean> {
  const configuredPin = process.env.APP_PIN;
  if (!configuredPin) {
    throw new Error("APP_PIN environment variable is not configured.");
  }

  const [inputDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", textEncoder.encode(inputPin)),
    crypto.subtle.digest("SHA-256", textEncoder.encode(configuredPin)),
  ]);

  return constantTimeEqual(
    new Uint8Array(inputDigest),
    new Uint8Array(expectedDigest)
  );
}

/**
 * Cookie attributes for via27_session.
 */
export function getSessionCookieOptions(maxAge: number = SESSION_MAX_AGE_SECONDS) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

// ----------------------------------------------------------------------------
// In-Memory IP Rate Limiting (max 5 failed attempts / 15 min)
// ----------------------------------------------------------------------------

function pruneExpiredRateLimits(nowMs: number): void {
  if (failedAttemptsByIp.size < 100) return;
  for (const [ip, entry] of failedAttemptsByIp.entries()) {
    if (nowMs - entry.firstAttemptAt >= RATE_LIMIT_WINDOW_MS) {
      failedAttemptsByIp.delete(ip);
    }
  }
}

export function checkLoginRateLimit(
  ip: string,
  nowMs: number = Date.now()
): { allowed: boolean; retryAfterSeconds: number } {
  pruneExpiredRateLimits(nowMs);
  const entry = failedAttemptsByIp.get(ip);
  if (!entry) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const elapsed = nowMs - entry.firstAttemptAt;
  if (elapsed >= RATE_LIMIT_WINDOW_MS) {
    failedAttemptsByIp.delete(ip);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((RATE_LIMIT_WINDOW_MS - elapsed) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedLoginAttempt(
  ip: string,
  nowMs: number = Date.now()
): void {
  const entry = failedAttemptsByIp.get(ip);
  if (!entry || nowMs - entry.firstAttemptAt >= RATE_LIMIT_WINDOW_MS) {
    failedAttemptsByIp.set(ip, { count: 1, firstAttemptAt: nowMs });
    return;
  }
  entry.count += 1;
}

export function clearFailedLoginAttempts(ip: string): void {
  failedAttemptsByIp.delete(ip);
}
