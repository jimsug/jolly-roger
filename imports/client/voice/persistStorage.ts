// Asks the browser not to evict this site's storage when space runs low:
// whisper and the speaker model in Cache Storage, which would download
// again, and the voiceprint in localStorage, which would need a new voice
// sample. Browsers only grant it per site, so it covers the rest of Jolly
// Roger's storage too. Most decide for themselves, Chrome by how much the
// site is used; Firefox asks. A refusal changes nothing.
export default async function persistStorage(): Promise<void> {
  try {
    await navigator.storage.persist();
  } catch {
    // Not in every browser, nor outside a secure context
  }
}

// The same, but only while the browser hasn't decided: for the start of a
// call, so someone who said no in Firefox isn't asked every call
export async function persistStorageIfUndecided(): Promise<void> {
  try {
    const { state } = await navigator.permissions.query({
      name: "persistent-storage",
    });
    if (state === "prompt") await navigator.storage.persist();
  } catch {
    // Safari doesn't know the permission's name
  }
}
