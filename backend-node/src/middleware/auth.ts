import type { NextFunction, Request, Response } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env";
import { prisma } from "../db/prisma";

export type AuthenticatedUser = {
  id: string;
  organisationId: string;
  email: string;
  displayName: string;
  role: "admin" | "inventory" | "staff";
  isActive: boolean;
};

type TokenPayload = {
  sub: string;
  iat: number;
  exp: number;
  iss: "shree-setu-erp";
  aud: "shree-setu-erp-api";
};

function decodePart<T>(part: string): T {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as T;
}

function verifyToken(token: string): TokenPayload {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token");
  const [headerPart, payloadPart, signaturePart] = parts;
  const header = decodePart<{ alg?: string }>(headerPart);
  if (header.alg !== "HS256") throw new Error("Invalid token algorithm");

  const expected = createHmac("sha256", env.JWT_SECRET)
    .update(`${headerPart}.${payloadPart}`)
    .digest();
  const actual = Buffer.from(signaturePart, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error("Invalid token signature");
  }

  const payload = decodePart<TokenPayload>(payloadPart);
  const now = Math.floor(Date.now() / 1000);
  if (
    !payload.sub ||
    !Number.isInteger(payload.exp) ||
    !Number.isInteger(payload.iat) ||
    payload.exp <= now ||
    payload.iat > now + 60 ||
    payload.iss !== "shree-setu-erp" ||
    payload.aud !== "shree-setu-erp-api"
  ) throw new Error("Expired or invalid token");
  return payload;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const match = req.header("authorization")?.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.setHeader("WWW-Authenticate", "Bearer");
    res.status(401).json({ detail: "Authentication required" });
    return;
  }

  try {
    const payload = verifyToken(match[1]);
    const user = await prisma.user.findFirst({
      where: { id: payload.sub, isActive: true },
      select: { id: true, organisationId: true, email: true, displayName: true, role: true, isActive: true }
    });
    if (!user || !["admin", "inventory", "staff"].includes(user.role)) {
      res.setHeader("WWW-Authenticate", "Bearer");
      res.status(401).json({ detail: "Invalid or expired access token" });
      return;
    }
    req.user = user as AuthenticatedUser;
    next();
  } catch {
    res.setHeader("WWW-Authenticate", "Bearer");
    res.status(401).json({ detail: "Invalid or expired access token" });
  }
}

export function requireRoles(...roles: AuthenticatedUser["role"][]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ detail: "Authentication required" });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ detail: "Insufficient permissions" });
      return;
    }
    next();
  };
}

export function createAccessToken(userId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const match = env.JWT_EXPIRES_IN.match(/^(\d+)(s|m|h|d)$/);
  if (!match) throw new Error("JWT_EXPIRES_IN must use s, m, h or d units");
  const amount = Number(match[1]);
  const factor = { s: 1, m: 60, h: 3600, d: 86400 }[match[2] as "s" | "m" | "h" | "d"];
  const payload: TokenPayload = {
    sub: userId, iat: now, exp: now + amount * factor,
    iss: "shree-setu-erp", aud: "shree-setu-erp-api"
  };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const body = encode(payload);
  const signature = createHmac("sha256", env.JWT_SECRET)
    .update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}
