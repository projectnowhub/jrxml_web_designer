<template>
  <div class="skeleton-block" :style="{ width, height, borderRadius: radius }" aria-hidden="true" />
</template>

<script setup lang="ts">
// A grey block with a light wave sweeping across it while data loads (the
// "shimmer" skeleton, 2026-12-04, the user's choice over the CDP app's pulse)
withDefaults(defineProps<{ width?: string; height?: string; radius?: string }>(), {
  width: "100%",
  height: "12px",
  radius: "6px",
});
</script>

<style scoped>
.skeleton-block {
  flex-shrink: 0;
  background: linear-gradient(90deg, #eceaf3 25%, #f7f6fb 50%, #eceaf3 75%);
  background-size: 200% 100%;
  animation: skeleton-shimmer 1.4s ease-in-out infinite;
}

/* The wave: a lighter band moving from left to right */
@keyframes skeleton-shimmer {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: -100% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-block {
    animation: none;
  }
}
</style>
