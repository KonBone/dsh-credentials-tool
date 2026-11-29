/** Browser half: the composer card and the pending-request stream. */

import { COPY } from '../locales/index.js'
import type { SecretRequestFrame } from '../types.js'

/** Queue sizes plus a subscription for the open card. */
interface QueueStore {
  size(sessionId: string): number
  subscribe(listener: () => void): () => void
}

declare global {
  interface Window {
    /** DSH client module table: the bundle registers its factory through it. */
    __ModuleLoader__: {
      load(registration: { id: string, factory: (require: (id: string) => any) => unknown }): void
    }
  }
}

window.__ModuleLoader__.load({
  id: '@konbone/dsh-credentials-tool',
  factory(require: (id: string) => any) {
    const React = require('react')
    const h = React.createElement
    const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/
    const MAX_SECRET_LENGTH = 64 * 1024

    // ---- copy -----------------------------------------------------------------
    // Registered into the client locale service, so the card follows the
    // application language and the settings language switch without a reload.
    const LOCALE_NS = 'credentials-tool'
    // Dictionaries are bundled from src/locales/index.ts by tsdown.
    // The mask is drawn by the engine with the field's own font, so the dots
    // have the same metrics as the text and toggling visibility never shifts
    // the layout. Browsers without `-webkit-text-security` fall back to a
    // password input.
    const ENGINE_MASK = typeof globalThis.CSS !== 'undefined'
      && typeof globalThis.CSS.supports === 'function'
      && globalThis.CSS.supports('-webkit-text-security', 'disc')

    // ---- styles ---------------------------------------------------------------
    const STYLES = [
      '.dcs-root{display:flex;flex-direction:column;align-items:center;padding:8px calc(var(--dsh-composer-side-clearance, 16px) + 16px) 12px}',
      '.dcs-card{overflow:hidden;width:100%;max-width:var(--dsh-chat-content-width,760px);border:1px solid var(--dsw-alias-state-warn-secondary,#d4a72c);border-radius:var(--dsw-radius-xl,16px);background:var(--dsw-specific-input-major,var(--dsw-alias-bg-l1,#fff));box-shadow:var(--dsw-shadow-lv2,0 8px 24px rgba(0,0,0,.12))}',
      '.dcs-strip{display:flex;align-items:center;gap:8px;padding:10px 16px;background:var(--dsw-alias-state-warn-tertiary,rgba(212,167,44,.12));color:var(--dsw-alias-state-warn-primary,#8a6100);font-size:13px;line-height:18px}',
      '.dcs-dot{width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}',
      '.dcs-body{display:flex;flex-direction:column;gap:10px;padding:14px 16px 0}',
      '.dcs-intro{margin:0;color:var(--dsw-alias-label-secondary,#57606a);font-size:13px;line-height:18px}',
      '.dcs-label{display:flex;flex-direction:column;gap:6px;color:var(--dsw-alias-label-primary,#1f2328);font-size:13px;line-height:18px}',
      '.dcs-field{display:flex;align-items:stretch;box-sizing:border-box;height:40px;border:.5px solid var(--dsw-alias-border-l4,rgba(0,0,0,.12));border-radius:var(--dsw-radius-md,8px);background:var(--dsw-alias-bg-layer-3,transparent);overflow:hidden}',
      '.dcs-field:focus-within{border-color:var(--dsw-alias-state-business-primary,#0969da);box-shadow:inset 0 0 0 .5px var(--dsw-alias-state-business-primary,#0969da)}',
      '.dcs-input{flex:1;min-width:0;height:100%;box-sizing:border-box;border:0;outline:none;padding:0 14px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);font:inherit;font-size:13px;font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);letter-spacing:normal}',
      '.dcs-input::placeholder{color:var(--dsw-alias-label-tertiary,#6e7781);opacity:1}',
      '.dcs-queue{opacity:.8}',
      '.dcs-request{margin:0;color:var(--dsw-alias-label-primary,#1f2328);font-size:15px;font-weight:500;line-height:22px}',
      '.dcs-eye{border:0;border-left:.5px solid var(--dsw-alias-border-l4,rgba(0,0,0,.12));background:transparent;color:var(--dsw-alias-label-secondary,#57606a);font:inherit;font-size:12px;padding:0 14px;cursor:pointer}',
      '.dcs-eye:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.05))}',
      '.dcs-eye:focus-visible{outline:1.5px solid var(--dsw-focus-ring-color,#0969da);outline-offset:-2px}',
      '.dcs-hint{margin:0;color:var(--dsw-alias-label-tertiary,#6e7781);font-size:12px;line-height:16px}',
      '.dcs-warn{margin:0;color:var(--dsw-alias-state-warn-primary,#8a6100);font-size:12px;line-height:16px}',
      '.dcs-error{margin:0;color:var(--dsw-alias-state-error-primary,#cf222e);font-size:12px;line-height:16px}',
      '.dcs-actions{display:flex;justify-content:flex-end;gap:8px;padding:14px 16px}',
      '.dcs-btn{font:inherit;font-size:13px;line-height:18px;padding:5px 14px;border-radius:var(--dsw-radius-md,8px);cursor:pointer;border:1px solid transparent}',
      '.dcs-btn:disabled{opacity:.6;cursor:default}',
      '.dcs-btn-secondary{border-color:var(--dsw-alias-border-l1,rgba(0,0,0,.15));background:transparent;color:var(--dsw-alias-label-primary,#1f2328)}',
      '.dcs-btn-secondary:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.05))}',
      '.dcs-btn-primary{background:var(--dsw-alias-state-business-primary,#0969da);color:var(--dsw-alias-label-on-business,#fff)}',
      '.dcs-btn-primary:hover:not(:disabled){filter:brightness(1.05)}',
      '.dcs-btn:focus-visible{outline:1.5px solid var(--dsw-focus-ring-color,#0969da);outline-offset:1px}',
    ].join('')

    // ---- Remote contribution --------------------------------------------------
    /**
     * A strict codec for one JSON string, without a schema library.
     * @param {string} description - wire documentation.
     * @returns {object} typert strict codec.
     */
    function stringCodec(description) {
      return {
        mode: 'strict',
        typeSymbol: 'string',
        create: () => ({
          parse(value) {
            if (typeof value !== 'string') throw new TypeError('expected a string')
            return value
          },
        }),
        jsonSchema: { type: 'string', description },
      }
    }

    /**
     * A pass-through strict result codec; result validation belongs to the
     * business code that reads the fields.
     * @param {string} typeSymbol - stable type name for diagnostics.
     * @param {object} jsonSchema - projection of the result shape.
     * @returns {object} typert strict codec.
     */
    function resultCodec(typeSymbol, jsonSchema) {
      return {
        mode: 'strict',
        typeSymbol,
        create: () => ({ parse: (value) => value }),
        jsonSchema,
      }
    }

    const PACKAGE = '@konbone/dsh-credentials-tool'
    const contribution = {
      package: PACKAGE,
      descriptors: [
        {
          id: `${PACKAGE}#secretRequests/watch`,
          service: 'secretRequests',
          namespace: 'secretRequests',
          method: 'watch',
          mode: 'stream',
          invocation: { kind: 'direct' },
          parameters: [],
          cancellation: { parameter: 'signal' },
          result: resultCodec(`${PACKAGE}#watch:result`, {
            type: 'object',
            properties: { requests: { type: 'array', items: { type: 'object' } } },
            required: ['requests'],
          }),
        },
        {
          id: `${PACKAGE}#secretRequests/submit`,
          service: 'secretRequests',
          namespace: 'secretRequests',
          method: 'submit',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'requestId', wire: 'requestId', source: 'json', codec: stringCodec('pending request identity') },
            { name: 'ref', wire: 'ref', source: 'json', codec: stringCodec('credential reference name') },
            { name: 'value', wire: 'value', source: 'json', codec: stringCodec('secret value') },
          ],
          result: resultCodec(`${PACKAGE}#submit:result`, { type: 'object' }),
        },
        {
          id: `${PACKAGE}#secretRequests/cancel`,
          service: 'secretRequests',
          namespace: 'secretRequests',
          method: 'cancel',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'requestId', wire: 'requestId', source: 'json', codec: stringCodec('pending request identity') },
          ],
          result: resultCodec(`${PACKAGE}#cancel:result`, { type: 'object' }),
        },
      ],
    }

    // ---- pending interaction --------------------------------------------------
    /** One secret request awaiting the user in the composer seat. */
    class PendingSecretRequest {
      readonly key: string
      readonly kind = 'secret-request'
      readonly sessionId: string
      readonly requestId: string
      readonly name: string
      readonly description: string
      readonly configured: boolean
      readonly source?: string
      readonly masked?: string

      /** @param frame - value-free request frame from the Host. */
      constructor(frame: SecretRequestFrame) {
        this.key = frame.requestId
        this.kind = 'secret-request'
        this.sessionId = frame.sessionId
        this.requestId = frame.requestId
        this.name = frame.name
        this.description = typeof frame.description === 'string' ? frame.description : ''
        this.configured = frame.configured === true
        this.source = frame.source
        this.masked = frame.masked
      }
    }

    /**
     * Build the composer card for the head of one session's queue.
     * @param {object} ctx - client plugin context.
     * @param {object} secrets - mounted secretRequests namespace.
     * @param {object} queue - queue sizes plus a subscription.
     * @returns {Function} React component.
     */
    function makeCard(ctx, secrets, queue) {
      function SecretForm(props) {
        const request = props.request
        const t = props.t
        const [queued, setQueued] = React.useState(() => queue.size(request.sessionId))
        React.useEffect(() => {
          const update = () => setQueued(queue.size(request.sessionId))
          update()
          return queue.subscribe(update)
        }, [request.sessionId])
        const [name, setName] = React.useState('')
        const [secret, setSecret] = React.useState('')
        const [revealed, setRevealed] = React.useState(false)
        const [existing, setExisting] = React.useState(request.configured ? { configured: true, source: request.source, masked: request.masked } : null)
        const [error, setError] = React.useState(null)
        const [busy, setBusy] = React.useState(false)
        const alive = React.useRef(true)
        const nameRef = React.useRef(null)
        const secretRef = React.useRef(null)
        React.useEffect(() => {
          alive.current = true
          return () => { alive.current = false }
        }, [])

        const effectiveRef = name.trim() === '' ? request.name : name.trim()

        React.useEffect(() => {
          if (!REF_PATTERN.test(effectiveRef)) {
            setExisting(null)
            return undefined
          }
          let cancelled = false
          const timer = setTimeout(() => {
            void ctx.remote.credentials.describe([effectiveRef]).then((result) => {
              if (cancelled || !result?.ok) return
              const info = result.value?.[effectiveRef]
              if (info !== undefined && alive.current) setExisting(info)
            }).catch(() => {})
          }, 250)
          return () => { cancelled = true; clearTimeout(timer) }
        }, [effectiveRef])

        const submit = () => {
          if (busy) return
          const ref = effectiveRef
          if (!REF_PATTERN.test(ref)) {
            setError(t('invalidRef'))
            return
          }
          if (secret.trim() === '') {
            setError(t('emptySecret'))
            return
          }
          if (secret.length > MAX_SECRET_LENGTH) {
            setError(t('tooLong'))
            return
          }
          setError(null)
          setBusy(true)
          void secrets.submit(request.requestId, ref, secret).then((result) => {
            if (!alive.current) return
            if (!result?.ok) {
              setError(result?.error?.message ?? t('failed'))
              setBusy(false)
              return
            }
            const outcome = result.value
            if (outcome?.ok !== true) {
              setError(outcome?.message ?? t('failed'))
              setBusy(false)
              return
            }
            // The Host removes the request and the card unmounts with it; clear
            // the value locally as soon as it has been handed over.
            setSecret('')
          }).catch(() => {
            if (!alive.current) return
            setError(t('failed'))
            setBusy(false)
          })
        }

        const cancel = () => {
          if (busy) return
          setBusy(true)
          void secrets.cancel(request.requestId).catch(() => {}).then(() => {
            if (alive.current) setBusy(false)
          })
        }

        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            cancel()
            return
          }
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) {
            const target = event.target
            if (target instanceof Element && target.closest('button') !== null) return
            event.preventDefault()
            // Enter in the name field moves on to the secret; Enter in the secret saves.
            if (target === nameRef.current && secret.trim() === '') {
              secretRef.current?.focus()
              return
            }
            submit()
          }
        }

        const warning = existing?.configured === true
          ? h('p', { className: 'dcs-warn' }, existing.source === undefined
            ? t('existing')
            : t('existingWithSource', { source: existing.source }))
          : null

        return h('div', { className: 'dcs-root' }, h('div', {
          className: 'dcs-card',
          role: 'group',
          'aria-label': t('strip'),
          'aria-busy': busy,
          onKeyDown,
        },
        h('div', { className: 'dcs-strip' },
          h('span', { className: 'dcs-dot' }),
          t('strip'),
          queued > 1 ? h('span', { className: 'dcs-queue' }, `· ${t('more', { count: queued - 1 })}`) : null,
        ),
        h('div', { className: 'dcs-body' },
          request.description === '' ? null : h('p', { className: 'dcs-request' }, request.description),
          h('p', { className: 'dcs-intro' }, t('intro')),
          h('label', { className: 'dcs-label' },
            t('nameLabel'),
            h('div', { className: 'dcs-field' },
              h('input', {
                ref: nameRef,
                className: 'dcs-input',
                type: 'text',
                value: name,
                placeholder: request.name,
                maxLength: 128,
                autoComplete: 'off',
                spellCheck: false,
                autoCapitalize: 'off',
                autoFocus: true,
                disabled: busy,
                'aria-label': t('nameLabel'),
                onChange: (event) => { setName(event.target.value); setError(null) },
              }),
            ),
            h('p', { className: 'dcs-hint' }, t('nameHint')),
            warning,
          ),
          h('label', { className: 'dcs-label' },
            t('secretLabel'),
            h('div', { className: 'dcs-field' },
              h('input', {
                ref: secretRef,
                className: 'dcs-input',
                type: ENGINE_MASK ? 'text' : revealed ? 'text' : 'password',
                style: ENGINE_MASK ? { WebkitTextSecurity: revealed ? 'none' : 'disc' } : undefined,
                value: secret,
                autoComplete: 'new-password',
                spellCheck: false,
                autoCapitalize: 'off',
                disabled: busy,
                'aria-label': t('secretLabel'),
                onChange: (event) => { setSecret(event.target.value); setError(null) },
              }),
              h('button', {
                type: 'button',
                className: 'dcs-eye',
                'aria-pressed': revealed,
                'aria-label': revealed ? t('conceal') : t('reveal'),
                disabled: busy,
                onClick: () => setRevealed(value => !value),
              }, revealed ? t('hide') : t('show')),
            ),
          ),
          error === null ? null : h('p', { className: 'dcs-error', role: 'alert' }, error),
        ),
        h('div', { className: 'dcs-actions' },
          h('button', {
            type: 'button',
            className: 'dcs-btn dcs-btn-secondary',
            disabled: busy,
            onClick: cancel,
          }, t('cancel')),
          h('button', {
            type: 'button',
            className: 'dcs-btn dcs-btn-primary',
            disabled: busy,
            onClick: submit,
          }, busy ? t('busy') : existing?.configured === true ? t('overwrite') : t('save')),
        )))
      }

      return function SecretRequestCard(props) {
        const request = props.matched
        return h(SecretForm, { key: request.requestId, request, t: props.t })
      }
    }

    /**
     * Mount the Remote namespace, publish pending requests, and take over the
     * composer while one of them is answerable.
     * @param {object} ctx - client plugin context.
     */
    async function apply(ctx) {
      ctx.effect(() => ctx.locale.register(LOCALE_NS, COPY), 'credentials-tool: copy')
      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = STYLES
        style.dataset.credentialsTool = ''
        document.head.appendChild(style)
        return () => style.remove()
      }, 'credentials-tool: styles')

      await ctx.remote.$mount(contribution)

      const secrets = ctx.get('remote.secretRequests')
      if (secrets === undefined) {
        console.error('[credentials-tool] mounted namespace is unavailable')
        return
      }
      const queueSizes = new Map<string, number>()
      const queueListeners = new Set<() => void>()
      const queue: QueueStore = {
        size: (sessionId: string) => queueSizes.get(sessionId) ?? 1,
        subscribe(listener: () => void) {
          queueListeners.add(listener)
          return () => { queueListeners.delete(listener) }
        },
      }
      const setQueueSizes = (next: Map<string, number>) => {
        queueSizes.clear()
        for (const [sessionId, size] of next) queueSizes.set(sessionId, size)
        for (const listener of [...queueListeners]) listener()
      }

      const Card = makeCard(ctx, secrets, queue)
      const publish = ctx.uiSession.registerPendingInteraction(() => 3)
      const published = new Map()

      /**
       * Reconcile the published interactions with the Host snapshot: each
       * session shows only the first request in its queue, and the next one is
       * published once the head leaves the snapshot.
       * @param {object[]} requests - value-free request frames in queue order.
       */
      const reconcile = (requests) => {
        const heads = new Map()
        const sizes = new Map()
        for (const frame of Array.isArray(requests) ? requests : []) {
          if (typeof frame?.requestId !== 'string' || typeof frame?.sessionId !== 'string') continue
          const size = (sizes.get(frame.sessionId) ?? 0) + 1
          sizes.set(frame.sessionId, size)
          if (size === 1) heads.set(frame.sessionId, frame)
        }
        for (const [requestId, entry] of [...published]) {
          const head = heads.get(entry.sessionId)
          if (head?.requestId === requestId) continue
          entry.remove()
          published.delete(requestId)
        }
        for (const head of heads.values()) {
          if (published.has(head.requestId)) continue
          const pending = new PendingSecretRequest(head)
          const remove = publish(pending, async () => {
            await secrets.cancel(head.requestId).catch(() => {})
          })
          published.set(head.requestId, { sessionId: head.sessionId, remove })
        }
        setQueueSizes(sizes)
      }

      ctx.effect(() => {
        const lifetime = new AbortController()
        let stream
        let retry
        const open = () => {
          if (lifetime.signal.aborted) return
          try {
            stream = secrets.watch(lifetime.signal)
          } catch (error) {
            console.warn('[credentials-tool] secret watch unavailable', error)
            retry = setTimeout(open, 2000)
            return
          }
          void (async () => {
            try {
              for await (const frame of stream) reconcile(frame?.requests)
            } catch (error) {
              if (!lifetime.signal.aborted) console.warn('[credentials-tool] secret watch ended', error)
            }
            // A Host plugin reload or a dropped connection ends the stream; the
            // page keeps the card working by opening a fresh one.
            if (!lifetime.signal.aborted) retry = setTimeout(open, 2000)
          })()
        }
        open()
        return () => {
          lifetime.abort()
          clearTimeout(retry)
          try { stream?.dispose?.() } catch {}
          for (const entry of published.values()) entry.remove()
          published.clear()
          setQueueSizes(new Map())
        }
      }, 'credentials-tool: watch pending requests')

      ctx.slots.inject('conversation.composer', () => ctx.slots.register({
        name: 'conversation.composer',
        priority: 2,
        locale: LOCALE_NS,
        select: ({ pendingInteraction }) => pendingInteraction instanceof PendingSecretRequest ? pendingInteraction : null,
      }, Card))
    }

    return {
      inject: ['remote', 'remote.credentials', 'uiSession', 'slots', 'locale'],
      apply,
    }
  },
})
