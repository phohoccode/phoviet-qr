import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getPublicTakeawayQr } from '@/server/qr/public-takeaway';

// Mock paymentDatabase
const mockSelect = vi.fn();
const mockEqType = vi.fn();
const mockEqActive = vi.fn();
const mockIsRetired = vi.fn();
const mockEqStore = vi.fn();
const mockOrder = vi.fn();
const mockLimit = vi.fn();
const mockMaybeSingle = vi.fn();

vi.mock('@/server/payments/database', () => ({
  paymentDatabase: () => ({
    from: () => ({
      select: mockSelect,
    }),
  }),
}));

describe('getPublicTakeawayQr', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSelect.mockReturnValue({ eq: mockEqType });
    mockEqType.mockReturnValue({ eq: mockEqActive });
    mockEqActive.mockReturnValue({ is: mockIsRetired });
    mockIsRetired.mockReturnValue({ eq: mockEqStore, order: mockOrder });
    mockEqStore.mockReturnValue({ order: mockOrder });
    mockOrder.mockReturnValue({ limit: mockLimit });
    mockLimit.mockReturnValue({ maybeSingle: mockMaybeSingle });
  });

  it('returns valid publicCode and formatted path when an active takeaway QR exists', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: {
        public_code: 'e17081832bc877f715c7d7a53ad53a84',
        active: true,
        retired_at: null,
      },
      error: null,
    });

    const result = await getPublicTakeawayQr();
    expect(result).not.toBeNull();
    expect(result?.publicCode).toBe('e17081832bc877f715c7d7a53ad53a84');
    expect(result?.path).toBe('/q/e17081832bc877f715c7d7a53ad53a84');
    expect(result?.url).toContain('/q/e17081832bc877f715c7d7a53ad53a84');
  });

  it('returns null safely when no active takeaway QR is found in the database', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    });

    const result = await getPublicTakeawayQr();
    expect(result).toBeNull();
  });

  it('fails closed and returns null safely when database throws an error', async () => {
    mockMaybeSingle.mockRejectedValue(new Error('Database network timeout'));

    const result = await getPublicTakeawayQr();
    expect(result).toBeNull();
  });

  it('generates valid QR SVG matrix for verified takeaway URL', async () => {
    const { generateQrMatrix, matrixToSvg } = await import('@/lib/qr/qr-code');
    const testUrl = 'https://phoviet.work/q/e17081832bc877f715c7d7a53ad53a84';
    const matrix = generateQrMatrix(testUrl);
    expect(matrix.length).toBeGreaterThan(20);
    expect(matrix[0].length).toBe(matrix.length);

    const svg = matrixToSvg(matrix, { margin: 4, size: 240, fgColor: '#1D2522', bgColor: '#FFFFFF' });
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox="0 0');
    expect(svg).toContain('fill="#1D2522"');
  });
});
