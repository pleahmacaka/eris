<script lang="ts">
import { citeLabel } from "@atrix/host/calendar/citations.ts"
import { knowledgeHost } from "@atrix/host/knowledge/host.ts"
import RichEditor from "@atrix/host/knowledge/RichEditor.svelte"
import type { Entry } from "@atrix/host/knowledge/store.ts"
import type { Editor } from "@tiptap/core"
import { tick, untrack } from "svelte"
import DocPicker from "./DocPicker.svelte"

let {
  markdown,
  editable = true,
  placeholder,
  knowledge,
  onchange,
  onopendoc,
  onlink,
  onfinish,
  focusOnOpen = false,
  fit = false,
}: {
  markdown: string
  editable?: boolean
  placeholder: string
  knowledge: boolean
  onchange: (markdown: string) => void
  onopendoc: (id: string) => void
  onlink?: (href: string) => void
  onfinish?: () => void
  focusOnOpen?: boolean
  fit?: boolean
} = $props()

let editor = $state<Editor | null>(null)

let wasEditable = untrack(() => editable && !focusOnOpen)

const titleOf = (id: string) =>
  knowledgeHost()?.knowledge.find(e => e.meta.id === id)?.meta.title ?? null

const open = (id: string) => {
  if (knowledge) {
    onopendoc(id)
  }
}

const insert = (entry: Entry) => {
  editor
    ?.chain()
    .focus()
    .insertContent([
      {
        type: "wikilink",
        attrs: { id: entry.meta.id, alias: citeLabel(entry.meta.title) },
      },
      { type: "text", text: " " },
    ])
    .run()
}

const leave = (e: FocusEvent & { currentTarget: HTMLElement }) => {
  const next = e.relatedTarget

  if (editable && !(next instanceof Node && e.currentTarget.contains(next))) {
    onfinish?.()
  }
}

const follow = (e: MouseEvent) => {
  const anchor = e.target instanceof Element ? e.target.closest("a") : null

  if (editable || !onlink || !anchor || anchor.dataset.kg !== undefined) {
    return
  }

  e.preventDefault()
  e.stopPropagation()

  if (anchor.href) {
    onlink(anchor.href)
  }
}

$effect(() => {
  if (!editor) {
    return
  }

  if (editable && !wasEditable) {
    tick().then(() => editor?.commands.focus("end"))
  }

  wasEditable = editable
})
</script>

<div
  class="flex min-w-0 flex-col gap-1.5"
  role="presentation"
  onfocusout={leave}
  onclickcapture={follow}
>
  <RichEditor
    {markdown}
    {editable}
    {placeholder}
    compact
    {fit}
    title={titleOf}
    {open}
    {onchange}
    bind:editor
  />
  {#if editable && knowledge}
    <div class="flex">
      <DocPicker onpick={insert} />
    </div>
  {/if}
</div>
