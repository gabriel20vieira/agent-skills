<script setup lang="ts">
import { BotIcon, FilePenLineIcon, FilePlusIcon, ListChecksIcon, MessagesSquareIcon, PanelRightCloseIcon, PanelRightOpenIcon, PlusIcon, SendIcon, SparklesIcon, SquareIcon, TrashIcon } from "@lucide/vue"
import { useMediaQuery } from "@vueuse/core"
import type { AssistantProposal, AssistantUsageView } from "#shared/utils/assistant"
import { groupSegments } from "#shared/utils/assistant"
import type { ChatEntry } from "~/composables/useAssistantChat"

definePageMeta({ layout: "app", titleKey: "assistant.title", permission: ["assistant", "read"] })

const { t, te } = useI18n()
useHead({ title: () => t("assistant.title") })

const MAX_CHARS = 4000
const SUGGESTIONS = ["assistant.suggestions.list", "assistant.suggestions.chart", "assistant.suggestions.propose", "assistant.suggestions.help"]

const api = useApi()
const notify = useNotify()
const confirm = useConfirm()
const { settings } = usePublicSettings()
const draft = ref("")
const drawer = ref(false)
const scroller = ref<HTMLElement | null>(null)
const composer = ref<HTMLTextAreaElement | null>(null)

const enabled = computed(() => settings.value?.["assistant.enabled"] === true)
const { data: conversations, refresh } = await useAsyncData("assistant:conversations",
    () => enabled.value ? api<{ id: number, title: string }[]>("/api/assistant/conversations") : Promise.resolve([]),
    { default: () => [] })
// The company's AI use this month, refreshed after every reply.
const { data: usage, refresh: refreshUsage } = await useAsyncData("assistant:usage",
    () => enabled.value ? api<AssistantUsageView>("/api/assistant/usage") : Promise.resolve(null))
const blocked = computed(() => usage.value?.reached === true)
const chat = useAssistantChat({ onTitle: () => void refresh() })

/** Follows the newest content, unless the user scrolled up to read. */
let pinned = true
function onScroll() {
    const element = scroller.value
    if (element) pinned = element.scrollHeight - element.scrollTop - element.clientHeight < 80
}
function scrollDown(force = false) {
    void nextTick(() => {
        const element = scroller.value
        if (element && (pinned || force)) element.scrollTop = element.scrollHeight
    })
}
watch(() => chat.entries.value.map(entry => entry.segments.length + entry.content.length + entry.segments.reduce((sum, segment) => sum + (segment.type === "text" || segment.type === "thinking" ? segment.text.length : 1), 0)).join(), () => scrollDown())

