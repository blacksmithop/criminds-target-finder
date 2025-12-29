const DB_NAME = "criminds-cache"
const DB_VERSION = 1
const PLAYERS_STORE = "players"
const PROFILES_STORE = "profiles"

interface DBPlayer {
  id: number
  username: string
  time: number
  page: number
  timestamp: number
}

interface DBProfile {
  id: number
  level: number
  age: number
  lastSeen: number
  timestamp: number
}

export class CriMindsDB {
  private db: IDBDatabase | null = null

  async init() {
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)

      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        this.db = request.result
        resolve()
      }

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result

        if (!db.objectStoreNames.contains(PLAYERS_STORE)) {
          const playersStore = db.createObjectStore(PLAYERS_STORE, { keyPath: "id" })
          playersStore.createIndex("page", "page", { unique: false })
          playersStore.createIndex("timestamp", "timestamp", { unique: false })
        }

        if (!db.objectStoreNames.contains(PROFILES_STORE)) {
          const profilesStore = db.createObjectStore(PROFILES_STORE, { keyPath: "id" })
          profilesStore.createIndex("timestamp", "timestamp", { unique: false })
        }
      }
    })
  }

  async savePlayers(players: DBPlayer[]) {
    if (!this.db) await this.init()

    const tx = this.db!.transaction(PLAYERS_STORE, "readwrite")
    const store = tx.objectStore(PLAYERS_STORE)

    for (const player of players) {
      store.put(player)
    }

    return new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  async getPlayersByPage(page: number): Promise<DBPlayer[]> {
    if (!this.db) await this.init()

    const tx = this.db!.transaction(PLAYERS_STORE, "readonly")
    const store = tx.objectStore(PLAYERS_STORE)
    const index = store.index("page")

    return new Promise((resolve, reject) => {
      const request = index.getAll(page)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  async saveProfile(profile: DBProfile) {
    if (!this.db) await this.init()

    const tx = this.db!.transaction(PROFILES_STORE, "readwrite")
    const store = tx.objectStore(PROFILES_STORE)
    store.put(profile)

    return new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  async getProfile(id: number): Promise<DBProfile | undefined> {
    if (!this.db) await this.init()

    const tx = this.db!.transaction(PROFILES_STORE, "readonly")
    const store = tx.objectStore(PROFILES_STORE)

    return new Promise((resolve, reject) => {
      const request = store.get(id)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  async clearOldCache(maxAge = 3600000) {
    // 1 hour default
    if (!this.db) await this.init()

    const cutoff = Date.now() - maxAge

    const clearStore = (storeName: string) => {
      return new Promise<void>((resolve, reject) => {
        const tx = this.db!.transaction(storeName, "readwrite")
        const store = tx.objectStore(storeName)
        const index = store.index("timestamp")
        const range = IDBKeyRange.upperBound(cutoff)

        const request = index.openCursor(range)
        request.onsuccess = (event) => {
          const cursor = (event.target as IDBRequest).result
          if (cursor) {
            cursor.delete()
            cursor.continue()
          }
        }

        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    }

    await Promise.all([clearStore(PLAYERS_STORE), clearStore(PROFILES_STORE)])
  }
}

export const db = new CriMindsDB()
