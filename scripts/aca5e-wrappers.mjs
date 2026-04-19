import Constants from './aca5e-constants.mjs';
import Settings from './aca5e-settings.mjs';
import { CONDITION_RULES } from './aca5e-conditions.mjs';
import { buildRollContext } from './aca5e-context.mjs';

const { ROLL_ADVANTAGE: ADV, ROLL_DISADVANTAGE: DIS, ROLL_NORMAL: NORMAL, ROLL_AUTOFAIL: AUTOFAIL } = Constants;

const settings = new Settings();

// ─── Public API ──────────────────────────────────────────────────────────────

export function registerWrappers() {
	const wrappers = [
		// Ability checks (str/dex/con/int/wis/cha raw check)
		['CONFIG.Actor.documentClass.prototype.rollAbilityCheck', _wrapAbilityCheck],
		// Saving throws (including concentration and death saves)
		['CONFIG.Actor.documentClass.prototype.rollSavingThrow', _wrapSavingThrow],
		// Skill checks (Athletics, Perception, etc.)
		['CONFIG.Actor.documentClass.prototype.rollSkillCheck', _wrapSkillCheck],
		// Item activation – covers attacks, spells, and action cards
		['CONFIG.Item.documentClass.prototype.activate', _wrapItemActivate],
	];

	for (const [path, fn] of wrappers) {
		try {
			libWrapper.register(Constants.MODULE_ID, path, fn, 'WRAPPER');
			_log(`Wrapped: ${path}`);
		} catch (err) {
			console.error(`${Constants.MODULE_NAME} | Failed to wrap ${path}:`, err);
		}
	}
}

// ─── Wrappers ─────────────────────────────────────────────────────────────────

function _wrapAbilityCheck(wrapped, abilityKey, options = {}) {
	if (!settings.automateConditions) return wrapped.call(this, abilityKey, options);

	const ctx = buildRollContext(this, 'check', { abilityKey });
	const mode = _resolveSubjectMode(ctx, 'check');

	_debug('check', abilityKey, mode, this);

	if (mode === AUTOFAIL) {
		_notifyAutoFail(this, 'check', abilityKey);
		return null;
	}

	const combined = _combineWithExisting(options.rollMode, mode);
	return wrapped.call(this, abilityKey, { ...options, rollMode: combined });
}

function _wrapSavingThrow(wrapped, abilityKey, options = {}) {
	if (!settings.automateConditions) return wrapped.call(this, abilityKey, options);

	const isConcentration = options.saveType === 'concentration';
	const isDeathSave = options.saveType === 'death';
	const ctx = buildRollContext(this, 'save', { abilityKey, isConcentration, isDeathSave });
	const mode = _resolveSubjectMode(ctx, 'save');

	_debug('save', abilityKey, mode, this);

	if (mode === AUTOFAIL) {
		_notifyAutoFail(this, 'save', abilityKey);
		return null;
	}

	const combined = _combineWithExisting(options.rollMode, mode);
	return wrapped.call(this, abilityKey, { ...options, rollMode: combined });
}

function _wrapSkillCheck(wrapped, skillKey, options = {}) {
	if (!settings.automateConditions) return wrapped.call(this, skillKey, options);

	const abilityKey = options.abilityKey ?? null;
	const ctx = buildRollContext(this, 'skill', { skillKey, abilityKey });
	const mode = _resolveSubjectMode(ctx, 'skill');

	_debug('skill', skillKey, mode, this);

	if (mode === AUTOFAIL) {
		_notifyAutoFail(this, 'skill', skillKey);
		return null;
	}

	const combined = _combineWithExisting(options.rollMode, mode);
	return wrapped.call(this, skillKey, { ...options, rollMode: combined });
}

function _wrapItemActivate(wrapped, actionId, options = {}) {
	if (!settings.automateConditions) return wrapped.call(this, actionId, options);

	const actor = this.actor;
	if (!actor) return wrapped.call(this, actionId, options);

	const ctx = buildRollContext(actor, 'attack', { item: this, actionId });

	// Attacker's own conditions (blinded, poisoned, prone, rattled…)
	const attackerMode = _resolveSubjectMode(ctx, 'attack');
	// Target's conditions that grant advantage/disadvantage to the attacker
	const targetMode = _resolveOpponentMode(ctx, 'attack');

	_debug('attack (attacker)', this.name, attackerMode, actor);
	_debug('attack (target)', this.name, targetMode, ctx.targetActor);

	const combined = _combineRollModes(
		_combineWithExisting(options.rollMode, attackerMode),
		targetMode,
	);

	return wrapped.call(this, actionId, { ...options, rollMode: combined });
}

