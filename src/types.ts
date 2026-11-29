/** Value-free wire vocabulary shared by the Host service and the browser card. */

/** One pending request as the browser sees it; never carries the secret. */
export interface SecretRequestFrame {
  readonly requestId: string
  readonly sessionId: string
  readonly name: string
  readonly description?: string
  readonly configured: boolean
  readonly source?: string
  readonly masked?: string
}

/** One snapshot of a session's queue, in queue order. */
export interface SecretWatchFrame {
  readonly requests: SecretRequestFrame[]
}

/** Successful submission; the tool returns `{ ref }` from it. */
export interface SecretSubmitOk {
  readonly ok: true
  readonly ref: string
}

/** Refused submission, shown inline in the card. */
export interface SecretSubmitFailure {
  readonly ok: false
  readonly code: string
  readonly message: string
}

/** Result of a card submission. */
export type SecretSubmitResult = SecretSubmitOk | SecretSubmitFailure

/** Acknowledgement of a cancelled request. */
export interface SecretCancelResult {
  readonly ok: true
}

/** Outcome an in-flight request settles with. */
export type SecretOutcome =
  | { readonly ok: true, readonly ref: string }
  | { readonly cancelled: true }
  | SecretSubmitFailure
