import { NextRequest, NextResponse } from "next/server";
import { uploadBinaryFile } from "@/lib/drive";
import { sendTelegramRecording } from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const rawUserId = String(formData.get("userId") ?? "guest");
    const userId = rawUserId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const userName = String(formData.get("userName") ?? rawUserId).trim();
    const rawSurah = String(formData.get("surah") ?? "surah");
    const surahSlug = rawSurah.replace(/[^a-zA-Z0-9_-]/g, "_");
    const ayat = String(formData.get("ayat") ?? "1").replace(/[^0-9]/g, "");
    const timestamp = String(formData.get("timestamp") ?? Date.now()).replace(
      /[^0-9]/g,
      ""
    );
    const score = formData.get("score");
    const bintang = formData.get("bintang");
    const shouldSendTelegram = formData.get("sendTelegram") !== "false";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { telegramSent: false, error: "File rekaman wajib disertakan." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeType = file.type || "audio/webm";
    const baseFileName = `${userId}_${surahSlug}_${ayat}_${timestamp}.webm`;
    const driveFileName = `recordings/${baseFileName}`;

    let driveUrl: string | undefined;
    let driveFile: { id: string; name: string; modifiedTime?: string | null } | undefined;
    let driveError: string | undefined;

    try {
      const uploaded = await uploadBinaryFile(driveFileName, mimeType, buffer);
      driveFile = uploaded;
      driveUrl = `https://drive.google.com/file/d/${uploaded.id}/view`;
    } catch (err) {
      driveError =
        err instanceof Error
          ? err.message
          : "Gagal mengunggah rekaman ke Google Drive.";
    }

    let telegramSent = false;
    let telegramError: string | undefined;

    if (shouldSendTelegram) {
      const captionLines = [
        `Rekaman Murojaah Al-Quran`,
        `Peserta: ${userName || userId}`,
        `Surah: ${rawSurah} Ayat ${ayat}`,
      ];
      if (score !== null && score !== "") {
        captionLines.push(`Skor Sesi: ${String(score)}`);
      }
      if (bintang !== null && bintang !== "") {
        captionLines.push(`Bintang: ${String(bintang)}`);
      }

      const tgResult = await sendTelegramRecording({
        fileName: baseFileName,
        caption: captionLines.join("\n"),
        buffer,
        mimeType,
      });

      telegramSent = tgResult.sent;
      if (!tgResult.sent && !tgResult.skipped) {
        telegramError = tgResult.error;
      }
    }

    return NextResponse.json(
      {
        file: driveFile,
        driveUrl,
        telegramSent,
        error: driveError ?? telegramError,
      },
      { status: driveFile ? 201 : 200 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memproses rekaman audio.";
    return NextResponse.json(
      { telegramSent: false, error: message },
      { status: 500 }
    );
  }
}
