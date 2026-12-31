import { OUTCOMES, type OutcomeId } from '../lib/party'

/** A small lantern: full, half full or dark. Dashed while nobody has said how it went. */
export default function OutcomeLantern({
  outcome,
  className = '',
}: {
  outcome: OutcomeId | null
  className?: string
}) {
  const light = OUTCOMES.find((o) => o.id === outcome)?.light
  const id = `light-${outcome ?? 'none'}`
  return (
    <svg viewBox="0 0 32 40" aria-hidden="true" className={className}>
      <defs>
        <clipPath id={id}>
          <rect x="0" y={8 + 22 * (1 - (light ?? 0))} width="32" height="40" />
        </clipPath>
      </defs>
      <path d="M16 1v6M16 32v7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      {light ? (
        <ellipse cx="16" cy="19.5" rx="13" ry="11.5" fill="#f5a63a" clipPath={`url(#${id})`} />
      ) : null}
      <ellipse
        cx="16"
        cy="19.5"
        rx="13"
        ry="11.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray={outcome ? undefined : '4 4'}
      />
      <path d="M10 7.5h12M10 31.5h12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
