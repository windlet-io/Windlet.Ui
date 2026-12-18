export const DIRECTORY_PROVIDERS = ['microsoft', 'google'] as const;
export type DirectoryProvider = (typeof DIRECTORY_PROVIDERS)[number];
export type DirectoryIntent = 'sign-in' | 'link' | 'connect';

export function isDirectoryProvider(value: unknown): value is DirectoryProvider {
	return DIRECTORY_PROVIDERS.some((p) => p === value);
}

export function providerName(provider: DirectoryProvider): string {
	return provider === 'google' ? 'Google' : 'Microsoft';
}

export function directoryName(provider: DirectoryProvider): string {
	return provider === 'google' ? 'Google Workspace' : 'Microsoft Entra';
}
