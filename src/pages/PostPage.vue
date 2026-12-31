<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import GatewayPaper from '../components/GatewayPaper.vue'
import { trustPaper } from '../trust-paper'
import Breadcrumb from '../components/Breadcrumb.vue'
import PostContents from '../components/PostContents.vue'
import { localePath, useI18n } from '../i18n'
import { isPageName, isPostPage, postOf } from '../page-table'

const route = useRoute()
const { locale, t } = useI18n()

// The router gives every post route its page (`post:<slug>`) and only creates routes for the languages it is written in.
const version = computed(() => {
  const page = route.meta.page
  if (!isPageName(page) || !isPostPage(page)) throw new Error(`${route.path} is not a post`)
  return postOf(page).versions[locale.value]!
})

const paper = computed(() => {
  if (route.meta.page !== 'post:mcp-gateway') return
  const source = trustPaper[locale.value]
  const sections = source.sections.map((section, index) => ({
    ...section,
    anchor: /^(Appendix|附錄) A\./.test(section.heading) ? 'disclosure' : `paper-${index + 1}`,
  }))
  return { ...source, sections }
})

const headings = computed(() => {
  const body = version.value.headings
  if (!paper.value) return body
  return [
    ...body,
    { id: 'whitepaper', title: paper.value.heading, depth: 2 },
    ...paper.value.sections.map((item) => ({ id: item.anchor, title: item.heading, depth: 3 })),
  ]
})
</script>

<template>
  <article>
    <div class="reading-progress" aria-hidden="true"></div>
    <section class="hero page-hero post-hero">
      <div class="wrap">
        <Breadcrumb :current="version.title" :parent="{ label: t.nav.posts, to: localePath('/posts', locale) }" />
        <p class="eyebrow accent">
          {{ t.postsPage.label }} · <time :datetime="version.date">{{ version.date }}</time>
        </p>
        <h1>{{ version.title }}</h1>
        <p class="lede">{{ version.description }}</p>
      </div>
    </section>

    <section class="section">
      <div class="wrap post-layout">
        <PostContents v-if="headings.length > 1" :key="route.path" :headings="headings" />
        <div class="post-reading">
          <!-- The body is the post's Markdown, rendered at build time from a file in src/posts/ in this repository. -->
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div class="post-body" v-html="version.html"></div>
          <GatewayPaper v-if="paper" :paper="paper" />
          <p v-else class="post-notice">{{ t.postsPage.notice }}</p>
          <p class="status-line">
            <RouterLink class="text-link" :to="localePath('/posts', locale)">← {{ t.postsPage.back }}</RouterLink>
          </p>
        </div>
      </div>
    </section>
  </article>
</template>
