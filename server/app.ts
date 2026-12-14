import type { IncomingMessage, ServerResponse } from 'node:http';
import { HttpError, handleRouteError } from './lib/http.js';
import { applySecurityHeaders } from './lib/security.js';
import { handleAuthRoute } from './routes/auth.js';
import { handleDashboardRoute } from './routes/dashboard.js';
import { handleEmployeesRoute } from './routes/employees.js';
import { handleExportsRoute } from './routes/exports.js';
import { handleExternalPositionsRoute } from './routes/externalPositions.js';
import { handleFormationsRoute } from './routes/formations.js';
import { handleHealthRoute } from './routes/health.js';
import { handleHistoryRoute } from './routes/history.js';
import { handleImportsRoute } from './routes/imports.js';
import { handleUsersRoute } from './routes/users.js';

export async function dispatchApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    const originAllowed = applySecurityHeaders(req, res);
    if (!originAllowed) {
      throw new HttpError(403, 'Origin permintaan tidak termasuk dalam allowlist.', 'ORIGIN_FORBIDDEN');
    }

    if ((req.method || 'GET').toUpperCase() === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const host = req.headers.host || 'localhost';
    const rawUrl = req.url || '/';
    const url = new URL(rawUrl, `http://${host}`);

    const pathParam = url.searchParams.get('path');
    let pathname = url.pathname;

    if (pathParam && (pathname === '/api' || pathname === '/api/index' || pathname === '/api/index.ts')) {
      pathname = `/api/${pathParam.replace(/^\/+/, '')}`;
    }

    const cleanPath = pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
    const segments = cleanPath ? cleanPath.split('/').filter(Boolean) : [];
    const domain = segments[0] || '';
    const subSegments = segments.slice(1);

    switch (domain) {
      case 'health':
        await handleHealthRoute(req, res);
        return;
      case 'auth':
        await handleAuthRoute(req, res, subSegments);
        return;
      case 'users':
        await handleUsersRoute(req, res, subSegments);
        return;
      case 'dashboard':
        await handleDashboardRoute(req, res, url);
        return;
      case 'employees':
        await handleEmployeesRoute(req, res, subSegments, url);
        return;
      case 'formations':
        await handleFormationsRoute(req, res, subSegments, url);
        return;
      case 'external-positions':
        await handleExternalPositionsRoute(req, res, subSegments, url);
        return;
      case 'history':
        await handleHistoryRoute(req, res, url);
        return;
      case 'imports':
        await handleImportsRoute(req, res, subSegments);
        return;
      case 'exports':
        await handleExportsRoute(req, res, subSegments, url);
        return;
      default:
        throw new HttpError(404, 'Endpoint API tidak ditemukan.', 'NOT_FOUND');
    }
  } catch (err) {
    handleRouteError(res, err);
  }
}
