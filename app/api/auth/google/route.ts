import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthUrl } from "@/lib/drive";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = crypto.randomBytes(16).toString("hex");
    const authUrl = getAuthUrl(state);

    const response = NextResponse.redirect(authUrl);
    response.cookies.set("oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 10,
    });

    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal membuat URL otorisasi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
