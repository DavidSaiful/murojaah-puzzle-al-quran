import { NextRequest, NextResponse } from "next/server";
import { exchangeCodeForTokens } from "@/lib/drive";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");

  if (oauthError) {
    return NextResponse.json(
      { error: `Otorisasi Google dibatalkan atau gagal: ${oauthError}` },
      { status: 400 }
    );
  }

  if (!code) {
    return NextResponse.json(
      { error: "Parameter 'code' tidak ditemukan pada callback." },
      { status: 400 }
    );
  }

  const savedState = request.cookies.get("oauth_state")?.value;
  if (savedState && state !== savedState) {
    return NextResponse.json(
      { error: "State OAuth tidak valid." },
      { status: 400 }
    );
  }

  try {
    await exchangeCodeForTokens(code);
    const response = NextResponse.redirect(new URL("/", request.url));
    response.cookies.delete("oauth_state");
    return response;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menukar code dengan token Google.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
