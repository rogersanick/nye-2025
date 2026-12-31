import { CATS, type CatId } from '../lib/party'

/** One cell of the 3x3 portrait sheet. */
export default function CatPortrait({ cat, className = '' }: { cat: CatId; className?: string }) {
  const index = Math.max(
    0,
    CATS.findIndex((c) => c.id === cat),
  )
  return (
    <span
      aria-hidden="true"
      className={`block aspect-square bg-night ${className}`}
      style={{
        backgroundImage: 'url(/art/nine-cats.webp)',
        backgroundSize: '300% 300%',
        backgroundPosition: `${(index % 3) * 50}% ${Math.floor(index / 3) * 50}%`,
      }}
    />
  )
}
