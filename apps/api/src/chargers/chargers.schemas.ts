import { z } from 'zod';
import { BOOKING_MODES, CONNECTORS, PRICING_TYPES } from '@charger/core';

const hhmm = z.string().regex(/^([01]\d|2[0-4]):[0-5]\d$/, 'Use HH:MM');

export const chargerSchema = z.object({
  title: z.string().min(3).max(80),
  description: z.string().max(1000).optional(),
  addressLine1: z.string().min(3).max(120),
  addressLine2: z.string().max(120).optional(),
  town: z.string().min(2).max(60),
  postcode: z.string().min(5).max(9),
  connector: z.enum(CONNECTORS),
  powerKw: z.number().min(2.3).max(350),
  make: z.string().max(60).optional(),
  model: z.string().max(60).optional(),
  photos: z.array(z.string().url()).max(10).default([]),
  accessNotes: z.string().max(1000).optional(),
  parkingNotes: z.string().max(500).optional(),
  houseRules: z.string().max(1000).optional(),
  instantBook: z.boolean().default(false),
  allowUnattended: z.boolean().default(true),
  modes: z.array(z.enum(BOOKING_MODES)).min(1).default(['DESTINATION']),
  neighbourRadiusM: z.number().int().min(200).max(20_000).optional(),
  minMinutes: z.number().int().min(15).max(1440).default(30),
  maxMinutes: z.number().int().min(30).max(2880).default(720),
  bufferMinutes: z.number().int().min(0).max(120).default(15),
  approvalHours: z.number().int().min(1).max(24).default(2),
  energySource: z.string().max(80).optional(),
  hasPermission: z.literal(true, { errorMap: () => ({ message: 'Confirm you own the property or have the landlord’s permission' }) }),
  orgId: z.string().optional(),
});

export const pricingSchema = z
  .object({
    type: z.enum(PRICING_TYPES),
    pricePence: z.number().int().min(1).max(5000),
    minFeePence: z.number().int().min(0).max(5000).default(100),
    idleFeePencePerHour: z.number().int().min(0).max(2000).default(0),
    idleGraceMinutes: z.number().int().min(0).max(120).default(15),
    peakStart: hhmm.optional(),
    peakEnd: hhmm.optional(),
    peakPricePence: z.number().int().min(1).max(5000).optional(),
  })
  .refine((p) => (p.peakStart && p.peakEnd && p.peakPricePence) || (!p.peakStart && !p.peakEnd && !p.peakPricePence), {
    message: 'Set all three peak fields, or none',
  });

export const availabilitySchema = z.object({
  rules: z
    .array(z.object({ dayOfWeek: z.number().int().min(0).max(6), start: hhmm, end: hhmm }))
    .max(50)
    .refine((rules) => rules.every((r) => r.start < r.end), 'Each window must end after it starts (use 24:00 for midnight)'),
});

export const blackoutSchema = z.object({
  start: z.coerce.date(),
  end: z.coerce.date(),
  reason: z.string().max(200).optional(),
});

export const searchSchema = z.object({
  lat: z.coerce.number().min(49).max(61),
  lng: z.coerce.number().min(-9).max(2.5),
  radiusM: z.coerce.number().int().min(200).max(50_000).default(5000),
  connector: z.enum(CONNECTORS).optional(),
  minPowerKw: z.coerce.number().optional(),
  maxPricePence: z.coerce.number().int().optional(),
  instantOnly: z.coerce.boolean().optional(),
  mode: z.enum(BOOKING_MODES).optional(),
  start: z.coerce.date().optional(),
  end: z.coerce.date().optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type ChargerInput = z.infer<typeof chargerSchema>;
export type PricingInput = z.infer<typeof pricingSchema>;
export type SearchInput = z.infer<typeof searchSchema>;
