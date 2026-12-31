import Greg from './pages/Greg'
import LastYear from './pages/LastYear'
import Party from './pages/Party'

export default function App() {
  // #/greg was the address on last year's site.
  const isGreg =
    /^\/greg\/?$/i.test(window.location.pathname) || /^#\/greg/i.test(window.location.hash)
  if (isGreg) return <Greg />
  return /^\/last-year\/?$/i.test(window.location.pathname) ? <LastYear /> : <Party />
}
