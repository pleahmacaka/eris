import { SvelteSet } from "svelte/reactivity"

const KEY = "atrix-collapsed-sections"

const stored = (): string[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]")

    return Array.isArray(value) ? value.map(String) : []
  } catch {
    return []
  }
}

export const collapsed = new SvelteSet<string>(stored())

const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify([...collapsed]))
  } catch {
    return
  }
}

export const toggleSection = (id: string) => {
  if (!collapsed.delete(id)) {
    collapsed.add(id)
  }

  save()
}

export const revealSection = (id: string) => {
  if (collapsed.delete(id)) {
    save()
  }
}
