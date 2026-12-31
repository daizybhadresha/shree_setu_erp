import { Router } from "express";
import argon2 from "argon2";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { createAccessToken, requireAuth } from "../middleware/auth";

export const authRouter = Router();

const loginSchema = z.object({
  organisation_slug: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
});
const dummyHashPromise = argon2.hash("not-a-real-user-password");

function userResponse(user: {
  id: string; email: string; displayName: string; role: string; isActive: boolean;
}) {
  return {
    id: user.id, email: user.email, display_name: user.displayName,
    role: user.role, is_active: user.isActive
  };
}

authRouter.post("/auth/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ detail: parsed.error.issues.map((issue) => ({
      loc: ["body", ...issue.path], msg: issue.message, type: issue.code
    })) });
    return;
  }

  const payload = parsed.data;
  const organisation = await prisma.organisation.findFirst({
    where: { slug: payload.organisation_slug.toLowerCase() }
  });
  const user = organisation ? await prisma.user.findFirst({
    where: {
      organisationId: organisation.id,
      email: payload.email.toLowerCase(),
      isActive: true
    }
  }) : null;

  if (!user) {
    await argon2.verify(await dummyHashPromise, payload.password).catch(() => false);
    res.status(401).json({ detail: "Invalid credentials" });
    return;
  }
  const validPassword = await argon2.verify(user.passwordHash, payload.password).catch(() => false);
  if (!validPassword) {
    res.status(401).json({ detail: "Invalid credentials" });
    return;
  }

  res.json({
    access_token: createAccessToken(user.id),
    token_type: "bearer",
    user: userResponse(user)
  });
});

authRouter.get("/auth/me", requireAuth, (req, res) => {
  res.json(userResponse(req.user!));
});
