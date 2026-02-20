import { z } from "zod";

export const RangePatchSchema = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
  text: z.string()
});

export const JoinSchema = z.object({
  type: z.literal("join"),
  docId: z.string().min(1),
  clientId: z.string().min(1)
});

export const OpSchema = z.object({
  type: z.literal("op"),
  docId: z.string().min(1),
  clientId: z.string().min(1),
  baseVersion: z.number().int().positive(),
  opId: z.string().min(1),
  patch: RangePatchSchema,
  force: z.boolean().optional()
});

export const CursorSchema = z.object({
  type: z.literal("cursor"),
  docId: z.string().min(1),
  clientId: z.string().min(1),
  cursor: z.object({
    start: z.number().int().nonnegative(),
    end: z.number().int().nonnegative()
  })
});

export const ClientMsgSchema = z.union([JoinSchema, OpSchema, CursorSchema]);
