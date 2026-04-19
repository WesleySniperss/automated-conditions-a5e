import { canSee, getEffectOriginToken } from './aca5e-context.mjs';
import Constants from './aca5e-constants.mjs';

const { ROLL_ADVANTAGE: ADV, ROLL_DISADVANTAGE: DIS, ROLL_NORMAL: NORMAL, ROLL_AUTOFAIL: AUTOFAIL } = Constants;

// ─── Condition Rule Table ────────────────────────────────────────────────────
//
// Each entry: { [rollType]: { subject?: fn(ctx), opponent?: fn(ctx) } }
//   - rollType: 'check' | 'save' | 'skill' | 'attack'
//   - subject:  applies to the rolling actor when THEY have this condition
//   - opponent: applies to the rolling actor when their TARGET has this condition
//   - fn returns: ADV (1), DIS (-1), NORMAL (0), or AUTOFAIL ('autofail')
//
// Multi-level conditions (fatigue, strife) receive ctx.fatigueLevel / ctx.strifeLevel.
// ────────────────────────────────────────────────────────────────────────────

export const CONDITION_RULES = {

	// ── Standard conditions ──────────────────────────────────────────────────

	blinded: {
		attack: {
			subject: () => DIS,
			opponent: () => ADV,
		},
	},

	charmed: {
		// Charmer has advantage on social checks vs the charmed creature.
		// The charmed creature can't attack the charmer.
		// Detecting the origin actor is complex; attack prevention is handled
		// by the GM / the charmer's player for now.
	},

	dazzled: {
		// A5E: disadvantage on attacks and sight-based Perception checks.
		attack: {
			subject: () => DIS,
		},
		// Sight-based Perception: flagged via ctx.skillKey for future expansion.
	},

	deafened: {
		// No mechanical roll effect in a5e RAW beyond auto-failing hearing checks.
	},

	doomed: {
		// Creature dies at 0 HP without magical healing – no roll modifier.
	},

	enervated: {
		// A5E: disadvantage on death saving throws.
		save: {
			subject: (ctx) => ctx.isDeathSave ? DIS : NORMAL,
		},
	},

	fixated: {
		// A5E: disadvantage on attacks against any creature other than the one
		// that fixated the subject. Determining which creature is the fixating
		// source requires effect-origin tracking (same pattern as frightened).
		attack: {
			subject: (ctx) => _isFixatedAgainstOther(ctx) ? DIS : NORMAL,
		},
	},

	frightened: {
		attack: {
			subject: (ctx) => _isFrightenedByVisibleSource(ctx) ? DIS : NORMAL,
		},
		check: {
			subject: (ctx) => _isFrightenedByVisibleSource(ctx) ? DIS : NORMAL,
		},
		skill: {
			subject: (ctx) => _isFrightenedByVisibleSource(ctx) ? DIS : NORMAL,
		},
	},

	grappled: {
		// Grappled: speed 0, no attack roll modifier in a5e.
	},

	hungover: {
		// A5E: disadvantage on ability checks and saving throws for the duration.
		check: { subject: () => DIS },
		skill: { subject: () => DIS },
		save: { subject: () => DIS },
	},

	inebriated: {
		// A5E multi-level (0–5). Level 1+ = disadvantage on checks.
		// Tracked as actor.system.attributes.inebriated.
		// We read ctx.inebriatedLevel (injected by wrappers if needed).
		// For simplicity, if status 'inebriated' is set it means level ≥ 1.
		check: { subject: () => DIS },
		skill: { subject: () => DIS },
		attack: { subject: () => DIS },
	},

	invisible: {
		attack: {
			subject: () => ADV,
			opponent: () => DIS,
		},
	},

	paralyzed: {
		save: {
			subject: (ctx) => ['str', 'dex'].includes(ctx.abilityKey) ? AUTOFAIL : NORMAL,
		},
		attack: {
			opponent: () => ADV,
		},
	},

	petrified: {
		save: {
			subject: (ctx) => ['str', 'dex'].includes(ctx.abilityKey) ? AUTOFAIL : NORMAL,
		},
		attack: {
			opponent: () => ADV,
		},
	},

	poisoned: {
		// A5E: disadvantage on attack rolls and ability checks.
		attack: { subject: () => DIS },
		check: { subject: () => DIS },
		skill: { subject: () => DIS },
	},

	prone: {
		attack: {
			subject: () => DIS,
			// Melee attackers have advantage; ranged attackers have disadvantage.
			opponent: (ctx) => ctx.isMelee ? ADV : DIS,
		},
	},

	rattled: {
		// A5E: disadvantage on attack rolls and concentration saving throws.
		attack: { subject: () => DIS },
		save: { subject: (ctx) => ctx.isConcentration ? DIS : NORMAL },
	},

	restrained: {
		attack: {
			subject: () => DIS,
			opponent: () => ADV,
		},
		save: {
			subject: (ctx) => ctx.abilityKey === 'dex' ? DIS : NORMAL,
		},
	},

	slowed: {
		// A5E: disadvantage on Dexterity saving throws.
		save: {
			subject: (ctx) => ctx.abilityKey === 'dex' ? DIS : NORMAL,
		},
	},

	stunned: {
		attack: { opponent: () => ADV },
		save: {
			subject: (ctx) => ['str', 'dex'].includes(ctx.abilityKey) ? AUTOFAIL : NORMAL,
		},
	},

	unconscious: {
		attack: { opponent: () => ADV },
		save: {
			subject: (ctx) => ['str', 'dex'].includes(ctx.abilityKey) ? AUTOFAIL : NORMAL,
		},
	},

	// ── A5E multi-level conditions ───────────────────────────────────────────
	//
	// fatigue and strife are tracked as numeric attributes, NOT as statuses.
	// The wrappers check actor.system.attributes.fatigue / .strife directly.

	fatigue: {
		// Level 1: disadvantage on ability checks
		// Level 3: disadvantage on attack rolls and saving throws
		// Level 5: incapacitated (engine handles this via status)
		_isLevelBased: true,
		check: { subject: (ctx) => ctx.fatigueLevel >= 1 ? DIS : NORMAL },
		skill: { subject: (ctx) => ctx.fatigueLevel >= 1 ? DIS : NORMAL },
		attack: { subject: (ctx) => ctx.fatigueLevel >= 3 ? DIS : NORMAL },
		save: { subject: (ctx) => ctx.fatigueLevel >= 3 ? DIS : NORMAL },
	},

	strife: {
		// Level 1: disadvantage on saving throws
		// Level 3: disadvantage on ability checks
		// Level 5: incapacitated (engine handles this via status)
		_isLevelBased: true,
		save: { subject: (ctx) => ctx.strifeLevel >= 1 ? DIS : NORMAL },
		check: { subject: (ctx) => ctx.strifeLevel >= 3 ? DIS : NORMAL },
		skill: { subject: (ctx) => ctx.strifeLevel >= 3 ? DIS : NORMAL },
	},
};

