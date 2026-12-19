export const DIRECTORY_PROVIDERS = ['microsoft', 'google'] as const;
export type DirectoryProvider = (typeof DIRECTORY_PROVIDERS)[number];
export type DirectoryIntent = 'sign-in' | 'link' | 'connect';

export const DIRECTORY_ADMITS = 'directory.admits';
export const ADMITS = [
	{ value: 'everyone', label: 'Anyone in the directory' },
	{ value: 'invited', label: 'Only people invited' }
] as const;
export type Admits = (typeof ADMITS)[number]['value'];

export function isAdmits(value: unknown): value is Admits {
	return ADMITS.some((a) => a.value === value);
}

export function isDirectoryProvider(value: unknown): value is DirectoryProvider {
	return DIRECTORY_PROVIDERS.some((p) => p === value);
}

export function providerName(provider: DirectoryProvider): string {
	return provider === 'google' ? 'Google' : 'Microsoft';
}

export function directoryName(provider: DirectoryProvider): string {
	return provider === 'google' ? 'Google Workspace' : 'Microsoft Entra';
}
