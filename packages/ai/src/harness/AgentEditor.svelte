<script lang="ts">
import { providerFor } from "@atrix/host/acp/provider.ts"
import {
  agents,
  fromTemplate,
  NATIVE,
  openAgent,
  prompts,
  providerOf,
  providers,
  TEMPLATES,
  warmAgent,
} from "@atrix/host/agents/agents.svelte.ts"
import { PART_ICONS, variableNamed } from "@atrix/host/agents/compose.ts"
import RichEditor from "@atrix/host/knowledge/RichEditor.svelte"
import { BUILTIN_VARIABLES, variablesIn } from "@atrix/host/knowledge/variable.ts"
import { hostById } from "@atrix/host/p2p/hosts.svelte.ts"
import { activeGateways, findGateway } from "@atrix/host/store/gatewayCatalog.ts"
import { gatewayIcon } from "@atrix/host/store/gateways.svelte.ts"
import { local, type StoredAgent } from "@atrix/host/store/local.svelte.ts"
import { goPage, nav, openConversation } from "@atrix/host/store/nav.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { Attempt } from "@atrix/ui/attempt.svelte.ts"
import ConfirmButton from "@atrix/ui/ConfirmButton.svelte"
import ErrorAlert from "@atrix/ui/ErrorAlert.svelte"
import IconInput from "@atrix/ui/IconInput.svelte"
import IconSelect from "@atrix/ui/IconSelect.svelte"
import { hoverTip } from "@atrix/ui/tooltip.ts"
import Icon from "@iconify/svelte"
import { untrack } from "svelte"
import ModelInput from "#lib/chat/ModelInput.svelte"
import { efforts } from "#lib/chat/models.ts"
import AgentBuilder from "#lib/harness/AgentBuilder.svelte"
import AgentDeps from "#lib/harness/AgentDeps.svelte"
import ProviderSelect from "#lib/harness/ProviderSelect.svelte"
import FolderPicker from "#lib/workspace/FolderPicker.svelte"

type Draft = Omit<StoredAgent, "id" | "at"> & { id: string | null }

const INHERIT = ""

const attempt = new Attempt()

const existing = $derived(nav.agent && nav.agent !== "new" ? agents.find(nav.agent) : undefined)

const blank = (): Draft => ({ id: null, ...fromTemplate(TEMPLATES[0]) })

let draft = $state<Draft>(blank())

let manual = $state(false)

let revision = $state(0)

$effect(() => {
  const agent = existing

  draft = agent
    ? { ...agent, requires: agent.requires ?? {}, skills: agent.skills ?? [], tools: agent.tools ?? [] }
    : untrack(blank)
  manual = false

  if (agent) {
    untrack(() => warmAgent(agent)).catch(() => {})
  }
})

const building = $derived(!existing && !manual)

const blocks = $derived([...prompts.of("instruction"), ...prompts.of("prompt")])

const include = (name: string) => {
  draft.instructions = [draft.instructions.trim(), `{{#${name}}}`].filter(Boolean).join("\n\n")
  revision++
}

const custom = $derived(
  variablesIn(prompts.expand(draft.instructions)).filter(name => !BUILTIN_VARIABLES.includes(name)),
)

const options = $derived(providers())

const provider = $derived(providerOf(draft))

const harness = $derived(provider?.kind === "harness" ? provider : null)

const host = $derived(harness ? hostById(harness.host) : undefined)

const listing = $derived(host?.state?.available.find(a => a.id === harness?.harness))

const gateways = $derived(
  activeGateways().filter(g => !!listing && !!providerFor(g, listing.wires)),
)

const viaGateway = $derived(
  draft.gateway && draft.gateway !== NATIVE ? findGateway(draft.gateway) : undefined,
)


const save = () =>
  attempt.run(async () => {
    nav.agent = await agents.save({ ...draft, name: draft.name.trim() })
  })

