"use server";

import { cookies, headers } from "next/headers";
import crypto from "crypto";
import prisma from "@/lib/prisma";

const COOKIE_NAME = "admin_session";
const SESSION_DAYS = 7;
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest();

/** Constant-time string comparison (hashing first makes lengths equal). */
function safeEqual(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  return (forwarded?.split(",")[0] || h.get("x-real-ip") || "unknown").trim();
}

export async function isAuthorized(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token || token.length < 32) return false;

    const session = await prisma.adminSession.findUnique({
      where: { tokenHash: sha256(token).toString("hex") },
      select: { expiresAt: true },
    });
    return !!session && session.expiresAt > new Date();
  } catch {
    return false;
  }
}

export async function login(password: string): Promise<{ success: boolean; error?: string }> {
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (!expectedPassword) {
    return { success: false, error: "Server is not configured for authentication" };
  }

  const ip = await clientIp();
  const now = new Date();
  const throttle = await prisma.loginThrottle.findUnique({ where: { ip } });

  if (throttle?.lockedUntil && throttle.lockedUntil > now) {
    const mins = Math.ceil((throttle.lockedUntil.getTime() - now.getTime()) / 60000);
    return { success: false, error: `Too many attempts. Try again in ${mins} min.` };
  }

  if (typeof password !== "string" || !safeEqual(password, expectedPassword)) {
    const windowExpired = !throttle || now.getTime() - throttle.windowStart.getTime() > WINDOW_MS;
    const failures = windowExpired ? 1 : throttle!.failures + 1;
    await prisma.loginThrottle.upsert({
      where: { ip },
      create: { ip, failures: 1, windowStart: now },
      update: {
        failures,
        windowStart: windowExpired ? now : undefined,
        lockedUntil: failures >= MAX_FAILURES ? new Date(now.getTime() + LOCK_MS) : null,
      },
    });
    return { success: false, error: "Incorrect password" };
  }

  try {
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.adminSession.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.adminSession.create({
        data: { tokenHash: sha256(token).toString("hex"), expiresAt },
      }),
      prisma.loginThrottle.deleteMany({ where: { ip } }),
    ]);

    const cookieStore = await cookies();
    cookieStore.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
      sameSite: "lax",
    });

    return { success: true };
  } catch (error) {
    console.error("Login session creation error:", error);
    return { success: false, error: "Failed to create session" };
  }
}

export async function logout(): Promise<{ success: boolean }> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (token) {
      await prisma.adminSession.deleteMany({
        where: { tokenHash: sha256(token).toString("hex") },
      });
    }
    cookieStore.delete(COOKIE_NAME);
    return { success: true };
  } catch (error) {
    console.error("Logout error:", error);
    return { success: false };
  }
}
