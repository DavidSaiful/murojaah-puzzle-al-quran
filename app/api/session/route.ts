import { NextRequest, NextResponse } from "next/server";
import {
  DriveAuthError,
  listJsonFiles,
  readJson,
  uploadJson,
} from "@/lib/drive";

export const dynamic = "force-dynamic";

interface SessionPayload {
  userId: string;
  timestamp?: number;
  createdAt?: string;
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
    const prefix = userId ? `sessions/${userId}_` : "sessions/";

    const files = await listJsonFiles();
    const sessionFiles = files.filter((file) => file.name.startsWith(prefix));

    const sessions = await Promise.all(
      sessionFiles.map(async (file) => ({
        fileId: file.id,
        fileName: file.name,
        modifiedTime: file.modifiedTime,
        data: await readJson<SessionPayload>(file.id),
      }))
    );

    return NextResponse.json({ sessions });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<SessionPayload>;
    if (!body.userId || typeof body.userId !== "string") {
      return NextResponse.json(
        { error: "Field 'userId' wajib diisi." },
        { status: 400 }
      );
    }

    const timestamp = Date.now();
    const fileName = `sessions/${body.userId}_${timestamp}.json`;
    const payload: SessionPayload = {
      ...body,
      userId: body.userId,
      timestamp,
      createdAt: new Date(timestamp).toISOString(),
    };

    const file = await uploadJson(fileName, payload);

    return NextResponse.json({ file, data: payload }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