const start = () =>
  attempt.run(async () => {
    const id = draft.id ?? (await agents.save({ ...draft, name: draft.name.trim() }))
    const agent = agents.find(id)

    if (!agent) {
      return
    }

    const opened = await openAgent(agent)

    goPage("chat")
    openConversation(opened)
  })

const remove = () =>
  attempt.run(async () => {
    if (draft.id) {
      await agents.remove(draft.id)
    }

    nav.agent = null
  })
</script>

{#if building}
<AgentBuilder
  onapply={next => {
    draft = next
    manual = true
    revision++
  }}
  onmanual={() => {
    manual = true
  }}
/>
{:else}
<section class="flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-4 sm:px-6">
  <div class="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-3">
    {#if !existing}
      <div class="flex shrink-0 flex-col gap-2">
        <div class="flex items-center gap-2">
          <h3 class="min-w-0 flex-1 text-xs font-medium text-base-content/60">{m.agent_templates()}</h3>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            onclick={() => {
              manual = false
            }}
          >
            <Icon icon="lucide:wand-sparkles" class="size-4" />
            {m.builder_back()}
          </button>
        </div>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-4">
          {#each TEMPLATES as template (template.id)}
            <button
              type="button"
              class="flex cursor-pointer items-center gap-3 rounded-box border border-base-300 bg-base-100 p-3 text-start transition-colors hover:bg-base-content/5"
              onclick={() => {
                draft = { id: null, ...fromTemplate(template) }
                revision++
              }}
            >
              <span class="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <Icon icon={template.icon} class="size-5" />
              </span>
              <span class="text-sm font-medium">{template.name()}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <form
      class="flex min-h-0 flex-1 flex-col gap-3"
      onsubmit={e => {
        e.preventDefault()
        save()
      }}
    >
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <div class="max-sm:w-full" {@attach hoverTip(() => m.agent_name_tip(), "bottom-start")}>
          <IconInput
            icon="lucide:tag"
            label={m.agent_name()}
            placeholder={m.agent_name()}
            ghost={false}
            class="w-44 max-sm:w-full"
            bind:value={draft.name}
          />
        </div>
        <div class="max-sm:w-full" {@attach hoverTip(() => m.agent_harness_tip(), "bottom-start")}>
          <ProviderSelect
            {options}
            label={m.agent_provider_harness()}
            value={provider?.key ?? draft.provider}
            onchange={key => {
              const next = options.find(p => p.key === key)

              draft.provider = key
              draft.gateway = undefined
              draft.model = next?.kind === "gateway" ? next.model : ""
            }}
          />
        </div>
        {#if harness && gateways.length}
          <div {@attach hoverTip(() => m.harness_provider_tip(), "bottom-start")}>
            <IconSelect
              icon={viaGateway ? gatewayIcon(viaGateway) : "lucide:plug"}
              label={m.agent_provider()}
              ghost={false}
              class="w-40"
              value={draft.gateway ?? INHERIT}
              choices={[
                { value: INHERIT, name: m.harness_provider_inherit(), icon: "lucide:arrow-down-to-line" },
                { value: NATIVE, name: m.harness_provider_native(), icon: "lucide:house" },
                ...gateways.map(g => ({ value: g.id, name: g.name, icon: gatewayIcon(g) })),
              ]}
              onchange={value => {
                const gateway = findGateway(value)

                draft.gateway = value || undefined
                draft.model = gateway?.model ?? ""
              }}
            />
          </div>
        {/if}
        <div {@attach hoverTip(() => m.agent_model_tip(), "bottom-start")}>
          {#if provider?.kind === "gateway"}
            <ModelInput gateway={provider.gateway} bind:value={draft.model} />
          {:else if viaGateway}
            <ModelInput gateway={viaGateway.id} bind:value={draft.model} />
          {:else if harness}
            <IconInput
              icon="lucide:cpu"
              label={m.chat_model()}
              placeholder={m.agent_model_default()}
              ghost={false}
              class="w-40"
              bind:value={draft.model}
            />
          {/if}
        </div>
        {#if harness}
          <div {@attach hoverTip(() => m.agent_effort_tip(), "bottom-start")}>
            <IconSelect
              icon="lucide:brain"
              label={m.chat_effort()}
              ghost={false}
              value={draft.effort}
              choices={efforts()}
              onchange={value => {
                draft.effort = value
              }}
            />
          </div>
          <div class="min-w-0" {@attach hoverTip(() => m.agent_folder_tip(), "bottom-start")}>
            <FolderPicker
              {host}
              value={draft.cwd || host?.state?.home || ""}
              onpick={cwd => {
                draft.cwd = cwd
              }}
            />
          </div>
        {/if}
      </div>
      <div class="flex min-h-0 flex-1 gap-3 max-lg:flex-col">
        <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-1">
          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <span class="min-w-0 flex-1 px-1 text-xs text-base-content/60">{m.agent_instructions()}</span>
            {#if blocks.length}
              <IconSelect
                icon="lucide:file-plus"
                label={m.insert_part()}
                value=""
                choices={blocks.map(p => ({
                  value: p.name,
                  name: p.name,
                  detail: p.kind === "instruction" ? m.instructions_title() : m.prompts_title(),
                  icon: PART_ICONS[p.kind ?? "prompt"],
                }))}
                onchange={include}
              />
            {/if}
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto rounded-box border border-base-300 bg-base-100 px-4 py-3">
            {#key `${draft.id}:${revision}`}
              <RichEditor
                markdown={draft.instructions}
                editable
                compact
                placeholder={m.agent_instructions_hint()}
                variables={Object.keys(draft.variables ?? {})}
                title={() => null}
                open={() => {}}
                onchange={text => {
                  draft.instructions = text
                }}
              />
            {/key}
          </div>
        </div>
        <aside class="flex min-h-0 shrink-0 flex-col gap-3 overflow-y-auto lg:w-80 max-lg:max-h-1/3">
          {#if custom.length}
            <div class="flex flex-col gap-1">
              <span class="px-1 text-xs text-base-content/60">{m.agent_variables()}</span>
              <div class="flex flex-col gap-2">
                {#each custom as name (name)}
                  <div class="flex min-w-0 flex-col gap-0.5">
                    <span class="px-1 text-xs text-primary">{`{{${name}}}`}</span>
                    <IconInput
                      icon="lucide:braces"
                      label={name}
                      placeholder={variableNamed(local.data.prompts, name)?.text ?? name}
                      ghost={false}
                      value={draft.variables?.[name] ?? ""}
                      oninput={e => {
                        const { [name]: _, ...rest } = draft.variables ?? {}
                        const value = e.currentTarget.value
                        const shared = !value && variableNamed(local.data.prompts, name)

                        draft.variables = shared ? rest : { ...rest, [name]: value }
                      }}
                    />
                  </div>
                {/each}
              </div>
            </div>
          {/if}
          <AgentDeps
            {provider}
            cwd={draft.cwd}
            instructions={draft.instructions}
            requires={draft.requires}
            bind:skills={draft.skills}
            bind:tools={draft.tools}
          />
        </aside>
      </div>
      <div class="flex shrink-0 items-center justify-end gap-2">
        {#if draft.id}
          <ConfirmButton label={m.common_delete()} labeled onconfirm={remove} />
        {/if}
        <button
          type="button"
          class="btn btn-sm"
          disabled={attempt.busy || !draft.name.trim() || !provider}
          onclick={start}
        >
          <Icon icon="lucide:message-square-plus" class="size-4" />
          {m.agent_start_chat()}
        </button>
        <button
          type="submit"
          class="btn btn-primary btn-sm"
          disabled={attempt.busy || !draft.name.trim() || !draft.provider}
        >
          <Icon icon="lucide:check" class="size-4" />
          {m.agent_save()}
        </button>
      </div>
    </form>
    <ErrorAlert message={attempt.failure} />
  </div>
</section>
{/if}
