import type { DirectoryProvider } from '#lib/directory.js';

declare global {
	namespace App {
		interface Locals {
			userEmail: string;
			accountId: string;
			isAuthenticated: boolean;
			signedInWith?: DirectoryProvider | null;
			directoryToken?: string;
		}
	}
}

export {};
