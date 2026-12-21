<template>
  <div class="app-layout">
    <header class="topbar">
      <div class="brand-wrap">
        <!-- Folds the sidebar: hidden with it (SHOW_HOME_SIDEBAR) -->
        <button
          v-if="SHOW_HOME_SIDEBAR"
          class="menu-button"
          type="button"
          :aria-label="
            isSidebarCollapsed
              ? t('layout.expandSidebar')
              : t('layout.collapseSidebar')
          "
          :aria-expanded="!isSidebarCollapsed"
          @click="isSidebarCollapsed = !isSidebarCollapsed"
        >
          <Menu :size="20" :stroke-width="2.25" aria-hidden="true" />
        </button>
        <!-- The logo and the app's name (the designer shows the logo only) -->
        <RouterLink :to="{ name: 'home' }" class="brand-link" :title="t('header.reportsHome')">
          <span class="brand-img">
            <img src="/assets/cdp-logo.png" alt="ProjectNow CDP" />
          </span>
          <span class="brand-name">
            <span class="brand-text">ProjectNow CDP</span>
            <span class="brand-badge">REPORT STUDIO</span>
          </span>
        </RouterLink>
      </div>
      <!-- The template search: a box with a list of results -->
      <TemplateSearch />
      <div class="topbar-actions">
        <HelpMenu context="home" class="help-icon" show-label />
        <!-- Hidden until there are notifications to show -->
        <button v-if="SHOW_NOTIFICATIONS" class="icon-button notification-icon" type="button" :aria-label="t('layout.notifications')">
          <Bell :size="20" :stroke-width="2.25" aria-hidden="true" />
        </button>
        <AccountMenu data-help="account" />
      </div>
    </header>

    <div
      class="workspace-layout"
      :class="{ 'sidebar-collapsed': isSidebarCollapsed, 'no-sidebar': !SHOW_HOME_SIDEBAR }"
    >
      <!-- Hidden for now (SHOW_HOME_SIDEBAR in config/appEnvironment.ts) -->
      <aside v-if="SHOW_HOME_SIDEBAR" class="sidebar">
        <nav data-help="nav">
          <button
            v-for="menu in sidebarMenus"
            :key="menu.routeName"
            class="nav-item"
            :class="{ active: route.name === menu.routeName }"
            type="button"
            :title="t(menu.labelKey)"
            @click="router.push(menu.route)"
          >
            <component
              :is="menu.icon"
              class="nav-symbol"
              :size="19"
              :stroke-width="2.25"
            />
            <span>{{ t(menu.labelKey) }}</span>
          </button>
        </nav>
        <div class="sidebar-footer"><i /> {{ t("layout.allSystemsOperational") }}</div>
      </aside>
      <button
        v-if="SHOW_HOME_SIDEBAR && !isSidebarCollapsed"
        class="sidebar-backdrop"
        type="button"
        :aria-label="t('layout.closeNavigation')"
        @click="isSidebarCollapsed = true"
      />
      <main class="main-content">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { SHOW_HOME_SIDEBAR } from "@/config/appEnvironment";
import { useI18n } from "vue-i18n";
import TemplateSearch from "./templates/TemplateSearch.vue";
import {
  Activity,
  Bell,
  LayoutTemplate,
  Menu,
} from "@lucide/vue";
import AccountMenu from "./common/AccountMenu.vue";
import HelpMenu from "./help/HelpMenu.vue";

const { t } = useI18n();

// The bell is hidden until there are notifications to show
const SHOW_NOTIFICATIONS = false;

// Activity is hidden until it has something to show (its page and route stay)
const sidebarMenus = [
  {
    labelKey: "layout.templates",
    route: "/",
    routeName: "home",
    icon: LayoutTemplate,
  },
  {
    labelKey: "layout.activity",
    route: "/activity",
    routeName: "activity",
    icon: Activity,
    hidden: true,
  },
].filter((menu) => !menu.hidden);

const router = useRouter();
const route = useRoute();
const isSidebarCollapsed = ref(false);
</script>

<style scoped>
h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 3rem);
  line-height: 1.1;
  letter-spacing: -0.05em;
}

