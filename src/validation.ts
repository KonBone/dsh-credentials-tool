/** Limits and pure validators shared by the Host tool and its tests. */

/** Credential reference grammar: a POSIX environment variable name. */
export const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

/** Largest accepted secret, in UTF-16 code units. */
export const MAX_SECRET_LENGTH = 64 * 1024

/** Largest accepted agent description, in UTF-16 code units. */
export const MAX_DESCRIPTION_LENGTH = 300

/** How many secret requests one session may queue before new calls are refused. */
export const MAX_QUEUED_PER_SESSION = 10

/**
 * Whether a value is a valid credential reference.
 * @param value - candidate reference.
 * @returns true for a POSIX environment variable name.
 */
export function isCredentialRef(value: unknown): value is string {
  return typeof value === 'string' && REF_PATTERN.test(value) && value.length <= 128
}

/**
 * Reduce an agent-supplied description to the text the card shows.
 * @param value - untrusted model argument.
 * @returns trimmed text with control characters replaced, capped at the limit.
 */
export function sanitizeDescription(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_DESCRIPTION_LENGTH)
}

/**
 * Whether a secret value may be stored.
 * @param value - user-supplied secret.
 * @returns false for non-strings, blank strings, and values above the limit.
 */
export function isAcceptableSecret(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value.length <= MAX_SECRET_LENGTH
}
