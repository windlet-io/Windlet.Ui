import type { Menu, OwnModel } from './apiTypes';

export type OrderPick = { kind: 'model'; id: string };

export type PickTarget = { kind: 'model'; model: OwnModel };

export function targetOf(menu: Pick<Menu, 'own_models'>, pick: OrderPick): PickTarget | null {
	const model = menu.own_models?.find((m) => m.model === pick.id);
	return model ? { kind: 'model', model } : null;
}
