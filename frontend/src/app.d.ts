declare global {
	namespace App {
		interface Locals {
			userEmail: string;
			accountId: string;
			isAuthenticated: boolean;
		}
	}
}

export {};
