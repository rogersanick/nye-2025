import { Component, type ReactNode } from 'react'

/** If a device cannot draw 3D, the page shows the paintings as flat pictures instead. */
export default class SceneFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    document.documentElement.classList.add('flat')
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
