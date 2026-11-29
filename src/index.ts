/**
 * Host half of @konbone/dsh-credentials-tool: the `request_secret` agent tool
 * and the `secretRequests` Remote service a browser card answers through.
 *
 * The secret never enters the model: the tool result carries only the
 * credential reference, and every Remote frame is value-free.
 */

import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent/types'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import type { CredentialInfo } from '@deepseek-ai/dsh-credentials/types'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type {
  SecretCancelResult,
  SecretOutcome,
  SecretRequestFrame,
  SecretSubmitResult,
  SecretWatchFrame,
} from './types.js'
import {
  isAcceptableSecret,
  isCredentialRef,
  MAX_QUEUED_PER_SESSION,
  sanitizeDescription,
} from './validation.js'

export const name = 'credentials-tool'
export const inject = ['tools', 'credentials']

/** One pending request plus the resolver that settles its waiting tool call. */
interface PendingRequest {
  readonly requestId: string
  readonly sessionId: string
  readonly name: string
  readonly description: string
  readonly configured: boolean
  readonly source?: string
  readonly masked?: string
  resolve(outcome: SecretOutcome): void
}

/**
 * Apply the `Remote` decorator to one prototype method without TypeScript
 * decorator syntax. The decorator only schedules an initializer; the service
 * constructor runs the collected initializers on the instance, which is when
 * typert stores the method marker on the class prototype.
 * @param proto - class prototype holding the method.
 * @param method - public instance method name.
 * @param options - decorator argument (export name or options).
 * @returns initializers to run per instance.
 */
function remoteMethod(
  proto: object,
  method: string,
  options: string | { readonly mode: 'stream' },
): Array<(this: object) => void> {
  const initializers: Array<(this: object) => void> = []
  const context = {
    kind: 'method',
    name: method,
    static: false,
    private: false,
    metadata: {},
    addInitializer(initializer: (this: object) => void) { initializers.push(initializer) },
  }
  const decorator = Remote(options as never) as unknown as (
    value: unknown,
    context: unknown,
  ) => void
  decorator((proto as Record<string, unknown>)[method], context)
  return initializers
}

/**
 * Pending secret requests, one per answerable card, plus the Remote methods a
 * browser uses to observe and answer them.
 */
class SecretRequests extends TypertRemoteService {
  private readonly requests = new Map<string, PendingRequest>()
  private readonly listeners = new Set<() => void>()

  constructor(ctx: Context) {
    super(ctx, 'secretRequests')
    for (const initialize of SECRET_REMOTE_INITIALIZERS) initialize.call(this)
  }

  /**
   * The value-free view of every pending request, in queue order.
   * @returns request frames.
   */
  snapshot(): SecretRequestFrame[] {
    return [...this.requests.values()].map(request => ({
      requestId: request.requestId,
      sessionId: request.sessionId,
      name: request.name,
      ...request.description === '' ? {} : { description: request.description },
      configured: request.configured,
      ...request.source === undefined ? {} : { source: request.source },
      ...request.masked === undefined ? {} : { masked: request.masked },
    }))
  }

  /** Wake every open `watch` stream. */
  changed(): void {
    for (const listener of [...this.listeners]) listener()
  }

  /**
   * Stop exposing one request.
   * @param requestId - request to remove.
   * @returns the removed request, or undefined when it was already gone.
   */
  finish(requestId: string): PendingRequest | undefined {
    const request = this.requests.get(requestId)
    if (request === undefined) return undefined
    this.requests.delete(requestId)
    this.changed()
    return request
  }

  /**
   * Stream the pending requests: a snapshot, then one per change.
   * @param signal - client lifetime.
   * @returns request snapshots.
   */
  async *watch(signal?: AbortSignal): AsyncGenerator<SecretWatchFrame> {
    for (;;) {
      let settle: () => void = () => {}
      const changed = new Promise<void>((resolve) => { settle = resolve })
      const wake = () => { settle() }
      const onAbort = () => { settle() }
      this.listeners.add(wake)
      signal?.addEventListener('abort', onAbort, { once: true })
      try {
        yield { requests: this.snapshot() }
        if (signal?.aborted) return
        await changed
        if (signal?.aborted) return
      } finally {
        this.listeners.delete(wake)
        signal?.removeEventListener('abort', onAbort)
      }
    }
  }

  /**
   * Store the value the user typed and settle the waiting tool call.
   * @param requestId - request being answered.
   * @param ref - reference name the user confirmed.
   * @param value - secret value; never logged or returned.
   * @returns the submission outcome shown in the card.
   */
  async submit(requestId: string, ref: string, value: string): Promise<SecretSubmitResult> {
    const request = this.requests.get(requestId)
    if (request === undefined) {
      return { ok: false, code: 'INACTIVE', message: 'This secret request is no longer active.' }
    }
    if (!isCredentialRef(ref)) {
      return {
        ok: false,
        code: 'INVALID_REF',
        message: 'Use a POSIX environment variable name such as GITHUB_TOKEN.',
      }
    }
    if (!isAcceptableSecret(value)) {
      return { ok: false, code: 'EMPTY_SECRET', message: 'The secret cannot be empty.' }
    }
    let reference
    try {
      reference = credentialRef(ref)
    } catch {
      return {
        ok: false,
        code: 'INVALID_REF',
        message: 'Use a POSIX environment variable name such as GITHUB_TOKEN.',
      }
    }
    try {
      const before = await this.ctx.credentials.describe(reference)
      if (!before.writable) {
        return { ok: false, code: 'NOT_WRITABLE', message: 'Secrets cannot be stored in this environment.' }
      }
      await this.ctx.credentials.set(reference, value)
      const after = await this.ctx.credentials.describe(reference)
      if (!after.configured) {
        return { ok: false, code: 'STORE_FAILED', message: 'The secret could not be stored.' }
      }
    } catch {
      return { ok: false, code: 'STORE_FAILED', message: 'The secret could not be stored.' }
    }
    request.resolve({ ok: true, ref })
    this.finish(requestId)
    return { ok: true, ref }
  }

