import { describe, expect, it } from 'vitest';
import { MenuApiError } from '@/features/customer/api-client';
import { resolveTableEditorError } from '@/components/owner/tables/use-table-editor';

describe('resolveTableEditorError', () => {
  it('maps label duplicate/validation error to fieldError', () => {
    const err = new MenuApiError(400, {
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu yêu cầu không hợp lệ.',
      details: { field: 'label' },
    });
    expect(resolveTableEditorError(err)).toEqual({
      fieldError: 'Tên bàn này đã tồn tại trong quán hoặc không hợp lệ. Vui lòng chọn tên khác.',
      formError: null,
    });
  });

  it('maps 409 expectedUpdatedAt conflict to formError instead of duplicate label', () => {
    const err = new MenuApiError(409, {
      code: 'INVALID_STATE_TRANSITION',
      message: 'Xung đột trạng thái.',
      details: { field: 'expectedUpdatedAt' },
    });
    expect(resolveTableEditorError(err)).toEqual({
      fieldError: null,
      formError: 'Thông tin bàn đã bị cập nhật bởi người khác. Vui lòng đóng và làm mới danh sách bàn.',
    });
  });

  it('maps 409 DUPLICATE_REQUEST_CONFLICT and 404 RESOURCE_NOT_FOUND to formError', () => {
    const dupErr = new MenuApiError(409, {
      code: 'DUPLICATE_REQUEST_CONFLICT',
      message: 'Mã yêu cầu đã được dùng cho nội dung khác.',
    });
    expect(resolveTableEditorError(dupErr).fieldError).toBeNull();
    expect(resolveTableEditorError(dupErr).formError).toContain('Yêu cầu vừa được xử lý');

    const missingErr = new MenuApiError(404, {
      code: 'RESOURCE_NOT_FOUND',
      message: 'Không tìm thấy tài nguyên.',
    });
    expect(resolveTableEditorError(missingErr).fieldError).toBeNull();
    expect(resolveTableEditorError(missingErr).formError).toContain('không còn tồn tại');
  });
});
