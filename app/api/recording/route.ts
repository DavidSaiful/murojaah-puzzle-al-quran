import { NextRequest, NextResponse } from "next/server";
import { DriveAuthError, uploadBinaryFile } from "@/lib/drive";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const userId = String(formData.get("userId") ?? "guest").replace(
      /[^a-zA-Z0-9_-]/g,
      "_"
    );
    const surah = String(formData.get("surah") ?? "surah").replace(
      /[^a-zA-Z0-9_-]/g,
      "_"
    );
    const ayat = String(formData.get("ayat") ?? "1").replace(/[^0-9]/g, "");
    const timestamp = String(formData.get("timestamp") ?? Date.now()).replace(
      /[^0-9]/g,
      ""
    );

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File rekaman wajib disertakan." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const fileName = `recordings/${userId}_${surah}_${ayat}_${timestamp}.webm`;

    const uploaded = await uploadBinaryFile(
      fileName,
      file.type || "audio/webm",
      buffer
    );

    return NextResponse.json({ file: uploaded }, { status: 201 });
  } catch (error) {
    if (error instanceof DriveAuthError) {
      return NextResponse.json(
        { error: error.message, authUrl: "/api/auth/google" },
        { status: 401 }
      );
    }
    const message =
      error instanceof Error
        ? error.message
        : "Gagal mengunggah rekaman ke Google Drive.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
