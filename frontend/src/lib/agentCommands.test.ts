import { describe, expect, it } from 'vitest';
import { firstWorkloadPrompt, INSTALL_BEST, INSTALL_BEST_WINDOWS, RUN_A_WORKLOAD_RECIPE, signUpCommand, signUpPrompt } from './agentCommands';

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

describe('the first workload', () => {
	it('tells an assistant where to connect, what to run and to give the price first', () => {
		const prompt = firstWorkloadPrompt('https://windlet.io/');
		expect(prompt).toContain('on windlet.io with the device workflow on https://windlet.io/.well-known/best');
		expect(prompt).toContain('nvidia/cuda:13.0.1-base-ubuntu24.04 with the command nvidia-smi');
		expect(prompt).toContain('Tell me the price before you order.');
	});

	it('passes an address it cannot read through as it is', () => {
		expect(firstWorkloadPrompt('not a url')).toContain('the device workflow on not a url, then');
	});

	it('names the recipe the service publishes', () => {
		expect(RUN_A_WORKLOAD_RECIPE).toBe('best workflows windlet io.windlet.workflows.run-a-job');
	});
});

describe('signUpPrompt', () => {
	it('names the site and the manifest whose device workflow an assistant registers through', () => {
		expect(signUpPrompt('https://windlet.io')).toBe('Sign me up on windlet.io. Use the device workflow on https://windlet.io/.well-known/best');
		expect(signUpPrompt('http://localhost:5180')).toBe('Sign me up on localhost:5180. Use the device workflow on http://localhost:5180/.well-known/best');
		expect(signUpPrompt('https://windlet.dev/platform/')).toBe('Sign me up on windlet.dev. Use the device workflow on https://windlet.dev/platform/.well-known/best');
	});

	it('passes an address it cannot read through as it is', () => {
		expect(signUpPrompt('not a url')).toBe('Sign me up on Windlet. Use the device workflow on not a url');
	});
});