// ─── Helper functions ────────────────────────────────────────────────────────

/**
 * Returns true if the frightened creature can see the source of its fear.
 * If no origin is tracked, assumes the source is visible (conservative).
 */
function _isFrightenedByVisibleSource(ctx) {
	const actor = ctx.actor;
	if (!actor?.statuses?.has('frightened')) return false;

	const frightenedEffects = (actor.appliedEffects ?? []).filter(
		(e) => e.statuses.has('frightened') && e.origin
	);

	// No tracked origin → assume source is visible
	if (!frightenedEffects.length) return true;

	return frightenedEffects.some((effect) => {
		const originToken = getEffectOriginToken(effect);
		if (!originToken) return true; // Can't resolve → fail open
		if (!ctx.token) return true;
		return canSee(ctx.token, originToken);
	});
}

/**
 * Returns true if the actor is fixated and the current target is NOT the
 * fixating creature (i.e. the disadvantage applies).
 */
function _isFixatedAgainstOther(ctx) {
	const actor = ctx.actor;
	if (!actor?.statuses?.has('fixated')) return false;

	const fixatedEffects = (actor.appliedEffects ?? []).filter(
		(e) => e.statuses.has('fixated') && e.origin
	);

	// No tracked origin → assume always applies (conservative)
	if (!fixatedEffects.length) return true;

	// If the current target IS the fixating creature, no disadvantage
	if (!ctx.targetToken) return true;

	return fixatedEffects.every((effect) => {
		const originToken = getEffectOriginToken(effect);
		if (!originToken) return true;
		return originToken !== ctx.targetToken && originToken.id !== ctx.targetToken.id;
	});
}
