import { describe, expect, it } from 'vitest';
import { INSTALL_BEST, INSTALL_BEST_WINDOWS, signUpCommand } from './agentCommands';

describe('installing best', () => {
	it("is best-cli's own one-line installer, for Linux and macOS and for PowerShell", () => {
		expect(INSTALL_BEST).toBe('curl -fsSL https://raw.githubusercontent.com/behavioralstate/best-cli/main/install.sh | sh');
		expect(INSTALL_BEST_WINDOWS).toBe('irm https://raw.githubusercontent.com/behavioralstate/best-cli/main/install.ps1 | iex');
	});
});

describe('signUpCommand', () => {
	it('names the connection windlet and gives best the host alone over https, which it resolves to the manifest', () => {
		expect(signUpCommand('https://windlet.io')).toBe('best login windlet --manifest windlet.io');
		expect(signUpCommand('https://windlet.io/')).toBe('best login windlet --manifest windlet.io');
		expect(signUpCommand('https://best.windlet.dev:8443')).toBe('best login windlet --manifest best.windlet.dev:8443');
	});

	it('gives the whole manifest address where the host alone would not resolve to it', () => {
		expect(signUpCommand('http://localhost:5180')).toBe('best login windlet --manifest http://localhost:5180/.well-known/best');
		expect(signUpCommand('https://windlet.dev/platform/')).toBe('best login windlet --manifest https://windlet.dev/platform/.well-known/best');
	});

	it('passes an address it cannot read through as it is', () => {
		expect(signUpCommand('not a url')).toBe('best login windlet --manifest not a url');
	});
});
