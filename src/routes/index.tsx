import { createBrowserRouter } from 'react-router';
import { routeConfig } from '@/routes/config';
export const router = createBrowserRouter(routeConfig, {
  basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
});
