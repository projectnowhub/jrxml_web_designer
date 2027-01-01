import { createApp } from "vue";
import { createPinia } from "pinia";
import { VueQueryPlugin } from "@tanstack/vue-query";
import "@fontsource-variable/geist";
// The report font (the only one the report server has): the page on the canvas
// is drawn in it, so it looks like the PDF (split by letters: only the parts
// a page uses are downloaded)
import "@fontsource/noto-sans-sc/400.css";
import "@fontsource/noto-sans-sc/700.css";
import "./style.css";
import "./styles/fonts.css";
import "./styles/properties-panel.css";
import "./styles/templates-page.css";
import "./styles/app-header.css";
import App from "./App.vue";
import i18n, { LOCALE_TAGS, type AppLocale } from "./i18n";
import { setChartTextSource } from "./utils/chart/chartText";
import router from "./router";
import { initializeAllPlugins } from "./plugins/PluginRegistry";
import { vLiveChange } from "./directives/liveChange";
import { queryClient } from "./queries/queryClient";
import { moveToLocalhost } from "./utils/localAddress";

// Initialize the plugin system
initializeAllPlugins();

// Charts print their texts in the app's language
setChartTextSource({
  t: (key, params) => i18n.global.t(key, params ?? {}) as string,
  localeTag: () => LOCALE_TAGS[i18n.global.locale.value as AppLocale] ?? LOCALE_TAGS.en,
});

const app = createApp(App);
app.use(createPinia());
// API reads are cached and shared through TanStack Query (queries/)
app.use(VueQueryPlugin, { queryClient });
app.use(i18n);
// Settings fields apply their value once the user stops typing
app.directive("live-change", vLiveChange);
// Not started at an address the backend refuses to sign in from
if (!moveToLocalhost()) {
  app.use(router);
  app.mount("#app");
}