p {
  margin: 16px 0 0;
  color: #6e6a80;
  font-size: 1rem;
  line-height: 1.7;
  max-width: 620px;
}

button {
  border: none;
  border-radius: 12px;
  padding: 8px 12px;
  font-size: 0.95rem;
  font-weight: 650;
  cursor: pointer;
  transition:
    transform 0.16s ease,
    box-shadow 0.2s ease,
    opacity 0.18s ease;
}

button:hover {
  transform: translateY(-1px);
}

button:active {
  transform: translateY(0) scale(0.97);
}

.primary {
  background: linear-gradient(135deg, #7c5cf7, #6440f4);
  color: white;
}

.secondary {
  background: #f4f4f8;
  color: #45425a;
  border: 1px solid #e6e5ee;
}

.app-layout {
  min-height: 100vh;
  width: 100%;
  color: #1c1b26;
  background:
    radial-gradient(circle at top, rgba(100, 64, 244, 0.1), transparent 32%),
    radial-gradient(circle at top right, rgba(124, 92, 247, 0.06), transparent 38%),
    #ffffff;
}
.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  width: 100%;
  /* Height and spacing: styles/app-header.css (the same as the designer's) */
  height: var(--app-header-height);
  padding: 0 var(--app-header-side);
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--app-header-border);
  background: var(--app-header-bg);
  box-sizing: border-box;
}
.brand-wrap,
.topbar-actions {
  display: flex;
  align-items: center;
}
/* Equal space between every icon / button */
.topbar-actions {
  gap: var(--app-header-gap);
}
.brand-link {
  display: flex;
  align-items: center;
  padding: 4px 8px 4px 4px;
  border-radius: 9px;
  color: inherit;
  text-decoration: none;
}
.brand-link:hover {
  background: rgba(124, 92, 247, 0.06);
}
.brand-img {
  display: grid;
  place-items: center;
  margin-right: 10px;
}
.brand-img img {
  width: 34px;
  height: 34px;
  filter: drop-shadow(0 2px 8px rgba(124, 92, 247, 0.2));
}
.brand-name {
  display: flex;
  flex-direction: column;
  gap: 4px;
  line-height: 1;
  min-width: 0;
}
.brand-text {
  color: #1c1b26;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.03em;
}
.brand-badge {
  display: inline-flex;
  align-self: flex-start;
  padding: 2px 6px;
  border: 1px solid rgba(124, 92, 247, 0.28);
  border-radius: 4px;
  color: #6440f4;
  background: rgba(124, 92, 247, 0.14);
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
}
@media (max-width: 1023px) {
  .brand-badge {
    display: none;
  }
}

.workspace-layout {
  display: flex;
  min-height: calc(100vh - var(--app-header-height));
  width: 100%;
  align-items: stretch;
}
.sidebar {
  position: sticky;
  top: var(--app-header-height);
  width: 224px;
  height: calc(100vh - var(--app-header-height));
  flex: 0 0 224px;
  padding: 32px 16px 22px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  border-right: 1px solid rgba(28, 27, 38, 0.07);
  background:
    radial-gradient(circle at top left, rgba(124, 92, 247, 0.06), transparent 62%),
    linear-gradient(180deg, #fcfcfe, #f6f6fa);
  box-sizing: border-box;
  overflow-x: hidden;
  overflow-y: auto;
}
.sidebar-backdrop {
  display: none;
}
.nav-item {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 11px 14px;
  margin-bottom: 5px;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: #4b4660;
  font-size: 13.5px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition:
    background 0.16s ease,
    border-color 0.16s ease,
    box-shadow 0.2s ease,
    color 0.16s ease;
}
.nav-item:hover {
  border-color: rgba(124, 92, 247, 0.18);
  background: rgba(124, 92, 247, 0.07);
  color: #1c1b26;
}
.nav-item.active {
  border-color: rgba(124, 92, 247, 0.32);
  background: linear-gradient(
    135deg,
    rgba(124, 92, 247, 0.14),
    rgba(100, 64, 244, 0.09)
  );
  color: #5b3ee0;
  font-weight: 700;
  box-shadow:
    inset 3px 0 0 rgba(124, 92, 247, 0.55),
    0 1px 3px rgba(124, 92, 247, 0.12);
}
.nav-symbol {
  color: #8a84a3;
}
.nav-item:hover .nav-symbol {
  color: #6440f4;
}
.nav-item.active .nav-symbol {
  color: #5b3ee0;
}
.sidebar-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 11px;
  color: #6f6a7e;
  font-size: 10.5px;
  font-weight: 600;
}
.sidebar-footer i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #5fd6a0;
  animation: status-pulse 2.4s ease-in-out infinite;
}
@keyframes status-pulse {
  0%,
  100% {
    box-shadow: 0 0 5px rgba(95, 214, 160, 0.5);
  }
  50% {
    box-shadow: 0 0 13px rgba(95, 214, 160, 0.95);
  }
}
.main-content {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
  padding: 28px 40px 80px;
}
/* Without the sidebar the page is centred, at a width easy to read */
.no-sidebar .main-content {
  max-width: var(--tp-page-max-width);
  margin: 0 auto;
  padding: 36px var(--tp-page-side) 80px;
}
.menu-button {
  display: grid;
  place-items: center;
  margin-right: 8px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: #45425a;
  background: transparent;
  cursor: pointer;
}
.icon-button {
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 8px;
  color: #45425a;
  background: transparent;
  cursor: pointer;
}
.menu-button:hover,
.icon-button:hover {
  border-color: rgba(124, 92, 247, 0.35);
  color: #6440f4;
  background: rgba(124, 92, 247, 0.08);
}

