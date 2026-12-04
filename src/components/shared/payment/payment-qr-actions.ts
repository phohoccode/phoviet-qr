"use client";

import { generateQrMatrix, sanitizeQrFilename } from "@/lib/qr/qr-code";

/**
 * Sao chép văn bản vào clipboard với fallback execCommand cho trình duyệt/WebView cũ.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Thử fallback textarea bên dưới nếu Clipboard API bị từ chối trong WebView
    }
  }

  if (typeof document === "undefined" || !document.body) return false;

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export function detectWebShareSupport(): boolean {
  return (
    typeof navigator !== "undefined" && typeof navigator.share === "function"
  );
}

/**
 * Chuyển đổi mã QR thanh toán (chuỗi EMVCo/URL hoặc ảnh) sang PNG Blob độ phân giải cao
 * có đầy đủ Quiet Zone chuẩn ISO (margin = 4) để tải về hoặc chia sẻ.
 */
export async function renderPaymentQrPngBlob({
  qrPayload,
  checkoutUrl,
  pixelSize = 1024,
  margin = 4,
}: {
  qrPayload?: string | null;
  checkoutUrl?: string | null;
  pixelSize?: number;
  margin?: number;
}): Promise<Blob | null> {
  if (typeof document === "undefined") return null;

  const isImageUrl = Boolean(
    qrPayload &&
    (qrPayload.startsWith("http://") ||
      qrPayload.startsWith("https://") ||
      qrPayload.startsWith("data:image/")),
  );

  if (isImageUrl && qrPayload) {
    try {
      const response = await fetch(qrPayload);
      if (!response.ok) return null;
      const blob = await response.blob();
      if (blob.type === "image/png") return blob;
      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width || pixelSize;
        canvas.height = bitmap.height || pixelSize;
        const ctx = canvas.getContext("2d");
        if (!ctx) return blob;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0);
        return await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((out) => resolve(out ?? blob), "image/png"),
        );
      }
      return blob;
    } catch {
      return null;
    }
  }

  const rawText = qrPayload || checkoutUrl;
  if (!rawText) return null;

  try {
    const matrix = generateQrMatrix(rawText);
    const moduleCount = matrix.length;
    const totalModules = moduleCount + margin * 2;
    const modulePx = Math.max(4, Math.floor(pixelSize / totalModules));
    const actualSize = modulePx * totalModules;

    const canvas = document.createElement("canvas");
    canvas.width = actualSize;
    canvas.height = actualSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, actualSize, actualSize);

    ctx.fillStyle = "#0F172A";
    for (let r = 0; r < moduleCount; r += 1) {
      for (let c = 0; c < moduleCount; c += 1) {
        if (matrix[r][c]) {
          ctx.fillRect(
            (c + margin) * modulePx,
            (r + margin) * modulePx,
            modulePx,
            modulePx,
          );
        }
      }
    }

    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), "image/png"),
    );
  } catch {
    return null;
  }
}

export async function downloadPaymentQrImage({
  qrPayload,
  checkoutUrl,
  filename = "VietQR_PhoViet",
}: {
  qrPayload?: string | null;
  checkoutUrl?: string | null;
  filename?: string;
}): Promise<boolean> {
  if (typeof document === "undefined" || typeof URL === "undefined") return false;
  const blob = await renderPaymentQrPngBlob({ qrPayload, checkoutUrl });
  if (!blob) return false;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = sanitizeQrFilename(filename, "png");
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export type ShareQrResult = "shared" | "cancelled" | "unsupported" | "failed";

export async function sharePaymentQrContent({
  qrPayload,
  checkoutUrl,
  amountFormatted,
  reference,
  filename = "VietQR_PhoViet",
}: {
  qrPayload?: string | null;
  checkoutUrl?: string | null;
  amountFormatted: string;
  reference?: string | null;
  filename?: string;
}): Promise<ShareQrResult> {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
    return "unsupported";
  }

  const shareTitle = `Thanh toán VietQR · ${amountFormatted}`;
  const shareText = reference
    ? `Chuyển khoản ${amountFormatted} · Nội dung: ${reference}`
    : `Chuyển khoản thanh toán đơn Phở Việt: ${amountFormatted}`;

  try {
    const blob = await renderPaymentQrPngBlob({ qrPayload, checkoutUrl });
    if (blob && typeof File !== "undefined") {
      const file = new File([blob], sanitizeQrFilename(filename, "png"), {
        type: blob.type || "image/png",
      });
      if (
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          files: [file],
        });
        return "shared";
      }
    }

    await navigator.share({
      title: shareTitle,
      text: shareText,
      ...(checkoutUrl ? { url: checkoutUrl } : {}),
    });
    return "shared";
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      return "cancelled";
    }
    return "failed";
  }
}
