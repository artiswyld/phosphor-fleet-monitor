/** Copy text; false when the browser refuses (insecure origin, denied). */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
