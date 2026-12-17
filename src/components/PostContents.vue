<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from '../i18n'
import type { PostHeading } from '../posts'

defineProps<{ headings: PostHeading[] }>()
const { t } = useI18n()
const menu = ref<HTMLDetailsElement>()
const current = ref('')
let desktop: MediaQueryList
let sections: HTMLElement[] = []

function updateCurrent() {
  const marker = desktop.matches ? 130 : 158
  const section = sections.find((el) => el.getBoundingClientRect().top <= marker)
  current.value = section?.id ?? ''
}

function layout() {
  if (menu.value) menu.value.open = desktop.matches
  updateCurrent()
}

function closeOnMobile() {
  if (!desktop.matches && menu.value) menu.value.open = false
}

function onToggle() {
  const el = menu.value
  if (el?.open && !desktop.matches && el.getBoundingClientRect().top > 90) {
    el.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
}

function outside(event: Event) {
  if (!menu.value?.contains(event.target as Node)) closeOnMobile()
}

onMounted(() => {
  desktop = window.matchMedia('(min-width: 981px)')
  sections = Array.from(document.querySelectorAll<HTMLElement>('.post-body :is(h2,h3)[id]')).reverse()
  layout()
  desktop.addEventListener('change', layout)
  window.addEventListener('scroll', updateCurrent, { passive: true })
  document.addEventListener('click', outside)
  document.addEventListener('focusin', outside)
})

onUnmounted(() => {
  desktop.removeEventListener('change', layout)
  window.removeEventListener('scroll', updateCurrent)
  document.removeEventListener('click', outside)
  document.removeEventListener('focusin', outside)
})
</script>

<template>
  <nav class="post-toc" :aria-label="t.postsPage.contents">
    <details ref="menu" @toggle="onToggle" @keydown.esc="closeOnMobile">
      <summary>
        {{ t.postsPage.contents }}
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
          <path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" />
        </svg>
      </summary>
      <ol>
        <li v-for="heading in headings" :key="heading.id" :class="{ subsection: heading.depth === 3 }">
          <a
            :href="'#' + heading.id"
            :aria-current="current === heading.id ? 'location' : undefined"
            @click="closeOnMobile"
          >
            {{ heading.title }}
          </a>
        </li>
      </ol>
    </details>
  </nav>
</template>
