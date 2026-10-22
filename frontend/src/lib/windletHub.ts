import { HubConnectionBuilder, HubConnectionState, LogLevel, type HubConnection } from '@microsoft/signalr';
import { HUB_HANDLERS, type HubHandlerName, type HubMessages } from './apiTypes';
import { SYNCHRONISER_URL } from './config';
import { startMockTimeline } from './mockTimeline';
import { reportConnectivityLost, reportConnectivityRestored } from './state/connectivity.svelte';

type Listener<K extends HubHandlerName> = (message: HubMessages[K]) => void;

export function hubUrl(base: string, origin: string): string {
	return `${(base || origin).replace(/\/$/, '')}/synchub`;
}

class WindletHub {
	private connection: HubConnection | null = null;
	private tenantId: string | null = null;
	private stopMock: (() => void) | null = null;
	private listeners: { [K in HubHandlerName]: Set<Listener<K>> } = {
		WorkloadPhaseChanged: new Set(),
		MachineStateChanged: new Set(),
		UsageUpdated: new Set()
	};

	on<K extends HubHandlerName>(name: K, listener: Listener<K>): () => void {
		const set = this.listeners[name] as Set<Listener<K>>;
		set.add(listener);
		return () => set.delete(listener);
	}

	private dispatch<K extends HubHandlerName>(name: K, message: HubMessages[K]): void {
		if (this.tenantId && message.tenantId !== this.tenantId) return;
		for (const listener of this.listeners[name] as Set<Listener<K>>) {
			try {
				listener(message);
			} catch (err) {
				console.error(`[windletHub] ${name} listener failed`, err);
			}
		}
	}

	async connect(tenantId: string, options: { mock: boolean }): Promise<void> {
		if (typeof window === 'undefined') return;
		if (this.tenantId === tenantId && (this.stopMock || this.connection)) return;
		await this.disconnect();
		this.tenantId = tenantId;
		if (options.mock) {
			this.stopMock = startMockTimeline(tenantId, (name, message) => this.dispatch(name, message));
			return;
		}
		const connection = new HubConnectionBuilder()
			.withUrl(hubUrl(SYNCHRONISER_URL, window.location.origin), { withCredentials: true })
			.withAutomaticReconnect()
			.configureLogging(LogLevel.Warning)
			.build();
		for (const name of HUB_HANDLERS) {
			connection.on(name, (message: HubMessages[typeof name]) => this.dispatch(name, message));
		}
		connection.onreconnecting(() => reportConnectivityLost());
		connection.onreconnected(async () => {
			reportConnectivityRestored();
			await this.join();
		});
		connection.onclose((error) => {
			if (error) reportConnectivityLost();
		});
		this.connection = connection;
		try {
			await connection.start();
			reportConnectivityRestored();
			await this.join();
		} catch (err) {
			console.error('[windletHub] could not connect', err);
			reportConnectivityLost();
		}
	}

	private async join(): Promise<void> {
		if (!this.connection || !this.tenantId || this.connection.state !== HubConnectionState.Connected) return;
		await this.connection.invoke('JoinTenantGroup', this.tenantId);
	}

	async disconnect(): Promise<void> {
		this.stopMock?.();
		this.stopMock = null;
		const connection = this.connection;
		this.connection = null;
		this.tenantId = null;
		if (connection) await connection.stop().catch(() => undefined);
	}
}

export const windletHub = new WindletHub();
