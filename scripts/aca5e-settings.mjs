import Constants from './aca5e-constants.mjs';

export default class Settings {
	static AUTOMATE_CONDITIONS = 'automateConditions';
	static AUTOMATE_FATIGUE = 'automateFatigue';
	static AUTOMATE_STRIFE = 'automateStrife';
	static DEBUG = 'debug';

	get automateConditions() {
		return game.settings.get(Constants.MODULE_ID, Settings.AUTOMATE_CONDITIONS);
	}

	get automateFatigue() {
		return game.settings.get(Constants.MODULE_ID, Settings.AUTOMATE_FATIGUE);
	}

	get automateStrife() {
		return game.settings.get(Constants.MODULE_ID, Settings.AUTOMATE_STRIFE);
	}

	get debug() {
		return game.settings.get(Constants.MODULE_ID, Settings.DEBUG);
	}

	registerSettings() {
		game.settings.register(Constants.MODULE_ID, Settings.AUTOMATE_CONDITIONS, {
			name: 'ACA5E.AutomateConditions.Name',
			hint: 'ACA5E.AutomateConditions.Hint',
			scope: 'world',
			config: true,
			default: true,
			type: Boolean,
		});

		game.settings.register(Constants.MODULE_ID, Settings.AUTOMATE_FATIGUE, {
			name: 'ACA5E.AutomateFatigue.Name',
			hint: 'ACA5E.AutomateFatigue.Hint',
			scope: 'world',
			config: true,
			default: true,
			type: Boolean,
		});

		game.settings.register(Constants.MODULE_ID, Settings.AUTOMATE_STRIFE, {
			name: 'ACA5E.AutomateStrife.Name',
			hint: 'ACA5E.AutomateStrife.Hint',
			scope: 'world',
			config: true,
			default: true,
			type: Boolean,
		});

		game.settings.register(Constants.MODULE_ID, Settings.DEBUG, {
			name: 'ACA5E.Debug.Name',
			hint: 'ACA5E.Debug.Hint',
			scope: 'client',
			config: true,
			default: false,
			type: Boolean,
		});
	}
}
