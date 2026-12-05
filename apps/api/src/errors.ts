import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';
import { GameRuleError } from '@legendary/game-engine';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    messageAr: string,
    public readonly details?: unknown,
  ) {
    super(messageAr);
    this.name = 'AppError';
  }
}

export function errorResponse(error: unknown, requestId: string): Response {
  if (error instanceof AppError) {
    return Response.json({ error: { code: error.code, messageAr: error.message, details: error.details }, requestId }, {
      status: error.status,
      headers: { 'X-Request-Id': requestId },
    });
  }
  if (error instanceof HTTPException) {
    return Response.json({ error: { code: 'HTTP_ERROR', messageAr: error.message }, requestId }, {
      status: error.status,
      headers: { 'X-Request-Id': requestId },
    });
  }
  if (error instanceof ZodError) {
    return Response.json({ error: { code: 'VALIDATION_ERROR', messageAr: 'بيانات الطلب غير صالحة.', details: error.flatten() }, requestId }, {
      status: 400,
      headers: { 'X-Request-Id': requestId },
    });
  }
  if (error instanceof GameRuleError) {
    return Response.json({ error: { code: error.code, messageAr: error.message }, requestId }, {
      status: 409,
      headers: { 'X-Request-Id': requestId },
    });
  }
  console.error('Unhandled API error', error);
  return Response.json({ error: { code: 'INTERNAL_ERROR', messageAr: 'حدث خطأ داخلي. تم تسجيله للمراجعة.' }, requestId }, {
    status: 500,
    headers: { 'X-Request-Id': requestId },
  });
}
