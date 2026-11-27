import { Response } from 'express';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T;
  error: string | null;
  meta: {
    timestamp: string;
    page?: number;
    limit?: number;
    total?: number;
    [key: string]: unknown;
  };
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta: Record<string, unknown> = {}
): Response {
  const payload: ApiResponse<T> = {
    success: true,
    data,
    error: null,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta,
    },
  };
  return res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  message: string,
  statusCode = 400,
  details: unknown = null
): Response {
  const payload: ApiResponse<null> = {
    success: false,
    data: null,
    error: message,
    meta: {
      timestamp: new Date().toISOString(),
      ...(details ? { details } : {}),
    },
  };
  return res.status(statusCode).json(payload);
}
