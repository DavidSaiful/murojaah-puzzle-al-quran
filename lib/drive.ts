import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { google, drive_v3 } from "googleapis";

const TOKENS_FILE_PATH = path.join(process.cwd(), ".tokens.json");
const DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive.file"];

export interface StoredTokens {
  refresh_token?: string;
  access_token?: string;
  expiry_date?: number;
  token_type?: string;
  scope?: string;
}

export interface DriveFileSummary {
  id: string;
  name: string;
  modifiedTime?: string | null;
}

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriveAuthError";
  }
}

function getOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "Environment variable GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, dan GOOGLE_REDIRECT_URI harus diatur."
    );
  }

  return { clientId, clientSecret, redirectUri };
}

function getFolderId(): string {
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  if (!folderId) {
    throw new Error("Environment variable GOOGLE_DRIVE_FOLDER_ID harus diatur.");
  }
  return folderId;
}

export function createOAuth2Client() {
  const { clientId, clientSecret, redirectUri } = getOAuthConfig();
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function getAuthUrl(state?: string): string {
  const oauth2Client = createOAuth2Client();
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: DRIVE_SCOPES,
    ...(state ? { state } : {}),
  });
}

export function readStoredTokens(): StoredTokens | null {
  const envRefreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
  if (envRefreshToken) {
    return { refresh_token: envRefreshToken };
  }

  if (!fs.existsSync(TOKENS_FILE_PATH)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(TOKENS_FILE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as StoredTokens;
    if (!parsed.refresh_token) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveTokens(tokens: StoredTokens): void {
  try {
    const existing = fs.existsSync(TOKENS_FILE_PATH)
      ? (() => {
          try {
            return JSON.parse(
              fs.readFileSync(TOKENS_FILE_PATH, "utf-8")
            ) as StoredTokens;
          } catch {
            return {};
          }
        })()
      : {};

    const merged: StoredTokens = {
      ...existing,
      ...tokens,
      refresh_token: tokens.refresh_token ?? existing.refresh_token,
    };

    fs.writeFileSync(
      TOKENS_FILE_PATH,
      JSON.stringify(merged, null, 2),
      "utf-8"
    );
  } catch {
    // Ignore write failure on read-only serverless filesystems (use GOOGLE_REFRESH_TOKEN env)
  }
}

export async function exchangeCodeForTokens(
  code: string
): Promise<StoredTokens> {
  const oauth2Client = createOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);

  const normalized: StoredTokens = {
    refresh_token: tokens.refresh_token ?? undefined,
    access_token: tokens.access_token ?? undefined,
    expiry_date: tokens.expiry_date ?? undefined,
    token_type: tokens.token_type ?? undefined,
    scope: tokens.scope ?? undefined,
  };

  saveTokens(normalized);
  return normalized;
}

function formatDriveError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof DriveAuthError) {
    return error;
  }

  const errObj = error as {
    code?: number | string;
    status?: number;
    message?: string;
  };
  const status = errObj?.status ?? (typeof errObj?.code === "number" ? errObj.code : undefined);
  const rawMsg = errObj?.message ?? "";

  if (status === 401 || rawMsg.includes("invalid_grant")) {
    return new DriveAuthError(
      "Token Google Drive kedaluwarsa atau tidak valid. Silakan perbarui GOOGLE_REFRESH_TOKEN."
    );
  }

  if (status === 403 || status === 429 || rawMsg.toLowerCase().includes("quota")) {
    return new Error(
      "Batas kuota atau izin akses Google Drive terlampaui. Coba beberapa saat lagi."
    );
  }

  if (
    errObj?.code === "ENOTFOUND" ||
    errObj?.code === "ETIMEDOUT" ||
    errObj?.code === "ECONNRESET"
  ) {
    return new Error(
      "Koneksi jaringan ke Google Drive gagal. Periksa koneksi internet Anda."
    );
  }

  return new Error(rawMsg ? `${fallbackMessage}: ${rawMsg}` : fallbackMessage);
}

function getDriveClient(): drive_v3.Drive {
  const tokens = readStoredTokens();
  if (!tokens?.refresh_token) {
    throw new DriveAuthError(
      "Drive belum terotorisasi, silakan set GOOGLE_REFRESH_TOKEN di Vercel atau otorisasi melalui /api/auth/google."
    );
  }

  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({
    refresh_token: tokens.refresh_token,
    access_token: tokens.access_token,
    expiry_date: tokens.expiry_date,
  });

  return google.drive({ version: "v3", auth: oauth2Client });
}

