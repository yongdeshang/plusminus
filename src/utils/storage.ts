let requested = false

export async function requestStorageProtection() {
  if (!navigator.storage?.persist) return false
  return await navigator.storage.persisted?.() || await navigator.storage.persist()
}

export function requestProtectionOnce() {
  if (requested) return
  requested = true
  void requestStorageProtection().catch(() => {})
}
