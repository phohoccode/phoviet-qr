import { z } from 'zod';
import { resourceId } from './table-sessions';

export const patchOrderingSettingsInput = z.strictObject({
  requestId: resourceId,
  expectedVersion: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  acceptingOrders: z.boolean().optional(),
  acceptDineIn: z.boolean().optional(),
  acceptTakeaway: z.boolean().optional(),
  tableEntryMode: z.enum(['PIN_REQUIRED', 'QR_QUICK', 'QR_QUICK_WITH_LOCATION']).optional(),
  locationPolicy: z.strictObject({ latitude: z.number().finite().min(-90).max(90), longitude: z.number().finite().min(-180).max(180),
    radiusMeters: z.number().finite().min(10).max(1000), maxAccuracyMeters: z.number().finite().min(1).max(200) }).nullable().optional(),
  acknowledgeRemoteQrRisk: z.literal(true).optional(),
  reason: z.string().trim().min(5).max(500).optional(),
}).refine(input => ['acceptingOrders', 'acceptDineIn', 'acceptTakeaway', 'tableEntryMode', 'locationPolicy'].some(key => key in input))
  .refine(input => (!input.tableEntryMode && !('locationPolicy' in input)) || !!input.reason)
  .refine(input => !input.tableEntryMode?.startsWith('QR_QUICK') || input.acknowledgeRemoteQrRisk === true);
