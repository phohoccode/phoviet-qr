import { useEffect, useRef, useState } from 'react';
import {
  generateQrMatrix, matrixToSvg, downloadSvgString, downloadPngFromMatrix,
} from '@/lib/qr/qr-code';

/** Browser-only output for a public QR URL supplied by the server. */
export function useQrOutput(publicUrl: string, filenameBase: string) {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [printingUrl, setPrintingUrl] = useState<string | null>(null);
  const copiedLink = Boolean(publicUrl) && copiedUrl === publicUrl;
  const isPrinting = Boolean(publicUrl) && printingUrl === publicUrl;
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const printTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    return () => {
      generation.current += 1;
      if (copyTimer.current) clearTimeout(copyTimer.current);
      if (printTimer.current) clearTimeout(printTimer.current);
    };
  }, [publicUrl]);

  const handleCopyLink = async () => {
    if (!publicUrl) return;
    const current = generation.current;
    try {
      await navigator.clipboard.writeText(publicUrl);
      if (current !== generation.current) return;
      setCopiedUrl(publicUrl);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // Clipboard access may be denied by the browser.
    }
  };

  const handleDownloadSvg = () => {
    if (!publicUrl) return;
    try {
      const matrix = generateQrMatrix(publicUrl);
      const svg = matrixToSvg(matrix, {
        margin: 4, size: 512, fgColor: '#0F172A', bgColor: '#FFFFFF',
      });
      downloadSvgString(svg, filenameBase);
    } catch {
      // Keep the QR visible if browser download is unavailable.
    }
  };

  const handleDownloadPng = async () => {
    if (!publicUrl) return;
    try {
      await downloadPngFromMatrix(generateQrMatrix(publicUrl), filenameBase, 1024, 4);
    } catch {
      // Keep the QR visible if browser download is unavailable.
    }
  };

  const handlePrint = () => {
    if (!publicUrl) return;
    setPrintingUrl(publicUrl);
    if (printTimer.current) clearTimeout(printTimer.current);
    printTimer.current = setTimeout(() => {
      window.print();
      setPrintingUrl(null);
    }, 150);
  };

  return { copiedLink, isPrinting, handleCopyLink, handleDownloadSvg, handleDownloadPng, handlePrint };
}
