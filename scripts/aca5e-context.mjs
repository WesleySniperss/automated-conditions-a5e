/**
 * Builds the context object passed to every condition rule function.
 *
 * @param {Actor}  actor    The rolling actor (subject).
 * @param {string} rollType 'check' | 'save' | 'skill' | 'attack' | 'initiative'
 * @param {object} opts     Additional roll-specific data.
 * @returns {object}
 */
export function buildRollContext(actor, rollType, opts = {}) {
	const token = _resolveToken(actor);
	const targets = [...(game.user?.targets ?? [])];
	const targetToken = targets[0] ?? null;
	const targetActor = targetToken?.actor ?? null;

	const gridDistance = canvas?.grid?.distance ?? 5;
	const distance = _measureDistance(token, targetToken);

	return {
		actor,
		token,
		targetToken,
		targetActor,
		distance,
		gridDistance,
		isMelee: distance <= gridDistance,
		rollType,
		fatigueLevel: actor?.system?.attributes?.fatigue ?? 0,
		strifeLevel: actor?.system?.attributes?.strife ?? 0,
		...opts,
	};
}

/**
 * Resolves the canvas Token placeable for a given actor.
 */
function _resolveToken(actor) {
	if (!actor) return null;
	// Synthetic actors (linked to a token on canvas) have a direct token reference
	if (actor.token?.object) return actor.token.object;
	// Fall back to searching the canvas
	return canvas?.tokens?.placeables?.find((t) => t.actor?.id === actor.id) ?? null;
}

/**
 * Measures grid distance between two token placeables.
 * Returns Infinity if either token is missing.
 */
function _measureDistance(tokenA, tokenB) {
	if (!tokenA || !tokenB) return Infinity;
	try {
		// Foundry v13 canvas.grid.measurePath
		if (canvas?.grid?.measurePath) {
			const result = canvas.grid.measurePath([tokenA.center, tokenB.center]);
			return result?.distance ?? Infinity;
		}
		// Fallback for older Foundry API
		return canvas?.grid?.measureDistance(tokenA.center, tokenB.center) ?? Infinity;
	} catch {
		return Infinity;
	}
}

/**
 * Returns true if fromToken can see toToken (line-of-sight + visibility).
 * Fails open (returns true) if tokens or vision are unavailable.
 */
export function canSee(fromToken, toToken) {
	if (!fromToken || !toToken) return true;
	try {
		const toObject = toToken?.object ?? toToken;
		// Foundry v13: CanvasVisibility.testVisibility
		return canvas?.effects?.visibility?.testVisibility(toObject, { tolerance: 0, object: fromToken }) ?? true;
	} catch {
		return true;
	}
}

/**
 * Resolves the canvas token that applied a given effect (via effect.origin UUID).
 * Returns null if the origin cannot be resolved to a token.
 */
export function getEffectOriginToken(effect) {
	if (!effect?.origin) return null;
	try {
		const doc = fromUuidSync(effect.origin);
		if (!doc) return null;
		// origin may be an Actor, a Token document, or an Item
		if (doc.token) return doc.token.object ?? null;
		if (doc.parent?.token) return doc.parent.token.object ?? null;
		// Try to find a matching token on canvas
		return canvas?.tokens?.placeables?.find((t) => t.actor?.uuid === doc.uuid || t.document.uuid === doc.uuid) ?? null;
	} catch {
		return null;
	}
}
