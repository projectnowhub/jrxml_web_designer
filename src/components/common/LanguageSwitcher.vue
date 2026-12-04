<template>
  <div
    class="language-switcher"
    :class="{ 'no-icon': !showIcon }"
    role="group"
    :aria-label="t('language.label')"
  >
    <Languages
      v-if="showIcon"
      class="language-icon"
      :size="15"
      :stroke-width="2.25"
      aria-hidden="true"
    />
    <!-- The two choices sit on one track; a white pill slides to the chosen one -->
    <span class="language-track" :style="{ '--chosen': chosenIndex }">
      <span class="language-thumb" aria-hidden="true" />
      <button
        v-for="(lang, index) in languages"
      :key="lang.code"
      type="button"
        class="language-option"
        :class="{ active: chosenIndex === index }"
        :aria-pressed="chosenIndex === index"
        :title="t(lang.nameKey)"
        @click="choose(lang.code)"
      >
        {{ lang.short }}
      </button>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Languages } from '@lucide/vue'
import { setAppLocale, type AppLocale } from '../../i18n'

withDefaults(defineProps<{ showIcon?: boolean }>(), { showIcon: true })

const { locale, t } = useI18n()

// Short labels shown on the buttons; the full names come from the locale files
const languages: { code: AppLocale; short: string; nameKey: string }[] = [
  { code: 'en', short: 'EN', nameKey: 'language.english' },
  { code: 'ms', short: 'BM', nameKey: 'language.malay' },
]

// The choice the pill shows: the one just clicked, until the language has changed
const clicked = ref<AppLocale | null>(null)
const chosenIndex = computed(() =>
  Math.max(0, languages.findIndex((lang) => lang.code === (clicked.value ?? locale.value))),
)

// The pill slides first; the words of the whole app change once it has moved,
// so redrawing every text doesn't stutter the slide
const SLIDE_MS = 180
function choose(code: AppLocale) {
  if (code === (clicked.value ?? locale.value)) return
  clicked.value = code
  setTimeout(() => {
    setAppLocale(code)
    clicked.value = null
  }, SLIDE_MS)
}
</script>

<style scoped>
.language-switcher {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  color: #5b6272;
}

.language-icon {
  margin-right: 6px;
}

/* A grey track with a white pill under the chosen choice (a modern toggle) */
.language-track {
  --chosen: 0;
  position: relative;
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  padding: 3px;
  border-radius: 999px;
  background: #f1f0f6;
  box-shadow: inset 0 0 0 1px rgba(28, 27, 38, 0.06);
}

.language-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(23, 20, 44, 0.16), 0 1px 1px rgba(23, 20, 44, 0.06);
  transform: translateX(calc(var(--chosen) * 100%));
  transition: transform 0.22s cubic-bezier(0.3, 0.7, 0.2, 1);
}

.language-option {
  position: relative;
  z-index: 1;
  min-width: 38px;
  padding: 4px 10px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: #8a84a3;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.03em;
  line-height: 1.4;
  cursor: pointer;
  transition: color 0.2s ease;
}

.language-option:hover:not(.active) {
  color: #45425a;
}

.language-option.active {
  color: #6440f4;
}

.language-option:focus-visible {
  outline: 2px solid #6440f4;
  outline-offset: 1px;
}

@media (prefers-reduced-motion: reduce) {
  .language-thumb,
  .language-option {
    transition: none;
  }
}
</style>
