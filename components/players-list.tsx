"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { ChevronLeft, ChevronRight, LogOut, Moon, Sun, ExternalLink, ChevronDown, ChevronUp } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { db } from "@/lib/db"

interface Player {
  id: number
  username: string
  time: number
  level?: number
  age?: number
  lastSeen?: number
}

interface PlayersListProps {
  apiKey: string
  userId: string // Added userId prop
  onLogout: () => void
}

type SortField = "level" | "age" | "lastSeen"
type SortDirection = "asc" | "desc"

export function PlayersList({ apiKey, userId, onLogout }: PlayersListProps) {
  const [players, setPlayers] = useState<Player[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [loading, setLoading] = useState(true)
  const [loadingProfiles, setLoadingProfiles] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sortField, setSortField] = useState<SortField>("level")
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc")
  const [theme, setTheme] = useState<"dark" | "light">("dark")
  const [nameFilter, setNameFilter] = useState("")
  const [levelFilter, setLevelFilter] = useState("")
  const [ageFilter, setAgeFilter] = useState("")
  const [lastSeenFilter, setLastSeenFilter] = useState("")

  useEffect(() => {
    const storedTheme = localStorage.getItem("criminds-theme") as "dark" | "light" | null
    const initialTheme = storedTheme || "dark"
    setTheme(initialTheme)
    document.documentElement.classList.toggle("dark", initialTheme === "dark")
  }, [])

  const toggleTheme = () => {
    const newTheme = theme === "dark" ? "light" : "dark"
    setTheme(newTheme)
    localStorage.setItem("criminds-theme", newTheme)
    document.documentElement.classList.toggle("dark", newTheme === "dark")
  }

  useEffect(() => {
    fetchPlayers()
  }, [currentPage, pageSize])

  const fetchPlayers = async () => {
    setLoading(true)
    setError(null)

    try {
      const cachedPlayers = await db.getPlayersByPage(currentPage)
      if (cachedPlayers.length > 0) {
        const players = cachedPlayers.map((p) => ({
          id: p.id,
          username: p.username,
          time: p.time,
        }))
        setPlayers(players)
        setLoading(false)
        fetchProfiles(players)
        return
      }
    } catch (err) {
      console.log("[v0] Cache read failed:", err)
    }

    try {
      const response = await fetch("/api/users/get", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          token: apiKey,
          user: userId,
          filter: "inactive",
          page: currentPage,
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to fetch players")
      }

      const data = await response.json()
      const playersList = Array.isArray(data) ? data : []

      try {
        await db.savePlayers(
          playersList.map((p: Player) => ({
            ...p,
            page: currentPage,
            timestamp: Date.now(),
          })),
        )
      } catch (err) {
        console.log("[v0] Cache write failed:", err)
      }

      setPlayers(playersList)
      setLoading(false)

      if (playersList.length > 0) {
        fetchProfiles(playersList)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
      setLoading(false)
    }
  }

  const fetchProfiles = async (playersList: Player[]) => {
    setLoadingProfiles(true)

    const profilePromises = playersList.map(async (player) => {
      try {
        const cached = await db.getProfile(player.id)
        if (cached && Date.now() - cached.timestamp < 3600000) {
          // 1 hour cache
          return {
            ...player,
            level: cached.level,
            age: cached.age,
            lastSeen: cached.lastSeen,
          }
        }
      } catch (err) {
        console.log("[v0] Profile cache read failed:", err)
      }

      try {
        const response = await fetch("/api/user/profile", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token: apiKey,
            user: userId,
            id: player.id,
          }),
        })

        if (!response.ok) return player

        const profile = await response.json()

        try {
          await db.saveProfile({
            id: player.id,
            level: profile.level,
            age: profile.age,
            lastSeen: profile.lastSeen,
            timestamp: Date.now(),
          })
        } catch (err) {
          console.log("[v0] Profile cache write failed:", err)
        }

        return {
          ...player,
          level: profile.level,
          age: profile.age,
          lastSeen: profile.lastSeen,
        }
      } catch {
        return player
      }
    })

    const enrichedPlayers = await Promise.all(profilePromises)
    setPlayers(enrichedPlayers)
    setLoadingProfiles(false)
  }

  const stripHtml = (html: string) => {
    const doc = new DOMParser().parseFromString(html, "text/html")
    return doc.body.textContent || ""
  }

  const formatTime = (seconds: number) => {
    const days = Math.floor(seconds / 86400)
    const hours = Math.floor((seconds % 86400) / 3600)

    if (days > 0) return `${days}d ${hours}h ago`
    if (hours > 0) return `${hours}h ago`
    return "Recently"
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc")
    } else {
      setSortField(field)
      setSortDirection("desc")
    }
  }

  const filteredPlayers = players.filter((player) => {
    const username = stripHtml(player.username).toLowerCase()
    const matchesName = !nameFilter || username.includes(nameFilter.toLowerCase())
    const matchesLevel = !levelFilter || (player.level !== undefined && player.level.toString().includes(levelFilter))
    const matchesAge = !ageFilter || (player.age !== undefined && player.age.toString().includes(ageFilter))
    const matchesLastSeen =
      !lastSeenFilter ||
      (player.lastSeen !== undefined &&
        formatTime(player.lastSeen).toLowerCase().includes(lastSeenFilter.toLowerCase()))

    return matchesName && matchesLevel && matchesAge && matchesLastSeen
  })

  const sortedPlayers = [...filteredPlayers].sort((a, b) => {
    const aValue = a[sortField] ?? 0
    const bValue = b[sortField] ?? 0

    if (sortDirection === "asc") {
      return aValue - bValue
    }
    return bValue - aValue
  })

  const paginatedPlayers = sortedPlayers.slice(0, pageSize)

  return (
    <div className="min-h-screen bg-background p-3 md:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-2 border-b border-border">
          <div>
            <h1 className="text-2xl font-bold text-pretty">CriMinds Target Finder</h1>
            <p className="text-sm text-muted-foreground">Levelling list - Inactive players</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="icon" onClick={toggleTheme}>
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            <Button variant="outline" size="sm" onClick={onLogout}>
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted-foreground">Show:</span>
          <Select value={pageSize.toString()} onValueChange={(v) => setPageSize(Number(v))}>
            <SelectTrigger className="w-20 h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
              <SelectItem value="100">100</SelectItem>
            </SelectContent>
          </Select>

          {loadingProfiles && (
            <span className="text-muted-foreground flex items-center gap-2">
              <Spinner className="w-3 h-3" /> Loading profiles...
            </span>
          )}

          <span className="ml-auto text-muted-foreground">
            {sortedPlayers.length} player{sortedPlayers.length !== 1 ? "s" : ""}
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-12">
            <Spinner className="w-8 h-8" />
          </div>
        ) : error ? (
          <div className="p-6 text-center text-destructive border border-destructive/50 rounded-lg bg-destructive/5">
            {error}
          </div>
        ) : (
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="text-left p-2 font-medium">
                      <button
                        onClick={() => handleSort("level")}
                        className="flex items-center gap-1 hover:text-primary transition-colors"
                      >
                        ID / Name
                        {sortField === "level" &&
                          (sortDirection === "asc" ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          ))}
                      </button>
                    </th>
                    <th className="text-left p-2 font-medium w-24">
                      <button
                        onClick={() => handleSort("level")}
                        className="flex items-center gap-1 hover:text-primary transition-colors"
                      >
                        Level
                        {sortField === "level" &&
                          (sortDirection === "asc" ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          ))}
                      </button>
                    </th>
                    <th className="text-left p-2 font-medium w-24">
                      <button
                        onClick={() => handleSort("age")}
                        className="flex items-center gap-1 hover:text-primary transition-colors"
                      >
                        Age
                        {sortField === "age" &&
                          (sortDirection === "asc" ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          ))}
                      </button>
                    </th>
                    <th className="text-left p-2 font-medium w-32">
                      <button
                        onClick={() => handleSort("lastSeen")}
                        className="flex items-center gap-1 hover:text-primary transition-colors"
                      >
                        Last Seen
                        {sortField === "lastSeen" &&
                          (sortDirection === "asc" ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          ))}
                      </button>
                    </th>
                  </tr>
                  <tr className="bg-muted/30">
                    <th className="p-1">
                      <Input
                        placeholder="Filter name..."
                        value={nameFilter}
                        onChange={(e) => setNameFilter(e.target.value)}
                        className="h-7 text-xs bg-background"
                      />
                    </th>
                    <th className="p-1">
                      <Input
                        placeholder="Level"
                        value={levelFilter}
                        onChange={(e) => setLevelFilter(e.target.value)}
                        className="h-7 text-xs bg-background"
                      />
                    </th>
                    <th className="p-1">
                      <Input
                        placeholder="Age"
                        value={ageFilter}
                        onChange={(e) => setAgeFilter(e.target.value)}
                        className="h-7 text-xs bg-background"
                      />
                    </th>
                    <th className="p-1">
                      <Input
                        placeholder="Last seen"
                        value={lastSeenFilter}
                        onChange={(e) => setLastSeenFilter(e.target.value)}
                        className="h-7 text-xs bg-background"
                      />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedPlayers.map((player) => (
                    <tr key={player.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-muted-foreground">#{player.id}</span>
                          <a
                            href={`https://criminds.com/game.html#profile#id=${player.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-primary inline-flex items-center gap-1 transition-colors font-medium"
                          >
                            {stripHtml(player.username)}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>
                      <td className="p-2">
                        {player.level !== undefined ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary">
                            {player.level}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">?</span>
                        )}
                      </td>
                      <td className="p-2">
                        {player.age !== undefined ? (
                          <span className="text-foreground">{player.age}</span>
                        ) : (
                          <span className="text-muted-foreground text-xs">?</span>
                        )}
                      </td>
                      <td className="p-2">
                        {player.lastSeen !== undefined ? (
                          <span className="text-muted-foreground text-xs">{formatTime(player.lastSeen)}</span>
                        ) : (
                          <span className="text-muted-foreground text-xs">?</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-2">
          <div className="text-sm text-muted-foreground">
            Showing {Math.min(pageSize, sortedPlayers.length)} of {sortedPlayers.length}
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1 || loading}
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </Button>

            <div className="flex items-center px-3 py-1 border rounded-md bg-card text-sm font-medium">
              Page {currentPage}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(currentPage + 1)}
              disabled={loading || players.length === 0}
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
