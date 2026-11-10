import type { RequestHandler } from './$types';
import { receiveMockUpload } from '#lib/server/mockUpload.js';

export const PUT: RequestHandler = (event) => receiveMockUpload(event);
