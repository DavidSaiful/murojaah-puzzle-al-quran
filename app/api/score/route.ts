import { NextRequest, NextResponse } from "next/server";
import {
  DriveAuthError,
  findFileByName,
  listJsonFiles,
  readJson,
  updateJson,
  uploadJson,
} from "@/lib/drive";

export const dynamic = "force-dynamic";

interface ScorePayload {
  userId: string;
  [key: string]: unknown;
}

function handleError(error: unknown) {
  if (error instanceof DriveAuthError) {
    return NextResponse.json(
      { error: error.message, authUrl: "/api/auth/google" },
      { status: 503 }
    );
  }
  const message =
    error instanceof Error
      ? error.message
      : "Layanan penyimpanan Google Drive sedang tidak tersedia.";
  return NextResponse.json({ error: message }, { status: 503 });
}

export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get("userId");

    if (userId) {
      const fileName = `scores/${userId}.json`;
      const file = await findFileByName(fileName);

      if (!file) {
        return NextResponse.json({ userId, data: null });
      }

      const data = await readJson<ScorePayload>(file.id);
      return NextResponse.json({ userId, fileId: file.id, data });
    }

    const files = await listJsonFiles();
    const scoreFiles = files.filter((file) => file.name.startsWith("scores/"));

    const scores = await Promise.all(
      scoreFiles.map(async (file) => ({
        fileId: file.id,
        fileName: file.name,
        modifiedTime: file.modifiedTime,
        data: await readJson<ScorePayload>(file.id),
      }))
    );

    return NextResponse.json({ scores });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<ScorePayload>;
    if (!body.userId || typeof body.userId !== "string") {
      return NextResponse.json(
        { error: "Field 'userId' wajib diisi." },
        { status: 400 }
      );
    }

    const fileName = `scores/${body.userId}.json`;
    const payload: ScorePayload = {
      ...body,
      userId: body.userId,
      updatedAt: new Date().toISOString(),
    };

    const existing = await findFileByName(fileName);
    const file = existing
      ? await updateJson(existing.id, payload)
      : await uploadJson(fileName, payload);

    return NextResponse.json(
      { file, data: payload },
      { status: existing ? 200 : 201 }
    );
  } catch (error) {
    return handleError(error);
  }
}