  /**
   * Refuse the request from the card's Cancel action.
   * @param requestId - request being refused.
   * @returns acknowledgement.
   */
  async cancel(requestId: string): Promise<SecretCancelResult> {
    const request = this.finish(requestId)
    request?.resolve({ cancelled: true })
    return { ok: true }
  }

  /**
   * Expose one pending request and wait until the card settles it.
   * @param agent - asking agent.
   * @param name - suggested reference name.
   * @param description - the agent's short reason shown at the top of the card.
   * @param signal - tool-call lifetime.
   * @returns the stored reference name.
   */
  async request(
    agent: Agent,
    name: string,
    description: string,
    signal?: AbortSignal,
  ): Promise<{ ref: string }> {
    const reference = credentialRef(name)
    const info: CredentialInfo = await this.ctx.credentials.describe(reference)
    if (!info.writable) throw new Error('Secrets cannot be stored in this environment.')
    if (this.listeners.size === 0) {
      throw new Error('No interactive client is available to ask the user.')
    }
    const sessionId = String(agent.id)
    let queued = 0
    for (const pending of this.requests.values()) {
      if (pending.sessionId === sessionId) queued += 1
    }
    if (queued >= MAX_QUEUED_PER_SESSION) {
      throw new Error('Too many secret requests are already waiting for this session.')
    }
    const requestId = crypto.randomUUID()
    const answered = Promise.withResolvers<SecretOutcome>()
    let settled = false
    const request: PendingRequest = {
      requestId,
      sessionId,
      name,
      description,
      configured: info.configured,
      ...info.source === undefined ? {} : { source: info.source },
      ...info.masked === undefined ? {} : { masked: info.masked },
      resolve(outcome) {
        if (settled) return
        settled = true
        answered.resolve(outcome)
      },
    }
    const onAbort = () => {
      request.resolve({ cancelled: true })
      this.finish(requestId)
    }
    this.requests.set(requestId, request)
    signal?.addEventListener('abort', onAbort, { once: true })
    if (signal?.aborted) onAbort()
    this.changed()
    try {
      const outcome = await answered.promise
      if ('cancelled' in outcome) throw new Error('The user cancelled the secret request.')
      if (outcome.ok !== true) throw new Error(outcome.message)
      return { ref: outcome.ref }
    } finally {
      signal?.removeEventListener('abort', onAbort)
      this.finish(requestId)
    }
  }
}

const SECRET_REMOTE_INITIALIZERS = [
  ...remoteMethod(SecretRequests.prototype, 'watch', { mode: 'stream' }),
  ...remoteMethod(SecretRequests.prototype, 'submit', 'submit'),
  ...remoteMethod(SecretRequests.prototype, 'cancel', 'cancel'),
]

/**
 * Build the model-facing tool description.
 * @returns tool description.
 */
function toolDescription(): string {
  return 'Ask the user for a secret and store it under a credential reference. '
    + 'The secret value is never returned; the result only names the reference to use. '
    + 'Pass a short description so the user knows why the secret is needed.'
}

/**
 * Register the service and the `request_secret` tool.
 * @param ctx - plugin context.
 */
export function apply(ctx: Context): void {
  const secrets = new SecretRequests(ctx)
  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'request_secret',
    description: toolDescription(),
    // Waiting for one human answer must not block other tool calls in the
    // batch; concurrent requests queue per session instead.
    isConcurrencySafe: () => true,
    parameters: {
      name: {
        type: 'string',
        required: true,
        description: 'Suggested credential reference: a POSIX environment variable name such as GITHUB_TOKEN.',
      },
      description: {
        type: 'string',
        required: true,
        description: 'One short sentence for the user, shown at the top of the card, explaining why the secret is needed. Do not include the value.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ref: { type: 'string', required: true, description: 'Reference the secret is now stored under.' },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Stored the secret under ${value.ref}. The value is not available to you; use the reference.`,
      }],
    },
    execute(args, exec) {
      if (!exec.agent) throw new Error('request_secret requires an agent session')
      const suggestion = args.name.trim()
      if (!isCredentialRef(suggestion)) {
        throw new Error('Invalid reference name; expected a POSIX environment variable name such as GITHUB_TOKEN.')
      }
      const description = sanitizeDescription(args.description)
      if (description === '') {
        throw new Error('request_secret requires a short description of why the secret is needed.')
      }
      return secrets.request(exec.agent, suggestion, description, exec.signal)
    },
    presentCall: args => ({
      card: 'generic',
      title: 'Request a secret',
      kind: 'other',
      rawInput: { name: args?.name },
    }),
  })), 'credentials-tool: request_secret')
}