.sidebar-collapsed .sidebar {
  width: 72px;
  flex-basis: 72px;
  padding-right: 10px;
  padding-left: 10px;
}
.sidebar-collapsed .nav-item {
  justify-content: center;
  padding-right: 10px;
  padding-left: 10px;
}
.sidebar-collapsed .nav-item > span:last-child,
.sidebar-collapsed .sidebar-footer {
  display: none;
}
.sidebar-collapsed .nav-item.active {
  box-shadow: none;
}
.sidebar-collapsed .nav-symbol {
  color: #45425a;
}
.sidebar-collapsed .nav-item:hover .nav-symbol,
.sidebar-collapsed .nav-item.active .nav-symbol {
  color: #6440f4;
}
@media (max-width: 900px) {
  .sidebar {
    width: 190px;
  }
  .main-content,
  .no-sidebar .main-content {
    padding: 24px 24px 60px;
  }
}
@media (max-width: 700px) {
  .brand-name {
    display: none;
  }

}
@media (max-width: 620px) {
  .topbar {
    padding: 0 16px;
  }
  .workspace-layout {
    min-height: calc(100vh - 64px);
  }
  .sidebar {
    width: 58px;
    padding: 22px 8px;
  }
  .nav-item {
    justify-content: center;
    padding: 11px;
    font-size: 0;
  }
  .main-content,
  .no-sidebar .main-content {
    padding: 24px 12px 60px;
  }
  .workspace-layout:not(.sidebar-collapsed) .sidebar {
    position: fixed;
    z-index: 30;
    top: 64px;
    left: 0;
    width: min(280px, 82vw);
    height: calc(100vh - 64px);
    flex-basis: min(280px, 82vw);
    box-shadow: 18px 0 40px rgba(23, 20, 44, 0.14);
  }
  .workspace-layout:not(.sidebar-collapsed) .sidebar-backdrop {
    position: fixed;
    z-index: 25;
    inset: 64px 0 0;
    display: block;
    width: 100%;
    height: auto;
    padding: 0;
    border: 0;
    background: rgba(23, 20, 44, 0.32);
    cursor: pointer;
  }
}
@media (max-width: 480px) {
  .topbar-actions .help-icon {
    display: none;
  }
  .sidebar-collapsed .sidebar {
    width: 58px;
    flex-basis: 58px;
  }
  .workspace-layout:not(.sidebar-collapsed) .sidebar {
    top: 62px;
    height: calc(100vh - 62px);
  }
  .workspace-layout:not(.sidebar-collapsed) .sidebar-backdrop {
    inset: 62px 0 0;
  }
  .main-content,
  .no-sidebar .main-content {
    padding-top: 20px;
  }
}
</style>