export async function uploadJson<T = unknown>(
  fileName: string,
  data: T
): Promise<DriveFileSummary> {
  try {
    const drive = getDriveClient();
    const folderId = getFolderId();

    const res = await drive.files.create({
      requestBody: {
        name: fileName,
        mimeType: "application/json",
        parents: [folderId],
      },
      media: {
        mimeType: "application/json",
        body: JSON.stringify(data, null, 2),
      },
      fields: "id, name, modifiedTime",
    });

    if (!res.data.id || !res.data.name) {
      throw new Error("Gagal mengunggah file JSON ke Google Drive.");
    }

    return {
      id: res.data.id,
      name: res.data.name,
      modifiedTime: res.data.modifiedTime,
    };
  } catch (error) {
    throw formatDriveError(error, "Gagal mengunggah file JSON ke Google Drive");
  }
}

export async function uploadBinaryFile(
  fileName: string,
  mimeType: string,
  buffer: Buffer
): Promise<DriveFileSummary> {
  try {
    const drive = getDriveClient();
    const folderId = getFolderId();

    const res = await drive.files.create({
      requestBody: {
        name: fileName,
        mimeType,
        parents: [folderId],
      },
      media: {
        mimeType,
        body: Readable.from(buffer),
      },
      fields: "id, name, modifiedTime",
    });

    if (!res.data.id || !res.data.name) {
      throw new Error("Gagal mengunggah file ke Google Drive.");
    }

    return {
      id: res.data.id,
      name: res.data.name,
      modifiedTime: res.data.modifiedTime,
    };
  } catch (error) {
    throw formatDriveError(error, "Gagal mengunggah file ke Google Drive");
  }
}

export async function listJsonFiles(): Promise<DriveFileSummary[]> {
  try {
    const drive = getDriveClient();
    const folderId = getFolderId();

    const res = await drive.files.list({
      q: `'${folderId}' in parents and mimeType = 'application/json' and trashed = false`,
      fields: "files(id, name, modifiedTime)",
      orderBy: "modifiedTime desc",
      pageSize: 100,
    });

    const files = res.data.files ?? [];
    return files
      .filter((file): file is { id: string; name: string; modifiedTime?: string | null } =>
        Boolean(file.id && file.name)
      )
      .map((file) => ({
        id: file.id,
        name: file.name,
        modifiedTime: file.modifiedTime,
      }));
  } catch (error) {
    throw formatDriveError(error, "Gagal membaca daftar file dari Google Drive");
  }
}

export async function readJson<T = unknown>(fileId: string): Promise<T> {
  try {
    const drive = getDriveClient();

    const res = await drive.files.get(
      { fileId, alt: "media" },
      { responseType: "json" }
    );

    if (typeof res.data === "string") {
      return JSON.parse(res.data) as T;
    }

    return res.data as T;
  } catch (error) {
    throw formatDriveError(error, "Gagal membaca file JSON dari Google Drive");
  }
}

export async function updateJson<T = unknown>(
  fileId: string,
  data: T
): Promise<DriveFileSummary> {
  try {
    const drive = getDriveClient();

    const res = await drive.files.update({
      fileId,
      media: {
        mimeType: "application/json",
        body: JSON.stringify(data, null, 2),
      },
      fields: "id, name, modifiedTime",
    });

    if (!res.data.id || !res.data.name) {
      throw new Error("Gagal memperbarui file JSON di Google Drive.");
    }

    return {
      id: res.data.id,
      name: res.data.name,
      modifiedTime: res.data.modifiedTime,
    };
  } catch (error) {
    throw formatDriveError(error, "Gagal memperbarui file JSON di Google Drive");
  }
}

export async function findFileByName(
  fileName: string
): Promise<DriveFileSummary | null> {
  try {
    const drive = getDriveClient();
    const folderId = getFolderId();
    const escapedName = fileName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

    const res = await drive.files.list({
      q: `'${folderId}' in parents and name = '${escapedName}' and trashed = false`,
      fields: "files(id, name, modifiedTime)",
      pageSize: 1,
    });

    const file = res.data.files?.[0];
    if (!file?.id || !file?.name) {
      return null;
    }

    return {
      id: file.id,
      name: file.name,
      modifiedTime: file.modifiedTime,
    };
  } catch (error) {
    throw formatDriveError(error, "Gagal mencari file di Google Drive");
  }
}
