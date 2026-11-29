<script lang="ts">
  import { currentLocale } from "@atrix/core/store/locale.ts"
  import { m } from "@atrix/i18n/messages.js"
  import Row from "#lib/components/kit/Row.svelte"
  import Section from "#lib/components/kit/Section.svelte"
  import { toast } from "#lib/store/toast.svelte.ts"
  import {
    clearKey,
    type KeyStatus,
    keyStatus,
    type Provider,
    saveKey,
  } from "./audio"
  import { LANGUAGES, MODELS, transcribeSettings } from "./transcribe.svelte"

  const PROVIDERS: Provider[] = ["groq", "openai", "custom"]

  const PROVIDER_LABELS: Record<Provider, () => string> = {
    groq: m.files_audio_providers_groq,
    openai: m.files_audio_providers_openai,
    custom: m.files_audio_providers_custom,
  }

  let status = $state<KeyStatus>({ saved: false, base: null })
  let key = $state("")
  let base = $state("")
  let busy = $state(false)

  const languageName = (code: string) =>
    code
      ? (new Intl.DisplayNames([currentLocale()], { type: "language" }).of(
          code,
        ) ?? code)
      : m.files_audio_settings_auto()

  $effect(() => {
    const provider = transcribeSettings.provider

    key = ""
    keyStatus(provider)
      .then(next => {
        status = next
        base = next.base ?? ""
      })
      .catch(() => undefined)
  })

  const pickProvider = (value: string) => {
    const provider = PROVIDERS.find(p => p === value)

    if (!provider) {
      return
    }

    transcribeSettings.provider = provider
    transcribeSettings.model = MODELS[provider][0] ?? ""
  }

  const store = async () => {
    busy = true

    try {
      status = await saveKey(
        transcribeSettings.provider,
        key,
        transcribeSettings.provider === "custom" ? base : null,
      )
      key = ""
    } catch (reason) {
      toast(
        String(reason) === "badUrl"
          ? m.files_audio_settings_bad_url()
          : m.files_audio_settings_save_failed(),
        "error",
      )
    } finally {
      busy = false
    }
  }

  const forget = async () => {
    await clearKey(transcribeSettings.provider).catch(() => undefined)
    status = { saved: false, base: null }
  }
</script>

<Section title={m.files_audio_settings_title()}>
  <Row
    label={m.files_audio_settings_provider()}
    tip={m.files_audio_settings_provider_tip()}
  >
    <select
      class="select select-sm w-40"
      aria-label={m.files_audio_settings_provider()}
      value={transcribeSettings.provider}
      onchange={e => pickProvider(e.currentTarget.value)}
    >
      {#each PROVIDERS as provider (provider)}
        <option value={provider}>{PROVIDER_LABELS[provider]()}</option>
      {/each}
    </select>
  </Row>

  {#if transcribeSettings.provider === "custom"}
    <Row
      label={m.files_audio_settings_base_url()}
      tip={m.files_audio_settings_base_url_hint()}
      stacked
    >
      <input
        class="input input-sm w-full"
        type="url"
        placeholder="https://"
        aria-label={m.files_audio_settings_base_url()}
        bind:value={base}
      />
    </Row>
  {/if}

  <Row
    label={m.files_audio_settings_model()}
    tip={m.files_audio_settings_model_tip()}
  >
    {#if MODELS[transcribeSettings.provider].length}
      <select
        class="select select-sm w-52"
        aria-label={m.files_audio_settings_model()}
        bind:value={transcribeSettings.model}
      >
        {#each MODELS[transcribeSettings.provider] as model (model)}
          <option value={model}>{model}</option>
        {/each}
      </select>
    {:else}
      <input
        class="input input-sm w-52"
        aria-label={m.files_audio_settings_model()}
        bind:value={transcribeSettings.model}
      />
    {/if}
  </Row>

  <Row
    label={m.files_audio_settings_language()}
    tip={m.files_audio_settings_language_tip()}
  >
    <select
      class="select select-sm w-40"
      aria-label={m.files_audio_settings_language()}
      bind:value={transcribeSettings.language}
    >
      {#each LANGUAGES as code (code)}
        <option value={code}>{languageName(code)}</option>
      {/each}
    </select>
  </Row>

  <Row
    label={m.files_audio_settings_api_key()}
    tip={m.files_audio_settings_api_key_hint()}
    value={status.saved
      ? m.files_audio_settings_key_saved()
      : m.files_audio_settings_key_missing()}
    stacked
  >
    <div class="flex gap-2">
      <input
        class="input input-sm min-w-0 grow"
        type="password"
        autocomplete="off"
        spellcheck="false"
        aria-label={m.files_audio_settings_api_key()}
        bind:value={key}
      />

      <button
        type="button"
        class="btn btn-sm btn-primary"
        disabled={!key.trim() || busy}
        onclick={store}
      >
        {m.files_audio_settings_save_key()}
      </button>

      {#if status.saved}
        <button type="button" class="btn btn-sm btn-ghost" onclick={forget}>
          {m.files_audio_settings_clear_key()}
        </button>
      {/if}
    </div>
  </Row>
</Section>
