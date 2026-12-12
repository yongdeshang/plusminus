export type StoreName = 'projects' | 'entries' | 'settings' | 'recovery'

const DATABASE_NAME = 'plusminus-ledger'
const DATABASE_VERSION = 1
let connection: Promise<IDBDatabase> | undefined

function openDatabase(): Promise<IDBDatabase> {
  if (connection) return connection
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('当前环境无法使用本地数据库，请在支持 IndexedDB 的浏览器中打开'))
      return
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = (event) => {
      const db = request.result
      if (event.oldVersion < 1) {
        db.createObjectStore('projects', { keyPath: 'id' })
        db.createObjectStore('entries', { keyPath: 'id' })
        db.createObjectStore('settings')
        db.createObjectStore('recovery')
      }
    }
    let blocked = false
    request.onblocked = () => {
      blocked = true
      reject(new Error('请关闭其他加减窗口后重试数据库升级'))
    }
    request.onerror = () => reject(request.error ?? new Error('无法打开本地数据库'))
    request.onsuccess = () => {
      const db = request.result
      if (blocked) {
        db.close()
        return
      }
      db.onversionchange = () => {
        db.close()
        connection = undefined
      }
      db.onclose = () => { connection = undefined }
      resolve(db)
    }
  }).catch(error => {
    connection = undefined
    throw error
  })
  return connection
}

export function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

const listeners = new Set<() => void>()
let channel: BroadcastChannel | undefined

function notify(): void {
  for (const listener of listeners) listener()
}

function getChannel(): BroadcastChannel | undefined {
  if (!channel && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(DATABASE_NAME)
    channel.onmessage = notify
  }
  return channel
}

export function subscribeLedger(listener: () => void): () => void {
  listeners.add(listener)
  getChannel()
  return () => { listeners.delete(listener) }
}

let writes = 0
export const hasPendingWrite = () => writes > 0

export async function transact<T>(stores: StoreName[], mode: IDBTransactionMode, work: (transaction: IDBTransaction) => Promise<T>): Promise<T> {
  if (mode === 'readwrite') writes++
  try { return await runTransaction(stores, mode, work) }
  finally { if (mode === 'readwrite') writes-- }
}

async function runTransaction<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await openDatabase()
  const transaction = db.transaction(stores, mode)
  const completed = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('本地数据未能保存'))
  })
  try {
    // Resolve after the commit, including any later disk or quota error.
    const [value] = await Promise.all([work(transaction), completed])
    if (mode === 'readwrite') {
      try { getChannel()?.postMessage('changed') } catch { /* A committed write remains successful. */ }
      notify()
    }
    return value
  } catch (error) {
    try { transaction.abort() } catch { /* Browser has already ended the transaction. */ }
    throw error
  }
}
