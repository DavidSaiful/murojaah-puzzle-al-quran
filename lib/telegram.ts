export interface SendTelegramRecordingParams {
  fileName: string;
  caption: string;
  buffer: Buffer;
  mimeType?: string;
}

export interface SendTelegramRecordingResult {
  sent: boolean;
  skipped?: boolean;
  error?: string;
}

export async function sendTelegramRecording({
  fileName,
  caption,
  buffer,
  mimeType = "audio/webm",
}: SendTelegramRecordingParams): Promise<SendTelegramRecordingResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    return {
      sent: false,
      skipped: true,
      error: "TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diatur.",
    };
  }

  try {
    const formData = new FormData();
    formData.append("chat_id", chatId);
    formData.append("caption", caption);
    const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
    formData.append("document", blob, fileName);

    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendDocument`,
      {
        method: "POST",
        body: formData,
      }
    );

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return {
        sent: false,
        error: `Gagal mengirim ke Telegram (HTTP ${response.status})${
          text ? `: ${text.slice(0, 120)}` : ""
        }`,
      };
    }

    const result = (await response.json().catch(() => null)) as {
      ok?: boolean;
      description?: string;
    } | null;

    if (result && result.ok === false) {
      return {
        sent: false,
        error: result.description || "Telegram menolak pengiriman rekaman.",
      };
    }

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error:
        err instanceof Error
          ? `Gagal menghubungi API Telegram: ${err.message}`
          : "Gagal menghubungi API Telegram.",
    };
  }
}
