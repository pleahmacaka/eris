<script lang="ts">
import { m } from "@eris/i18n/messages.js"
import { on } from "svelte/events"
import type { SharedEvent } from "#lib/calendar/shared.svelte.ts"
import type { EditingState } from "./editing.svelte.ts"
import type { Panel } from "./panel.svelte.ts"

let {
  panel,
  event,
  editor,
}: { panel: Panel; event: SharedEvent | null; editor: EditingState } = $props()

let dirty = false

const finish = () => {
  editor.writingNotes = false

  if (dirty) {
    dirty = false
    void editor.commit()
  }
}

$effect(() => () => {
  if (dirty) {
    dirty = false
    void editor.commit()
  }
})

const write = () => {
  editor.writingNotes = true
}
</script>

<div class="mt-6 flex flex-col gap-1.5">
  <span class="text-xs font-medium text-base-content/60">{m.calendar_note()}</span>

  {#if event?.seriesDate}
    {@const occurrence = event}
    <label class="flex cursor-pointer items-center gap-1.5 text-xs text-base-content/45">
      {occurrence.notesSync ? m.panel_notes_sync_all() : m.panel_notes_sync_ask()}
      <span class="ms-auto text-base-content/60">{m.panel_notes_sync()}</span>
      <input
        type="checkbox"
        class="toggle toggle-primary toggle-xs"
        checked={occurrence.notesSync}
        onchange={e => panel.notesSync(occurrence, e.currentTarget.checked)}
      />
    </label>
  {/if}

  <div class="group relative -mx-2 px-2 py-1" {@attach node => on(node, "click", write)}>
    {#if !editor.writingNotes}
      <button
        type="button"
        class={[
          "absolute inset-0 cursor-text rounded-field",
          "transition-colors duration-120 group-hover:bg-base-content/8",
        ]}
        aria-label={m.panel_notes_write()}
        onclick={write}
      ></button>
    {/if}
    <div class="relative">
      {#if editor.writingNotes}
        <textarea
          class="field-sizing-content min-h-16 w-full resize-none bg-transparent text-sm outline-none"
          placeholder={m.panel_notes_write()}
          aria-label={m.calendar_note()}
          value={editor.draft.notes}
          oninput={e => {
            editor.draft.notes = e.currentTarget.value
            dirty = true
          }}
          onblur={finish}
          {@attach node => node.focus()}
        ></textarea>
      {:else if editor.draft.notes.trim()}
        <p class="text-sm break-words whitespace-pre-wrap">{editor.draft.notes}</p>
      {:else}
        <span class="pointer-events-none text-sm text-base-content/45">
          {m.panel_notes_write()}
        </span>
      {/if}
    </div>
  </div>
</div>
