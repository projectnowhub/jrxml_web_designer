<template>
  <div class="login-page">
    <div class="login-backdrop" aria-hidden="true">
      <div class="glow glow-top" />
      <div class="glow glow-bottom" />
      <div class="grid-pattern" />
    </div>

    <div class="login-shell">
      <div class="login-card">
        <div class="brand-wrap">
          <div class="brand-icon">
            <img src="/assets/cdp-logo.png" :alt="t('auth.brandLogo')" />
          </div>
          <div class="brand-text">CDP PLATFORM</div>
        </div>

        <div class="heading-wrap">
          <h1>{{ t("auth.welcomeBack") }}</h1>
          <p>
            {{
              isDesktop ? t("auth.desktopApplication") : t("auth.signInSubtitle")
            }}
          </p>
        </div>

        <button
          class="primary-button"
          type="button"
          :disabled="isLoading"
          @click="handleLogin"
        >
          <span class="icon"
            ><LogIn aria-hidden="true" /></span>
          {{ isLoading ? t("auth.signingIn") : t("auth.continueToCdp") }}
        </button>

        <div class="status-box" :class="{ error: isError }">
          <span class="status-icon" aria-hidden="true">
            <TriangleAlert v-if="isError" />
            <ShieldCheck v-else />
          </span>
          <span>{{
            isError
              ? t("auth.signInFailed")
              : t("auth.secureAccess")
          }}</span>
        </div>

        <div class="divider" />

        <div class="footer-row">
          <span class="copyright"
            >&copy; {{ new Date().getFullYear() }} CDP Platform</span
          >
          <LanguageSwitcher />
        </div>
      </div>

      <p class="footnote">{{ t("auth.secureEncrypted") }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { LogIn, ShieldCheck, TriangleAlert } from "@lucide/vue";
import { ref } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { desktopLogin, login } from "../services/authService";
import LanguageSwitcher from "../components/common/LanguageSwitcher.vue";
import { isDesktopApp } from "../utils/desktopApp";

const { t } = useI18n();
const route = useRoute();

const isDesktop = isDesktopApp();
const isLoading = ref(false);
// Also when the sign-in page sent the user back because signing in failed
const isError = ref(route.query.error === "callback");

const handleLogin = async () => {
  isLoading.value = true;
  isError.value = false;

  try {
    // The desktop app signs in through the browser
    await (isDesktop ? desktopLogin() : login());
  } catch (error) {
    console.error("Login failed:", error);
    isError.value = true;
  } finally {
    isLoading.value = false;
  }
};
</script>

<style scoped>
.login-page {
  position: relative;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background:
    radial-gradient(
      circle at top,
      rgba(99, 102, 241, 0.1),
      transparent 32%
    ),
    radial-gradient(
      circle at top right,
      rgba(124, 92, 247, 0.06),
      transparent 38%
    ),
    linear-gradient(180deg, #fcfcfe, #f6f6fa);
  color: #1c1b26;
}

.login-backdrop {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.glow {
  position: absolute;
  border-radius: 999px;
  filter: blur(70px);
  opacity: 0.8;
}

.glow-top {
  top: -10rem;
  right: -8rem;
  width: 32rem;
  height: 32rem;
  background: rgba(124, 92, 247, 0.16);
}

.glow-bottom {
  left: -8rem;
  bottom: -10rem;
  width: 28rem;
  height: 28rem;
  background: rgba(99, 102, 241, 0.11);
}

.grid-pattern {
  position: absolute;
  inset: 0;
  opacity: 0.05;
  background-image:
    linear-gradient(rgba(28, 27, 38, 0.12) 1px, transparent 1px),
    linear-gradient(90deg, rgba(28, 27, 38, 0.12) 1px, transparent 1px);
  background-size: 48px 48px;
}

.login-shell {
  position: relative;
  z-index: 1;
  width: min(500px, calc(100vw - 2rem));
}

.login-card {
  background: #ffffff;
  border: 1px solid rgba(28, 27, 38, 0.1);
  border-radius: 1.5rem;
  box-shadow:
    0 24px 64px rgba(23, 20, 44, 0.14),
    0 2px 6px rgba(23, 20, 44, 0.06);
  padding: 2rem 2rem 1.5rem;
}

.brand-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 2rem;
}

.brand-icon {
  width: 60px;
  height: 60px;
  border-radius: 1rem;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 1rem;
  background: linear-gradient(
    135deg,
    rgba(124, 92, 247, 0.14),
    rgba(99, 102, 241, 0.06)
  );
  border: 1px solid rgba(124, 92, 247, 0.3);
  box-shadow:
    0 0 0 3px rgba(124, 92, 247, 0.08),
    0 4px 16px rgba(23, 20, 44, 0.12);
}

.brand-icon img {
  width: 34px;
  height: 34px;
  object-fit: contain;
}

.brand-text {
  letter-spacing: 0.18em;
  font-size: 10px;
  font-weight: 700;
  color: #6440f4;
  text-transform: uppercase;
}

.heading-wrap {
  text-align: center;
  margin-bottom: 1.8rem;
}

.heading-wrap h1 {
  margin: 0 0 0.4rem;
  font-size: clamp(1.6rem, 2vw, 2.1rem);
  letter-spacing: -0.04em;
  color: #1c1b26;
}

.heading-wrap p {
  margin: 0;
  color: #6e6a80;
  font-size: 13px;
  line-height: 1.5;
}

.primary-button {
  width: 100%;
  height: 46px;
  border: none;
  border-radius: 0.9rem;
  background: linear-gradient(135deg, #7c5cf7 0%, #6366f1 100%);
  color: white;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  cursor: pointer;
  box-shadow:
    0 4px 16px rgba(124, 92, 247, 0.26),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
  transition:
    transform 0.2s ease,
    opacity 0.2s ease;
}

.primary-button:hover {
  transform: translateY(-1px);
}

.primary-button:disabled {
  opacity: 0.75;
  cursor: wait;
}

.icon {
  width: 16px;
  height: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.icon svg {
  width: 15px;
  height: 15px;
}

.status-box {
  margin-top: 1rem;
  background: #f4f4f8;
  border: 1px solid rgba(28, 27, 38, 0.08);
  color: #6e6a80;
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.9rem 1rem;
  border-radius: 0.9rem;
  font-size: 12.5px;
  line-height: 1.5;
}

.status-box.error {
  background: rgba(229, 72, 77, 0.08);
  border-color: rgba(229, 72, 77, 0.3);
  color: #d0342e;
}

.status-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  margin-top: 0.15rem;
}

.status-icon svg {
  width: 14px;
  height: 14px;
}

.divider {
  height: 1px;
  background: rgba(28, 27, 38, 0.08);
  margin: 1.5rem 0 1rem;
}

.footer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.copyright {
  color: #8a84a3;
  font-size: 11px;
}

.footnote {
  margin: 1.25rem 0 0;
  text-align: center;
  font-size: 11px;
  color: #8a84a3;
}
</style>
