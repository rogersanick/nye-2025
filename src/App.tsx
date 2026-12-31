import Greg from './pages/Greg'
import Party from './pages/Party'

export default function App() {
  // #/greg was the address on last year's site.
  const isGreg =
    /^\/greg\/?$/i.test(window.location.pathname) || /^#\/greg/i.test(window.location.hash)
  return isGreg ? <Greg /> : <Party />
}
