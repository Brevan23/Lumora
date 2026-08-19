import { NextResponse } from "next/server";
import { addSubscriber } from "@/lib/subscribers";
import { createShippingTokenValue } from "@/lib/shippingToken";
import {
  FREE_SHIPPING_COOKIE,
  FREE_SHIPPING_TOKEN_MAX_AGE_SECONDS,
} from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email =
    typeof (body as { email?: unknown })?.email === "string"
      ? (body as { email: string }).email.trim().toLowerCase()
      : "";

  if (!EMAIL_REGEX.test(email)) {
    return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
  }

  try {
    await addSubscriber(email);
  } catch (err) {
    console.error("/api/subscribe failed", err);
    return NextResponse.json({ error: "Could not save your email. Please try again." }, { status: 500 });
  }

  let token: string;
  try {
    token = createShippingTokenValue();
  } catch (err) {
    // ADMIN_SESSION_SECRET unset — email is saved, but no waiver cookie.
    console.error("Could not sign free-shipping token", err);
    return NextResponse.json({ ok: true });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(FREE_SHIPPING_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: FREE_SHIPPING_TOKEN_MAX_AGE_SECONDS,
  });
  return res;
}
