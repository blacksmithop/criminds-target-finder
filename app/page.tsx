"use client"

import { useState, useEffect } from "react"
import { ApiKeyInput } from "@/components/api-key-input"
import { PlayersList } from "@/components/players-list"

export default function Home() {
  const [apiKey, setApiKey] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    const storedKey = localStorage.getItem("criminds-api-key")
    const storedUserId = localStorage.getItem("criminds-user-id")
    if (storedKey) setApiKey(storedKey)
    if (storedUserId) setUserId(storedUserId)
  }, [])

  const handleApiKeySubmit = (key: string, user: string) => {
    localStorage.setItem("criminds-api-key", key)
    localStorage.setItem("criminds-user-id", user)
    setApiKey(key)
    setUserId(user)
  }
  // </CHANGE>

  const handleLogout = () => {
    localStorage.removeItem("criminds-api-key")
    localStorage.removeItem("criminds-user-id")
    setApiKey(null)
    setUserId(null)
    // </CHANGE>
  }

  if (!apiKey || !userId) {
    return <ApiKeyInput onSubmit={handleApiKeySubmit} />
  }

  return <PlayersList apiKey={apiKey} userId={userId} onLogout={handleLogout} />
  // </CHANGE>
}
