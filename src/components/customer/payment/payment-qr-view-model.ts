import { generateQrMatrix, matrixToSvg } from '@/lib/qr/qr-code';

/** Payment QR payloads and verified checkout links share the same SVG presentation. */
export function paymentQrSvg(qrPayload: string | null | undefined, encodeUrl = false): string | null {

    if (!qrPayload) return null;
    // Nếu qrPayload đã là URL ảnh (http/https hoặc data:)
    if (!encodeUrl && (qrPayload.startsWith('http') || qrPayload.startsWith('data:image'))) {
      return null;
    }
    try {
      const matrix = generateQrMatrix(qrPayload);
      const svg = matrixToSvg(matrix, {
        size: 260,
        margin: 2,
        fgColor: '#1D2522',
        bgColor: '#FFFFFF',
      });
      return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    } catch {
      return null;
    }
}