function resize() {
    const element = composer.value
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`
}
watch(draft, () => void nextTick(resize))

async function send(text = draft.value) {
    const message = text.trim()
    if (!message || message.length > MAX_CHARS || blocked.value) return
    draft.value = ""
    const isNew = !chat.conversationId.value
    pinned = true
    scrollDown(true)
    await chat.send(message)
    await Promise.all([refreshUsage(), isNew ? refresh() : undefined])
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault()
        void send()
    }
}

async function open(id: number | null) {
    drawer.value = false
    if (id === null) {
        chat.reset()
        return
    }
    try {
        await chat.load(id)
        pinned = true
        scrollDown(true)
    }
    catch (error) {
        notify.error(error)
    }
}

// The cards live in a panel beside the conversation (a sheet below lg); the reply only keeps
// a line per card made or revised, which points at it. A new card never opens a closed panel:
// the button shows how many are waiting.
const proposalList = computed(() => Object.values(chat.proposals.value))
const pendingCount = computed(() => proposalList.value.filter(proposal => proposal.state === "pending").length)
const panelOpen = useCookie<boolean>("assistant-proposals", { default: () => true, maxAge: 60 * 60 * 24 * 365, sameSite: "lax" })
const sheetOpen = ref(false)
const isWide = useMediaQuery("(min-width: 1024px)")
const highlight = ref<number | null>(null)
const deciding = ref(false)
let highlightTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(highlightTimer))
watch(isWide, (wide) => {
    if (wide) sheetOpen.value = false
})

function point(id: number) {
    clearTimeout(highlightTimer)
    highlight.value = id
    highlightTimer = setTimeout(() => highlight.value = null, 2000)
}

function showProposal(id: number) {
    if (isWide.value) panelOpen.value = true
    else sheetOpen.value = true
    point(id)
}

function proposalTitle(proposal: AssistantProposal) {
    if (!proposal.title) return proposal.summary
    return te(proposal.title) ? t(proposal.title) : proposal.title
}

// A card made or revised while the reply streams: point at it.
const cardLines = computed(() => chat.entries.value.at(-1)?.segments.filter(segment => segment.type === "proposal") ?? [])
watch(() => cardLines.value.length, (count, before) => {
    if (chat.streaming.value && count > before) point(cardLines.value.at(-1)!.id)
})

async function decide(action: () => Promise<void>) {
    deciding.value = true
    try {
        await action()
    }
    catch (error) {
        notify.error(error)
    }
    finally {
        deciding.value = false
    }
}

const accept = (proposal: AssistantProposal) => decide(async () => {
    const result = await chat.accept(proposal)
    if (result === "done") notify.success("assistant.proposal.done")
    else if (result === "changed") point(proposal.id)
})
const reject = (proposal: AssistantProposal) => decide(() => chat.reject(proposal))
const acceptAll = () => decide(async () => {
    const { done, total, stoppedAt } = await chat.acceptAll()
    if (!stoppedAt) {
        notify.success("assistant.proposals.allDone", { n: done })
        return
    }
    notify.info("assistant.proposals.stopped", { done, total, number: stoppedAt.number })
    point(stoppedAt.id)
})

async function remove(id: number) {
    const ok = await confirm({
        title: t("assistant.delete.title"),
        description: t("assistant.delete.body"),
        confirmLabel: t("common.delete"),
        destructive: true,
        action: () => api(`/api/assistant/conversations/${id}`, { method: "DELETE" }),
    })
    if (!ok) return
    if (chat.conversationId.value === id) chat.reset()
    await refresh()
}

function groups(entry: ChatEntry) {
    return groupSegments(entry.segments)
}
</script>

<template>
    <div class="flex h-[calc(100dvh-8rem)] flex-col gap-4">
        <PageHeader
            :title="t('assistant.title')"
            :description="t('assistant.description')"
        >
            <template
                v-if="enabled"
                #actions
            >
                <Button
                    variant="outline"
                    class="hidden lg:inline-flex"
                    :aria-expanded="panelOpen"
                    :title="t(panelOpen ? 'assistant.proposals.close' : 'assistant.proposals.open')"
                    @click="panelOpen = !panelOpen"
                >
                    <PanelRightCloseIcon v-if="panelOpen" />
                    <PanelRightOpenIcon v-else />
                    {{ t("assistant.proposals.title") }}
                    <Badge v-if="pendingCount">
                        {{ pendingCount }}
                    </Badge>
                </Button>
                <Button
                    variant="outline"
                    class="lg:hidden"
                    @click="sheetOpen = true"
                >
                    <ListChecksIcon /> {{ t("assistant.proposals.title") }}
                    <Badge v-if="pendingCount">
                        {{ pendingCount }}
                    </Badge>
                </Button>
                <Button
                    variant="outline"
                    @click="drawer = true"
                >
                    <MessagesSquareIcon /> {{ t("assistant.conversations") }}
                </Button>
                <Button
                    variant="outline"
                    size="icon"
                    :aria-label="t('assistant.new')"
                    @click="open(null)"
                >
                    <PlusIcon />
                </Button>
            </template>
        </PageHeader>

        <EmptyState
            v-if="!enabled"
            :icon="BotIcon"
            :title="t('assistant.disabled.title')"
            :description="t('assistant.disabled.body')"
        />

        <div
            v-else
            class="flex min-h-0 flex-1"
        >
            <div class="flex min-w-0 flex-1 flex-col gap-4">
                <div
                    ref="scroller"
                    class="flex-1 overflow-y-auto rounded-lg border"
                    aria-live="polite"
                    @scroll.passive="onScroll"
                >
                    <div class="mx-auto flex max-w-3xl flex-col gap-5 p-4">
                        <div
                            v-if="!chat.entries.value.length"
                            class="flex flex-col items-center gap-4 py-12 text-center"
                        >
                            <div class="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                                <SparklesIcon class="size-6" />
                            </div>
                            <div class="space-y-1">
                                <p class="font-semibold">
                                    {{ t("assistant.welcome") }}
                                </p>
                                <p class="max-w-md text-sm text-muted-foreground">
                                    {{ t("assistant.hint") }}
                                </p>
                            </div>
                            <div class="flex max-w-xl flex-wrap justify-center gap-2">
                                <Button
                                    v-for="key in SUGGESTIONS"
                                    :key="key"
                                    variant="outline"
                                    size="sm"
                                    class="h-auto rounded-full py-1.5 whitespace-normal"
                                    :disabled="blocked"
                                    @click="send(t(key))"
                                >
                                    {{ t(key) }}
                                </Button>
                            </div>
                        </div>

                        <template
                            v-for="entry in chat.entries.value"
                            :key="entry.key"
                        >
                            <div
                                v-if="entry.role === 'user'"
                                class="ml-auto max-w-[85%] rounded-[14px_14px_4px_14px] bg-primary px-3.5 py-2 text-sm whitespace-pre-wrap text-primary-foreground"
                            >
                                {{ entry.content }}
                            </div>
                            <div
                                v-else
                                class="flex max-w-full flex-col gap-2.5"
                            >
                                <AssistantThinkingBlock
                                    v-if="entry.streaming && !entry.segments.length"
                                    :items="[]"
                                    :active="true"
                                    :since="entry.sentAt"
                                />
                                <template
                                    v-for="(group, index) in groups(entry)"
                                    :key="index"
                                >
                                    <AssistantThinkingBlock
                                        v-if="group.kind === 'think'"
                                        :items="group.items"
                                        :active="!!entry.streaming && index === groups(entry).length - 1"
                                        :since="entry.sentAt !== undefined ? entry.sentAt + group.items[0]!.start : undefined"
                                    />
                                    <AssistantMarkdown
                                        v-else-if="group.segment.type === 'text'"
                                        :text="group.segment.text"
                                    />
                                    <AssistantChartCard
                                        v-else-if="group.segment.type === 'chart'"
                                        :chart="group.segment.chart"
                                    />
                                    <button
                                        v-else-if="chat.proposals.value[group.segment.id]"
                                        type="button"
                                        class="flex w-fit max-w-full items-center gap-2 rounded-md border border-dashed px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted"
                                        @click="showProposal(group.segment.id)"
                                    >
                                        <component
                                            :is="group.segment.revised ? FilePenLineIcon : FilePlusIcon"
                                            class="size-3.5 shrink-0"
                                        />
                                        <span class="truncate">
                                            {{ t(group.segment.revised ? "assistant.proposals.revisedLine" : "assistant.proposals.proposedLine", { number: chat.proposals.value[group.segment.id]!.number }) }}
                                            · {{ proposalTitle(chat.proposals.value[group.segment.id]!) }}
                                        </span>
                                        <Badge
                                            variant="secondary"
                                            class="shrink-0"
                                        >
                                            {{ t(`assistant.proposal.states.${chat.proposals.value[group.segment.id]!.state}`) }}
                                        </Badge>
                                    </button>
                                </template>
                            </div>
                        </template>

                        <Alert
                            v-if="chat.error.value"
                            variant="destructive"
                        >
                            <AlertDescription>{{ chat.error.value }}</AlertDescription>
                        </Alert>
                    </div>
                </div>

                <AssistantUsageMeter
                    v-if="usage"
                    :usage="usage"
                />
                <form
                    class="mx-auto flex w-full max-w-3xl items-end gap-2"
                    @submit.prevent="send()"
                >
                    <div class="relative flex-1">
                        <textarea
                            ref="composer"
                            v-model="draft"
                            rows="1"
                            :maxlength="MAX_CHARS"
                            class="block max-h-50 min-h-10 w-full resize-none rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                            :placeholder="t('assistant.placeholder')"
                            :aria-label="t('assistant.placeholder')"
                            @keydown="onKeydown"
                        />
                        <span
                            v-if="draft.length > MAX_CHARS * 0.9"
                            class="absolute right-2 bottom-1 text-[10px] text-muted-foreground tabular-nums"
                        >{{ draft.length }}/{{ MAX_CHARS }}</span>
                    </div>
                    <Button
                        v-if="chat.streaming.value"
                        type="button"
                        variant="outline"
                        size="icon"
                        :aria-label="t('assistant.stop')"
                        @click="chat.stop()"
                    >
                        <SquareIcon />
                    </Button>
                    <Button
                        v-else
                        type="submit"
                        size="icon"
                        :disabled="!draft.trim() || blocked"
                        :aria-label="t('assistant.send')"
                    >
                        <SendIcon />
                    </Button>
                </form>
            </div>
            <aside
                class="hidden shrink-0 overflow-hidden transition-[width,margin] motion-reduce:transition-none lg:flex"
                :class="panelOpen ? 'ml-4 w-80' : 'w-0'"
                :inert="!panelOpen"
                :aria-label="t('assistant.proposals.title')"
            >
                <div class="flex min-h-0 w-80 shrink-0 flex-col rounded-lg border bg-muted/30">
                    <AssistantProposalPanel
                        closable
                        :proposals="proposalList"
                        :highlight="highlight"
                        :changed-id="chat.changedId.value"
                        :busy="deciding"
                        @accept="accept"
                        @reject="reject"
                        @accept-all="acceptAll"
                        @close="panelOpen = false"
                    />
                </div>
            </aside>
        </div>

        <Sheet v-model:open="sheetOpen">
            <SheetContent
                side="right"
                class="w-[88%] gap-0 p-0"
            >
                <SheetHeader class="sr-only">
                    <SheetTitle>{{ t("assistant.proposals.title") }}</SheetTitle>
                </SheetHeader>
                <AssistantProposalPanel
                    :proposals="proposalList"
                    :highlight="highlight"
                    :changed-id="chat.changedId.value"
                    :busy="deciding"
                    @accept="accept"
                    @reject="reject"
                    @accept-all="acceptAll"
                />
            </SheetContent>
        </Sheet>

        <Sheet v-model:open="drawer">
            <SheetContent
                side="right"
                class="w-80 gap-0"
            >
                <SheetHeader>
                    <SheetTitle>{{ t("assistant.conversations") }}</SheetTitle>
                </SheetHeader>
                <div class="flex flex-col gap-1 overflow-y-auto px-3 pb-4">
                    <Button
                        variant="ghost"
                        class="justify-start"
                        @click="open(null)"
                    >
                        <PlusIcon /> {{ t("assistant.new") }}
                    </Button>
                    <p
                        v-if="!conversations.length"
                        class="px-3 py-2 text-sm text-muted-foreground"
                    >
                        {{ t("assistant.noConversations") }}
                    </p>
                    <div
                        v-for="item in conversations"
                        :key="item.id"
                        class="group flex items-center gap-1 rounded-md hover:bg-muted"
                        :class="{ 'bg-muted': item.id === chat.conversationId.value }"
                    >
                        <button
                            type="button"
                            class="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm"
                            @click="open(item.id)"
                        >
                            {{ item.title }}
                        </button>
                        <Button
                            variant="ghost"
                            size="icon"
                            class="size-8 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                            :aria-label="t('common.delete')"
                            @click="remove(item.id)"
                        >
                            <TrashIcon />
                        </Button>
                    </div>
                </div>
            </SheetContent>
        </Sheet>
    </div>
</template>
