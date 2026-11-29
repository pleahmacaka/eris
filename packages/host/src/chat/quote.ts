import { m } from "@atrix/i18n/messages.js"
import { addSelectionItems } from "@atrix/ui/contextMenu.svelte.ts"
import { setQuote } from "./composer/quote.ts"
import { drafts } from "./composer.svelte.ts"

export const quoteInto = (draft: string, text: string, mention = "") => {
  setQuote(draft, text.trim())

  if (mention && !drafts.get(draft).startsWith(mention)) {
    drafts.set(draft, `${mention} ${drafts.get(draft)}`)
  }

  requestAnimationFrame(() => {
    const field = document.querySelector<HTMLTextAreaElement>(
      `[data-draft="${CSS.escape(draft)}"] textarea`,
    )

    field?.focus()
  })
}

export const quoteTarget = (node: Node | null) =>
  (node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>(
    "[data-quote]",
  )?.dataset.quote ?? null

addSelectionItems((selection, text) => {
  const draft = quoteTarget(selection.anchorNode)

  return draft
    ? [
        {
          label: m.menu_quote(),
          icon: "lucide:quote",
          run: () => quoteInto(draft, text),
        },
      ]
    : []
})
