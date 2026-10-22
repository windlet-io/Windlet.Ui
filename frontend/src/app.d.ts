declare global {
	namespace App {
		interface Locals {
			userEmail: string;
			userId: string;
			isAuthenticated: boolean;
		}
	}
}

export {};
