import { z } from 'zod';

const ShipmentStatusValues = [
  'pending',
  'assigned',
  'picking_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'failed',
  'returned',
] as const;

export const GetShipmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  itemPerPage: z.coerce.number().int().min(1).max(100).default(10),
  q: z.string().optional(),
  status: z.enum(ShipmentStatusValues).optional(),
  carrierId: z.string().uuid().optional(),
});

export const UpdateShipmentStatusSchema = z.object({
  status: z.enum(ShipmentStatusValues),
  location: z.string().max(255).optional(),
  description: z.string().max(500).optional(),
  failedReason: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
});

export const AssignCarrierSchema = z.object({
  carrierId: z.string().uuid('ID nhân viên không hợp lệ'),
  carrierType: z.enum(['employee', 'admin']).default('employee'),
  notes: z.string().max(1000).optional(),
});

export type GetShipmentsQueryDto = z.infer<typeof GetShipmentsQuerySchema>;
export type UpdateShipmentStatusDto = z.infer<
  typeof UpdateShipmentStatusSchema
>;
export type AssignCarrierDto = z.infer<typeof AssignCarrierSchema>;
