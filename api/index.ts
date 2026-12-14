import type { VercelRequest, VercelResponse } from '@vercel/node';
import { dispatchApiRequest } from '../server/app';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await dispatchApiRequest(req, res);
}
