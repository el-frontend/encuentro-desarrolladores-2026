import { createContext, useContext, useState } from 'react'

const Moderation = createContext(null)

export function ModerationProvider({ children }) {
  const [key, setKey] = useState('')
  const [remindersPausedUntil, setRemindersPausedUntil] = useState(0)
  function postpone() {
    setRemindersPausedUntil(Date.now() + 5 * 60_000)
  }
  return (
    <Moderation.Provider value={{ key, setKey, remindersPausedUntil, postpone }}>
      {children}
    </Moderation.Provider>
  )
}

export const useModeration = () => useContext(Moderation)
