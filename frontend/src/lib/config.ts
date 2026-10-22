export const BRAND = 'Windlet';

export const BRAND_LINE = `${BRAND}, GPU workloads by the second`;

export const PLACEHOLDER_SITE_URL = 'https://windlet.example';

export const APP_VERSION: string = (import.meta.env.VITE_APP_VERSION ?? '').toString().slice(0, 40);

export const HANKO_API_URL: string = (import.meta.env.VITE_HANKO_API_URL ?? '').toString();

export const SYNCHRONISER_URL: string = (import.meta.env.VITE_SYNCHRONISER_URL ?? '').toString();
