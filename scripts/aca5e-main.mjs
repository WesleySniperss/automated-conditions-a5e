import Constants from './aca5e-constants.mjs';
import Settings from './aca5e-settings.mjs';
import { registerWrappers } from './aca5e-wrappers.mjs';

// ─── Lifecycle hooks ──────────────────────────────────────────────────────────

Hooks.once('init', _onInit);
Hooks.once('ready', _onReady);

function _onInit() {
	new Settings().registerSettings();
	console.log(`${Constants.MODULE_NAME} | Settings registered`);
}

function _onReady() {
	const systemId = game.system?.id;

	if (systemId !== 'a5e') {
		console.warn(
			`${Constants.MODULE_NAME} | This module requires the "a5e" system. ` +
				`Current system: "${systemId}". Module will not activate.`,
		);
		return;
	}

	if (!globalThis.libWrapper) {
		ui.notifications?.error(
			`${Constants.MODULE_NAME} | The "lib - wrapper" module is required and must be active!`,
		);
		console.error(`${Constants.MODULE_NAME} | libWrapper not found – aborting.`);
		return;
	}

	registerWrappers();

	console.warn(
		`${Constants.MODULE_NAME} | Ready` +
			` | a5e ${game.system.version}` +
			` | Foundry ${game.version ?? game.release?.version}`,
	);
}