// ─── Condition evaluation ─────────────────────────────────────────────────────

/**
 * Evaluates all conditions on `ctx.actor` as the subject (rolling actor).
 * Returns the combined rollMode for that actor's own conditions.
 */
function _resolveSubjectMode(ctx, rollType) {
	const results = [];

	for (const [conditionId, rules] of Object.entries(CONDITION_RULES)) {
		if (conditionId.startsWith('_')) continue;
		const fn = rules[rollType]?.subject;
		if (!fn) continue;
		if (!_actorHasCondition(ctx.actor, conditionId, ctx)) continue;

		const result = fn(ctx);
		if (result !== NORMAL && result != null) results.push(result);
	}

	return _resolveResults(results);
}

/**
 * Evaluates all conditions on `ctx.targetActor` that affect the rolling actor
 * as the opponent (e.g. target is prone → attacker has advantage if melee).
 */
function _resolveOpponentMode(ctx, rollType) {
	if (!ctx.targetActor) return NORMAL;

	// Build a mirrored context: the target is now the "subject" whose conditions we check
	const targetCtx = {
		...ctx,
		actor: ctx.targetActor,
		token: ctx.targetToken,
		targetActor: ctx.actor,
		targetToken: ctx.token,
	};

	const results = [];

	for (const [conditionId, rules] of Object.entries(CONDITION_RULES)) {
		if (conditionId.startsWith('_')) continue;
		const fn = rules[rollType]?.opponent;
		if (!fn) continue;
		if (!_actorHasCondition(ctx.targetActor, conditionId, targetCtx)) continue;

		const result = fn(targetCtx);
		if (result !== NORMAL && result != null) results.push(result);
	}

	return _resolveResults(results);
}

// ─── Condition presence check ─────────────────────────────────────────────────

function _actorHasCondition(actor, conditionId, ctx) {
	if (!actor) return false;

	// Multi-level conditions are numeric attributes, not statuses
	if (conditionId === 'fatigue') {
		if (!settings.automateFatigue) return false;
		return (actor.system?.attributes?.fatigue ?? 0) > 0;
	}
	if (conditionId === 'strife') {
		if (!settings.automateStrife) return false;
		return (actor.system?.attributes?.strife ?? 0) > 0;
	}

	return actor.statuses?.has(conditionId) ?? false;
}

// ─── Roll mode arithmetic ─────────────────────────────────────────────────────

/**
 * Resolves a list of individual condition results into a single rollMode.
 * AUTOFAIL beats everything; ADV + DIS cancel to NORMAL.
 */
function _resolveResults(results) {
	if (!results.length) return NORMAL;
	if (results.includes(AUTOFAIL)) return AUTOFAIL;

	const hasAdv = results.some((r) => r === ADV);
	const hasDis = results.some((r) => r === DIS);

	if (hasAdv && hasDis) return NORMAL;
	if (hasAdv) return ADV;
	if (hasDis) return DIS;
	return NORMAL;
}

/**
 * Merges the rollMode already present in options with the one computed from
 * conditions. ADV + DIS cancel to NORMAL.
 */
function _combineWithExisting(existing, incoming) {
	const a = existing ?? NORMAL;
	return _combineRollModes(a, incoming);
}

function _combineRollModes(a, b) {
	if (a === AUTOFAIL || b === AUTOFAIL) return AUTOFAIL;
	if (a === b) return a;
	if (a === NORMAL) return b;
	if (b === NORMAL) return a;
	// One ADV, one DIS → cancel
	return NORMAL;
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function _notifyAutoFail(actor, rollType, key) {
	const label = `${actor?.name ?? '?'}: auto-fail ${rollType} [${key}] — condition prevents success`;
	ui.notifications?.warn(`${Constants.MODULE_NAME_SHORT} | ${label}`);
	console.warn(`${Constants.MODULE_NAME} |`, label);
}

function _log(msg) {
	console.log(`${Constants.MODULE_NAME} | ${msg}`);
}

function _debug(rollType, key, mode, actor) {
	if (!settings.debug) return;
	const modeLabel = mode === ADV ? 'ADVANTAGE' : mode === DIS ? 'DISADVANTAGE' : mode === AUTOFAIL ? 'AUTOFAIL' : 'NORMAL';
	console.warn(`${Constants.MODULE_NAME} | ${rollType} [${key}] → ${modeLabel}`, {
		actor: actor?.name,
		statuses: [...(actor?.statuses ?? [])],
		fatigue: actor?.system?.attributes?.fatigue ?? 0,
		strife: actor?.system?.attributes?.strife ?? 0,
	});
}
