'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { OAUTH_SCOPE_INFO, type OAuthScope } from '@/lib/mcp-oauth/scopes'
import { completeOAuthDecision, signInForOAuth, signOutForOAuth } from './actions'

type CommonProps = {
  siteName: string
  clientId: string
  clientName: string
  redirectUri: string
  redirectDisplay: string
  codeChallenge: string
  codeChallengeMethod: string
  state?: string
  requestedScope: OAuthScope
  resource?: string
}

type Props =
  | (CommonProps & { mode: 'login' })
  | (CommonProps & {
      mode: 'no-access'
      userEmail: string
    })
  | (CommonProps & {
      mode: 'consent'
      userEmail: string
      userRole: string
      canEdit: boolean
    })

export function AuthorizeClient(props: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [redirectingTo, setRedirectingTo] = useState<string | null>(null)

  const initialScope: OAuthScope =
    props.mode === 'consent' && props.requestedScope === 'mcp:edit' && props.canEdit
      ? 'mcp:edit'
      : 'mcp:read'
  const [selectedScope, setSelectedScope] = useState<OAuthScope>(initialScope)

  function handleSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await signInForOAuth({ email, password })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setPassword('')
      router.refresh()
    })
  }

  function handleSwitchAccount() {
    setError(null)
    startTransition(async () => {
      await signOutForOAuth()
      router.refresh()
    })
  }

  function handleDecision(decision: 'approve' | 'deny') {
    setError(null)
    startTransition(async () => {
      const result = await completeOAuthDecision({
        decision,
        clientId: props.clientId,
        redirectUri: props.redirectUri,
        codeChallenge: props.codeChallenge,
        codeChallengeMethod: props.codeChallengeMethod,
        state: props.state,
        requestedScope: props.requestedScope,
        grantedScope: selectedScope,
        resource: props.resource,
      })

      if (!result.ok) {
        setError(result.error)
        return
      }

      setRedirectingTo(result.redirectUrl)
      window.location.assign(result.redirectUrl)
    })
  }

  if (redirectingTo) {
    return (
      <div className="oauth-card">
        <BrandMark />
        <h1 className="oauth-title">Returning to {props.clientName}</h1>
        <p className="oauth-subtitle">
          Authorization finished. If your app did not open automatically, click below or close this
          window once connected.
        </p>
        <div className="oauth-actions">
          <a className="oauth-btn oauth-btn-primary" href={redirectingTo}>
            Continue to {props.clientName}
          </a>
        </div>
      </div>
    )
  }

  if (props.mode === 'login') {
    return (
      <div className="oauth-card">
        <BrandMark />
        <h1 className="oauth-title">Sign in to connect {props.clientName}</h1>
        <p className="oauth-subtitle">
          Sign in with your ChaiBuilder account to authorize MCP access to{' '}
          <strong>{props.siteName}</strong>.
        </p>

        <div className="oauth-client-meta">
          <span>
            App: <strong>{props.clientName}</strong>
          </span>
          <span className="oauth-redirect-host">{props.redirectDisplay}</span>
        </div>

        {error && <div className="oauth-error">{error}</div>}

        <form onSubmit={handleSignIn}>
          <div className="oauth-field">
            <label htmlFor="oauth-email">Email</label>
            <input
              id="oauth-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isPending}
            />
          </div>
          <div className="oauth-field">
            <label htmlFor="oauth-password">Password</label>
            <input
              id="oauth-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isPending}
            />
          </div>
          <div className="oauth-actions">
            <button
              type="button"
              className="oauth-btn oauth-btn-secondary"
              disabled={isPending}
              onClick={() => handleDecision('deny')}
            >
              Cancel
            </button>
            <button type="submit" className="oauth-btn oauth-btn-primary" disabled={isPending}>
              {isPending ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </form>
      </div>
    )
  }

  if (props.mode === 'no-access') {
    return (
      <div className="oauth-card">
        <BrandMark />
        <h1 className="oauth-title">No site access</h1>
        <p className="oauth-subtitle">
          <strong>{props.userEmail}</strong> is not an active member of{' '}
          <strong>{props.siteName}</strong>, so it cannot authorize {props.clientName}.
        </p>

        {error && <div className="oauth-error">{error}</div>}

        <div className="oauth-actions">
          <button
            type="button"
            className="oauth-btn oauth-btn-secondary"
            disabled={isPending}
            onClick={() => handleDecision('deny')}
          >
            Cancel
          </button>
          <button
            type="button"
            className="oauth-btn oauth-btn-primary"
            disabled={isPending}
            onClick={handleSwitchAccount}
          >
            Switch account
          </button>
        </div>
      </div>
    )
  }

  const canChooseEdit = props.requestedScope === 'mcp:edit' && props.canEdit
  const activeScopeInfo = OAUTH_SCOPE_INFO[selectedScope]

  return (
    <div className="oauth-card">
      <BrandMark />
      <h1 className="oauth-title">Authorize {props.clientName}</h1>
      <p className="oauth-subtitle">
        <strong>{props.clientName}</strong> wants to connect to <strong>{props.siteName}</strong>{' '}
        via MCP.
      </p>

      <div className="oauth-client-meta">
        <span>Callback:</span>
        <span className="oauth-redirect-host">{props.redirectDisplay}</span>
      </div>

      <div className="oauth-account-row">
        <div className="oauth-account-info">
          <span className="oauth-account-email">{props.userEmail}</span>
          <span className="oauth-account-role">
            Site role <span className="oauth-pill">{props.userRole}</span>
          </span>
        </div>
        <button
          type="button"
          className="oauth-link-btn"
          disabled={isPending}
          onClick={handleSwitchAccount}
        >
          Switch account
        </button>
      </div>

      {canChooseEdit ? (
        <div className="oauth-scope-list" role="radiogroup" aria-label="MCP access level">
          {(['mcp:edit', 'mcp:read'] as const).map((scope) => {
            const info = OAUTH_SCOPE_INFO[scope]
            const selected = selectedScope === scope
            return (
              <label
                key={scope}
                className={`oauth-scope-option ${selected ? 'is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name="scope"
                  value={scope}
                  checked={selected}
                  onChange={() => setSelectedScope(scope)}
                  disabled={isPending}
                />
                <span>
                  <div className="oauth-scope-title">{info.label}</div>
                  <div className="oauth-scope-desc">{info.summary}</div>
                </span>
              </label>
            )
          })}
        </div>
      ) : null}

      <ul className="oauth-capabilities">
        {activeScopeInfo.capabilities.map((cap) => (
          <li key={cap}>{cap}</li>
        ))}
      </ul>

      {error && <div className="oauth-error">{error}</div>}

      <div className="oauth-actions">
        <button
          type="button"
          className="oauth-btn oauth-btn-secondary"
          disabled={isPending}
          onClick={() => handleDecision('deny')}
        >
          Deny
        </button>
        <button
          type="button"
          className="oauth-btn oauth-btn-primary"
          disabled={isPending}
          onClick={() => handleDecision('approve')}
        >
          {isPending ? 'Authorizing…' : 'Authorize'}
        </button>
      </div>

      <p className="oauth-footnote">
        Actions run strictly within your <strong>{props.userRole}</strong> role and edits save as
        revisions until published.
      </p>
    </div>
  )
}

function BrandMark() {
  return (
    <div className="oauth-brand">
      <Image src="/favicon.svg" alt="ChaiBuilder" width={28} height={28} unoptimized />
      <span className="oauth-brand-name">ChaiBuilder MCP</span>
    </div>
  )
}
