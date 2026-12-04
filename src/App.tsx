import './App.css'
import { useMemo, useState } from 'react'
import { Experience } from './components/Experience'
import { Landing } from './components/Landing'
import { checkBrowserSupport } from './support'

export default function App() {
  const [started, setStarted] = useState(false)
  const support = useMemo(() => checkBrowserSupport(), [])

  if (started && support.ok) {
    return <Experience onClose={() => setStarted(false)} />
  }

  return (
    <Landing
      supportMessage={support.ok ? undefined : support.message}
      onStart={() => setStarted(true)}
    />
  )
}
