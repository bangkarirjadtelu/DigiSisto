import type { IncomingMessage, ServerResponse } from 'node:http';
import { ZodError, type ZodType } from 'zod';
import { isHttpsRequest } from './security.js';

export const SESSION_COOKIE_NAME = 'digisisto_session';

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = 'REQUEST_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (raw) {
    return raw.split(',')[0]?.trim().slice(0, 64) || 'unknown';
  }
  return req.socket?.remoteAddress?.slice(0, 64) || 'unknown';
}

export function getUserAgent(req: IncomingMessage): string {
  const ua = req.headers['user-agent'];
  const value = Array.isArray(ua) ? ua[0] : ua;
  return (value || '').slice(0, 300);
}

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) {
    return {};
  }
  const cookies: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function serializeSessionCookie(
  req: IncomingMessage,
  token: string,
  maxAgeSeconds: number,
): string {
  const segments = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (isHttpsRequest(req)) {
    segments.push('Secure');
  }
  return segments.join('; ');
}

export function clearSessionCookie(req: IncomingMessage): string {
  return serializeSessionCookie(req, '', 0);
}

export async function readRawBody(req: IncomingMessage, maxBytes = 6 * 1024 * 1024): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new HttpError(413, 'Ukuran payload melebihi batas maksimum yang diizinkan.', 'PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

export async function readJsonBody<T>(
  req: IncomingMessage & { body?: unknown },
  schema: ZodType<T>,
  maxBytes = 1024 * 1024,
): Promise<T> {
  let rawObject: unknown;
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    rawObject = req.body;
  } else {
    const rawBuffer = Buffer.isBuffer(req.body) ? req.body : await readRawBody(req, maxBytes);
    const rawText = rawBuffer.toString('utf8').trim();
    if (!rawText) {
      throw new HttpError(400, 'Body permintaan JSON tidak boleh kosong.', 'EMPTY_BODY');
    }
    try {
      rawObject = JSON.parse(rawText);
    } catch {
      throw new HttpError(400, 'Format JSON pada permintaan tidak valid.', 'INVALID_JSON');
    }
  }

  try {
    return schema.parse(rawObject);
  } catch (err) {
    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      throw new HttpError(
        400,
        firstIssue?.message || 'Data masukan tidak memenuhi validasi.',
        'VALIDATION_ERROR',
      );
    }
    throw err;
  }
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function sendTextDownload(
  res: ServerResponse,
  filename: string,
  contentType: string,
  content: string,
): void {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.end(content);
}

export function sendBinaryDownload(
  res: ServerResponse,
  filename: string,
  contentType: string,
  content: Buffer,
): void {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Content-Length', String(content.length));
  res.end(content);
}

export function handleRouteError(res: ServerResponse, err: unknown): void {
  if (err instanceof HttpError) {
    sendJson(res, err.status, {
      ok: false,
      error: err.message,
      code: err.code,
    });
    return;
  }

  if (err instanceof ZodError) {
    sendJson(res, 400, {
      ok: false,
      error: err.issues[0]?.message || 'Validasi data gagal.',
      code: 'VALIDATION_ERROR',
    });
    return;
  }

  const pgCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  if (pgCode === '23505') {
    sendJson(res, 409, {
      ok: false,
      error: 'Data duplikat terdeteksi dan melanggar batasan unik database.',
      code: 'UNIQUE_VIOLATION',
    });
    return;
  }

  if (pgCode === '23503') {
    sendJson(res, 400, {
      ok: false,
      error: 'Referensi data terkait tidak ditemukan atau tidak valid.',
      code: 'FOREIGN_KEY_VIOLATION',
    });
    return;
  }

  console.error('[DigiSisto API Error]', err instanceof Error ? err.message : 'Unexpected server error');
  sendJson(res, 500, {
    ok: false,
    error: 'Terjadi kesalahan internal pada server. Silakan coba beberapa saat lagi.',
    code: 'INTERNAL_ERROR',
  });
}
