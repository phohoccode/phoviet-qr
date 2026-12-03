import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ImageUploadField } from "../../../src/components/shared/ImageUploadField";

const baseProps = {
  inputId: "test-image-input",
  label: "Hình ảnh món ăn",
  ariaLabel: "Tải ảnh món ăn từ thiết bị",
  altText: "Phở bò",
  previewUrl: "blob:https://orders.test/preview-1",
  selectedFile: new File([new Uint8Array(24_576)], "pho-bo.webp", {
    type: "image/webp",
  }),
  optimizedSizeBytes: 24_576,
  uploadError: null,
  isDragging: false,
  fileInputRef: { current: null },
  formatFileSize: (bytes: number) => `${Math.round(bytes / 1024)} KB`,
  onFileChange: vi.fn(),
  onRemoveImage: vi.fn(),
  onRetryUpload: vi.fn(),
  onDragOver: vi.fn(),
  onDragLeave: vi.fn(),
  onDrop: vi.fn(),
};

describe("Shared ImageUploadField UI states & copy", () => {
  it("renders user-friendly processing, uploading, success, and retry states without technical jargon", () => {
    const processingHtml = renderToStaticMarkup(
      React.createElement(ImageUploadField, {
        ...baseProps,
        uploadStatus: "processing",
      }),
    );
    expect(processingHtml).toContain("Đang xử lý ảnh...");
    expect(processingHtml).toContain("disabled");

    const uploadingHtml = renderToStaticMarkup(
      React.createElement(ImageUploadField, {
        ...baseProps,
        uploadStatus: "uploading",
      }),
    );
    expect(uploadingHtml).toContain("Đang tải ảnh lên...");
    expect(uploadingHtml).toContain("disabled");

    const uploadedHtml = renderToStaticMarkup(
      React.createElement(ImageUploadField, {
        ...baseProps,
        uploadStatus: "uploaded",
      }),
    );
    expect(uploadedHtml).toContain("Tải ảnh thành công.");
    expect(uploadedHtml).toContain("24 KB");

    const failedHtml = renderToStaticMarkup(
      React.createElement(ImageUploadField, {
        ...baseProps,
        uploadStatus: "failed",
        uploadError: "Không thể tải ảnh lên. Vui lòng thử lại.",
      }),
    );
    expect(failedHtml).toContain("Thử lại");
    expect(failedHtml).toContain("Không thể tải ảnh lên. Vui lòng thử lại.");

    for (const html of [processingHtml, uploadingHtml, uploadedHtml, failedHtml]) {
      const visibleText = html.replace(/<[^>]+>/g, " ");
      expect(visibleText).not.toMatch(/Web Worker|MIME|Blob|compression ratio|Storage Policy/i);
    }
  });
});
